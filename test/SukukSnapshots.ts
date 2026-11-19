import { expect } from "chai";
import { error } from "console";
import { network } from "hardhat";

const { ethers } = await network.create();
const ONE_TOKEN = 10n ** 18n;

async function deploySuite() {
    const [issuer, investor1, investor2] = await ethers.getSigners();

    const registry = await ethers.deployContract("InvestorRegistry", [issuer.address],);
    await registry.waitForDeployment();

    const latestBlock = await ethers.provider.getBlock("latest");
    if (!latestBlock) throw new Error("Latest block not found");

    const token = await ethers.deployContract("SukukToken", [
        "T-Sukuk",
        "TSUK",
        await registry.getAddress(),
        issuer.address,
        "TSUK-SNAPSHOT-TEST",
        "Historical balance tests",
        1000n,
        BigInt(latestBlock.timestamp + 365 * 24 * 60 * 60),
        1_000_000n * ONE_TOKEN,
    ]);
    await token.waitForDeployment();

    for (const investor of [investor1, investor2]) {
        await (
            await registry.approveInvestor(
                investor.address,
                ethers.id(investor.address),
                "fictional-test-document",
            )
        ).wait();
    }

    return { token, investor1, investor2 };
}

async function mineBlock() {
    await ethers.provider.send("evm_mine", []);
}

describe("SukukToken historical balances", function(){
    it("returns zero before the first allocation", async function (){
        const { token, investor1 } = await deploySuite();
        const beforeAllocation = await ethers.provider.getBlockNumber();

        await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();

        expect(await token.balanceOfAt(investor1.address, beforeAllocation),).to.equal(0n);

        expect(await token.totalSupplyAt(beforeAllocation),).to.equal(0n);
    });

    it("preserves balances at the allocation block after a transfer", async function () {
        const { token, investor1, investor2 } = await deploySuite();

        const receipt = await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();
        if (!receipt) throw new Error("Allocation receipt not found");

        await (await token.connect(investor1).transfer(
            investor2.address, 40n* ONE_TOKEN,
        )).wait();

        expect(await token.balanceOf(investor1.address)).to.equal(60n * ONE_TOKEN);
        expect(await token.balanceOf(investor2.address)).to.equal(40n * ONE_TOKEN);

        expect(await token.balanceOfAt(investor1.address, receipt.blockNumber),).to.equal(100n * ONE_TOKEN);

        expect(await token.balanceOfAt(investor2.address, receipt.blockNumber),).to.equal(0n);
    });

    it("records both balances after a transfer without changing supply", async function() {
        const { token, investor1, investor2 } = await deploySuite();

        await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();
        
        const receipt = await (await token.connect(investor1).transfer(investor2.address, 25n * ONE_TOKEN,)).wait();
        if(!receipt) throw new Error("Transfer receipt not found");

        await mineBlock();

        expect(await token.balanceOfAt(investor1.address, receipt.blockNumber),).to.equal(75n * ONE_TOKEN);

        expect(await token.balanceOfAt(investor2.address, receipt.blockNumber),).to.equal(25n * ONE_TOKEN);

        expect(await token.totalSupplyAt(receipt.blockNumber),).to.equal(100n * ONE_TOKEN);
    });

    it("preserves historical supply after additional allocation", async function () {
        const { token, investor1, investor2 } = await deploySuite();

        const first = await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();
        if (!first) throw new Error("First allocation receipt not found");

        const second = await (await token.allocate(investor2.address, 50n * ONE_TOKEN)).wait();
        if (!second) throw new Error("Second allocation receipt not found");

        await mineBlock();

        expect(await token.totalSupplyAt(first.blockNumber),).to.equal(100n * ONE_TOKEN);
        expect(await token.totalSupplyAt(second.blockNumber),).to.equal(150n * ONE_TOKEN);
    });

    it("returns the latest earlier checkpoint for a block with no changes", async function () {
        const { token, investor1 } = await deploySuite();

        await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();

        await mineBlock();
        const emptyBlock = await ethers.provider.getBlockNumber();
        await mineBlock();

        expect(await token.balanceOfAt(investor1.address, emptyBlock),).to.equal(100n * ONE_TOKEN);
        expect(await token.totalSupplyAt(emptyBlock),).to.equal(100n * ONE_TOKEN);
    });

    it("keeps the correct balance after a self-transfer", async function () {
        const { token, investor1 } = await deploySuite();

        await (await token.allocate(investor1.address, 100n * ONE_TOKEN)).wait();
        
        const receipt = await (await token.connect(investor1).transfer(investor1.address, 10n * ONE_TOKEN,)).wait();
        if (!receipt) throw new Error("Transfer receipt not found");

        await mineBlock();
        expect(await token.balanceOfAt(investor1.address, receipt.blockNumber),).to.equal(100n * ONE_TOKEN);
    });

    it ("rejects queries for current and future blocks", async function () {
        const { token, investor1 } = await deploySuite();
        const currentBlock = await ethers.provider.getBlockNumber();

        for (const blockNumber of [currentBlock, currentBlock + 100]) {
            await expect(token.balanceOfAt(investor1.address, blockNumber),).to.be.revertedWith("Block not completed");

            await expect(token.totalSupplyAt(blockNumber),).to.be.revertedWith("Block not completed");
        }
    });
})