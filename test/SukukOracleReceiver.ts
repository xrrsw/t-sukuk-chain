import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const WORKFLOW_ID = ethers.id("test-profit-workflow");
const PERIOD_ID = ethers.id("DEMO-PERIOD-001");
const SUKUK_ID = "TSUK-ORACLE-TEST";
const PROFIT = ethers.parseEther("0.01");
const coder = ethers.AbiCoder.defaultAbiCoder();

async function deploySuite() {
  const [issuer, outsider] = await ethers.getSigners();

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
    "Oracle receiver tests",
    1000n,
    BigInt(block.timestamp + 365 * 24 * 60 * 60),
    1_000_000n * 10n ** 18n,
  ]);
  await token.waitForDeployment();

  const forwarder = await ethers.deployContract("MockReportForwarder",);
  await forwarder.waitForDeployment();

  const receiver = await ethers.deployContract("SukukOracleReceiver",
    [await token.getAddress(), await forwarder.getAddress(), WORKFLOW_ID,],
  );
  await receiver.waitForDeployment();

  const latest = await ethers.provider.getBlock("latest");
  if (!latest) throw new Error("Latest block not found");

  const chain = await ethers.provider.getNetwork();

  const fields = {
    chainId: chain.chainId,
    receiver: await receiver.getAddress(),
    periodId: PERIOD_ID,
    sukukId: ethers.id(SUKUK_ID),
    totalProfitWei: PROFIT,
    observedAt: BigInt(latest.timestamp),
  };

  const metadata = (workflowId = WORKFLOW_ID, includeReportId = true,) => {
    const workflowName = ethers.hexlify(new Uint8Array(10));
    const reportId = ethers.hexlify(new Uint8Array(2));
    
    return includeReportId ? ethers.solidityPacked(
      ["bytes32", "bytes10", "address", "bytes2"], [workflowId, workflowName, issuer.address, reportId],)
      : ethers.solidityPacked(["bytes32", "bytes10", "address"], [workflowId, workflowName, issuer.address],);
};

  const encode = (overrides: Partial<typeof fields> = {}) => {
    const data = { ...fields, ...overrides };

    return coder.encode(
      ["uint256", "address", "bytes32", "bytes32", "uint256", "uint256"],
      [data.chainId, data.receiver, data.periodId, data.sukukId, data.totalProfitWei, data.observedAt,],
    );
  };

  return {issuer, outsider, token, forwarder, receiver, fields, metadata, encode,};
}

describe("SukukOracleReceiver", function () {
  it("accepts a valid report with 64-byte metadata", async function () {
    const { forwarder, receiver, fields, metadata, encode } = await deploySuite();

    await expect(forwarder.deliver(await receiver.getAddress(), metadata(), encode(),),).to.emit(receiver, "ProfitReportReceived")
        .withArgs(PERIOD_ID, PROFIT, fields.observedAt);

    const stored = await receiver.reports(PERIOD_ID);
    expect(stored.received).to.equal(true);
    expect(stored.totalProfitWei).to.equal(PROFIT);
    expect(stored.observedAt).to.equal(fields.observedAt);
  });

  it("accepts 62-byte metadata used by alternate tooling", async function () {
    const { forwarder, receiver, metadata, encode } = await deploySuite();

    await forwarder.deliver(await receiver.getAddress(), metadata(WORKFLOW_ID, false), encode(),);

    expect((await receiver.reports(PERIOD_ID)).received).to.equal(true);
  });

  it("rejects direct calls from an unauthorized sender", async function () {
    const { receiver, outsider, metadata, encode } = await deploySuite();

    await expect(receiver.connect(outsider).onReport(metadata(), encode()),).to.be.revertedWithCustomError(receiver, "UnauthorizedForwarder",);
  });

  it("rejects a different workflow", async function () {
    const { forwarder, receiver, metadata, encode } = await deploySuite();

    await expect(forwarder.deliver(await receiver.getAddress(), metadata(ethers.id("wrong-workflow")), encode(),),).to.be.revertedWithCustomError(receiver, "UnauthorizedWorkflow",);
  });

  it("rejects malformed metadata", async function () {
    const { forwarder, receiver, encode } = await deploySuite();

    await expect(forwarder.deliver(await receiver.getAddress(), "0x1234", encode(),),).to.be.revertedWithCustomError(receiver, "InvalidMetadata");
  });

  it("rejects a duplicate period without replacing its profit", async function () {
    const { forwarder, receiver, metadata, encode } = await deploySuite();

    await forwarder.deliver(await receiver.getAddress(), metadata(), encode(),);

    await expect(forwarder.deliver(await receiver.getAddress(), metadata(), encode({ totalProfitWei: PROFIT * 2n }),),).to.be.revertedWithCustomError(receiver, "ReportAlreadyReceived",);

    expect((await receiver.reports(PERIOD_ID)).totalProfitWei).to.equal(PROFIT);
  });

  it("rejects stale reports", async function () {
    const { forwarder, receiver, fields, metadata, encode } = await deploySuite();

    await expect(forwarder.deliver(await receiver.getAddress(), metadata(), encode({ observedAt: fields.observedAt - 3601n }),),).to.be.revertedWithCustomError(receiver, "StaleReport");
  });

  it("rejects future timestamps", async function () {
    const { forwarder, receiver, fields, metadata, encode } = await deploySuite();

    await expect(forwarder.deliver(await receiver.getAddress(), metadata(), encode({ observedAt: fields.observedAt + 3600n }),),).to.be.revertedWithCustomError(receiver, "StaleReport");
  });

  it("rejects reports for the wrong chain, receiver, or Sukuk", async function () {
    const { forwarder, receiver, fields, outsider, metadata, encode } = await deploySuite();

    const invalidFields = [
      { chainId: fields.chainId + 1n },
      { receiver: outsider.address },
      { sukukId: ethers.id("wrong-sukuk") },
      { periodId: ethers.ZeroHash },
      { totalProfitWei: 0n },
    ];

    for (const overrides of invalidFields) {
      await expect(forwarder.deliver(await receiver.getAddress(),metadata(),encode(overrides),),).to.be.revertedWithCustomError(receiver, "InvalidReport");
    }

    expect((await receiver.reports(PERIOD_ID)).received).to.equal(false);
  });

  it("supports ERC165 and the report receiver interface", async function () {
    const { receiver } = await deploySuite();
    const reportInterface = ethers.id("onReport(bytes,bytes)").slice(0, 10);

    expect(await receiver.supportsInterface("0x01ffc9a7")).to.equal(true);
    expect(await receiver.supportsInterface(reportInterface)).to.equal(true);
    expect(await receiver.supportsInterface("0xffffffff")).to.equal(false);
  });

  it("rejects an EOA as the trusted forwarder", async function () {
    const { token, outsider } = await deploySuite();

    await expect(ethers.deployContract("SukukOracleReceiver", [await token.getAddress(), outsider.address, WORKFLOW_ID,]),).to.be.revertedWithCustomError(
        { interface: (await ethers.getContractFactory("SukukOracleReceiver")).interface },"InvalidConfiguration",);
  });
});