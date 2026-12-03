import { readFile, mkdir, writeFile, appendFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const deployment = JSON.parse(await readFile("deployments/sepolia-oracle-mock.json", "utf8"),);

if (deployment.mode !== "sepolia-mock" || deployment.chainId !== 11155111) {
    throw new Error("Expected a Sepolia mock deployment.");
}

// Restrict this script to the standalone mock contracts already deployed.
const expectedReceiver = "0x25a6640dd405518c725d01cfe182f63ba2e3ac2d";
const expectedForwarder = "0xa2541feaf55f2feb1112592c8c4e2a14f159b457";

if (String(deployment.receiver).toLowerCase() !== expectedReceiver ||
    String(deployment.forwarder).toLowerCase() !== expectedForwarder) {
        throw new Error("Unexpected mock deployment addresses.");
}

for (const address of [deployment.receiver, deployment.forwarder]) {
    if (await ethers.provider.getCode(address) === "0x") {
        throw new Error(`No contract deployed at ${address}.`);
    }
}

const receiver = await ethers.getContractAt("SukukOracleReceiver", deployment.receiver,);
const forwarder = await ethers.getContractAt("MockReportForwarder", deployment.forwarder,);

const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

const options = { blockTag: block.number };
const [configuredForwarder, workflowId, sukukId, maxAge] = await Promise.all([
    receiver.forwarder(options),
    receiver.expectedWorkflowId(options),
    receiver.expectedSukukId(options),
    receiver.MAX_REPORT_AGE(options),
]);

if (configuredForwarder.toLowerCase() !== expectedForwarder ||
    workflowId.toLowerCase() !== String(deployment.workflowId).toLowerCase() ||
    sukukId !== ethers.id(deployment.sukukId)) {
        throw new Error("Receiver configuration does not match the record.");
}

const log = (await readFile("sukuk-oracle/simulation-wsl.log", "utf8")).replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");

const matches = [...log.matchAll(/Encoded report payload:\s*(0x[0-9a-fA-F]+)/g),];
const payload = matches.at(-1)?.[1];

if (!payload || ethers.dataLength(payload) !== 192) {
    throw new Error("Complete CRE payload not found in simulation-wsl.log.");
}

const [reportChainId, reportReceiver, periodId, reportSukukId, profit, observedAt,] = ethers.AbiCoder.defaultAbiCoder().decode(
    ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"], payload,);

const period = "DEMO-PERIOD-001";

if (reportChainId !== chain.chainId || reportReceiver.toLowerCase() !== expectedReceiver ||
    reportSukukId !== sukukId || periodId !== ethers.id(period) ||
    profit !== ethers.parseEther("0.01") || observedAt === 0n) {
        throw new Error("CRE payload does not match the expected demo configuration.");
}
const wallClock = BigInt(Math.floor(Date.now() / 1000));

if (observedAt > wallClock + 60n || wallClock - observedAt > maxAge / 2n) {
    throw new Error("CRE report timestamp is unexpected or older than 30 minutes. " +
        "Rerun the WSL simulation and copy its new log before retrying."
    );
}

if ((await receiver.reports(periodId, options)).received) {
    throw new Error("This mock period was already delivered. Do not repeat it.");
}

const [sender] = await ethers.getSigners();
if (!sender) throw new Error("No signer configured.");

const metadata = ethers.solidityPacked(
    ["bytes32", "bytes10", "address", "bytes2"],
    [workflowId, ethers.hexlify(new Uint8Array(10)), sender.address, ethers.hexlify(new Uint8Array(2)),],
);

await mkdir("evaluation", { recursive: true });

console.log("Mode: CRE simulation payload through mock forwarder.");
console.log("This is NOT live Chainlink delivery.");
console.log("Receiver:", deployment.receiver);
console.log("Period:", period);
console.log("Reported profit:", ethers.formatEther(profit), "test ETH");
console.log("The report records data only; no profit funding is sent.");

const startedAt = Date.now();
const tx = await forwarder.deliver(deployment.receiver, metadata, payload,);
const submittedAt = Date.now();

console.log("Transaction submitted:", tx.hash);

const receipt = await tx.wait();
const confirmedAt = Date.now();

if (!receipt || receipt.status !== 1) {
    throw new Error("Delivery transaction did not succeed.");
}

const stored = await receiver.reports(periodId, {blockTag: receipt.blockNumber,});

const matchingEvent = receipt.logs.some((log) => {
    if (log.address.toLowerCase() !== expectedReceiver) return false;
    
    try {
        const event = receiver.interface.parseLog(log);
        return (event?.name === "ProfitReportReceived" && 
            event.args.periodId === periodId &&
            event.args.totalProfitWei === profit &&
            event.args.observedAt === observedAt
        );
    } catch {
        return false;
    }
});

const verified = stored.received && stored.totalProfitWei === profit && stored.observedAt === observedAt && matchingEvent;

const measurement = {
    operation: "sepolia-cre-simulation-mock-delivery",
    mode: "cre-simulation-mock-forwarder",
    chainId: chain.chainId.toString(),
    transactionHash: tx.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    feeWei: (receipt.gasUsed * receipt.gasPrice).toString(),
    submissionMs: submittedAt - startedAt,
    confirmationWaitMs: confirmedAt - submittedAt,
    totalMs: confirmedAt - startedAt,
    recordedAt: new Date().toISOString(),
};

await appendFile("evaluation/transactions-11155111.jsonl", JSON.stringify(measurement) + "\n",);

const result = {
    ...measurement,
    receiver: deployment.receiver,
    forwarder: deployment.forwarder,
    period,
    periodId,
    workflowId,
    sukukId,
    totalProfitWei: profit.toString(),
    observedAt: observedAt.toString(),
    payload,
    metadata,
    verified,
};

await writeFile("evaluation/sepolia-cre-simulation-result.json", JSON.stringify(result, null, 2) + "\n",);

if (!verified) {
    throw new Error("Transaction succeeded, but verification failed. Inspect it before retrying.",);
}

console.log("CRE simulation payload mock delivery verified.");
console.log(JSON.stringify(result, null, 2));