import fs from "node:fs";
import path from "node:path";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("This script requires Sepolia.");
}

const suppliedAddress = process.env.SEPOLIA_TOKEN_ADDRESS;
if (!suppliedAddress || !ethers.isAddress(suppliedAddress)) {
    throw new Error("Set SEPOLIA_TOKEN_ADDRESS to the deployed token address.");
}

const tokenAddress = ethers.getAddress(suppliedAddress);
if (await ethers.provider.getCode(tokenAddress) === "0x") {
    throw new Error("No contract exists at the supplied token address.");
}

const token = await ethers.getContractAt("SukukToken", tokenAddress);
const [deployer] = await ethers.getSigners();

const owner = await token.owner();
const configuredLifecycle = await token.lifecycleContract();
const maturityAt = await token.maturityAt();
const latest = await ethers.provider.getBlock("latest");

if (!latest) throw new Error("Could not read the latest block.");

if (configuredLifecycle !== ethers.ZeroAddress) {
    throw new Error(`Token already has a lifecycle: ${configuredLifecycle}. Do not redeploy.`,);
}

if (maturityAt <= BigInt(latest.timestamp)) {
    throw new Error("Token has already matured.");
}

// Confirm that the deployed token supports historical supply queries.
await token.totalSupplyAt(latest.number - 1, {blockTag: latest.number,});
const output = path.resolve("deployments", "sepolia-lifecycle.json",);

if (fs.existsSync(output)) {
    throw new Error("A deployment record already exists. Review it before deploying again.",);
}

console.log("Token:", tokenAddress);
console.log("Token owner / lifecycle owner:", owner);
console.log("Deployer:", deployer.address);
console.log("Maturity:", new Date(Number(maturityAt) * 1000).toISOString(),);

const started = performance.now();

const lifecycle = await ethers.deployContract("SukukLifecycle", [tokenAddress],);

const transaction = lifecycle.deploymentTransaction();
if (!transaction) throw new Error("Missing deployment transaction.");

const receipt = await transaction.wait();
if (!receipt || receipt.status !== 1) {
    throw new Error("Deployment failed.");
}

const lifecycleAddress = await lifecycle.getAddress();

if ((await lifecycle.token()).toLowerCase() !== tokenAddress.toLowerCase()) {
    throw new Error("Deployed lifecycle references the wrong token.");
}

if ((await lifecycle.owner()).toLowerCase() !== owner.toLowerCase()) {
    throw new Error("Deployed lifecycle has an unexpected owner.");
}

const record = {
    chainId: Number(chain.chainId),
    token: tokenAddress,
    lifecycle: lifecycleAddress,
    owner,
    deployer: deployer.address,
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    transactionFeeWei: receipt.fee.toString(),
    confirmationWaitMs: Math.round(performance.now() - started),
    recordedAt: new Date().toISOString(),
    tokenLinkConfigured: false,
};

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(record, null, 2)}\n`);

console.log(JSON.stringify(record, null, 2));
console.log("Next: the token owner must call setLifecycleContract with:", lifecycleAddress,);