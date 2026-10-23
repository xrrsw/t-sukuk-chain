import { expect } from "chai";
import { network } from "hardhat";

// Connect ethers to Hardhat's temporary local blockchain
const { ethers, networkHelpers } = await network.create();

describe("InvestorRegistry", function () {
  it("sets the supplied administrator as the owner", async function () {
    // Hardhat provides temporary test wallets
    const [admin] = await ethers.getSigners();

    // Deploy InvestorRegistry contract and pass admin.address into the Solidity constructor
    const registry = await ethers.deployContract(
      "InvestorRegistry",
      [admin.address]
    );

    // Wait until deployment is completed
    await registry.waitForDeployment();

    // Read the owner saved by OpenZeppelin Ownable
    const storedOwner = await registry.owner();

    // The test passes only if the stored owner is the admin
    expect(storedOwner).to.equal(admin.address);
  });

  it("starts with an investor being ineligible",async function() {
    // Hardhat supplies two different temporary wallets
    const [admin, investor] = await ethers.getSigners();

    const registry = await ethers.deployContract(
      "InvestorRegistry",
      [admin.address]
    );

    await registry.waitForDeployment();

    const eligible = await registry.isEligible(investor.address);

    expect(eligible).to.equal(false);
  });

  it("Adding investor",async function() {
    const [admin, investor] = await ethers.getSigners();

    const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
    );
    
    await registry.waitForDeployment();


    // SHA-256 fingerprint of fictional document content.
    const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );

  // A fictional IPFS CID for this test.
    const documentCid = "bafybeifictionaldocumentcid123";

    await registry.approveInvestor(
        investor.address,
        documentHash,
        documentCid
  );

    const eligible = await registry.isEligible(investor.address);
    expect(eligible).to.equal(true);

  })

/*
 * AI assistance disclosure:
 * Generative AI was used to suggest test scenarios and explain
 * Hardhat/TypeScript syntax. The tests were reviewed, adapted, executed and validated by the project team.
 */


it("stores the complete approved investor record", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );

  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );

  const documentCid = "bafybeifictionaldocumentcid123";

  await registry.approveInvestor(
    investor.address,
    documentHash,
    documentCid
  );

  const record =
    await registry.getInvestorRecord(investor.address);

  expect(record.eligible).to.equal(true);
  expect(record.documentHash).to.equal(documentHash);
  expect(record.documentCid).to.equal(documentCid);
  expect(record.approvedAt).to.be.greaterThan(0n);
});

it("emits InvestorApproved after approval", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await expect(
    registry.approveInvestor(
      investor.address,
      documentHash,
      documentCid
    )
  )
    .to.emit(registry, "InvestorApproved")
    .withArgs(investor.address, documentHash);
});

it("rejects approval by a non-owner", async function () {
  const [admin, investor, attacker] =
    await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await expect(
    registry
      .connect(attacker)
      .approveInvestor(
        investor.address,
        documentHash,
        documentCid
      )
  )
    .to.be.revertedWithCustomError(
      registry,
      "OwnableUnauthorizedAccount"
    )
    .withArgs(attacker.address);
});

it("rejects the zero investor address", async function () {
  const [admin] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await expect(
    registry.approveInvestor(
      ethers.ZeroAddress,
      documentHash,
      documentCid
    )
  ).to.be.revertedWithCustomError(
    registry,
    "ZeroInvestorAddress"
  );
});

it("rejects an empty document hash", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentCid = "bafybeifictionaldocumentcid123";

  await expect(
    registry.approveInvestor(
      investor.address,
      ethers.ZeroHash,
      documentCid
    )
  ).to.be.revertedWithCustomError(
    registry,
    "EmptyDocumentHash"
  );
});

it("rejects an empty CID", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );

  await expect(
    registry.approveInvestor(
      investor.address,
      documentHash,
      ""
    )
  ).to.be.revertedWithCustomError(
    registry,
    "InvalidCidLength"
  );
});

