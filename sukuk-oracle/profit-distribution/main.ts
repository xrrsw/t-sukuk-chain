import { 
  CronCapability,
  HTTPClient,
  consensusIdenticalAggregation,
  handler,
  Runner,
  type HTTPSendRequester,
  type Runtime,
} from "@chainlink/cre-sdk";

import { encodeProfitReport } from "./report.js";

export type Config = {
  schedule: string;
  apiUrl: string;
  periodId: string;
  sukukId: string;
  chainId: string;
  receiver: string;
  localObservedAt?: string;
};

const fetchDistribution = (requester: HTTPSendRequester, config: Config, ): string => {
  const response = requester.sendRequest({ url: config.apiUrl, method: "GET", }).result();

  if (response.statusCode !== 200) {
    throw new Error(`Distribution API returned HTTP ${response.statusCode}`);
  }

  const data = JSON.parse(new TextDecoder().decode(response.body));

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid distribution response.");
  }

  if (data.fictional !== true || data.currency !== "TEST_ETH" || 
    data.periodId !== config.periodId || data.sukukId !== config.sukukId) {
    throw new Error("Distribution does not match the expected demo record.");
  }

  if (typeof data.totalProfitWei !== "string" || !/^[1-9][0-9]{0,77}$/.test(data.totalProfitWei)) {
    throw new Error("Profit must be a positive integer string in wei.");
  }

  if (BigInt(data.totalProfitWei) >= (1n << 256n)) {
    throw new Error("Profit exceeds the contract's uint256 limit.");
  }

  return JSON.stringify({periodId: data.periodId,
    sukukId: data.sukukId,
    totalProfitWei: data.totalProfitWei,
    currency: data.currency,
    fictional: true,
  });
}

export const onCronTrigger = (runtime: Runtime<Config>): string => {
  const result = new HTTPClient().sendRequest(runtime, fetchDistribution, consensusIdenticalAggregation<string>(),)(runtime.config).result();

  const distribution = JSON.parse(result);
  
  if (runtime.config.localObservedAt && runtime.config.chainId !== "31337") {
    throw new Error("Timestamp override is only allowed on Hardhat Local.");
  }

  const payload = encodeProfitReport({
    chainId: BigInt(runtime.config.chainId),
    receiver: runtime.config.receiver,
    periodId: distribution.periodId,
    sukukId: distribution.sukukId,
    totalProfitWei: distribution.totalProfitWei,
    observedAt: runtime.config.localObservedAt ? BigInt(runtime.config.localObservedAt) : BigInt(Math.floor(runtime.now().getTime() / 1000)),
  });

  runtime.log(`Validated mock distribution: ${result}`);
  runtime.log(`Encoded report payload: ${payload}`);

  return payload;
};

export const initWorkflow = (config: Config) => [
  handler(new CronCapability().trigger({ schedule: config.schedule }), onCronTrigger, ),
];

export async function main() {
  const runner = await Runner.newRunner<Config>();
  await runner.run(initWorkflow);
}
