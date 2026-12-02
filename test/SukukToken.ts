import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const ONE_TOKEN = 10n ** 18n;
const ISSUANCE_CAP = 1_000_000n * ONE_TOKEN;
const FACE_VALUE = 1000n;
const DOC_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

async function deploySuite() {
  const [issuer, investor1, investor2, outsider] = await ethers.getSigners();
  const registry = await ethers.deployContract("InvestorRegistry", [issuer.address]);
  const latest = await ethers.provider.getBlock("latest");
  if (!latest) {
    throw new Error("Latest block not found.");
  }
  // Use chain time so later suites stay valid after tests that warp the clock.
  const maturityAt = BigInt(latest.timestamp + 365 * 24 * 60 * 60);

  const token = await ethers.deployContract("SukukToken", [
    "T-Sukuk",
    "TSUK",
    await registry.getAddress(),
    issuer.address,
    "TSUK-2026-01",
    "Tokenized sukuk prototype",
    FACE_VALUE,
    maturityAt,
    ISSUANCE_CAP,
  ]);

  return { issuer, investor1, investor2, outsider, registry, token, maturityAt };
}

async function approveInvestor(
  registry: Awaited<ReturnType<typeof ethers.deployContract>>,
  investor: { address: string },
  label: string,
) {
  await registry.approveInvestor(investor.address, ethers.id(label), DOC_CID);
}

describe("SukukToken", function () {
  it("stores issuance metadata at deployment", async function () {
    const { token, registry, maturityAt } = await deploySuite();
    const metadata = await token.getIssuanceMetadata();

    expect(metadata.name).to.equal("T-Sukuk");
    expect(metadata.symbol).to.equal("TSUK");
    expect(metadata.sukukId).to.equal("TSUK-2026-01");
    expect(metadata.description).to.equal("Tokenized sukuk prototype");
    expect(metadata.faceValuePerToken).to.equal(FACE_VALUE);
    expect(metadata.maturityAt).to.equal(maturityAt);
    expect(metadata.issuanceCap).to.equal(ISSUANCE_CAP);
    expect(metadata.totalSupply).to.equal(0n);
    expect(metadata.registry).to.equal(await registry.getAddress());
  });

  it("allocates tokens to an eligible investor", async function () {
    const { token, registry, investor1 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");

    await expect(token.allocate(investor1.address, 100n * ONE_TOKEN))
      .to.emit(token, "TokensAllocated")
      .withArgs(investor1.address, 100n * ONE_TOKEN);

    expect(await token.balanceOf(investor1.address)).to.equal(100n * ONE_TOKEN);
    expect(await token.totalSupply()).to.equal(100n * ONE_TOKEN);
  });

  it("rejects allocation to an ineligible wallet", async function () {
    const { token, outsider } = await deploySuite();

    await expect(token.allocate(outsider.address, ONE_TOKEN))
      .to.be.revertedWithCustomError(token, "RecipientNotEligible")
      .withArgs(outsider.address);
  });

  it("allows transfers between eligible investors", async function () {
    const { token, registry, investor1, investor2 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");
    await approveInvestor(registry, investor2, "investor-2");
    await token.allocate(investor1.address, 50n * ONE_TOKEN);

    await expect(token.connect(investor1).transfer(investor2.address, 10n * ONE_TOKEN))
      .to.emit(token, "Transfer")
      .withArgs(investor1.address, investor2.address, 10n * ONE_TOKEN);

    expect(await token.balanceOf(investor1.address)).to.equal(40n * ONE_TOKEN);
    expect(await token.balanceOf(investor2.address)).to.equal(10n * ONE_TOKEN);
  });

  it("blocks transfers to an ineligible wallet", async function () {
    const { token, registry, investor1, outsider } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");
    await token.allocate(investor1.address, 25n * ONE_TOKEN);

    await expect(token.connect(investor1).transfer(outsider.address, ONE_TOKEN))
      .to.be.revertedWithCustomError(token, "RecipientNotEligible")
      .withArgs(outsider.address);
  });

  it("blocks transfers from a revoked investor", async function () {
    const { token, registry, investor1, investor2 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");
    await approveInvestor(registry, investor2, "investor-2");
    await token.allocate(investor1.address, 25n * ONE_TOKEN);
    await registry.revokeInvestor(investor1.address);

    await expect(token.connect(investor1).transfer(investor2.address, ONE_TOKEN))
      .to.be.revertedWithCustomError(token, "SenderNotEligible")
      .withArgs(investor1.address);
  });

  it("rejects allocations that exceed the issuance cap", async function () {
    const { token, registry, investor1 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");

    await expect(token.allocate(investor1.address, ISSUANCE_CAP + ONE_TOKEN))
      .to.be.revertedWithCustomError(token, "IssuanceCapExceeded")
      .withArgs(ISSUANCE_CAP, ISSUANCE_CAP + ONE_TOKEN);
  });

  it("only lets the issuer allocate tokens", async function () {
    const { token, registry, investor1 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");

    await expect(token.connect(investor1).allocate(investor1.address, ONE_TOKEN))
      .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
      .withArgs(investor1.address);
  });

  it("rejects allocation after maturity", async function () {
    const { token, registry, investor1, maturityAt } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");

    await ethers.provider.send("evm_setNextBlockTimestamp", [Number(maturityAt)]);
    await ethers.provider.send("evm_mine", []);

    await expect(token.allocate(investor1.address, ONE_TOKEN)).to.be.revertedWithCustomError(
      token,
      "TokenAlreadyMatured",
    );
  });

  it("only lets the issuer configure the lifecycle contract once", async function () {
    const { token, registry, issuer, investor1 } = await deploySuite();
    await approveInvestor(registry, investor1, "investor-1");

    const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress()]);
    await lifecycle.waitForDeployment();

    await expect(token.connect(investor1).setLifecycleContract(await lifecycle.getAddress()))
      .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
      .withArgs(investor1.address);

    await expect(token.connect(issuer).setLifecycleContract(await lifecycle.getAddress()))
      .to.emit(token, "LifecycleConfigured")
      .withArgs(await lifecycle.getAddress());

    const second = await ethers.deployContract("SukukLifecycle", [await token.getAddress()]);
    await second.waitForDeployment();

    await expect(token.connect(issuer).setLifecycleContract(await second.getAddress()))
      .to.be.revertedWithCustomError(token, "LifecycleAlreadyConfigured");
  });
});
