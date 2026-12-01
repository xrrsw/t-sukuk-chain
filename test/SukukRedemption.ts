import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const ONE_TOKEN = 10n ** 18n;
const FACE_VALUE = ethers.parseEther("0.01");

async function deploySuite(configureLifecycle = true) {
    const [issuer, investor1, investor2, outsider] = await ethers.getSigners();

    const registry = await ethers.deployContract("InvestorRegistry", [issuer.address],);
    await registry.waitForDeployment();

    const block = await ethers.provider.getBlock("latest");
    if (!block) throw new Error("Latest block not found");

    const maturityAt = block.timestamp + 3600;

    const token = await ethers.deployContract("SukukToken", [
        "T-Sukuk",
        "TSUK",
        await registry.getAddress(),
        issuer.address,
        "TSUK-REDEMPTION-TEST",
        "Redemption tests",
        FACE_VALUE,
        BigInt(maturityAt),
        1000n * ONE_TOKEN,
    ]);
    await token.waitForDeployment();

    for (const investor of [investor1, investor2]) {
        await (await registry.approveInvestor(investor.address, ethers.id(investor.address), "fictional-test-document",)).wait();
    }

    await(await token.allocate(investor1.address, 75n * ONE_TOKEN)).wait();

    await(await token.allocate(investor2.address, 25n * ONE_TOKEN)).wait();

    const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()],);
    await lifecycle.waitForDeployment();

    if (configureLifecycle) {
        await (await token.setLifecycleContract(await lifecycle.getAddress())).wait();
    }

    return {issuer, investor1, investor2, outsider, registry, token, lifecycle, maturityAt, };
}

async function reachMaturity(timestamp: number) {
  await ethers.provider.send("evm_setNextBlockTimestamp", [timestamp]);
  await ethers.provider.send("evm_mine", []);
}