it("accepts a CID containing exactly 128 bytes", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );

  const cidAtLimit = "x".repeat(128);

  await registry.approveInvestor(
    investor.address,
    documentHash,
    cidAtLimit
  );

  expect(
    await registry.isEligible(investor.address)
  ).to.equal(true);
});

it("rejects a CID longer than 128 bytes", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );

  const cidAboveLimit = "x".repeat(129);

  await expect(
    registry.approveInvestor(
      investor.address,
      documentHash,
      cidAboveLimit
    )
  ).to.be.revertedWithCustomError(
    registry,
    "InvalidCidLength"
  );
});

it("rejects approving the same investor twice", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await registry.approveInvestor(
    investor.address,
    documentHash,
    documentCid
  );

  await expect(
    registry.approveInvestor(
      investor.address,
      documentHash,
      documentCid
    )
  ).to.be.revertedWithCustomError(
    registry,
    "InvestorAlreadyApproved"
  );
});

it("allows the owner to revoke an investor", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await registry.approveInvestor(
    investor.address,
    documentHash,
    documentCid
  );

  await expect(registry.revokeInvestor(investor.address))
    .to.emit(registry, "InvestorRevoked")
    .withArgs(investor.address);

  expect(
    await registry.isEligible(investor.address)
  ).to.equal(false);
});

it("rejects revoking an unapproved investor", async function () {
  const [admin, investor] = await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  await expect(
    registry.revokeInvestor(investor.address)
  ).to.be.revertedWithCustomError(
    registry,
    "InvestorNotApproved"
  );
});

it("rejects revocation by a non-owner", async function () {
  const [admin, investor, attacker] =
    await ethers.getSigners();

  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await registry.approveInvestor(
    investor.address,
    documentHash,
    documentCid
  );

  await expect(
    registry
      .connect(attacker)
      .revokeInvestor(investor.address)
  )
    .to.be.revertedWithCustomError(
      registry,
      "OwnableUnauthorizedAccount"
    )
    .withArgs(attacker.address);
});

it("preserves the investor record after revocation", async function () {
  const [admin, investor] = await ethers.getSigners();
  const registry = await ethers.deployContract("InvestorRegistry", [admin.address]);
  await registry.waitForDeployment();

  const documentHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional investor document")
  );
  const documentCid = "bafybeifictionaldocumentcid123";

  await registry.approveInvestor(investor.address, documentHash, documentCid);
  const approvedRecord = await registry.getInvestorRecord(investor.address);

  await registry.revokeInvestor(investor.address);
  const revokedRecord = await registry.getInvestorRecord(investor.address);

  // Revocation changes eligibility but preserves the previous document commitment.
  expect(revokedRecord.eligible).to.equal(false);
  expect(await registry.isEligible(investor.address)).to.equal(false);
  expect(revokedRecord.documentHash).to.equal(documentHash);
  expect(revokedRecord.documentCid).to.equal(documentCid);
  expect(revokedRecord.approvedAt).to.equal(approvedRecord.approvedAt);
});

it("allows reapproval after revocation and replaces the previous record", async function () {
  const [admin, investor] = await ethers.getSigners();
  const registry = await ethers.deployContract("InvestorRegistry", [admin.address]);
  await registry.waitForDeployment();

  const originalHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional original investor document")
  );
  await registry.approveInvestor(
    investor.address, originalHash, "bafybeifictional-original"
  );
  const originalRecord = await registry.getInvestorRecord(investor.address);
  await registry.revokeInvestor(investor.address);

  // Move blockchain time forward so the new approval timestamp is distinguishable.
  await networkHelpers.time.increase(60);

  const replacementHash = ethers.sha256(
    ethers.toUtf8Bytes("fictional replacement investor document")
  );
  const replacementCid = "bafybeifictional-replacement";
  await expect(registry.approveInvestor(investor.address, replacementHash, replacementCid))
    .to.emit(registry, "InvestorApproved")
    .withArgs(investor.address, replacementHash);

  const newRecord = await registry.getInvestorRecord(investor.address);
  expect(newRecord.eligible).to.equal(true);
  expect(await registry.isEligible(investor.address)).to.equal(true);
  expect(newRecord.documentHash).to.equal(replacementHash);
  expect(newRecord.documentCid).to.equal(replacementCid);
  expect(newRecord.approvedAt).to.be.greaterThan(originalRecord.approvedAt);
});

