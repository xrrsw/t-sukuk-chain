import assert from "node:assert/strict";
import { network } from "hardhat";
import { measureTransaction } from "./lib/measure-transaction.js";

/**
 * Independent Hardhat simulation for Student B Week 7 gas/timing samples.
 * Does not use the localhost demo node or Sepolia.
 */
const RUNS = 5;
const ONE_TOKEN = 10n ** 18n;
const ALLOCATE_AMOUNT = 100n * ONE_TOKEN;
const TRANSFER_AMOUNT = 10n * ONE_TOKEN;

const { ethers } = await network.create({ network: "hardhatMainnet" });
const chain = await ethers.provider.getNetwork();
assert.equal(chain.chainId, 31337n);

for (let run = 1; run <= RUNS; run++) {
  console.log(`\n=== Issuance evaluation run ${run}/${RUNS} ===`);

  const [issuer, investor1, investor2] = await ethers.getSigners();
  const latest = await ethers.provider.getBlock("latest");
  if (!latest) throw new Error("Latest block not found.");

  const maturityAt = BigInt(latest.timestamp + 365 * 24 * 60 * 60);

  const registry = await ethers.deployContract("InvestorRegistry", [issuer.address]);
  await registry.waitForDeployment();

  const token = await ethers.deployContract("SukukToken", [
    "Evaluation Sukuk",
    "TSUK",
    await registry.getAddress(),
    issuer.address,
    `TSUK-ISSUE-EVAL-${run}`,
    "Fictional issuance evaluation",
    1000n,
    maturityAt,
    1_000_000n * ONE_TOKEN,
  ]);
  await token.waitForDeployment();

  await (
    await registry.approveInvestor(
      investor1.address,
      ethers.id(`issue-eval-investor-1-${run}`),
      "fictional-document",
    )
  ).wait();
  await (
    await registry.approveInvestor(
      investor2.address,
      ethers.id(`issue-eval-investor-2-${run}`),
      "fictional-document",
    )
  ).wait();

  await measureTransaction(`issuance-allocate-run-${run}`, () =>
    token.allocate(investor1.address, ALLOCATE_AMOUNT),
  );

  assert.equal(await token.balanceOf(investor1.address), ALLOCATE_AMOUNT);

  await measureTransaction(`issuance-transfer-run-${run}`, () =>
    token.connect(investor1).transfer(investor2.address, TRANSFER_AMOUNT),
  );

  assert.equal(await token.balanceOf(investor1.address), ALLOCATE_AMOUNT - TRANSFER_AMOUNT);
  assert.equal(await token.balanceOf(investor2.address), TRANSFER_AMOUNT);
}

console.log(`\nWrote ${RUNS} allocate + ${RUNS} transfer samples to evaluation/transactions-31337.jsonl`);
