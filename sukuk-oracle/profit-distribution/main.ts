import { 
  CronCapability,
  HTTPClient,
  consensusIdenticalAggregation,
  handler,
  Runner,
  EVMClient,
  getNetwork,
  hexToBase64,
  bytesToHex,
  TxStatus,
  type HTTPSendRequester,
  type Runtime,
} from "@chainlink/cre-sdk";

import { encodeProfitReport } from "./report.js";

import { EVM_PB } from "@chainlink/cre-sdk/pb";

export type Config = {
  schedule: string;
  apiUrl: string;
  periodId: string;
  sukukId: string;
  chainId: string;
  receiver: string;
  localObservedAt?: string;
  writeReport?: boolean;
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

  if (runtime.config.writeReport === true) {
    if (runtime.config.chainId !== "11155111") {
      throw new Error("CRE write mode currently supports Sepolia only.");
    }
    
    const network = getNetwork({chainFamily: "evm", chainSelectorName: "ethereum-testnet-sepolia", isTestnet: true,});
    
    if (!network) {
      throw new Error("Sepolia network configuration was not found.");
    }
    
    const evmClient = new EVMClient(network.chainSelector.selector);
    const report = runtime.report({encodedPayload: hexToBase64(payload), encoderName: "evm", signingAlgo: "ecdsa", hashingAlgo: "keccak256",}).result();
    const response = evmClient.writeReport(runtime, {receiver: runtime.config.receiver, report, gasConfig: { gasLimit: "1000000", },}).result();
    
    runtime.log(`CRE write transaction status: ${response.txStatus}`);
    
    if (response.txHash?.length) {
      runtime.log(`CRE write transaction hash: ${bytesToHex(response.txHash)}`);
    }
    
    if (response.txStatus !== TxStatus.SUCCESS) {
      throw new Error(response.errorMessage || "CRE write did not report transaction success.",);
    }
    
    runtime.log(`CRE receiver execution status: ${response.receiverContractExecutionStatus}`,);
    
    if (response.receiverContractExecutionStatus === EVM_PB.ReceiverContractExecutionStatus.REVERTED) {
      throw new Error("CRE receiver execution reverted.");
    }

    runtime.log("CRE write capability completed. Receiver storage must be verified separately.",);
  }

  return payload;
};

export const initWorkflow = (config: Config) => [
  handler(new CronCapability().trigger({ schedule: config.schedule }), onCronTrigger, ),
];

export async function main() {
  const runner = await Runner.newRunner<Config>();
  await runner.run(initWorkflow);
}