it("displays multiple investors and the current blockchain state", async function () {
  // Create four temporary wallets.
  const [admin, investorA, investorB, investorC] =
    await ethers.getSigners();

  // Deploy a new registry controlled by admin.
  const registry = await ethers.deployContract(
    "InvestorRegistry",
    [admin.address]
  );

  await registry.waitForDeployment();

  // Produce different SHA-256 hashes for the two fictional documents.
  const hashA = ethers.sha256(
    ethers.toUtf8Bytes("fictional document for investor A")
  );

  const hashB = ethers.sha256(
    ethers.toUtf8Bytes("fictional document for investor B")
  );

  // Approve investor A and wait for the transaction to enter a block.
  const transactionA = await registry.approveInvestor(
    investorA.address,
    hashA,
    "bafybeifakecid-investor-a"
  );

  const receiptA = await transactionA.wait();

  // Approve investor B.
  const transactionB = await registry.approveInvestor(
    investorB.address,
    hashB,
    "bafybeifakecid-investor-b"
  );

  const receiptB = await transactionB.wait();

  // Investor C is deliberately not approved.
  const recordA =
    await registry.getInvestorRecord(investorA.address);

  const recordB =
    await registry.getInvestorRecord(investorB.address);

  const recordC =
    await registry.getInvestorRecord(investorC.address);

  // Read the latest block.
  const currentBlockNumber =
    await ethers.provider.getBlockNumber();

  const currentBlock =
    await ethers.provider.getBlock(currentBlockNumber);

  console.log("\n========== LOCAL BLOCKCHAIN STATE ==========");
  console.log("Contract address:", await registry.getAddress());
  console.log("Registry owner:", await registry.owner());
  console.log("Current block:", currentBlockNumber);
  console.log("Current block hash:", currentBlock?.hash);
  console.log("Current block timestamp:", currentBlock?.timestamp);

  console.log("\n========== TRANSACTIONS ==========");
  console.log("Investor A approval transaction:", transactionA.hash);
  console.log("Investor A approval block:", receiptA?.blockNumber);
  console.log(
    "Investor A approval gas:",
    receiptA?.gasUsed.toString()
  );

  console.log("Investor B approval transaction:", transactionB.hash);
  console.log("Investor B approval block:", receiptB?.blockNumber);
  console.log(
    "Investor B approval gas:",
    receiptB?.gasUsed.toString()
  );

  console.log("\n========== INVESTOR RECORDS ==========");

  console.table([
    {
      investor: "Investor A",
      wallet: investorA.address,
      eligible: recordA.eligible,
      documentHash: recordA.documentHash,
      documentCid: recordA.documentCid,
      approvedAt: recordA.approvedAt.toString(),
    },
    {
      investor: "Investor B",
      wallet: investorB.address,
      eligible: recordB.eligible,
      documentHash: recordB.documentHash,
      documentCid: recordB.documentCid,
      approvedAt: recordB.approvedAt.toString(),
    },
    {
      investor: "Investor C",
      wallet: investorC.address,
      eligible: recordC.eligible,
      documentHash: recordC.documentHash,
      documentCid: recordC.documentCid,
      approvedAt: recordC.approvedAt.toString(),
    },
  ]);

  // Assertions ensure that this is still a real test.
  expect(recordA.eligible).to.equal(true);
  expect(recordB.eligible).to.equal(true);
  expect(recordC.eligible).to.equal(false);
});

});
