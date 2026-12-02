import assert from "node:assert/strict";
import fs from "node:fs";
import { network } from "hardhat";
import { measureTransaction } from "./lib/measure-transaction.js";

const { ethers } = await network.create({ network: "sepolia" });

assert.equal((await ethers.provider.getNetwork()).chainId, 11155111n, "Expected Sepolia.",);

const deployment = JSON.parse(fs.readFileSync("deployments/sepolia-redemption-demo.json", "utf8"),);

assert.equal(deployment.chainId, 11155111);
assert.equal(deployment.mode, "separate-short-maturity-redemption-test",);

const [investor] = await ethers.getSigners();
if (!investor) throw new Error("No wallet configured.");

assert.equal(investor.address.toLowerCase(), deployment.investor.toLowerCase(), "Use the demo investor wallet.",);

const token = await ethers.getContractAt("SukukToken", deployment.token,);
const lifecycle = await ethers.getContractAt("SukukLifecycle", deployment.lifecycle,);

const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

const options = { blockTag: block.number };

assert.equal((await lifecycle.token(options)).toLowerCase(), deployment.token.toLowerCase(), "Lifecycle references the wrong token.",);

assert.equal((await token.lifecycleContract(options)).toLowerCase(), deployment.lifecycle.toLowerCase(), "Token is not linked to this lifecycle.",);

const maturity = await token.maturityAt(options);
if (BigInt(block.timestamp) < maturity) {
    throw new Error(`Not matured yet. Maturity UTC: ${ new Date(Number(maturity) * 1000).toISOString() }. Run again after maturity.`, );
}

const registry = new ethers.Contract(await token.registry(options), ["function isEligible(address) view returns (bool)"], ethers.provider,);

assert.equal(await registry.isEligible(investor.address, options), true, "Investor is not eligible.",);

const amount = BigInt(deployment.tokenAmountBaseUnits);
const balanceBefore = await token.balanceOf(investor.address, options);
const reserveBefore = await lifecycle.principalReserve(options);
const paidBefore = await lifecycle.totalPrincipalPaid(options);
const supplyBefore = await token.totalSupply(options);
const principal = await lifecycle.previewRedemption(amount, options);

assert.ok(balanceBefore >= amount, "Insufficient tokens or already redeemed.");
assert.ok(principal > 0n, "Principal rounds to zero.");
assert.ok(reserveBefore >= principal, "Insufficient principal reserve.");

console.log("Redeeming:", ethers.formatUnits(amount, 18), "RTSUK");
console.log("Principal:", ethers.formatEther(principal), "Sepolia ETH");

const allowance = await token.allowance(investor.address, deployment.lifecycle, options,);

if (allowance < amount) {
    await measureTransaction("sepolia-demo-approve-redemption", () => token.approve(deployment.lifecycle, amount),);
}

const receipt = await measureTransaction("sepolia-demo-redeem-principal", () => lifecycle.redeem(amount),);

// Verify state at the confirmed redemption block.
const after = { blockTag: receipt.blockNumber };

assert.equal(await token.balanceOf(investor.address, after), balanceBefore - amount,);
assert.equal(await token.totalSupply(after), supplyBefore - amount, );
assert.equal(await lifecycle.principalReserve(after), reserveBefore - principal, );
assert.equal(await lifecycle.totalPrincipalPaid(after), paidBefore + principal,);

let paymentVerified = false;

for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== deployment.lifecycle.toLowerCase()) {
        continue;
    }

    const event = lifecycle.interface.parseLog(log);
    if (event?.name === "PrincipalRedeemed" &&
        String(event.args.investor).toLowerCase() ===
        investor.address.toLowerCase() &&
        event.args.tokenAmount === amount &&
        event.args.principalAmount === principal
    ) {
        paymentVerified = true;
    }
}

assert.equal(paymentVerified, true, "Expected redemption event missing.");

const result = {
    mode: deployment.mode,
    chainId: 11155111,
    token: deployment.token,
    lifecycle: deployment.lifecycle,
    investor: investor.address,
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    tokensBurnedBaseUnits: amount.toString(),
    principalPaidWei: principal.toString(),
    verified: true,
    recordedAt: new Date().toISOString(),
};

fs.mkdirSync("evaluation", { recursive: true });
fs.writeFileSync("evaluation/sepolia-redemption-result.json", `${JSON.stringify(result, null, 2)}\n`,);

console.log("Redemption verified: tokens burned and principal paid.");
console.log(JSON.stringify(result, null, 2));