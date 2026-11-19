import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const DOC_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const LONG_CID = "x".repeat(129);

async function deployRegistry() {
  const [owner, investor, outsider] = await ethers.getSigners();
  const registry = await ethers.deployContract("InvestorRegistry", [owner.address]);
  return { owner, investor, outsider, registry };
}

describe("InvestorRegistry", function () {
  it("lets the owner approve an investor with a document hash and CID", async function () {
    const { registry, investor } = await deployRegistry();
    const documentHash = ethers.id("kyc-investor-1");

    await expect(registry.approveInvestor(investor.address, documentHash, DOC_CID))
      .to.emit(registry, "InvestorApproved")
      .withArgs(investor.address, documentHash);

    expect(await registry.isEligible(investor.address)).to.equal(true);

    const record = await registry.getInvestorRecord(investor.address);
    expect(record.eligible).to.equal(true);
    expect(record.documentHash).to.equal(documentHash);
    expect(record.documentCid).to.equal(DOC_CID);
    expect(record.approvedAt).to.be.greaterThan(0n);
  });

  it("rejects a zero investor address", async function () {
    const { registry } = await deployRegistry();

    await expect(
      registry.approveInvestor(ethers.ZeroAddress, ethers.id("kyc"), DOC_CID),
    ).to.be.revertedWithCustomError(registry, "ZeroInvestorAddress");
  });

  it("rejects an empty document hash", async function () {
    const { registry, investor } = await deployRegistry();

    await expect(
      registry.approveInvestor(investor.address, ethers.ZeroHash, DOC_CID),
    ).to.be.revertedWithCustomError(registry, "EmptyDocumentHash");
  });

  it("rejects an empty CID", async function () {
    const { registry, investor } = await deployRegistry();

    await expect(
      registry.approveInvestor(investor.address, ethers.id("kyc"), ""),
    ).to.be.revertedWithCustomError(registry, "InvalidCidLength");
  });

  it("rejects a CID longer than 128 bytes", async function () {
    const { registry, investor } = await deployRegistry();

    await expect(
      registry.approveInvestor(investor.address, ethers.id("kyc"), LONG_CID),
    ).to.be.revertedWithCustomError(registry, "InvalidCidLength");
  });

  it("rejects a second approval while the investor is still eligible", async function () {
    const { registry, investor } = await deployRegistry();
    await registry.approveInvestor(investor.address, ethers.id("kyc"), DOC_CID);

    await expect(
      registry.approveInvestor(investor.address, ethers.id("kyc-2"), DOC_CID),
    ).to.be.revertedWithCustomError(registry, "InvestorAlreadyApproved");
  });

  it("only lets the owner approve investors", async function () {
    const { registry, investor, outsider } = await deployRegistry();

    await expect(
      registry
        .connect(outsider)
        .approveInvestor(investor.address, ethers.id("kyc"), DOC_CID),
    )
      .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
      .withArgs(outsider.address);
  });

  it("lets the owner revoke eligibility", async function () {
    const { registry, investor } = await deployRegistry();
    await registry.approveInvestor(investor.address, ethers.id("kyc"), DOC_CID);

    await expect(registry.revokeInvestor(investor.address))
      .to.emit(registry, "InvestorRevoked")
      .withArgs(investor.address);

    expect(await registry.isEligible(investor.address)).to.equal(false);
    expect((await registry.getInvestorRecord(investor.address)).eligible).to.equal(
      false,
    );
  });

  it("rejects revoking an investor who is not approved", async function () {
    const { registry, outsider } = await deployRegistry();

    await expect(registry.revokeInvestor(outsider.address)).to.be.revertedWithCustomError(
      registry,
      "InvestorNotApproved",
    );
  });

  it("only lets the owner revoke investors", async function () {
    const { registry, investor, outsider } = await deployRegistry();
    await registry.approveInvestor(investor.address, ethers.id("kyc"), DOC_CID);

    await expect(registry.connect(outsider).revokeInvestor(investor.address))
      .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
      .withArgs(outsider.address);
  });

  it("allows a revoked investor to be approved again", async function () {
    const { registry, investor } = await deployRegistry();
    await registry.approveInvestor(investor.address, ethers.id("kyc-1"), DOC_CID);
    await registry.revokeInvestor(investor.address);

    const newHash = ethers.id("kyc-2");
    await registry.approveInvestor(investor.address, newHash, DOC_CID);

    expect(await registry.isEligible(investor.address)).to.equal(true);
    expect((await registry.getInvestorRecord(investor.address)).documentHash).to.equal(
      newHash,
    );
  });

  it("treats an unknown wallet as ineligible", async function () {
    const { registry, outsider } = await deployRegistry();
    expect(await registry.isEligible(outsider.address)).to.equal(false);
  });
});
