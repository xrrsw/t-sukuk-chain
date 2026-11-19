import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const ONE_TOKEN = 10n ** 18n;
const PROFIT = ethers.parseEther("1");
const PERIOD = ethers.id("2026-Q1");

async function deploySuite(withTokens = true) {
    const [issuer, investor1, investor2, outsider] = await ethers.getSigners();

    const registry = await ethers.deployContract("InvestorRegistry", [issuer.address]);
    await registry.waitForDeployment();

    const block = await ethers.provider.getBlock("latest");
    if (!block) throw new Error("Latest block not found");

    const maturityAt = block.timestamp + 365 * 24 * 60 * 60;

    const token = await ethers.deployContract("SukukToken", [
        "T-Sukuk",
        "TSUK",
        await registry.getAddress(),
        issuer.address,
        "TSUK-LIFECYCLE-TEST",
        "Financial lifecycle tests",
        1000n,
        BigInt(maturityAt),
        1_000_000n * ONE_TOKEN,
    ]);
    await token.waitForDeployment();

    for (const investor of [investor1, investor2]) {
        await (await registry.approveInvestor(investor.address,ethers.id(investor.address),"fictional-test-document",)).wait();
    }

    if(withTokens) {
        await(await token.allocate(investor1.address, 75n * ONE_TOKEN)).wait();

        await(await token.allocate(investor2.address, 25n * ONE_TOKEN)).wait();
    }

    const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()],);
    await lifecycle.waitForDeployment();

    return{issuer, investor1, investor2, outsider, registry, token, lifecycle, maturityAt,};
}

