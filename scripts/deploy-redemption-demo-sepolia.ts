import fs from "node:fs";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });
const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const output = "deployments/sepolia-redemption-demo.json";

if (fs.existsSync(output)) {
    throw new Error("A demo deployment record already exists. Review it before redeploying.",);
}

const [owner] = await ethers.getSigners();
if (!owner) throw new Error("No wallet configured.");

const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

const maturityAt = BigInt(block.timestamp + 30 * 60);
const tokenAmount = ethers.parseUnits("100", 18);
const faceValue = ethers.parseEther("0.000001");

console.log("Separate redemption test");
console.log("Owner and test investor:", owner.address);
console.log("Maturity UTC:", new Date(Number(maturityAt) * 1000).toISOString(),);

const registry = await ethers.deployContract("InvestorRegistry", [owner.address],);
console.log("Registry transaction:", registry.deploymentTransaction()?.hash);
await registry.waitForDeployment();

const token = await ethers.deployContract("SukukToken", [
    "Redemption Test Sukuk",
    "RTSUK",
    await registry.getAddress(),
    owner.address,
    "TSUK-REDEMPTION-TEST",
    "Separate short-maturity Sepolia test",
    faceValue,
    maturityAt,
    tokenAmount,
]);
console.log("Token transaction:", token.deploymentTransaction()?.hash);
await token.waitForDeployment();

const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()],);
console.log("Lifecycle transaction:", lifecycle.deploymentTransaction()?.hash,);
await lifecycle.waitForDeployment();

const record = {
    mode: "separate-short-maturity-redemption-test",
    chainId: Number(chain.chainId),
    owner: owner.address,
    investor: owner.address,
    registry: await registry.getAddress(),
    token: await token.getAddress(),
    lifecycle: await lifecycle.getAddress(),
    maturityAt: maturityAt.toString(),
    tokenAmountBaseUnits: tokenAmount.toString(),
    faceValueWeiPerToken: faceValue.toString(),
    recordedAt: new Date().toISOString(),
};

// Save addresses before configuration transactions.
fs.mkdirSync("deployments", { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(record, null, 2)}\n`);

async function confirm(label: string,send: () => Promise<{hash: string; wait: () => Promise<unknown>; }>,) {
    const transaction = await send();
    console.log(`${label}:`, transaction.hash);
    await transaction.wait();
}

await confirm("Approve test investor", () =>
    registry.approveInvestor( owner.address, ethers.id("fictional-redemption-test-investor"), "fictional-document", ),);

await confirm("Configure lifecycle", () => token.setLifecycleContract(record.lifecycle),);

await confirm("Allocate 100 test tokens", () => token.allocate(owner.address, tokenAmount),);

const principal = await lifecycle.previewRedemption(tokenAmount);

await confirm("Fund principal reserve", () => lifecycle.fundPrincipal({ value: principal }),);

console.log("Demo setup complete.");
console.log("Principal funded:", ethers.formatEther(principal), "Sepolia ETH");
console.log("Deployment record:", output);
console.log(JSON.stringify(record, null, 2));