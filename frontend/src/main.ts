import {
  BrowserProvider,
  Contract,
  formatUnits,
  parseUnits,
  isAddress,
  type InterfaceAbi,
} from "ethers";

import { hashDocument, uploadDocument, approvalError } from "./document-upload.js";
import { SEPOLIA_CHAIN_ID, sepoliaRegistry, sepoliaToken } from "./sepolia.js";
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
let connectionId = 0;

app.innerHTML = `
  <div class="shell">
    <header>
      <div>
        <h1>T-Sukuk portfolio</h1>
        <p class="muted">Select Sepolia or Hardhat Local in MetaMask.</p>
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
        <div>Registry owner</div><div class="mono" id="registry-owner">—</div>
        <div>Deployed</div><div class="mono" id="deployed-at">Loading…</div>
      </div>
    </div>

    <div class="grid" id="token-grid">
      <section class="card">
        <h2>Portfolio</h2>
        <div class="kv">
          <div>Name</div><div id="token-name">—</div>
          <div>Symbol</div><div id="token-symbol">—</div>
          <div>Sukuk ID</div><div id="sukuk-id">—</div>
          <div>Balance</div><div id="balance">—</div>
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

    <section class="card" id="issuer-card" hidden>
      <h2>Issuer actions</h2>
      <label for="mint-address">Allocate tokens</label>
      <input id="mint-address" placeholder="0x..." />
      <label for="mint-amount">Amount</label>
      <input id="mint-amount" placeholder="100" />
      <button id="mint">Allocate</button>
    </section>

    <section class="card">
      <h2>Investor eligibility review</h2>
      <p id="registry-access">Connect MetaMask to check registry access.</p>

      <label for="kyc-wallet">Investor wallet address</label>
      <input id="kyc-wallet" placeholder="0x..." />
      <button id="lookup-investor" class="secondary" disabled>Look up investor</button>

      <div id="admin-controls" hidden>
        <p class="muted">
          Use fictional documents only. The selected file will be uploaded to public
          IPFS through Pinata before you confirm approval in MetaMask.
        </p>

        <label for="kyc-file">Supporting document (.txt)</label>
        <input id="kyc-file" type="file" accept=".txt,text/plain" />

        <label><input id="fictional-confirm" type="checkbox" /> I confirm this document contains fictional data only.</label>
        <button id="approve-document">Approve investor</button>
        <button id="revoke-investor" class="secondary">Revoke eligibility</button>
        <p class="muted">Revocation uses the wallet address above and keeps its document record. No file is required.</p>
      </div>
      <p id="approval-status" class="status" role="status" aria-live="polite"></p>

      <div class="kv" style="margin-top: 16px">
        <div>Connected wallet eligible</div><div id="eligible">—</div>
        <div>Eligibility status</div><div id="kyc-eligible">—</div>
        <div>Document hash</div><div class="mono" id="kyc-hash">—</div>
        <div>IPFS CID</div><div class="mono" id="kyc-cid">—</div>
        <div>Approval transaction</div><div class="mono" id="kyc-tx">—</div>
        <div>Approved at</div><div id="kyc-approved-at">—</div>
      </div>
    </section>

    <section class="card" id="demo-wallets">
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

function tokenReady() {
  return Boolean(contracts.token.abi.length && contracts.token.address !== ZERO);
}

function applyDeployment(next: Deployed) {
  contracts = next;
  const sepolia = next.chainId === SEPOLIA_CHAIN_ID;
  $("token-address").textContent = tokenReady() ? next.token.address : "—";
  $("registry-address").textContent = next.registry.address === ZERO ? "—" : next.registry.address;
  $("deployed-at").textContent = next.deployedAt || "—";
  $("token-grid").hidden = !tokenReady();
  $("demo-wallets").hidden = sepolia;
  $<HTMLButtonElement>("watch").hidden = !tokenReady();
  $("demo-issuer").textContent = next.issuer || "Run deploy-demo first";
  $("demo-investor1").textContent = next.investor1 || "—";
  $("demo-investor2").textContent = next.investor2 || "—";
  $("demo-outsider").textContent = next.outsider || "—";
}

async function loadLocalDeployment() {
  try {
    const response = await fetch(`/contracts.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const deployment = (await response.json()) as Deployed;
    if (deployment.chainId === 31337 && isAddress(deployment.registry?.address)) {
      return deployment;
    }
  } catch {
    // Use an empty deployment when the local demo has not been deployed yet.
  }
  return emptyDeployment();
}

