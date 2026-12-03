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
const investor = "0x44aa83616f1fb55bed9de8d7122d544416479e20";

if (!signer || signer.address.toLowerCase() !== investor) {
    throw new Error("Use the approved test investor wallet.");
}

const token = await ethers.getContractAt("SukukToken", deployment.token,);
const lifecycle = await ethers.getContractAt("SukukLifecycle", deployment.lifecycle,);

const latest = await ethers.provider.getBlock("latest");
if (!latest || latest.number < 3) {
    throw new Error("Latest block unavailable.");
}

// Use a slightly older block to reduce RPC synchronization errors.
const options = { blockTag: latest.number - 3 };

if ((await lifecycle.token(options)).toLowerCase() !== deployment.token.toLowerCase()) {
    throw new Error("Lifecycle references the wrong token.");
}

if ((await token.lifecycleContract(options)).toLowerCase() !== deployment.lifecycle.toLowerCase()) {
    throw new Error("Token lifecycle link does not match.");
}

const periodName = "SEPOLIA-CLAIM-EVALUATION-002";
const periodId = ethers.id(periodName);
const count = await lifecycle.distributionCount(options);

let distributionId: bigint | undefined;

for (let index = 0n; index < count; index++) {
    const distribution = await lifecycle.distributions(index, options);
    if (distribution.periodId === periodId) {
        distributionId = index;
        break;
    }
}

if (distributionId === undefined) {
    throw new Error("Evaluation distribution not found. Fund it first and wait a few blocks.",);
}

if (await lifecycle.hasClaimed(distributionId, investor, options)) {
    throw new Error("This distribution was already claimed. Do not repeat.");
}

const registry = new ethers.Contract(await token.registry(options), ["function isEligible(address) view returns (bool)"], ethers.provider,);

if (!(await registry.isEligible(investor, options))) {
    throw new Error("Investor is not eligible.");
}

const claimable = await lifecycle.claimableProfit(distributionId, investor, options, );

if (claimable === 0n) {
    throw new Error("No profit is claimable.");
}

const before = await lifecycle.distributions(distributionId, options);

console.log("Mode: measured owner-funded Sepolia profit claim.");
console.log("Investor:", signer.address);
console.log("Period:", periodName);
console.log("Distribution ID:", distributionId.toString());
console.log("Claimable:", ethers.formatEther(claimable), "Sepolia ETH");

// Only the transaction call through one receipt confirmation is timed.
// Preflight checks and keystore password entry are excluded.
const receipt = await measureTransaction("sepolia-evaluation-claim-profit", () => lifecycle.claimProfit(distributionId),);

const confirmedOptions = { blockTag: receipt.blockNumber };
const claimed = await lifecycle.hasClaimed(distributionId, investor, confirmedOptions,);
const after = await lifecycle.distributions(distributionId, confirmedOptions,);
const remaining = await lifecycle.claimableProfit(distributionId, investor, confirmedOptions,);

const verified = claimed && remaining === 0n && after.totalClaimed >= before.totalClaimed + claimable;

const result = {
    mode: "owner-funded-measured-claim",
    chainId: 11155111,
    lifecycle: deployment.lifecycle,
    investor: signer.address,
    periodName,
    distributionId: distributionId.toString(),
    claimedWei: claimable.toString(),
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    verified,
    recordedAt: new Date().toISOString(),
};

fs.writeFileSync("evaluation/sepolia-claim-evaluation-result.json", JSON.stringify(result, null, 2) + "\n",);

if (!verified) {
    throw new Error("Transaction confirmed but verification failed. Do not rerun; inspect the receipt.",);
}

console.log("Measured profit claim verified.");
console.log(JSON.stringify(result, null, 2));