import fs from "node:fs";
import { network } from "hardhat";
import { measureTransaction } from "./lib/measure-transaction.js";

const { ethers } = await network.create({ network: "sepolia" });

if ((await ethers.provider.getNetwork()).chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const deployment = JSON.parse(fs.readFileSync("deployments/sepolia-lifecycle.json", "utf8"),);

if (deployment.chainId !== 11155111) {
    throw new Error("Deployment record is not for Sepolia.");
}

const [signer] = await ethers.getSigners();
if (!signer) throw new Error("No signer configured.");

const token = await ethers.getContractAt("SukukToken", deployment.token,);
const lifecycle = await ethers.getContractAt("SukukLifecycle", deployment.lifecycle,);
const investor = "0x44aa83616f1fb55bed9de8d7122d544416479e20";
const periodName = "SEPOLIA-PRESENTATION-DEMO-003";
const periodId = ethers.id(periodName);
const profit = ethers.parseEther("0.001");

const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

const options = { blockTag: block.number };

if ((await lifecycle.token(options)).toLowerCase() !== deployment.token.toLowerCase()) {
    throw new Error("Lifecycle references the wrong token.");
}

if ((await lifecycle.owner(options)).toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error("Only the lifecycle owner can run this script.");
}

if ((await token.lifecycleContract(options)).toLowerCase() !== deployment.lifecycle.toLowerCase()) {
    throw new Error("Complete the token-to-lifecycle link first.");
}

if (BigInt(block.timestamp) >= await token.maturityAt(options)) {
    throw new Error("Token has already matured.");
}

const registry = new ethers.Contract(await token.registry(options), ["function isEligible(address) view returns (bool)"], ethers.provider, );

if (!(await registry.isEligible(investor, options))) {
    throw new Error("Test investor is not approved.");
}

if (await token.balanceOfAt(investor, block.number - 1, options) === 0n) {
    throw new Error("Allocate tokens and wait for another block first.");
}

if (await lifecycle.periodUsed(periodId, options)) {
    throw new Error("This period has already been funded. Do not repeat.");
}

if (await lifecycle.oracleReceiver(options) !== ethers.ZeroAddress) {
    throw new Error("Oracle checks are enabled. Use a matching reported period instead.",);
}

console.log("Mode: owner-funded Sepolia test, without oracle delivery.");
console.log("Period:", periodName);
console.log("Profit:", ethers.formatEther(profit), "Sepolia ETH");
console.log("Lifecycle:", deployment.lifecycle);

await measureTransaction("sepolia-presentation-fund-distribution", () => lifecycle.createDistribution(periodId, { value: profit }),);

console.log("Distribution funding confirmed.");