type ContractRunner = BrowserProvider | Awaited<ReturnType<BrowserProvider["getSigner"]>>;

function getRegistry(runner: ContractRunner) {
  return new Contract(contracts.registry.address, contracts.registry.abi, runner);
}

function getToken(runner: ContractRunner) {
  return new Contract(contracts.token.address, contracts.token.abi, runner);
}

async function refresh() {
  const connection = connectionId;
  if (!provider || !account) {
    return;
  }

  const registry = getRegistry(provider);
  const [owner, eligible] = await Promise.all([
    registry.owner(),
    registry.isEligible(account),
  ]);
  if (connection !== connectionId) return;

  $("eligible").textContent = eligible ? "Yes" : "No";
  $("registry-owner").textContent = String(owner);
  const isOwner = account.toLowerCase() === String(owner).toLowerCase();
  $("registry-access").textContent = isOwner
    ? "Connected as registry administrator."
    : "Read-only access. Connect the registry owner's wallet to manage eligibility.";
  $("admin-controls").hidden = !isOwner;
  $<HTMLButtonElement>("lookup-investor").disabled = false;

  if (!tokenReady()) return;
  const token = getToken(provider);
  const [tokenOwner, name, symbol, sukukId, rawBalance, totalSupply, cap] = await Promise.all([
    token.owner(),
    token.name(),
    token.symbol(),
    token.sukukId(),
    token.balanceOf(account),
    token.totalSupply(),
    token.issuanceCap(),
  ]);
  if (connection !== connectionId) return;

  $("token-name").textContent = String(name);
  $("token-symbol").textContent = String(symbol);
  $("sukuk-id").textContent = String(sukukId);
  $("balance").textContent = `${formatUnits(rawBalance, 18)} ${symbol}`;
  $("supply").textContent = `${formatUnits(totalSupply, 18)} / ${formatUnits(cap, 18)}`;
  $("issuer-card").hidden = account.toLowerCase() !== String(tokenOwner).toLowerCase();
}

