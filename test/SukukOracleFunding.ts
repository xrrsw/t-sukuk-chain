import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();
const WORKFLOW_ID = ethers.id("oracle-funding-test");
const PERIOD = ethers.id("DEMO-PERIOD-001");
const PROFIT = ethers.parseEther("0.01");
const SUKUK_ID = "TSUK-ORACLE-FUNDING";

async function deploySuite() {
    const [issuer, investor, outsider] = await ethers.getSigners();
    const registry = await ethers.deployContract("InvestorRegistry", [issuer.address],);
    
    await registry.waitForDeployment();

    const block = await ethers.provider.getBlock("latest");
    if (!block) throw new Error("Latest block not found");

    const token = await ethers.deployContract("SukukToken", [
        "T-Sukuk",
        "TSUK",
        await registry.getAddress(),
        issuer.address,
        SUKUK_ID,
        "Oracle funding tests",
        1000n,
        BigInt(block.timestamp + 365 * 24 * 60 * 60),
        1_000_000n * 10n ** 18n,]);
    await token.waitForDeployment();

    await (await registry.approveInvestor(
        investor.address, ethers.id("fictional-investor"), "fictional-document",)).wait();
        
    await (await token.allocate(investor.address, 100n * 10n ** 18n)).wait();

    const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()],);
    await lifecycle.waitForDeployment();
    
    const forwarder = await ethers.deployContract("MockReportForwarder",);
    await forwarder.waitForDeployment();

    const receiver = await ethers.deployContract("SukukOracleReceiver",
        [await token.getAddress(),await forwarder.getAddress(),WORKFLOW_ID,],);
    await receiver.waitForDeployment();

    async function deliverReport() {
        const latest = await ethers.provider.getBlock("latest");
        if (!latest) throw new Error("Latest block not found");
        const chain = await ethers.provider.getNetwork();
        const payload = ethers.AbiCoder.defaultAbiCoder().encode(
            ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"],
            [chain.chainId, await receiver.getAddress(), PERIOD, ethers.id(SUKUK_ID), PROFIT, BigInt(latest.timestamp),],);
            
        const metadata = ethers.solidityPacked(
            ["bytes32", "bytes10", "address", "bytes2"],
            [WORKFLOW_ID, ethers.hexlify(new Uint8Array(10)), issuer.address, ethers.hexlify(new Uint8Array(2)),],);
            
        await ( await forwarder.deliver(await receiver.getAddress(), metadata, payload, )).wait();
    }
    
    return {issuer, investor, outsider, lifecycle, receiver, deliverReport, };
}

describe("Oracle-backed distribution funding", function () {
    it("allows only the owner to configure the receiver", async function () {
        const { lifecycle, receiver, outsider } = await deploySuite();
        
        await expect(lifecycle.connect(outsider).configureOracleReceiver(
            await receiver.getAddress(),),).to.be.revertedWithCustomError(
                lifecycle, "OwnableUnauthorizedAccount",).withArgs(outsider.address);
    });

    it("rejects a receiver without contract code", async function () {
        const { lifecycle, outsider } = await deploySuite();
        
        await expect(lifecycle.configureOracleReceiver(outsider.address),).to.be.revertedWithCustomError(
            lifecycle, "InvalidOracleReceiver",);
    });

    it("configures the receiver once", async function () {
        const { lifecycle, receiver } = await deploySuite();
        const address = await receiver.getAddress();
        
        await expect(lifecycle.configureOracleReceiver(address)).to.emit(lifecycle, "OracleReceiverConfigured").withArgs(address);
        expect(await lifecycle.oracleReceiver()).to.equal(address);
        
        await expect(lifecycle.configureOracleReceiver(address),).to.be.revertedWithCustomError(
            lifecycle, "OracleAlreadyConfigured",);
    });

    it("rejects funding when the report is missing", async function () {
        const { lifecycle, receiver } = await deploySuite();
        
        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);

        await expect(lifecycle.createDistribution(PERIOD, { value: PROFIT }),).to.be.revertedWithCustomError(
            lifecycle, "OracleReportMissing",);

        expect(await lifecycle.periodUsed(PERIOD)).to.equal(false);
        expect(await lifecycle.distributionCount()).to.equal(0n);
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(0n);
    });

    it("rejects underfunding and overfunding without consuming the period", async function () {
        const { lifecycle, receiver, deliverReport } = await deploySuite();
        
        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);
        await deliverReport();

        for (const amount of [PROFIT - 1n, PROFIT + 1n]) {
            await expect(lifecycle.createDistribution(PERIOD, { value: amount }),).to.be.revertedWithCustomError(
                lifecycle,"OracleProfitMismatch",).withArgs(PROFIT, amount);
        }

        expect(await lifecycle.periodUsed(PERIOD)).to.equal(false);
        expect(await lifecycle.distributionCount()).to.equal(0n);

        // A correct retry still succeeds.
        await lifecycle.createDistribution(PERIOD, { value: PROFIT });
        expect(await lifecycle.distributionCount()).to.equal(1n);
    });

    it("creates a funded distribution and pays the investor's claim", async function () {
        const { lifecycle, receiver, investor, deliverReport } = await deploySuite();

        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);
        await deliverReport();
        await lifecycle.createDistribution(PERIOD, { value: PROFIT });

        const distribution = await lifecycle.distributions(0);
        expect(distribution.periodId).to.equal(PERIOD);
        expect(distribution.totalProfit).to.equal(PROFIT);
        expect(await lifecycle.claimableProfit(0, investor.address),).to.equal(PROFIT);

        await expect(lifecycle.connect(investor).claimProfit(0),).to.changeEtherBalances(ethers, [lifecycle, investor], [-PROFIT, PROFIT],);
        expect(await lifecycle.hasClaimed(0, investor.address)).to.equal(true);
    });

    it("rejects funding the same reported period twice", async function () {
        const { lifecycle, receiver, deliverReport } = await deploySuite();
        
        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);
        await deliverReport();
        await lifecycle.createDistribution(PERIOD, { value: PROFIT });
        await expect(lifecycle.createDistribution(PERIOD, { value: PROFIT }),).to.be.revertedWithCustomError(lifecycle, "PeriodAlreadyUsed",);
        expect(await lifecycle.distributionCount()).to.equal(1n);
    });

    it("keeps principal reserves separate from profit funds", async function () {
        const { lifecycle, receiver, investor, deliverReport } = await deploySuite();
        
        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);
        await deliverReport();

        const reserve = ethers.parseEther("1");
        await lifecycle.fundPrincipal({ value: reserve });
        await lifecycle.createDistribution(PERIOD, { value: PROFIT });
        await lifecycle.connect(investor).claimProfit(0);

        expect(await lifecycle.principalReserve()).to.equal(reserve);
        expect(await ethers.provider.getBalance(await lifecycle.getAddress()),).to.equal(reserve);
    });

    it("rejects non-owner funding even with a valid report", async function () {
        const { lifecycle, receiver, outsider, deliverReport } = await deploySuite();
        
        await lifecycle.configureOracleReceiver(await receiver.getAddress(),);
        await deliverReport();

        await expect(lifecycle.connect(outsider).createDistribution(PERIOD, { value: PROFIT },),).to.be.revertedWithCustomError(
            lifecycle, "OwnableUnauthorizedAccount",).withArgs(outsider.address);
    });
});