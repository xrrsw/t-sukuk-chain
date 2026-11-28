import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "localhost" });

function findRepoRoot() {
  const candidates = [
    process.cwd(),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "hardhat.config.ts"))) {
      return candidate;
    }
  }

  return process.cwd();
}

/**
 * Contract addresses from CREATE are keccak(deployer, nonce).
 * After a fresh Hardhat node the issuer nonce is 0, so the first two
 * contracts always land on the same addresses. Bumping the nonce with
 * empty self-transfers makes each demo:deploy mint new contract addresses.
 */
async function bumpDeployerNonce(
  signer: Awaited<ReturnType<typeof ethers.getSigners>>[number],
) {
  const bumps = randomInt(1, 16);
  for (let i = 0; i < bumps; i++) {
    await (await signer.sendTransaction({ to: signer.address, value: 0n })).wait();
  }
  return bumps;
}

const ONE_TOKEN = 10n ** 18n;
const ISSUANCE_CAP = 1_000_000n * ONE_TOKEN;
const DOC_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

// Test ETH value per whole TSUK token
const FACE_VALUE = ethers.parseEther("0.001");

const [issuer, investor1, investor2, outsider] = await ethers.getSigners();
const maturityAt = BigInt(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60);

const nonceBumps = await bumpDeployerNonce(issuer);
console.log(`Bumped issuer nonce ${nonceBumps} time(s) so contract addresses are unique`);

const registry = await ethers.deployContract("InvestorRegistry", [issuer.address]);
await registry.waitForDeployment();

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
await token.waitForDeployment();

const lifecycle = await ethers.deployContract("SukukLifecycle", [await token.getAddress(),]);
await lifecycle.waitForDeployment();

await(await token.setLifecycleContract(await lifecycle.getAddress())).wait();

await (await registry.approveInvestor(investor1.address, ethers.id("investor-1"), DOC_CID)).wait();
await (await registry.approveInvestor(investor2.address, ethers.id("investor-2"), DOC_CID)).wait();
await (await token.allocate(investor1.address, 1_000n * ONE_TOKEN)).wait();

const networkInfo = await ethers.provider.getNetwork();
const payload = {
  chainId: Number(networkInfo.chainId),
  rpcUrl: "http://127.0.0.1:8545",
  deployedAt: new Date().toISOString(),
  issuer: issuer.address,
  investor1: investor1.address,
  investor2: investor2.address,
  outsider: outsider.address,
  registry: {
    address: await registry.getAddress(),
    abi: JSON.parse(registry.interface.formatJson()),
  },
  token: {
    address: await token.getAddress(),
    abi: JSON.parse(token.interface.formatJson()),
  },
  lifecycle: {
    address: await lifecycle.getAddress(),
    abi: JSON.parse(lifecycle.interface.formatJson()),
  },
};

const root = findRepoRoot();
const outputs = [
  path.join(root, "frontend", "public", "contracts.json"),
  // Keep writing src/ until older UI builds stop importing it.
  path.join(root, "frontend", "src", "contracts.json"),
];

for (const outputPath of outputs) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`);
}

console.log("Deployed InvestorRegistry:", payload.registry.address);
console.log("Deployed SukukToken:", payload.token.address);
console.log("Issuer (owner):", payload.issuer);
console.log("Investor 1 (eligible, 1000 TSUK):", payload.investor1);
console.log("Investor 2 (eligible, 0 TSUK):", payload.investor2);
console.log("Outsider (not eligible):", payload.outsider);
console.log("Deployed at:", payload.deployedAt);
console.log("Wrote frontend/public/contracts.json");
console.log("Deployed SukukLifecycle:", payload.lifecycle.address);