async function connect(requestAccess = false) {
  const connection = ++connectionId;
  provider = undefined;
  account = "";
  applyDeployment(emptyDeployment());
  for (const id of [
    "account", "registry-owner", "eligible", "token-name", "token-symbol", "sukuk-id",
    "balance", "supply", "kyc-eligible", "kyc-hash", "kyc-cid", "kyc-tx", "kyc-approved-at",
  ]) $(id).textContent = "—";
  $("registry-access").textContent = "Connect MetaMask to check registry access.";
  $("network-pill").textContent = "Network not connected";
  $("admin-controls").hidden = true;
  $("issuer-card").hidden = true;
  $<HTMLButtonElement>("lookup-investor").disabled = true;
  approvalStatus("");

  const eth = ethereum();
  if (!eth) {
    setStatus("MetaMask was not found.", "error");
    return;
  }

  setStatus("Checking MetaMask network…");
  try {
    const chainId = Number(await eth.request({ method: "eth_chainId" }));
    if (connection !== connectionId) return;
    if (chainId !== SEPOLIA_CHAIN_ID && chainId !== 31337) {
      setStatus("Switch MetaMask to Sepolia (11155111) or Hardhat Local (31337).", "error");
      return;
    }

    const sepolia = chainId === SEPOLIA_CHAIN_ID;
    const deployment = sepolia
      ? { ...emptyDeployment(), chainId, rpcUrl: "", registry: sepoliaRegistry, token: sepoliaToken }
      : await loadLocalDeployment();
    if (connection !== connectionId) return;
    applyDeployment(deployment);
    $("network-pill").textContent = sepolia ? "Sepolia (11155111)" : "Hardhat Local (31337)";
    if (deployment.registry.address === ZERO) {
      setStatus("Run npm run demo:node and npm run demo:deploy for Hardhat Local, then reconnect.", "error");
      return;
    }

    const accounts = await eth.request({ method: requestAccess ? "eth_requestAccounts" : "eth_accounts" }) as string[];
    if (connection !== connectionId) return;
    if (!accounts[0]) {
      setStatus("Connect MetaMask to read the registry.");
      return;
    }

    const selectedProvider = new BrowserProvider(eth);
    if ((await selectedProvider.getNetwork()).chainId !== BigInt(chainId) || connection !== connectionId) return;
    provider = selectedProvider;
    account = accounts[0];
    $("account").textContent = account;
    await refresh();
    if (connection === connectionId) setStatus("Wallet connected.", "ok");
  } catch {
    if (connection === connectionId) {
      setStatus("Could not connect or read the registry. Check the MetaMask network and reconnect.", "error");
    }
  }
}

async function send() {
  if (!provider || !account || !tokenReady()) {
    setStatus("Connect MetaMask to Sepolia or Hardhat Local first.", "error");
    return;
  }

  const to = $<HTMLInputElement>("to").value.trim();
  const amount = $<HTMLInputElement>("amount").value.trim();
  const wallet = provider;
  const signer = await wallet.getSigner(account);
  if (provider !== wallet) return;
  const token = getToken(signer);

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
  const connection = connectionId;
  const record = await registry.getInvestorRecord(investor);
  if (connection !== connectionId ||
      $<HTMLInputElement>("kyc-wallet").value.trim().toLowerCase() !== investor.toLowerCase()) return;
  $("kyc-eligible").textContent = record.eligible ? "Yes" : "No";
  $("kyc-hash").textContent = record.approvedAt ? String(record.documentHash) : "—";
  $("kyc-cid").textContent = record.documentCid || "—";
  $("kyc-approved-at").textContent = record.approvedAt
    ? new Date(Number(record.approvedAt) * 1000).toLocaleString()
    : "—";
}

async function lookupInvestor() {
  if (!provider || !account) return;
  const investor = $<HTMLInputElement>("kyc-wallet").value.trim();
  if (!isAddress(investor) || investor.toLowerCase() === ZERO) {
    approvalStatus("Enter a valid non-zero investor wallet.", "error");
    return;
  }

  const connection = connectionId;
  approvalStatus("Reading investor record…");
  try {
    await displayInvestorRecord(getRegistry(provider), investor);
    if (connection === connectionId && $<HTMLInputElement>("kyc-wallet").value.trim() === investor) {
      approvalStatus("Investor record loaded.", "ok");
    }
  } catch {
    if (connection === connectionId) approvalStatus("Could not read the investor record.", "error");
  }
}

function approvalStatus(message: string, kind: "" | "ok" | "error" = "") {
  const el = $("approval-status");
  el.textContent = message;
  el.className = `status ${kind}`;
}

