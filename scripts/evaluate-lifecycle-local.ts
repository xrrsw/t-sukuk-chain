import assert from "node:assert/strict";
import { network } from "hardhat";
import { measureTransaction } from "./lib/measure-transaction.js";

// Independent simulation; does not connect to your localhost demo.
const { ethers } = await network.create({network: "hardhatMainnet",});

const chain = await ethers.provider.getNetwork();
assert.equal(chain.chainId, 31337n);

const [issuer, investor] = await ethers.getSigners();
const latest = await ethers.provider.getBlock("latest");
if (!latest) throw new Error("Latest block not found.");

const sukukId = "TSUK-EVALUATION";
const workflowId = ethers.id("local-evaluation-workflow");
const periodId = ethers.id("EVALUATION-PERIOD-001");
const profit = ethers.parseEther("0.01");
const tokenAmount = ethers.parseUnits("100", 18);
const faceValue = ethers.parseEther("0.001");
const maturityAt = BigInt(latest.timestamp + 3600);

const registry = await ethers.deployContract("InvestorRegistry", [issuer.address],);
await registry.waitForDeployment();

const token = await ethers.deployContract("SukukToken", [
    "Evaluation Sukuk",
    "TSUK",
    await registry.getAddress(),
    issuer.address,
    sukukId,
    "Fictional local evaluation",
    faceValue,
    maturityAt,
    ethers.parseUnits("1000000", 18),
]);
await token.waitForDeployment();

const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()],);
await lifecycle.waitForDeployment();

const lifecycleAddress = await lifecycle.getAddress();

await (await token.setLifecycleContract(lifecycleAddress)).wait();
await (await registry.approveInvestor(investor.address,ethers.id("fictional-evaluation-investor"),"fictional-document",)).wait();
await (await token.allocate(investor.address, tokenAmount)).wait();

const forwarder = await ethers.deployContract("MockReportForwarder");
await forwarder.waitForDeployment();

const receiver = await ethers.deployContract("SukukOracleReceiver", [await token.getAddress(), await forwarder.getAddress(), workflowId,]);
await receiver.waitForDeployment();
await (await lifecycle.configureOracleReceiver(await receiver.getAddress())).wait();

const observedBlock = await ethers.provider.getBlock("latest");
if (!observedBlock) throw new Error("Latest block not found.");

const payload = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"],
    [chain.chainId,
        await receiver.getAddress(),
        periodId,
        ethers.id(sukukId),
        profit,
        BigInt(observedBlock.timestamp),
    ],
);

const metadata = ethers.solidityPacked(
    ["bytes32", "bytes10", "address", "bytes2"],
    [workflowId, ethers.hexlify(new Uint8Array(10)), issuer.address, ethers.hexlify(new Uint8Array(2)),],
);

const receiverAddress = await receiver.getAddress();

await measureTransaction("local-mock-report-delivery", () => forwarder.deliver(receiverAddress, metadata, payload),);

assert.equal((await receiver.reports(periodId)).received, true);

await measureTransaction("local-create-distribution", () => lifecycle.createDistribution(periodId, { value: profit }),);

assert.equal(await lifecycle.claimableProfit(0, investor.address), profit, );

await measureTransaction("local-claim-profit", () =>lifecycle.connect(investor).claimProfit(0),);

assert.equal(await lifecycle.hasClaimed(0, investor.address), true);
assert.equal(await lifecycle.claimableProfit(0, investor.address), 0n,);

const principal = await lifecycle.previewRedemption(tokenAmount);

await measureTransaction("local-fund-principal", () => lifecycle.fundPrincipal({ value: principal }),);
await measureTransaction("local-approve-redemption", () => token.connect(investor).approve(lifecycleAddress, tokenAmount),);

// Advance only this independent simulation to maturity.
await ethers.provider.send("evm_setNextBlockTimestamp", [Number(maturityAt),]);
await ethers.provider.send("evm_mine", []);
await measureTransaction("local-redeem-principal", () => lifecycle.connect(investor).redeem(tokenAmount),);

assert.equal(await token.balanceOf(investor.address), 0n);
assert.equal(await lifecycle.principalReserve(), 0n);
assert.equal(await lifecycle.totalPrincipalPaid(), principal);
assert.equal(await ethers.provider.getBalance(lifecycleAddress), 0n);

console.log("Evaluation passed: report, funding, claim, and redemption verified.",);
console.log("Results: evaluation/transactions-31337.jsonl");
console.log("Environment: isolated local simulation with automining.");