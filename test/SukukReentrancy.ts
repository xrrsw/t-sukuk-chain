import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const ONE_TOKEN = 10n ** 18n;
const PROFIT = ethers.parseEther("1");
const FACE_VALUE = ethers.parseEther("0.01");
const PERIOD = ethers.id("REENTRANCY-TEST");

async function deploySuite() {
    const [issuer, investor] = await ethers.getSigners();
    const registry = await ethers.deployContract("InvestorRegistry", [issuer.address],);
    await registry.waitForDeployment();

    const block = await ethers.provider.getBlock("latest");
    if (!block) throw new Error("Latest block unavailable");

    const maturityAt = block.timestamp + 3600;

    const token = await ethers.deployContract("SukukToken", [
        "T-Sukuk",
        "TSUK",
        await registry.getAddress(),
        issuer.address,
        "TSUK-REENTRANCY-TEST",
        "Local adversarial tests",
        FACE_VALUE,
        BigInt(maturityAt),
        1000n * ONE_TOKEN,
    ]);
    await token.waitForDeployment();
    
    const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress(),]);
    await lifecycle.waitForDeployment();

    const attacker = await ethers.deployContract("ReentrantInvestor", [await lifecycle.getAddress(),]);
    await attacker.waitForDeployment();

    const attackerAddress = await attacker.getAddress();

    for (const address of [attackerAddress, investor.address]) {
        await (await registry.approveInvestor(
            address,ethers.id(address), "fictional-test-document",)).wait();
    }

    await (await token.allocate(attackerAddress, 50n * ONE_TOKEN)).wait();
    await (await token.allocate(investor.address, 50n * ONE_TOKEN)).wait();
    await (await token.setLifecycleContract(await lifecycle.getAddress())).wait();
    await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
    await (await lifecycle.fundPrincipal({ value: ethers.parseEther("1") })).wait();
    await (await attacker.approveTokens(await token.getAddress(), ethers.MaxUint256, )).wait();

    return {investor, token, lifecycle, attacker, attackerAddress, maturityAt,};
}

async function reachMaturity(timestamp: number) {
    await ethers.provider.send("evm_setNextBlockTimestamp", [timestamp]);
    await ethers.provider.send("evm_mine", []);
}

async function expectBlockedReentry(attacker: any) {
    expect(await attacker.callbackCount()).to.equal(1n);
    expect(await attacker.reentryAttempted()).to.equal(true);
    expect(await attacker.reentrySucceeded()).to.equal(false);

    // Confirms the guard rejected reentry, rather than another precondition.
    const selector = ethers.id("ReentrancyGuardReentrantCall()").slice(0, 10);
    expect(await attacker.reentryResult()).to.equal(selector);
}

describe("Financial lifecycle reentrancy protection", function () {
    let snapshotId: string;

    beforeEach(async function () {snapshotId = await ethers.provider.send("evm_snapshot", []);});

    afterEach(async function () {await ethers.provider.send("evm_revert", [snapshotId]);});

    it("blocks claim-to-claim reentry and pays only the original share", async function () {
        const {investor, lifecycle, attacker, attackerAddress,} = await deploySuite();
        const callback = lifecycle.interface.encodeFunctionData("claimProfit", [0n],);

        await (await attacker.attackClaim(0n, callback)).wait();
        await expectBlockedReentry(attacker);

        expect(await ethers.provider.getBalance(attackerAddress)).to.equal(ethers.parseEther("0.5"));
        expect(await lifecycle.hasClaimed(0n, attackerAddress)).to.equal(true);
        expect((await lifecycle.distributions(0n)).totalClaimed).to.equal(ethers.parseEther("0.5"));
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("1"));

        // The other investor's payment remains available.
        await expect(lifecycle.connect(investor).claimProfit(0n)).to.changeEtherBalances(
            ethers, [lifecycle, investor], [-ethers.parseEther("0.5"), ethers.parseEther("0.5")],);
    });

    it("blocks redemption-to-redemption reentry without extra burns or payments", async function () {
        const {token, lifecycle, attacker, attackerAddress, maturityAt,} = await deploySuite();

        await reachMaturity(maturityAt);

        const amount = 10n * ONE_TOKEN;
        const callback = lifecycle.interface.encodeFunctionData("redeem", [amount],);

        await (await attacker.attackRedemption(amount, callback)).wait();
        await expectBlockedReentry(attacker);

        expect(await ethers.provider.getBalance(attackerAddress)).to.equal(ethers.parseEther("0.1"));
        expect(await token.balanceOf(attackerAddress)).to.equal(40n * ONE_TOKEN);
        expect(await token.totalSupply()).to.equal(90n * ONE_TOKEN);
        expect(await lifecycle.totalPrincipalPaid()).to.equal(ethers.parseEther("0.1"));
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("0.9"));
        expect((await lifecycle.distributions(0n)).totalClaimed).to.equal(0n);
    });

    it("blocks claim-to-redemption reentry even after maturity", async function () {
        const {token, lifecycle, attacker, attackerAddress, maturityAt,} = await deploySuite();

        await reachMaturity(maturityAt);

        const callback = lifecycle.interface.encodeFunctionData("redeem",[10n * ONE_TOKEN], );

        await (await attacker.attackClaim(0n, callback)).wait();
        await expectBlockedReentry(attacker);

        expect(await ethers.provider.getBalance(attackerAddress)).to.equal(ethers.parseEther("0.5"));
        expect(await token.balanceOf(attackerAddress)).to.equal(50n * ONE_TOKEN);
        expect(await token.totalSupply()).to.equal(100n * ONE_TOKEN);
        expect(await lifecycle.totalPrincipalPaid()).to.equal(0n);
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("1"));
    });

    it("blocks redemption-to-claim reentry and preserves unpaid profit", async function () {
        const {token, lifecycle, attacker, attackerAddress, maturityAt,} = await deploySuite();

        await reachMaturity(maturityAt);

        const callback = lifecycle.interface.encodeFunctionData("claimProfit", [0n],);

        await (await attacker.attackRedemption(10n * ONE_TOKEN, callback)).wait();
        await expectBlockedReentry(attacker);

        expect(await ethers.provider.getBalance(attackerAddress)).to.equal(ethers.parseEther("0.1"));
        expect(await token.balanceOf(attackerAddress)).to.equal(40n * ONE_TOKEN);
        expect(await lifecycle.hasClaimed(0n, attackerAddress)).to.equal(false);
        expect((await lifecycle.distributions(0n)).totalClaimed).to.equal(0n);
        expect(await lifecycle.claimableProfit(0n, attackerAddress)).to.equal(ethers.parseEther("0.5"));
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("0.9"));
    });
});