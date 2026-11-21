import {
  BrowserProvider,
  Contract,
  formatUnits,
  parseUnits,
  isAddress,
  type InterfaceAbi,
} from "ethers";

import { hashDocument, uploadDocument, approvalError } from "./document-upload.js";
import "./style.css";

type Deployed = {
  chainId: number;
  rpcUrl: string;
  deployedAt?: string;
  issuer: string;
  investor1: string;
  investor2: string;
  outsider: string;
  registry: { address: string; abi: InterfaceAbi };
  token: { address: string; abi: InterfaceAbi };
};

type EthereumProvider = {
  request: (args: { method: string; params?: unknown }) => Promise<unknown>;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
};

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("Missing #app root");
}

const ZERO = "0x0000000000000000000000000000000000000000";

const emptyDeployment = (): Deployed => ({
  chainId: 31337,
  rpcUrl: "http://127.0.0.1:8545",
  deployedAt: "",
  issuer: "",
  investor1: "",
  investor2: "",
  outsider: "",
  registry: { address: ZERO, abi: [] },
  token: { address: ZERO, abi: [] },
});

let contracts: Deployed = emptyDeployment();
let provider: BrowserProvider | undefined;
let account = "";

function chainIdHex() {
  return `0x${contracts.chainId.toString(16)}`;
}

app.innerHTML = `
  <div class="shell">
    <header>
      <div>
        <h1>T-Sukuk portfolio</h1>
        <p class="muted">Connect MetaMask, view your sukuk balance, and transfer only to eligible investors.</p>
      </div>
      <div>
        <button id="connect" type="button">Connect MetaMask</button>
        <button id="watch" type="button" class="secondary">Add token to MetaMask</button>
      </div>
    </header>

    <div class="card">
      <span class="pill" id="network-pill">Network not connected</span>
      <div class="kv" style="margin-top: 16px">
        <div>Connected</div><div class="mono" id="account">—</div>
        <div>Token</div><div class="mono" id="token-address">—</div>
        <div>Registry</div><div class="mono" id="registry-address">—</div>
        <div>Deployed</div><div class="mono" id="deployed-at">Loading…</div>
      </div>
    </div>

    <div class="grid">
      <section class="card">
        <h2>Portfolio</h2>
        <div class="kv">
          <div>Name</div><div id="token-name">—</div>
          <div>Symbol</div><div id="token-symbol">—</div>
          <div>Sukuk ID</div><div id="sukuk-id">—</div>
          <div>Balance</div><div id="balance">—</div>
          <div>Eligible</div><div id="eligible">—</div>
          <div>Cap used</div><div id="supply">—</div>
        </div>
      </section>

      <section class="card">
        <h2>Transfer</h2>
        <label for="to">Recipient</label>
        <input id="to" placeholder="0x..." />
        <label for="amount">Amount</label>
        <input id="amount" placeholder="10" />
        <button id="send">Send TSUK</button>
        <p class="muted">Demo: Investor 1 → Investor 2 succeeds. Investor 1 → outsider reverts.</p>
      </section>
    </div>

    <section class="card" id="admin-card" hidden>
      <h2>Issuer actions</h2>
      <label for="mint-address">Allocate tokens</label>
      <input id="mint-address" placeholder="0x..." />
      <label for="mint-amount">Amount</label>
      <input id="mint-amount" placeholder="100" />
      <button id="mint">Allocate</button>
      <hr />
      <h2>Investor eligibility review</h2>
      <p class="muted">
         Approve an investor wallet and record a fingerprint of the supporting
         document. Use fictional documents only. The selected file will be uploaded
         to public IPFS through Pinata before you confirm approval in MetaMask.
      </p>

      <label for="kyc-wallet">Investor wallet address</label>
      <input id="kyc-wallet" placeholder="0x..." />

      <label for="kyc-file">Supporting document (.txt)</label>
      <input id="kyc-file" type="file" accept=".txt,text/plain" />

      <label><input id="fictional-confirm" type="checkbox" /> I confirm this document contains fictional data only.</label>
      <p id="approval-status" class="status" role="status" aria-live="polite"></p>
      <button id="approve-document">Approve investor</button>
      <button id="revoke-investor" class="secondary">Revoke eligibility</button>
      <p class="muted">Revocation uses the wallet address above and keeps its document record. No file is required.</p>

      <div class="kv" style="margin-top: 16px">
        <div>Eligibility status</div><div id="kyc-eligible">—</div>
        <div>Document hash</div><div class="mono" id="kyc-hash">—</div>
        <div>IPFS CID</div><div class="mono" id="kyc-cid">—</div>
        <div>Approval transaction</div><div class="mono" id="kyc-tx">—</div>
        <div>Approved at</div><div id="kyc-approved-at">—</div>
      </div>
    </section>

    <section class="card">
      <h2>Demo wallets</h2>
      <div class="kv">
        <div>Issuer</div><div class="mono" id="demo-issuer">—</div>
        <div>Investor 1</div><div class="mono" id="demo-investor1">—</div>
        <div>Investor 2</div><div class="mono" id="demo-investor2">—</div>
        <div>Outsider</div><div class="mono" id="demo-outsider">—</div>
      </div>
    </section>

    <p class="status" id="status"></p>
  </div>
`;

