import { readFile, writeFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create({network: "localhost",});
const chain = await ethers.provider.getNetwork();

if (chain.chainId !== 31337n) {
    throw new Error("This script is for Hardhat Local only.");
}

const deployed = JSON.parse(await readFile("frontend/public/contracts.json", "utf8"),);

if (Number(deployed.chainId) !== 31337) {
    throw new Error("The deployment file is not for Hardhat Local.");
}

const tokenAddress = deployed.token.address;

if (!ethers.isAddress(tokenAddress) || (await ethers.provider.getCode(tokenAddress)) === "0x") {
    throw new Error("Existing token contract was not found.");
}

const token = await ethers.getContractAt("SukukToken", tokenAddress,);
const sukukId = await token.sukukId();

// Local test identity only—not a deployed CRE workflow ID.
const workflowId = ethers.id("sukuk-local-oracle-test");

const forwarder = await ethers.deployContract("MockReportForwarder",);
await forwarder.waitForDeployment();

const receiver = await ethers.deployContract("SukukOracleReceiver", [tokenAddress, await forwarder.getAddress(), workflowId,],);
await receiver.waitForDeployment();

const result = {
    mode: "local-mock",
    chainId: Number(chain.chainId),
    token: tokenAddress,
    sukukId,
    forwarder: await forwarder.getAddress(),
    receiver: await receiver.getAddress(),
    workflowId,
};

await writeFile("sukuk-oracle/local-deployment.json", JSON.stringify(result, null, 2) + "\n",);

console.log(result);
console.log("Saved sukuk-oracle/local-deployment.json");