describe("SukukLifecycle profit distributions", function () {
    it("sets the token and initial owner correctly", async function () {
        const { issuer, token, lifecycle } = await deploySuite();

        expect(await lifecycle.token()).to.equal(await token.getAddress());
        expect(await lifecycle.owner()).to.equal(issuer.address);
        expect(await lifecycle.distributionCount()).to.equal(0n);
    });

    it("creates a funded distribution using the previous block", async function () {
        const { lifecycle } = await deploySuite();

        const receipt = await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        if (!receipt) throw new Error("Distribution receipt not found");

        const distribution = await lifecycle.distributions(0);

        expect(distribution.periodId).to.equal(PERIOD);
        expect(distribution.snapshotBlock).to.equal(BigInt(receipt.blockNumber - 1));
        expect(distribution.totalSupplyAtSnapshot).to.equal(100n * ONE_TOKEN);
        expect(distribution.totalProfit).to.equal(PROFIT);
        expect(distribution.totalClaimed).to.equal(0n);
        expect(await lifecycle.distributionCount()).to.equal(1n);
        expect(await lifecycle.periodUsed(PERIOD)).to.equal(true);
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(PROFIT);
    });

    it("calculates profit in proportion to historical holdings", async function () {
        const { investor1, investor2, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();

        expect(await lifecycle.claimableProfit(0, investor1.address)).to.equal(ethers.parseEther("0.75"));
        expect(await lifecycle.claimableProfit(0, investor2.address)).to.equal(ethers.parseEther("0.25"));
    });

    it("pays both investors and records the claimed amounts", async function () {
        const { investor1, investor2, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();

        const firstShare = ethers.parseEther("0.75");
        const secondShare = ethers.parseEther("0.25");

        await expect(lifecycle.connect(investor1).claimProfit(0),).to.changeEtherBalances(ethers, [lifecycle, investor1], [-firstShare, firstShare],);

        await expect(lifecycle.connect(investor2).claimProfit(0),).to.changeEtherBalances(ethers, [lifecycle, investor2], [-secondShare, secondShare],);

        expect(await lifecycle.hasClaimed(0, investor1.address)).to.equal(true);
        expect(await lifecycle.hasClaimed(0, investor2.address)).to.equal(true);
        expect(await lifecycle.claimableProfit(0, investor1.address)).to.equal(0n);

        const distribution = await lifecycle.distributions(0);
        expect(distribution.totalClaimed).to.equal(PROFIT);
    });

    it("rejects a second claim for the same distribution", async function () {
        const { investor1, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        await (await lifecycle.connect(investor1).claimProfit(0)).wait();
        await expect(lifecycle.connect(investor1).claimProfit(0),).to.be.revertedWithCustomError(lifecycle, "AlreadyClaimed");
    });

    it("keeps existing entitlements unchanged after a transfer", async function () {
        const { investor1, investor2, token, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();

        await (await token.connect(investor1).transfer(investor2.address, 75n * ONE_TOKEN,)).wait();
        
        expect(await token.balanceOf(investor1.address)).to.equal(0n);
        expect(await token.balanceOf(investor2.address)).to.equal(100n * ONE_TOKEN);
        expect(await lifecycle.claimableProfit(0, investor1.address)).to.equal(ethers.parseEther("0.75"));
        expect(await lifecycle.claimableProfit(0, investor2.address)).to.equal(ethers.parseEther("0.25"));
        
        await (await lifecycle.connect(investor1).claimProfit(0)).wait();
        await (await lifecycle.connect(investor2).claimProfit(0)).wait();

        expect((await lifecycle.distributions(0)).totalClaimed).to.equal(PROFIT);
    });

    it("blocks a revoked investor until approved again", async function () {
        const { investor1, registry, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        await (await registry.revokeInvestor(investor1.address)).wait();
        await expect(lifecycle.connect(investor1).claimProfit(0),).to.be.revertedWithCustomError(lifecycle, "InvestorNotEligible");

        expect(await lifecycle.hasClaimed(0, investor1.address)).to.equal(false);

        await (await registry.approveInvestor(investor1.address, ethers.id("approved-again"), "fictional-test-document",)).wait();

        await expect(lifecycle.connect(investor1).claimProfit(0),).to.emit(lifecycle, "ProfitClaimed").withArgs(0n, investor1.address, ethers.parseEther("0.75"));
    });

    it("rejects a claim from an eligible wallet with no snapshot balance", async function () {
        const { outsider, registry, lifecycle } = await deploySuite();

        await (await registry.approveInvestor(outsider.address, ethers.id("outsider"), "fictional-test-document",)).wait();
        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        await expect(lifecycle.connect(outsider).claimProfit(0),).to.be.revertedWithCustomError(lifecycle, "NothingToClaim");
    });

    it("only allows the owner to create distributions", async function () {
        const { investor1, lifecycle } = await deploySuite();

        await expect(lifecycle.connect(investor1).createDistribution(PERIOD, { value: PROFIT },),).to.be.revertedWithCustomError(
            lifecycle, "OwnableUnauthorizedAccount", ).withArgs(investor1.address);
    });

    it("rejects empty periods, zero funding, and duplicate periods", async function () {
        const { lifecycle } = await deploySuite();

        await expect(lifecycle.createDistribution(ethers.ZeroHash, { value: PROFIT }),).to.be.revertedWithCustomError(lifecycle, "EmptyPeriodId");
        await expect(lifecycle.createDistribution(PERIOD),).to.be.revertedWithCustomError(lifecycle, "ZeroProfit");
        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        await expect(lifecycle.createDistribution(PERIOD, { value: PROFIT }),).to.be.revertedWithCustomError(lifecycle, "PeriodAlreadyUsed");

        expect(await lifecycle.distributionCount()).to.equal(1n);
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(PROFIT);
    });

    it("rejects a distribution when no tokens exist", async function () {
        const { lifecycle } = await deploySuite(false);
        
        await expect(lifecycle.createDistribution(PERIOD, { value: PROFIT }),).to.be.revertedWithCustomError(lifecycle, "NoTokensAtSnapshot");
    });

    it("rejects nonexistent distribution IDs", async function () {
        const { investor1, lifecycle } = await deploySuite();
        
        await expect(lifecycle.claimableProfit(0, investor1.address),).to.be.revertedWithCustomError(lifecycle, "DistributionNotFound");
        await expect(lifecycle.connect(investor1).claimProfit(0),).to.be.revertedWithCustomError(lifecycle, "DistributionNotFound");
    });

    it("tracks claims separately for different periods", async function () {
        const { investor1, lifecycle } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();

        await (await lifecycle.createDistribution(ethers.id("2026-Q2"), { value: PROFIT },)).wait();

        await (await lifecycle.connect(investor1).claimProfit(0)).wait();

        expect(await lifecycle.hasClaimed(1, investor1.address)).to.equal(false);
        expect(await lifecycle.claimableProfit(1, investor1.address)).to.equal(ethers.parseEther("0.75"));

        await (await lifecycle.connect(investor1).claimProfit(1)).wait();

        expect(await lifecycle.hasClaimed(1, investor1.address)).to.equal(true);
    });

    it("rounds down and retains the remainder without overpaying", async function () {
        const { investor1, investor2, lifecycle } = await deploySuite();

        // 3 wei split 75% / 25% gives 2 wei / 0 wei.
        await (await lifecycle.createDistribution(PERIOD, { value: 3n })).wait();

        expect(await lifecycle.claimableProfit(0, investor1.address)).to.equal(2n);
        expect(await lifecycle.claimableProfit(0, investor2.address)).to.equal(0n);

        await (await lifecycle.connect(investor1).claimProfit(0)).wait();
        await expect(lifecycle.connect(investor2).claimProfit(0),).to.be.revertedWithCustomError(lifecycle, "NothingToClaim");

        expect((await lifecycle.distributions(0)).totalClaimed).to.equal(2n);
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(1n);
    });

    it("blocks new distributions at maturity but permits existing claims", async function () {
        const { investor1, lifecycle, maturityAt } = await deploySuite();

        await (await lifecycle.createDistribution(PERIOD, { value: PROFIT })).wait();
        await ethers.provider.send("evm_setNextBlockTimestamp", [maturityAt],);
        await ethers.provider.send("evm_mine", []);
        await expect(lifecycle.createDistribution(ethers.id("after-maturity"), { value: PROFIT },),).to.be.revertedWithCustomError(lifecycle, "TokenAlreadyMatured");
        await expect(lifecycle.connect(investor1).claimProfit(0),).to.emit(lifecycle, "ProfitClaimed").withArgs(0n, investor1.address, ethers.parseEther("0.75"));
    });
});