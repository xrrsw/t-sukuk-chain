import fs from "node:fs";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

if ((await ethers.provider.getNetwork()).chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const output = "deployments/sepolia-oracle-mock.json";

if (fs.existsSync(output)) {
    throw new Error("Mock deployment record already exists. Review it first.");
}

const tokenAddress = "0x75c9c79d3243eeb17046ce7d9a195ea88ffc3d67";

if (await ethers.provider.getCode(tokenAddress) === "0x") {
    throw new Error("Token contract not found.");
}

const token = await ethers.getContractAt("SukukToken", tokenAddress);
const sukukId = await token.sukukId();
const workflowId = ethers.id("sukuk-sepolia-mock-test");
const [deployer] = await ethers.getSigners();

if (!deployer) throw new Error("No deployment wallet configured.");

console.log("Mode: Sepolia mock receiver test; not live Chainlink delivery.");

const forwarder = await ethers.deployContract("MockReportForwarder");
console.log("Forwarder transaction:", forwarder.deploymentTransaction()?.hash,);
await forwarder.waitForDeployment();

// Save progress before deploying the receiver.
const record = {
    mode: "sepolia-mock",
    chainId: 11155111,
    token: tokenAddress,
    sukukId,
    workflowId,
    deployer: deployer.address,
    forwarder: await forwarder.getAddress(),
    receiver: "",
    recordedAt: new Date().toISOString(),
};

fs.mkdirSync("deployments", { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(record, null, 2)}\n`);

const receiver = await ethers.deployContract("SukukOracleReceiver", [tokenAddress, record.forwarder, workflowId,]);

console.log("Receiver transaction:", receiver.deploymentTransaction()?.hash,);
await receiver.waitForDeployment();

record.receiver = await receiver.getAddress();
fs.writeFileSync(output, `${JSON.stringify(record, null, 2)}\n`);

console.log(JSON.stringify(record, null, 2));
console.log("Mock receiver deployed. Shared lifecycle configuration unchanged.");