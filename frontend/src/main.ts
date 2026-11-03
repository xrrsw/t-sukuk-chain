import {
  BrowserProvider,
  Contract,
  formatUnits,
  parseUnits,
  isAddress,
} from "ethers";

import deployed from "./contracts.json";
import "./style.css";



type Deployed = {
  chainId: number;
  rpcUrl: string;
  issuer: string;
  investor1: string;
  investor2: string;
  outsider: string;
  registry: { address: string; abi: unknown[] };
  token: { address: string; abi: unknown[] };
};

const contracts = deployed as Deployed;

type EthereumProvider = {
  request: (args: { method: string; params?: unknown }) => Promise<unknown>;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
};

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("Missing #app root");
}

const ZERO = "0x0000000000000000000000000000000000000000";
const HEX_CHAIN_ID = `0x${contracts.chainId.toString(16)}`;

let provider: BrowserProvider | undefined;
let account = "";

app.innerHTML = `
  <div class="shell">
    <header>
      <div>
        <p class="eyebrow">Student B · Issuance and ownership</p>
        <h1>T-Sukuk portfolio</h1>
        <p class="muted">Connect MetaMask, view your sukuk balance, and transfer only to eligible investors.</p>
      </div>
      <div>
        <button id="connect">Connect MetaMask</button>
        <button id="watch" class="secondary">Add token to MetaMask</button>
      </div>
    </header>

    <div class="card">
      <span class="pill" id="network-pill">Network not connected</span>
      <div class="kv" style="margin-top: 16px">
        <div>Connected</div><div class="mono" id="account">—</div>
        <div>Token</div><div class="mono" id="token-address">${contracts.token.address}</div>
        <div>Registry</div><div class="mono" id="registry-address">${contracts.registry.address}</div>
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
      <label for="approve-address">Approve investor</label>
      <input id="approve-address" placeholder="0x..." />
      <button id="approve">Approve wallet</button>
      <label for="mint-address">Allocate tokens</label>
      <input id="mint-address" placeholder="0x..." />
      <label for="mint-amount">Amount</label>
      <input id="mint-amount" placeholder="100" />
      <button id="mint">Allocate</button>
      <hr />
      <h2>Investor eligibility review</h2>
      <p class="muted">
         Approve an investor wallet and record a fingerprint of the supporting
         document. Use fictional documents only. Files are processed locally;
         IPFS storage is not connected yet.
      </p>

      <label for="kyc-wallet">Investor wallet address</label>
      <input id="kyc-wallet" placeholder="0x..." />

      <label for="kyc-file">Supporting document (.txt)</label>
      <input id="kyc-file" type="file" accept=".txt,text/plain" />

      <button id="approve-document">Approve investor</button>
      <button id="revoke-investor" class="secondary">Revoke eligibility</button>
      <p class="muted">Revocation uses the wallet address above and keeps its document record. No file is required.</p>

      <div class="kv" style="margin-top: 16px">
        <div>Eligibility status</div><div id="kyc-eligible">—</div>
        <div>Document hash</div><div class="mono" id="kyc-hash">—</div>
        <div>Placeholder CID</div><div class="mono" id="kyc-cid">—</div>
        <div>Approved at</div><div id="kyc-approved-at">—</div>
      </div>
    </section>

    <section class="card">
      <h2>Demo wallets</h2>
      <div class="kv">
        <div>Issuer</div><div class="mono">${contracts.issuer || "Run deploy-demo first"}</div>
        <div>Investor 1</div><div class="mono">${contracts.investor1 || "—"}</div>
        <div>Investor 2</div><div class="mono">${contracts.investor2 || "—"}</div>
        <div>Outsider</div><div class="mono">${contracts.outsider || "—"}</div>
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

function getContracts(signerOrProvider: BrowserProvider | Awaited<ReturnType<BrowserProvider["getSigner"]>>) {
  return {
    token: new Contract(contracts.token.address, contracts.token.abi, signerOrProvider),
    registry: new Contract(contracts.registry.address, contracts.registry.abi, signerOrProvider),
  };
}

async function ensureChain(eth: EthereumProvider) {
  const current = await eth.request({ method: "eth_chainId" });
  if (String(current).toLowerCase() === HEX_CHAIN_ID.toLowerCase()) {
    return;
  }

  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: HEX_CHAIN_ID }],
    });
  } catch {
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: HEX_CHAIN_ID,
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

async function approveInvestor() {
  if (!provider || !account) {
    setStatus("Connect MetaMask first.", "error");
    return;
  }
  const investor = $<HTMLInputElement>("approve-address").value.trim();
  if (!isAddress(investor) || investor.toLowerCase() === ZERO) {
    setStatus("Enter a valid non-zero investor wallet.", "error");
    return;
  }

  try {
    const signer = await provider.getSigner();
    const { registry } = getContracts(signer);
    if (await registry.isEligible(investor)) {
      setStatus("This investor is already approved.", "error");
      return;
    }
    const hash = new TextEncoder().encode(`kyc:${investor}:${Date.now()}`);
    const digest = await crypto.subtle.digest("SHA-256", hash);
    const documentHash = `0x${Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    const tx = await registry.approveInvestor(investor, documentHash, `cid-${investor.slice(2, 10)}`);
    await tx.wait();
    setStatus("Investor approved.", "ok");
    await refresh();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Approve failed.", "error");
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

async function approveInvestorWithDocument() {
  if (!provider || !account) {
    setStatus("Connect MetaMask first.", "error");
    return;
  }

  const investor = $<HTMLInputElement>("kyc-wallet").value.trim();
  const file = $<HTMLInputElement>("kyc-file").files?.[0];

  if (!isAddress(investor) || investor.toLowerCase() === ZERO) {
    setStatus("Enter a valid non-zero investor wallet.", "error");
    return;
  }

  const button = $<HTMLButtonElement>("approve-document");
  button.disabled = true;
  $<HTMLButtonElement>("revoke-investor").disabled = true;

  try {
    const signer = await provider.getSigner();
    const { registry } = getContracts(signer);

    const owner = String(await registry.owner());
    const signerAddress = await signer.getAddress();

    if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
      setStatus("Connect the registry owner's wallet to approve.", "error");
      return;
    }

    if (await registry.isEligible(investor)) {
      setStatus("This investor is already approved.", "error");
      return;
    }

    if (!file || !file.name.toLowerCase().endsWith(".txt")) {
      setStatus("Select a fictional .txt document.", "error");
      return;
    }

    if (file.size === 0 || file.size > 100_000) {
      setStatus("Choose a non-empty document up to 100 KB.", "error");
      return;
    }

    // Read the exact file bytes and fingerprint them locally.
    const bytes = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);

    const documentHash =
      "0x" +
      Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");

    // Demonstration placeholder; this is not a real IPFS CID.
    const documentCid = "fictional-cid-demo-a";

    setStatus("Confirm the document approval in MetaMask.");
    const tx = await registry.approveInvestor(
      investor,
      documentHash,
      documentCid,
    );

    setStatus("Waiting for approval confirmation...");
    await tx.wait();

    await displayInvestorRecord(registry, investor);

    await refresh();
    setStatus("Fictional document approval confirmed.", "ok");
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : "Document approval failed.",
      "error",
    );
  } finally {
    button.disabled = false;
    $<HTMLButtonElement>("revoke-investor").disabled = false;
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
$("approve").addEventListener("click", () => {
  void approveInvestor();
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

if (!contractsReady()) {
  setStatus("No deployment found. From the repo root run npm run demo:node, then npm run demo:deploy.", "error");
}