const $ = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing #${id}`);
  }
  return el as T;
};

const statusEl = $<HTMLParagraphElement>("status");

function setStatus(message: string, kind: "" | "ok" | "error" = "") {
  statusEl.className = `status ${kind}`;
  statusEl.textContent = message;
}

function ethereum(): EthereumProvider | undefined {
  return (window as Window & { ethereum?: EthereumProvider }).ethereum;
}

function contractsReady() {
  return Boolean(contracts.token.abi.length && contracts.token.address !== ZERO);
}

function applyDeployment(next: Deployed) {
  contracts = next;
  $("token-address").textContent = next.token.address || "—";
  $("registry-address").textContent = next.registry.address || "—";
  $("deployed-at").textContent = next.deployedAt || "unknown";
  $("demo-issuer").textContent = next.issuer || "Run deploy-demo first";
  $("demo-investor1").textContent = next.investor1 || "—";
  $("demo-investor2").textContent = next.investor2 || "—";
  $("demo-outsider").textContent = next.outsider || "—";
}

async function loadDeployment() {
  try {
    const response = await fetch(`/contracts.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    applyDeployment((await response.json()) as Deployed);
    if (!contractsReady()) {
      setStatus("No deployment found. From the repo root run npm run demo:node, then npm run demo:deploy.", "error");
      return;
    }
    setStatus(`Loaded deployment from ${contracts.deployedAt || "contracts.json"}.`, "ok");
  } catch {
    applyDeployment(emptyDeployment());
    setStatus("Could not load /contracts.json. Run npm run demo:deploy, then refresh.", "error");
  }
}

function getContracts(signerOrProvider: BrowserProvider | Awaited<ReturnType<BrowserProvider["getSigner"]>>) {
  return {
    token: new Contract(contracts.token.address, contracts.token.abi, signerOrProvider),
    registry: new Contract(contracts.registry.address, contracts.registry.abi, signerOrProvider),
  };
}

async function ensureChain(eth: EthereumProvider) {
  const expected = chainIdHex();
  const current = await eth.request({ method: "eth_chainId" });
  if (String(current).toLowerCase() === expected.toLowerCase()) {
    return;
  }

  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: expected }],
    });
  } catch {
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: expected,
          chainName: "Hardhat Local",
          nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          rpcUrls: [contracts.rpcUrl],
        },
      ],
    });
  }
}

async function refresh() {
  if (!provider || !account || !contractsReady()) {
    return;
  }

  const { token, registry } = getContracts(provider);
  const [name, symbol, sukukId, rawBalance, eligible, totalSupply, cap] = await Promise.all([
    token.name(),
    token.symbol(),
    token.sukukId(),
    token.balanceOf(account),
    registry.isEligible(account),
    token.totalSupply(),
    token.issuanceCap(),
  ]);

  $("token-name").textContent = String(name);
  $("token-symbol").textContent = String(symbol);
  $("sukuk-id").textContent = String(sukukId);
  $("balance").textContent = `${formatUnits(rawBalance, 18)} ${symbol}`;
  $("eligible").textContent = eligible ? "Yes" : "No";
  $("supply").textContent = `${formatUnits(totalSupply, 18)} / ${formatUnits(cap, 18)}`;
  $("account").textContent = account;
  $("network-pill").textContent = `Chain ${contracts.chainId}`;

  const adminCard = $("admin-card");
  adminCard.hidden = account.toLowerCase() !== contracts.issuer.toLowerCase();
}

async function connect() {
  const eth = ethereum();
  if (!eth) {
    setStatus("MetaMask was not found.", "error");
    return;
  }
  if (!contractsReady()) {
    setStatus("Contracts are not deployed yet. Run npm run demo:deploy first.", "error");
    return;
  }

  await ensureChain(eth);
  provider = new BrowserProvider(eth);
  const accounts = (await provider.send("eth_requestAccounts", [])) as string[];
  account = accounts[0] ?? "";
  setStatus("Wallet connected.", "ok");
  await refresh();
}

async function send() {
  if (!provider || !account) {
    setStatus("Connect MetaMask first.", "error");
    return;
  }

  const to = $<HTMLInputElement>("to").value.trim();
  const amount = $<HTMLInputElement>("amount").value.trim();
  const signer = await provider.getSigner();
  const { token } = getContracts(signer);

  try {
    const tx = await token.transfer(to, parseUnits(amount, 18));
    setStatus(`Sending ${amount} TSUK...`);
    await tx.wait();
    setStatus("Transfer confirmed.", "ok");
    await refresh();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Transfer failed.", "error");
  }
}

async function displayInvestorRecord(registry: Contract, investor: string) {
  const record = await registry.getInvestorRecord(investor);
  $("kyc-eligible").textContent = record.eligible ? "Yes" : "No";
  $("kyc-hash").textContent = String(record.documentHash);
  $("kyc-cid").textContent = String(record.documentCid);
  $("kyc-approved-at").textContent =
    new Date(Number(record.approvedAt) * 1000).toLocaleString();
}

function approvalStatus(message: string, kind: "" | "ok" | "error" = "") {
  const el = $("approval-status");
  el.textContent = message;
  el.className = `status ${kind}`;
}

async function approveInvestorWithDocument() {
  if (!provider || !account) {
    approvalStatus("Connect MetaMask first.", "error");
    return;
  }

  const investor = $<HTMLInputElement>("kyc-wallet").value.trim();
  const file = $<HTMLInputElement>("kyc-file").files?.[0];

  if (!isAddress(investor) || investor.toLowerCase() === ZERO) {
    approvalStatus("Enter a valid non-zero investor wallet.", "error");
    return;
  }

  const button = $<HTMLButtonElement>("approve-document");
  button.disabled = true;
  $<HTMLButtonElement>("revoke-investor").disabled = true;
  const inputs = ["kyc-wallet", "kyc-file", "fictional-confirm"].map(id => $<HTMLInputElement>(id));
  for (const input of inputs) input.disabled = true;

  let stage = "preflight";
  let confirmed = false;
  try {
    const signer = await provider.getSigner();
    const { registry } = getContracts(signer);

    const owner = String(await registry.owner());
    const signerAddress = await signer.getAddress();

    if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
      approvalStatus("Connect the registry owner's wallet to approve.", "error");
      return;
    }

    if (await registry.isEligible(investor)) {
      approvalStatus("This investor is already approved.", "error");
      return;
    }

    if (!file || !file.name.toLowerCase().endsWith(".txt")) {
      approvalStatus("Select a fictional .txt document.", "error");
      return;
    }

    if (file.size === 0 || file.size > 100_000) {
      approvalStatus("Choose a non-empty document up to 100 KB.", "error");
      return;
    }

    if (!$<HTMLInputElement>("fictional-confirm").checked) {
      approvalStatus("Confirm that the document contains fictional data only.", "error");
      return;
    }
    for (const id of ["kyc-hash", "kyc-cid", "kyc-tx", "kyc-eligible", "kyc-approved-at"]) $(id).textContent = "—";
    stage = "hashing";
    approvalStatus("Calculating document SHA-256 hash...");
    const documentHash = await hashDocument(file);
    $("kyc-hash").textContent = documentHash;
    stage = "upload";
    approvalStatus("Uploading the fictional document to IPFS...");
    const documentCid = await uploadDocument(file);
    $("kyc-cid").textContent = documentCid;
    stage = "blockchain";
    // A wallet/network change during upload must not submit through a stale signer.
    if ((await provider.send("eth_chainId", [])) !== chainIdHex() ||
        String((await provider.send("eth_accounts", []))[0]).toLowerCase() !== signerAddress.toLowerCase()) {
      throw new Error("Wallet changed during upload");
    }
    approvalStatus("Confirm the document approval in MetaMask.");
    const tx = await registry.approveInvestor(
      investor,
      documentHash,
      documentCid,
    );

    approvalStatus("Waiting for approval confirmation...");
    $("kyc-tx").textContent = tx.hash;
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("Approval not confirmed");
    confirmed = true;

    await displayInvestorRecord(registry, investor);

    await refresh();
    approvalStatus("Fictional document approval confirmed.", "ok");
  } catch (error) {
    const message = confirmed ? "Approval confirmed, but refreshing the record failed. Keep the transaction hash and reconnect to refresh." :
      stage === "hashing" ? "Document hashing failed. Reselect the file and try again; nothing was uploaded." :
      stage === "upload" ? "IPFS upload failed. Check the local API and Pinata configuration, then retry. No approval transaction was sent." :
      stage === "blockchain" ? approvalError(error) :
      "Could not check investor eligibility. Verify your wallet connection and local blockchain.";
    approvalStatus(message, "error");
  } finally {
    button.disabled = false;
    $<HTMLButtonElement>("revoke-investor").disabled = false;
    for (const input of inputs) input.disabled = false;
  }
}

async function revokeInvestorEligibility() {
  if (!provider || !account) {
    setStatus("Connect MetaMask first.", "error");
    return;
  }

  const investor = $<HTMLInputElement>("kyc-wallet").value.trim();
  if (!isAddress(investor) || investor.toLowerCase() === ZERO) {
    setStatus("Enter a valid non-zero investor wallet.", "error");
    return;
  }

  const button = $<HTMLButtonElement>("revoke-investor");
  button.disabled = true;
  $<HTMLButtonElement>("approve-document").disabled = true;

  try {
    const signer = await provider.getSigner();
    const { registry } = getContracts(signer);
    const owner = String(await registry.owner());
    if (owner.toLowerCase() !== (await signer.getAddress()).toLowerCase()) {
      setStatus("Connect the registry owner's wallet to revoke eligibility.", "error");
      return;
    }

    if (!(await registry.isEligible(investor))) {
      await displayInvestorRecord(registry, investor);
      setStatus("This investor is already ineligible.", "error");
      return;
    }

    setStatus("Confirm eligibility revocation in MetaMask.");
    const tx = await registry.revokeInvestor(investor);
    setStatus("Waiting for revocation confirmation...");
    await tx.wait();

    await displayInvestorRecord(registry, investor);
    await refresh();
    setStatus("Eligibility revoked. The document record has been preserved.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Revocation failed.", "error");
  } finally {
    button.disabled = false;
    $<HTMLButtonElement>("approve-document").disabled = false;
  }
}


async function allocate() {
  if (!provider) return;
  const signer = await provider.getSigner();
  const { token } = getContracts(signer);
  const investor = $<HTMLInputElement>("mint-address").value.trim();
  const amount = $<HTMLInputElement>("mint-amount").value.trim();

  try {
    const tx = await token.allocate(investor, parseUnits(amount, 18));
    await tx.wait();
    setStatus("Allocation confirmed.", "ok");
    await refresh();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Allocation failed.", "error");
  }
}

async function watchAsset() {
  const eth = ethereum();
  if (!eth || !contractsReady()) {
    setStatus("Deploy contracts and connect MetaMask first.", "error");
    return;
  }

  await eth.request({
    method: "wallet_watchAsset",
    params: {
      type: "ERC20",
      options: {
        address: contracts.token.address,
        symbol: "TSUK",
        decimals: 18,
      },
    },
  });
}

$("connect").addEventListener("click", () => {
  void connect();
});
$("send").addEventListener("click", () => {
  void send();
});

$("approve-document").addEventListener("click", () => {
  void approveInvestorWithDocument();
});

$("revoke-investor").addEventListener("click", () => {
  void revokeInvestorEligibility();
});

$("mint").addEventListener("click", () => {
  void allocate();
});
$("watch").addEventListener("click", () => {
  void watchAsset();
});

const eth = ethereum();
eth?.on("accountsChanged", (accounts) => {
  const next = Array.isArray(accounts) ? String(accounts[0] ?? "") : "";
  account = next;
  void refresh();
});

void loadDeployment();