async function assertRegistryWallet(wallet: BrowserProvider, chainId: number, signerAddress: string) {
  const [currentChain, accounts] = await Promise.all([
    wallet.send("eth_chainId", []),
    wallet.send("eth_accounts", []),
  ]);
  if (provider !== wallet || Number(currentChain) !== chainId ||
      String(accounts[0]).toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error("The MetaMask network or account changed. Reconnect and try again.");
  }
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

  const wallet = provider;
  const chainId = contracts.chainId;
  const registry = getRegistry(wallet);
  const button = $<HTMLButtonElement>("approve-document");
  button.disabled = true;
  $<HTMLButtonElement>("revoke-investor").disabled = true;
  const inputs = ["kyc-wallet", "kyc-file", "fictional-confirm"].map(id => $<HTMLInputElement>(id));
  for (const input of inputs) input.disabled = true;

  let stage = "preflight";
  let confirmed = false;
  try {
    const signer = await wallet.getSigner(account);
    const writableRegistry = registry.connect(signer) as Contract;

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
    await assertRegistryWallet(wallet, chainId, signerAddress);
    approvalStatus("Confirm the document approval in MetaMask.");
    const tx = await writableRegistry.approveInvestor(
      investor,
      documentHash,
      documentCid,
    );

    approvalStatus("Waiting for approval confirmation...");
    $("kyc-tx").textContent = tx.hash;
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("Approval not confirmed");
    confirmed = true;
    if (provider !== wallet) return;

    await displayInvestorRecord(registry, investor);

    await refresh();
    approvalStatus("Fictional document approval confirmed.", "ok");
  } catch (error) {
    if (provider !== wallet) return;
    const message = confirmed ? "Approval confirmed, but refreshing the record failed. Keep the transaction hash and reconnect to refresh." :
      stage === "hashing" ? "Document hashing failed. Reselect the file and try again; nothing was uploaded." :
      stage === "upload" ? "IPFS upload failed. Check the local API and Pinata configuration, then retry. No approval transaction was sent." :
      stage === "blockchain" ? approvalError(error) :
      "Could not check investor eligibility. Verify your wallet connection and network.";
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

  const wallet = provider;
  const chainId = contracts.chainId;
  const registry = getRegistry(wallet);
  const button = $<HTMLButtonElement>("revoke-investor");
  button.disabled = true;
  $<HTMLButtonElement>("approve-document").disabled = true;

  try {
    const signer = await wallet.getSigner(account);
    const owner = String(await registry.owner());
    const signerAddress = await signer.getAddress();
    if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
      setStatus("Connect the registry owner's wallet to revoke eligibility.", "error");
      return;
    }

    if (!(await registry.isEligible(investor))) {
      await displayInvestorRecord(registry, investor);
      setStatus("This investor is already ineligible.", "error");
      return;
    }

    await assertRegistryWallet(wallet, chainId, signerAddress);
    setStatus("Confirm eligibility revocation in MetaMask.");
    const writableRegistry = registry.connect(signer) as Contract;
    const tx = await writableRegistry.revokeInvestor(investor);
    setStatus("Waiting for revocation confirmation...");
    await tx.wait();
    if (provider !== wallet) return;

    await displayInvestorRecord(registry, investor);
    await refresh();
    setStatus("Eligibility revoked. The document record has been preserved.", "ok");
  } catch (error) {
    if (provider === wallet) setStatus(error instanceof Error ? error.message : "Revocation failed.", "error");
  } finally {
    button.disabled = false;
    $<HTMLButtonElement>("approve-document").disabled = false;
  }
}


async function allocate() {
  if (!provider || !account || !tokenReady()) return;
  const wallet = provider;
  const signer = await wallet.getSigner(account);
  if (provider !== wallet) return;
  const token = getToken(signer);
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
  if (!eth || !tokenReady()) {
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
  void connect(true);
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

$("lookup-investor").addEventListener("click", () => {
  void lookupInvestor();
});

$("kyc-wallet").addEventListener("input", () => {
  for (const id of ["kyc-eligible", "kyc-hash", "kyc-cid", "kyc-tx", "kyc-approved-at"]) $(id).textContent = "—";
  approvalStatus("");
});

$("mint").addEventListener("click", () => {
  void allocate();
});
$("watch").addEventListener("click", () => {
  void watchAsset();
});

const eth = ethereum();
eth?.on("accountsChanged", () => void connect());
eth?.on("chainChanged", () => void connect());

void connect();
