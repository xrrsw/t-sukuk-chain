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

const period = "SEPOLIA-MANUAL-MOCK-001";
const periodId = ethers.id(period);
const profit = ethers.parseEther("0.001");

// Use actual Sepolia block time; never modify the chain's clock.
const observedAt = BigInt(block.timestamp);
const wallClock = BigInt(Math.floor(Date.now() / 1000));

if (observedAt > wallClock + 60n || wallClock - observedAt > maxAge / 2n) {
    throw new Error("RPC block timestamp is unexpected. Check RPC and laptop time.");
}

if ((await receiver.reports(periodId, options)).received) {
    throw new Error("This mock period was already delivered. Do not repeat it.");
}

const [sender] = await ethers.getSigners();
if (!sender) throw new Error("No signer configured.");

const payload = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"],
    [chain.chainId, deployment.receiver, periodId, sukukId, profit, observedAt,],
);

const metadata = ethers.solidityPacked(
    ["bytes32", "bytes10", "address", "bytes2"],
    [workflowId, ethers.hexlify(new Uint8Array(10)), sender.address, ethers.hexlify(new Uint8Array(2)),],
);

await mkdir("evaluation", { recursive: true });

console.log("Mode: manually encoded Sepolia mock report.");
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
    operation: "sepolia-manual-mock-report-delivery",
    mode: "manually-encoded-mock",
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

await writeFile("evaluation/sepolia-oracle-mock-result.json", JSON.stringify(result, null, 2) + "\n",);

if (!verified) {
    throw new Error("Transaction succeeded, but verification failed. Inspect it before retrying.",);
}

console.log("Manual mock report delivery verified.");
console.log(JSON.stringify(result, null, 2));