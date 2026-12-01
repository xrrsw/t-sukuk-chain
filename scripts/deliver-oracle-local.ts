import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create({network: "localhost",});

const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 31337n) {
    throw new Error("Local testing only.");
}

const deployment = JSON.parse(await readFile("sukuk-oracle/local-deployment.json", "utf8"),);

if (deployment.mode !== "local-mock" || deployment.chainId !== 31337) {
    throw new Error("Expected a local mock deployment.");
}

// Windows PowerShell may save Tee-Object output as UTF-16.
const raw = await readFile("sukuk-oracle/simulation.log");
const log = (raw[0] === 0xff && raw[1] === 0xfe ? raw.toString("utf16le")
        : raw.toString("utf8")).replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");

const matches = [...log.matchAll(/Encoded report payload:\s*(0x[0-9a-fA-F]+)/g),];
const payload = matches.at(-1)?.[1];

if (!payload || ethers.dataLength(payload) !== 192) {
    throw new Error("A complete six-field payload was not found.");
}

const [
    reportChainId,
    receiverAddress,
    periodId,
    sukukId,
    profit,
    observedAt,
] = ethers.AbiCoder.defaultAbiCoder().decode(
    ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"], payload,);

if (reportChainId !== chain.chainId || receiverAddress.toLowerCase() !== deployment.receiver.toLowerCase() || sukukId !== ethers.id(deployment.sukukId)) {
    throw new Error("Payload does not match this deployment.");
}

const receiver = await ethers.getContractAt("SukukOracleReceiver", deployment.receiver,);
const forwarder = await ethers.getContractAt("MockReportForwarder", deployment.forwarder,);

if ((await receiver.forwarder()).toLowerCase() !== deployment.forwarder.toLowerCase() || (await receiver.expectedWorkflowId()) !== deployment.workflowId) {
    throw new Error("Receiver configuration does not match.");
}

// Local Hardhat only: mine a block to refresh the chain timestamp.
await ethers.provider.send("evm_mine", []);

const block = await ethers.provider.getBlock("latest");
if (!block || observedAt > BigInt(block.timestamp) || BigInt(block.timestamp) - observedAt > 3600n) {
    throw new Error("Refresh the local timestamp and rerun simulation.");
}

if ((await receiver.reports(periodId)).received) {
    throw new Error("This period has already been delivered.");
}

const [sender] = await ethers.getSigners();
const metadata = ethers.solidityPacked(["bytes32", "bytes10", "address", "bytes2"],
    [deployment.workflowId, ethers.hexlify(new Uint8Array(10)), sender.address, ethers.hexlify(new Uint8Array(2)),],);

const tx = await forwarder.deliver(deployment.receiver, metadata, payload,);
await tx.wait();

const stored = await receiver.reports(periodId);
if (!stored.received || stored.totalProfitWei !== profit || stored.observedAt !== observedAt) {
    throw new Error("Stored report does not match the payload.");
}

console.log("LOCAL MOCK delivery verified.");
console.log("Transaction:", tx.hash);
console.log("Period hash:", periodId);
console.log("Recorded profit:", ethers.formatEther(profit), "test ETH");