describe("SukukLifecycle redemption", function (){
    // Restore blockchain time and state after each test.
    let snapshotId: string;

    beforeEach(async function () {
        snapshotId = await ethers.provider.send("evm_snapshot", []);
    });

    afterEach(async function (){
        await ethers.provider.send("evm_revert", [snapshotId]);
    })

    it("only allows the owner to fund principal and rejects zero funding", async function () {
        const { investor1, lifecycle } = await deploySuite();

        await expect(lifecycle.connect(investor1).fundPrincipal({ value: FACE_VALUE }),).to.be.revertedWithCustomError(
            lifecycle, "OwnableUnauthorizedAccount",).withArgs(investor1.address);

        await expect(lifecycle.fundPrincipal(),).to.be.revertedWithCustomError(lifecycle, "ZeroPrincipalFunding");
    });

    it("records principal deposits separately", async function () {
        const { issuer, lifecycle } = await deploySuite();
        
        await expect(lifecycle.fundPrincipal({ value: ethers.parseEther("1") }),).to.emit(lifecycle, "PrincipalFunded").withArgs(issuer.address, ethers.parseEther("1"));
        
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("1"));
        expect(await lifecycle.totalPrincipalPaid()).to.equal(0n);
    });

    it("calculates principal for whole and fractional tokens", async function () {
        const { lifecycle } = await deploySuite();
        
        expect(await lifecycle.previewRedemption(10n * ONE_TOKEN)).to.equal(ethers.parseEther("0.1"));
        
        expect(await lifecycle.previewRedemption(ONE_TOKEN / 2n)).to.equal(ethers.parseEther("0.005"));
    });

    it("rejects redemption before maturity", async function () {
        const { investor1, token, lifecycle } = await deploySuite();
        
        await (await lifecycle.fundPrincipal({ value: ethers.parseEther("1") })).wait();
        
        await (
            await token.connect(investor1).approve(
                await lifecycle.getAddress(), ONE_TOKEN,)).wait();
                
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(lifecycle, "RedemptionNotMatured");
    });

    it("burns tokens and pays principal at maturity", async function () {
        const { investor1, token, lifecycle, maturityAt } = await deploySuite();

        const amount = 10n * ONE_TOKEN;
        const payment = ethers.parseEther("0.1");

        await (await lifecycle.fundPrincipal({ value: ethers.parseEther("1") })).wait();

        await (
            await token.connect(investor1).approve(
                await lifecycle.getAddress(), amount,)).wait();
        
        await reachMaturity(maturityAt);

        await expect(lifecycle.connect(investor1).redeem(amount),).to.changeEtherBalances(ethers, [lifecycle, investor1], [-payment, payment], );

        expect(await token.balanceOf(investor1.address)).to.equal(65n * ONE_TOKEN);
        expect(await token.totalSupply()).to.equal(90n * ONE_TOKEN);
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("0.9"));
        expect(await lifecycle.totalPrincipalPaid()).to.equal(payment);
        expect(await token.allowance(investor1.address, await lifecycle.getAddress(), ),).to.equal(0n);
    });

    it("rejects redemption without allowance and preserves reserve", async function () {
        const { investor1, token, lifecycle, maturityAt } = await deploySuite();
        await (await lifecycle.fundPrincipal({ value: ethers.parseEther("1") })).wait();
        
        await reachMaturity(maturityAt);
        
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
        
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("1"));
        expect(await lifecycle.totalPrincipalPaid()).to.equal(0n);
        expect(await token.balanceOf(investor1.address)).to.equal(75n * ONE_TOKEN);
    });

    it("rejects insufficient principal funding without burning tokens", async function () {
        const { investor1, token, lifecycle, maturityAt } = await deploySuite();
        
        await (
            await token.connect(investor1).approve(
                await lifecycle.getAddress(), ONE_TOKEN,)).wait();
                
        await reachMaturity(maturityAt);
        
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(
            lifecycle,"InsufficientPrincipalReserve",).withArgs(0n, FACE_VALUE);
            
        expect(await token.balanceOf(investor1.address)).to.equal(75n * ONE_TOKEN);
    });

    it("rejects zero amounts and amounts whose payment rounds to zero", async function () {
        const { investor1, lifecycle, maturityAt } = await deploySuite();
        
        await reachMaturity(maturityAt);
        
        for (const amount of [0n, 1n]) {
            await expect(lifecycle.connect(investor1).redeem(amount),).to.be.revertedWithCustomError(
                lifecycle, "InvalidRedemptionAmount", );
        }
    });

    it("blocks redemption by a revoked investor", async function () {
        const { investor1, registry, lifecycle, maturityAt } = await deploySuite();
        
        await (await registry.revokeInvestor(investor1.address)).wait();
        await reachMaturity(maturityAt);
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(lifecycle, "InvestorNotEligible");
    });

    it("requires the lifecycle contract to be configured", async function () {
        const { investor1, lifecycle, maturityAt } = await deploySuite(false);
        
        await reachMaturity(maturityAt);
        
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(lifecycle, "LifecycleNotConfigured");
    });

    it("restricts lifecycle configuration to the owner and permits it once", async function () {
        const { investor1, token, lifecycle } = await deploySuite(false);
        const address = await lifecycle.getAddress();

        await expect(token.connect(investor1).setLifecycleContract(address),).to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount",);

        await expect(token.setLifecycleContract(ethers.ZeroAddress),).to.be.revertedWithCustomError(token, "InvalidLifecycleAddress");

        await expect(token.setLifecycleContract(investor1.address),).to.be.revertedWithCustomError(token, "InvalidLifecycleAddress");

        await (await token.setLifecycleContract(address)).wait();

        await expect(token.setLifecycleContract(address),).to.be.revertedWithCustomError(token, "LifecycleAlreadyConfigured");
    });

    it("rejects direct unauthorized burns", async function () {
        const { investor1, token } = await deploySuite();
        await expect(token.connect(investor1).redeemBurn(investor1.address, ONE_TOKEN),).to.be.revertedWithCustomError(token, "UnauthorizedLifecycle");
    });

    it("blocks new allocations at maturity", async function () {
        const { investor1, token, maturityAt } = await deploySuite();
        
        // The allocation transaction itself is mined exactly at maturity.
        await ethers.provider.send("evm_setNextBlockTimestamp", [maturityAt],);
        await expect(token.allocate(investor1.address, ONE_TOKEN),).to.be.revertedWithCustomError(token, "TokenAlreadyMatured");
    });

    it("cannot redeem the same burned tokens twice", async function () {
        const { investor1, token, lifecycle, maturityAt } = await deploySuite();

        const amount = 75n * ONE_TOKEN;

        await (await lifecycle.fundPrincipal({ value: ethers.parseEther("2") })).wait();

        await (
            await token.connect(investor1).approve(
                await lifecycle.getAddress(),ethers.MaxUint256,)).wait();

        await reachMaturity(maturityAt);
        await (await lifecycle.connect(investor1).redeem(amount)).wait();

        await expect(lifecycle.connect(investor1).redeem(amount),).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
        
        expect(await lifecycle.totalPrincipalPaid()).to.equal(ethers.parseEther("0.75"));
        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("1.25"));
    });

    it("preserves unpaid profit and historical balances after redemption", async function () {
        const { investor1, investor2, token, lifecycle, maturityAt } = await deploySuite();

        const profit = ethers.parseEther("1");

        await (await lifecycle.createDistribution(ethers.id("before-redemption"), { value: profit },)).wait();

        const distribution = await lifecycle.distributions(0);

        await (await lifecycle.fundPrincipal({ value: ethers.parseEther("1") })).wait();

        await (
            await token.connect(investor1).approve(
                await lifecycle.getAddress(),75n * ONE_TOKEN,)).wait();

        await reachMaturity(maturityAt);

        await (await lifecycle.connect(investor1).redeem(75n * ONE_TOKEN)).wait();

        expect(await token.balanceOf(investor1.address)).to.equal(0n);
        expect(await token.balanceOfAt(investor1.address,distribution.snapshotBlock,),).to.equal(75n * ONE_TOKEN);
        expect(await lifecycle.claimableProfit(0, investor1.address)).to.equal(ethers.parseEther("0.75"));

        await (await lifecycle.connect(investor1).claimProfit(0)).wait();
        await (await lifecycle.connect(investor2).claimProfit(0)).wait();

        expect(await lifecycle.principalReserve()).to.equal(ethers.parseEther("0.25"));
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(ethers.parseEther("0.25"));
    });

    it("does not treat profit deposits as principal funding", async function () {
        const { investor1, lifecycle, maturityAt } = await deploySuite();
        
        await (await lifecycle.createDistribution(ethers.id("profit-only"), { value: ethers.parseEther("1") },)).wait();
        
        await reachMaturity(maturityAt);
        
        await expect(lifecycle.connect(investor1).redeem(ONE_TOKEN),).to.be.revertedWithCustomError(lifecycle, "InsufficientPrincipalReserve",).withArgs(0n, FACE_VALUE);
    });
});