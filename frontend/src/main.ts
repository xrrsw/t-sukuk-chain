import {
  BrowserProvider,
  Contract,
  formatUnits,
  parseUnits,
  isAddress,
  id,
  type InterfaceAbi,
} from "ethers";

import { hashDocument, uploadDocument, approvalError } from "./document-upload.js";
import { SEPOLIA_CHAIN_ID, sepoliaRegistry, sepoliaToken, sepoliaLifecycle,} from "./sepolia.js";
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
  lifecycle?: { address: string; abi: InterfaceAbi };
};

type EthereumProvider = {
  request: (args: { method: string; params?: unknown }) => Promise<unknown>;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isBraveWallet?: boolean;
  providers?: EthereumProvider[];
};

type Eip6963ProviderDetail = {
  info: { name: string; rdns: string };
  provider: EthereumProvider;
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
let injectedWallet: EthereumProvider | undefined;
let account = "";
let connectionId = 0;
let isTokenIssuer = false;
let isApprovedInvestor = false;
let isRegistryAdmin = false;

const roleDescriptions = {
  Issuer: "Allocate TSUK to approved investors.",
  "Registry Administrator": "Look up investor records, upload documents, and approve or revoke eligibility.",
  "Lifecycle Owner": "Create profit distributions and fund the principal reserve.",
  "Approved Investor": "View your portfolio, transfer tokens, claim profits, and redeem at maturity.",
  "Unapproved Investor": "Transfers and claims stay locked until the registry owner approves this wallet.",
};

type WalletRole = keyof typeof roleDescriptions;

function setRoleUi(roles: WalletRole[] = []) {
  const labels = roles.length ? roles : ["Role unknown"];
  const pills = labels.map((role) => {
    const pill = document.createElement("span");
    pill.className = "pill";
    pill.dataset.role = role;
    pill.textContent = role;
    return pill;
  });
  $("session-pills").replaceChildren($("network-pill"), ...pills);
  $("role-summary").textContent = roles.map((role) => roleDescriptions[role]).join(" ") ||
    "Connect a wallet to load your role-specific actions.";
}

function applyRolePanels() {
  const tokenOk = tokenReady();
  $("issuer-panel").hidden = !(tokenOk && isTokenIssuer);
  $("investor-panel").hidden = !(tokenOk && (isApprovedInvestor || isTokenIssuer));
  $("transfer-card").hidden = !isApprovedInvestor;
  $("token-grid").hidden = !tokenOk;
  $("registry-title").textContent = isRegistryAdmin ? "Investor management" : "Investor eligibility review";
  $("admin-controls").hidden = !isRegistryAdmin;
}

app.innerHTML = `
  <div class="shell">
    <header>
      <div>
        <h1>T-Sukuk portfolio</h1>
        <p class="muted">Connect with MetaMask on Sepolia or Hardhat Local.</p>
      </div>
      <div>
        <button id="connect" type="button">Connect MetaMask</button>
        <button id="watch" type="button" class="secondary">Add token to MetaMask</button>
      </div>
    </header>

    <p class="status" id="status"></p>

    <div class="card" id="session-card">
      <div class="session-pills" id="session-pills">
        <span class="pill" id="network-pill">Network not connected</span>
        <span class="pill">Role unknown</span>
      </div>
      <div class="kv" style="margin-top: 16px">
        <div>Connected</div><div class="mono" id="account">—</div>
        <div>Eligibility</div><div id="eligible">—</div>
      </div>
      <p id="role-summary" class="muted">Connect a wallet to load your role-specific actions.</p>

      <details id="blockchain-details" class="blockchain-details">
        <summary>Blockchain details</summary>
        <div class="kv" style="margin-top: 12px">
          <div>Token</div><div class="mono" id="token-address">—</div>
          <div>Registry</div><div class="mono" id="registry-address">—</div>
          <div>Registry owner</div><div class="mono" id="registry-owner">—</div>
          <div>Lifecycle</div><div class="mono" id="lifecycle-address">—</div>
          <div>Deployed</div><div class="mono" id="deployed-at">—</div>
        </div>
      </details>
    </div>

    <div id="issuer-panel" hidden>
      <section class="card" id="issuer-card">
        <h2>Issuer actions</h2>
        <p class="muted">Allocate TSUK to approved investors.</p>
        <label for="mint-address">Allocate tokens</label>
        <input id="mint-address" placeholder="0x..." />
        <label for="mint-amount">Amount</label>
        <input id="mint-amount" placeholder="100" />
        <button id="mint">Allocate</button>
      </section>
    </div>

    <div id="investor-panel" hidden>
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

        <section class="card" id="transfer-card">
          <h2>Transfer</h2>
          <label for="to">Recipient</label>
          <input id="to" placeholder="0x..." />
          <label for="amount">Amount</label>
          <input id="amount" placeholder="10" />
          <button id="send">Send TSUK</button>
          <p class="muted">Transfers succeed only when both wallets are registry-approved.</p>
        </section>
      </div>
    </div>

    <section class="card" id="registry-card">
      <h2 id="registry-title">Investor eligibility review</h2>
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

      <div id="investor-record" class="kv" style="margin-top: 16px" hidden>
        <div>Eligibility status</div><div id="kyc-eligible">—</div>
        <div>Document hash</div><div class="mono" id="kyc-hash">—</div>
        <div>IPFS CID</div><div class="mono" id="kyc-cid">—</div>
        <div>Approval transaction</div><div class="mono" id="kyc-tx">—</div>
        <div>Approved at</div><div id="kyc-approved-at">—</div>
      </div>
    </section>

    <section class="card" id="lifecycle-card" hidden>
      <h2>Profit and redemption</h2>
      <p class="muted">Prototype payments use test ETH.</p>

      <div class="kv">
        <div>Maturity</div>
        <div id="maturity-date">—</div>

        <div>Principal reserve</div>
        <div id="principal-reserve">—</div>
      </div>

      <div id="investor-lifecycle" hidden>
        <h3>Profit claims</h3>
        <button id="refresh-profits" type="button" class="secondary">
          Refresh distributions
        </button>
        <div id="profit-list">Connect your wallet to load distributions.</div>

        <h3>Redeem tokens</h3>
        <label for="redeem-amount">TSUK amount</label>
        <input id="redeem-amount" placeholder="10" />

        <button id="preview-redemption" type="button" class="secondary">
          Preview principal
        </button>
        <p id="redemption-preview" class="muted"></p>

        <button id="redeem-tokens" type="button" disabled>
          Approve and redeem
        </button>
        <p id="redemption-availability" class="muted"></p>
      </div>

      <div id="lifecycle-admin" hidden>
        <h3>Create a profit distribution</h3>

        <button id="load-mock-profits" type="button" class="secondary">
          Load mock distribution data
        </button>

        <label for="profit-period">Period ID</label>
        <input id="profit-period" placeholder="DEMO-PERIOD-001" />

        <label for="profit-amount">Total profit in test ETH</label>
        <input id="profit-amount" placeholder="0.01" />

        <button id="create-profit" type="button">
          Fund and create distribution
        </button>

        <h3>Fund principal</h3>
        <label for="principal-amount">Amount in test ETH</label>
        <input id="principal-amount" placeholder="1" />

        <button id="fund-principal" type="button">
          Fund principal reserve
        </button>
      </div>

      <p id="lifecycle-status" class="status"
          role="status" aria-live="polite"></p>
    </section>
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

function discoverMetaMaskProvider(): Promise<EthereumProvider | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (provider?: EthereumProvider) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("eip6963:announceProvider", onAnnounce as EventListener);
      resolve(provider);
    };

    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<Eip6963ProviderDetail>).detail;
      const rdns = detail?.info?.rdns?.toLowerCase() ?? "";
      const name = detail?.info?.name?.toLowerCase() ?? "";
      if (rdns.includes("io.metamask") || (name.includes("metamask") && !name.includes("brave"))) {
        finish(detail.provider);
      }
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce as EventListener);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    window.setTimeout(() => finish(undefined), 250);
  });
}

function injectedWalletFallback(): EthereumProvider | undefined {
  const injected = (window as Window & { ethereum?: EthereumProvider }).ethereum;
  if (!injected) return undefined;
  // Brave sets isMetaMask=true, which stole the previous provider pick.
  const candidates = injected.providers?.length ? injected.providers : [injected];
  return (
    candidates.find((provider) => provider.isMetaMask && !provider.isBraveWallet) ??
    candidates.find((provider) => !provider.isBraveWallet) ??
    candidates[0]
  );
}

async function ethereum(): Promise<EthereumProvider | undefined> {
  return (await discoverMetaMaskProvider()) ?? injectedWalletFallback();
}

const SEPOLIA_CHAIN_ID_HEX = `0x${SEPOLIA_CHAIN_ID.toString(16)}`;

async function readChainId(eth: EthereumProvider) {
  return Number(await eth.request({ method: "eth_chainId" }));
}

async function hardhatNodeReachable() {
  try {
    const response = await fetch("http://127.0.0.1:8545", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      signal: AbortSignal.timeout(800),
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as { result?: string };
    return payload.result === "0x7a69";
  } catch {
    return false;
  }
}

async function switchToSepolia(eth: EthereumProvider) {
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? Number(error.code) : 0;
    if (code !== 4902) throw error;
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: SEPOLIA_CHAIN_ID_HEX,
        chainName: "Sepolia",
        nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
        rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
        blockExplorerUrls: ["https://sepolia.etherscan.io"],
      }],
    });
  }
}

function tokenReady() {
  return Boolean(contracts.token.abi.length && contracts.token.address !== ZERO);
}

function applyDeployment(next: Deployed) {
  contracts = next;
  $("token-address").textContent = tokenReady() ? next.token.address : "—";
  $("registry-address").textContent = next.registry.address === ZERO ? "—" : next.registry.address;
  $("lifecycle-address").textContent =
    next.lifecycle && next.lifecycle.address !== ZERO ? next.lifecycle.address : "—";
  $("deployed-at").textContent = next.deployedAt || "—";
  $<HTMLButtonElement>("watch").hidden = !tokenReady();
  applyRolePanels();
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

function lifecycleReady() {
  return Boolean(contracts.lifecycle &&
    isAddress(contracts.lifecycle.address) &&
    contracts.lifecycle.address !== ZERO &&
    contracts.lifecycle.abi.length
  );
}

function getLifecycle(runner: ContractRunner) {
  if (!lifecycleReady() || !contracts.lifecycle) {
    throw new Error("Lifecycle contract is not configured for this network.");
  }

  return new Contract(contracts.lifecycle.address, contracts.lifecycle.abi, runner);
} 

function lifecycleStatus(message: string, kind: "" | "ok" | "error" = "",) {
  const el = $("lifecycle-status");
  el.textContent = message;
  el.className = `status ${kind}`;
}

async function renderProfitClaims() {
  if (!provider || !account || !lifecycleReady()) return;
  
  const connection = connectionId;
  const wallet = provider;
  const investor = account;
  const lifecycle = getLifecycle(wallet);
  const [count, eligible] = await Promise.all([lifecycle.distributionCount(), getRegistry(wallet).isEligible(investor), ]);
  const rows = document.createDocumentFragment();

  for (let distributionId = 0n; distributionId < count; distributionId++) {
    const [distribution, claimable, claimed] = await Promise.all([
      lifecycle.distributions(distributionId),
      lifecycle.claimableProfit(distributionId, investor),
      lifecycle.hasClaimed(distributionId, investor),
    ]);

    if (connection !== connectionId) return;

    const row = document.createElement("div");
    const description = document.createElement("p");

    description.textContent = `Distribution #${distributionId}: ` +
      `${formatUnits(distribution.totalProfit, 18)} test ETH total. ` + 
      `Your unpaid share: ${formatUnits(claimable, 18)} test ETH.`;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = claimed ? "Already claimed"
      : !eligible ? "Investor not eligible" 
        : claimable === 0n ? "No profit to claim"
          : "Claim profit";

    button.disabled = claimed || !eligible || claimable === 0n;

    button.addEventListener("click", () => { if (connection !== connectionId) return; void claimDistributionProfit(distributionId, button); });

    row.append(description, button);
    rows.append(row);
  }

  if (connection !== connectionId) return;

  const list = $("profit-list");
  list.replaceChildren(rows);

  if (count === 0n) {
    list.textContent = "No on-chain profit distributions yet.";
  }
}

async function claimDistributionProfit(distributionId: bigint, button: HTMLButtonElement,) {
  if (!provider || !account || !lifecycleReady()) return;

  const connection = connectionId;
  const wallet = provider;
  const investor = account;
  const chainId = contracts.chainId;
  button.disabled = true;

  let confirmed = false;

  try {
    const signer = await wallet.getSigner(investor);
    
    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    const lifecycle = getLifecycle(signer);
    lifecycleStatus("Confirm your profit claim in MetaMask.");
    const tx = await lifecycle.claimProfit(distributionId);

    if (connection === connectionId) {
      lifecycleStatus(`Waiting for claim confirmation: ${tx.hash}`);
    }

    await tx.wait();
    confirmed = true;
    if (connection !== connectionId) return;
    await refresh();
    lifecycleStatus("Profit claimed successfully.", "ok");
  } catch (error) {
    if (connection === connectionId) {
      lifecycleStatus(confirmed ? "Claim confirmed, but refreshing failed. Reconnect to view it."
        : error instanceof Error ? error.message
          : "Profit claim failed.", "error", );
      
      if (!confirmed) button.disabled = false;
    }
  }
}

async function refreshLifecycleDetails(lifecycle: Contract | undefined, wallet: BrowserProvider, isLifecycleOwner: boolean) {
  const connection = connectionId;
  $("lifecycle-card").hidden = true;
  $("lifecycle-admin").hidden = true;
  $("investor-lifecycle").hidden = true;

  $<HTMLButtonElement>("redeem-tokens").disabled = true;
  $("redeem-tokens").dataset.matured = "false";
  $("redemption-availability").textContent = "";
  $<HTMLButtonElement>("preview-redemption").disabled = true;
  $<HTMLInputElement>("redeem-amount").disabled = true;

  if (!lifecycle) return;

  $("lifecycle-card").hidden = !(isApprovedInvestor || isLifecycleOwner);
  $("lifecycle-admin").hidden = !isLifecycleOwner;

  try {
    const token = getToken(wallet);

    const [maturity, reserve, block] = await Promise.all([
      token.maturityAt(),
      lifecycle.principalReserve(),
      wallet.send("eth_getBlockByNumber", ["latest", false]),
    ]);

    if (connection !== connectionId) return;

    const matured = block != null && BigInt(block.timestamp) >= BigInt(maturity);
    const showInvestorLifecycle = isApprovedInvestor;

    const redeemButton = $<HTMLButtonElement>("redeem-tokens");
    redeemButton.dataset.matured = String(matured);
    redeemButton.disabled = !(matured && showInvestorLifecycle);
    $<HTMLButtonElement>("preview-redemption").disabled = !showInvestorLifecycle;
    $<HTMLInputElement>("redeem-amount").disabled = !showInvestorLifecycle;

    $("redemption-availability").textContent = !showInvestorLifecycle
      ? "Redemption and claims are available to approved investors."
      : matured
        ? "Maturity reached. Redemption requires eligible tokens and sufficient principal funding."
        : `Redemption is disabled until maturity (${new Date(Number(maturity) * 1000).toLocaleString()}). Preview stays available; reconnect after maturity to enable redeem.`;

    $("investor-lifecycle").hidden = !showInvestorLifecycle;
    $("maturity-date").textContent = new Date(Number(maturity) * 1000).toLocaleString();
    $("principal-reserve").textContent = `${formatUnits(reserve, 18)} test ETH`;
    if (showInvestorLifecycle) {
      await renderProfitClaims();
    } else {
      $("profit-list").textContent = "Connect an approved investor wallet to load distributions.";
    }
    if (connection !== connectionId) return;

    lifecycleStatus("");
  } catch (error) {
    if (connection !== connectionId) return;

    $("lifecycle-card").hidden = false;

    lifecycleStatus(error instanceof Error ? error.message : "Could not load lifecycle details.", "error", );
  }
}

async function refresh() {
  const connection = connectionId;
  const wallet = provider;
  const investor = account;
  if (!wallet || !investor) return;

  const registry = getRegistry(wallet);
  const token = tokenReady() ? getToken(wallet) : undefined;
  const lifecycle = lifecycleReady() ? getLifecycle(wallet) : undefined;
  const ownershipReads = await Promise.allSettled([
    registry.owner(),
    token?.owner(),
    lifecycle?.owner(),
    registry.isEligible(investor),
  ]);
  if (connection !== connectionId) return;

  const [registryOwner, tokenOwner, lifecycleOwner, eligible] = ownershipReads;
  const ownsContract = (result: PromiseSettledResult<unknown>) =>
    result.status === "fulfilled" && String(result.value).toLowerCase() === investor.toLowerCase();
  isRegistryAdmin = ownsContract(registryOwner);
  isTokenIssuer = ownsContract(tokenOwner);
  const isLifecycleOwner = ownsContract(lifecycleOwner);
  isApprovedInvestor = eligible.status === "fulfilled" && Boolean(eligible.value);

  $("eligible").textContent = eligible.status === "fulfilled" ? (isApprovedInvestor ? "Yes" : "No") : "—";
  $("registry-owner").textContent = registryOwner.status === "fulfilled" ? String(registryOwner.value) : "—";
  $("registry-access").textContent = isRegistryAdmin
    ? "Connected as registry administrator."
    : registryOwner.status === "fulfilled"
      ? "Read-only access. Connect the registry owner's wallet to manage eligibility."
      : "Could not check registry ownership.";
  $<HTMLButtonElement>("lookup-investor").disabled = registryOwner.status === "rejected" && eligible.status === "rejected";

  const readError = ownershipReads.find((result) => result.status === "rejected");
  const roles: WalletRole[] = [];
  if (isTokenIssuer) roles.push("Issuer");
  if (isRegistryAdmin) roles.push("Registry Administrator");
  if (isLifecycleOwner) roles.push("Lifecycle Owner");
  if (isApprovedInvestor) roles.push("Approved Investor");
  if (!roles.length && !readError) roles.push("Unapproved Investor");
  setRoleUi(roles);
  applyRolePanels();

  await Promise.all([
    refreshTokenDetails(token, investor),
    refreshLifecycleDetails(lifecycle, wallet, isLifecycleOwner),
  ]);
  if (connection === connectionId && readError) throw readError.reason;
}

async function refreshTokenDetails(token: Contract | undefined, investor: string) {
  if (!token) return;

  const connection = connectionId;
  const [name, symbol, sukukId, rawBalance, totalSupply, cap] = await Promise.all([
    token.name(),
    token.symbol(),
    token.sukukId(),
    token.balanceOf(investor),
    token.totalSupply(),
    token.issuanceCap(),
  ]);
  if (connection !== connectionId) return;

  $("token-name").textContent = String(name);
  $("token-symbol").textContent = String(symbol);
  $("sukuk-id").textContent = String(sukukId);
  $("balance").textContent = `${formatUnits(rawBalance, 18)} ${symbol}`;
  $("supply").textContent = `${formatUnits(totalSupply, 18)} / ${formatUnits(cap, 18)}`;
}

async function connect(requestAccess = false) {
  const connection = ++connectionId;
  provider = undefined;
  account = "";
  isTokenIssuer = false;
  isApprovedInvestor = false;
  isRegistryAdmin = false;
  applyDeployment(emptyDeployment());
  for (const id of [
    "account", "registry-owner", "eligible", "token-name", "token-symbol", "sukuk-id",
    "balance", "supply", "kyc-eligible", "kyc-hash", "kyc-cid", "kyc-tx", "kyc-approved-at",
    "lifecycle-address", "maturity-date", "principal-reserve",
  ]) $(id).textContent = "—";
  $("registry-access").textContent = "Connect MetaMask to check registry access.";
  $("network-pill").textContent = "Network not connected";
  setRoleUi();
  $("investor-record").hidden = true;
  $("lifecycle-card").hidden = true;
  $("lifecycle-admin").hidden = true;
  $("investor-lifecycle").hidden = true;
  $("redemption-preview").textContent = "";
  $("redemption-availability").textContent = "";
  lifecycleStatus("");
  $<HTMLButtonElement>("lookup-investor").disabled = true;
  approvalStatus("");

  const eth = injectedWallet ?? await ethereum();
  if (connection !== connectionId) return;
  if (!eth) {
    setStatus("MetaMask was not found. In Brave, allow MetaMask for this site or disable Brave Wallet.", "error");
    return;
  }
  if (!injectedWallet) {
    injectedWallet = eth;
    eth.on("accountsChanged", () => void connect());
    eth.on("chainChanged", () => void connect());
  }

  setStatus("Connecting MetaMask…");
  try {
    const accounts = await eth.request({
      method: requestAccess ? "eth_requestAccounts" : "eth_accounts",
    }) as string[];
    if (connection !== connectionId) return;
    if (!accounts[0]) {
      setStatus("Connect MetaMask to read the registry.");
      return;
    }

    let chainId = await readChainId(eth);
    if (connection !== connectionId) return;

    const hardhatLive = chainId === 31337 && await hardhatNodeReachable();
    if (connection !== connectionId) return;
    // Connect button always prefers Sepolia. A stale local contracts.json must not trap the UI on Hardhat.
    if (requestAccess && chainId !== SEPOLIA_CHAIN_ID) {
      setStatus("Switching MetaMask to Sepolia…");
      await switchToSepolia(eth);
      chainId = await readChainId(eth);
      if (connection !== connectionId) return;
    } else if (chainId === 31337 && !hardhatLive) {
      setStatus("Hardhat node is not running. Switching MetaMask to Sepolia…");
      await switchToSepolia(eth);
      chainId = await readChainId(eth);
      if (connection !== connectionId) return;
    }

    if (chainId !== SEPOLIA_CHAIN_ID && chainId !== 31337) {
      setStatus("Switch MetaMask to Sepolia (11155111) or Hardhat Local (31337).", "error");
      return;
    }

    const sepolia = chainId === SEPOLIA_CHAIN_ID;
    const deployment = sepolia
      ? { ...emptyDeployment(), chainId, rpcUrl: "", registry: sepoliaRegistry, token: sepoliaToken, lifecycle: sepoliaLifecycle }
      : await loadLocalDeployment();
    if (connection !== connectionId) return;
    applyDeployment(deployment);
    $("network-pill").textContent = sepolia ? "Sepolia (11155111)" : "Hardhat Local (31337)";
    if (deployment.registry.address === ZERO) {
      setStatus("Run npm run demo:node and npm run demo:deploy for Hardhat Local, then reconnect.", "error");
      return;
    }

    const selectedProvider = new BrowserProvider(eth);
    if ((await selectedProvider.getNetwork()).chainId !== BigInt(chainId) || connection !== connectionId) return;
    provider = selectedProvider;
    account = accounts[0];
    $("account").textContent = account;
    await refresh();
    if (connection === connectionId) {
      setStatus(
        sepolia
          ? "Wallet connected on Sepolia."
          : "Wallet connected on Hardhat Local.",
        "ok",
      );
    }
  } catch (error) {
    if (connection === connectionId) {
      const message = error instanceof Error ? error.message : "Could not connect or read the registry.";
      setStatus(`${message} In Brave: set MetaMask as the site wallet, then reconnect.`, "error");
    }
  }
}

async function loadMockDistribution() {
  if (!provider || !account || !lifecycleReady()) {
    lifecycleStatus("Connect your wallet first.", "error");
    return;
  }

  const connection = connectionId;
  const wallet = provider;
  const button = $<HTMLButtonElement>("load-mock-profits");
  button.disabled = true;

  try {
    lifecycleStatus("Loading fictional distribution data…");

    const response = await fetch("/api/distributions/DEMO-PERIOD-001", { cache: "no-store" },);

    if (!response.ok) {
      throw new Error(`Mock API returned HTTP ${response.status}.`);
    }

    const data = await response.json();
    const sukukId = String(await getToken(wallet).sukukId());

    if (connection !== connectionId) return;

    if (data.fictional !== true ||
      data.currency !== "TEST_ETH" ||
      data.sukukId !== sukukId ||
      typeof data.periodId !== "string" ||
      !data.periodId.trim() ||
      typeof data.totalProfitWei !== "string" ||
      !/^[0-9]+$/.test(data.totalProfitWei)
    ) {
      throw new Error("Invalid mock data or Sukuk ID mismatch.");
    }

    const profit = BigInt(data.totalProfitWei);

    if (profit <= 0n) {
      throw new Error("Mock profit must be greater than zero.");
    }

    $("profit-period").textContent = "";
    $<HTMLInputElement>("profit-period").value = data.periodId;
    $<HTMLInputElement>("profit-amount").value = formatUnits(profit, 18);

    lifecycleStatus("Mock data loaded. Review the period and amount before funding.", "ok", );
  } catch (error) {
    if (connection === connectionId) {
      lifecycleStatus(error instanceof Error ? error.message : "Mock API failed.", "error",);
    }
  } finally {
    button.disabled = false;
  }
}

async function createProfitDistribution() {
  if (!provider || !account || !lifecycleReady()) {
    lifecycleStatus("Connect to the lifecycle deployment first.", "error");
    return;
  }

  const wallet = provider;
  const investor = account;
  const chainId = contracts.chainId;
  const connection = connectionId;
  const button = $<HTMLButtonElement>("create-profit");
  button.disabled = true;

  let confirmed = false;

  try {
    const period = $<HTMLInputElement>("profit-period").value.trim();
    const amount = parseUnits($<HTMLInputElement>("profit-amount").value.trim(), 18, );

    if (!period || amount <= 0n) {
      throw new Error("Enter a period ID and a positive profit amount.");
    }

    const signer = await wallet.getSigner(investor);
    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    const lifecycle = getLifecycle(signer);
    const periodHash = id(period);
    const owner = String(await lifecycle.owner());

    if (owner.toLowerCase() !== investor.toLowerCase()) {
      throw new Error("Connect the lifecycle owner's account.");
    }

    if (await lifecycle.periodUsed(periodHash)) {
      throw new Error("This period already has a distribution.");
    }

    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    lifecycleStatus(`Confirm funding of ${formatUnits(amount, 18)} test ETH in MetaMask.`, );

    const tx = await lifecycle.createDistribution(periodHash, { value: amount }, );

    if (connection === connectionId) {lifecycleStatus(`Waiting for distribution confirmation: ${tx.hash}`); }

    await tx.wait();
    confirmed = true;

    if (connection !== connectionId) return;
    await refresh();
    lifecycleStatus("Profit distribution created and funded.", "ok");
  } catch (error) {
    if (connection === connectionId) {
      lifecycleStatus(confirmed ? "Distribution confirmed, but refreshing failed. Reconnect to view it."
        : error instanceof Error ? error.message : "Could not create the distribution.", "error", );
    }
  } finally {button.disabled = false;}
}

async function previewPrincipal() {
  if (!provider || !account || !lifecycleReady()) {
    lifecycleStatus("Connect your wallet first.", "error");
    return;
  }

  const connection = connectionId;
  const wallet = provider;

  try {
    const decimals = Number(await getToken(wallet).decimals());
    const amount = parseUnits($<HTMLInputElement>("redeem-amount").value.trim(), decimals, );

    if (amount <= 0n) {
      throw new Error("Enter a token amount greater than zero.");
    }

    const principal = await getLifecycle(wallet).previewRedemption(amount);
    
    if (connection !== connectionId) return;

    $("redemption-preview").textContent = `Principal payment: ${formatUnits(principal, 18)} test ETH ` + "(available at or after maturity).";

    lifecycleStatus("");
  } catch (error) {
    if (connection !== connectionId) return;
    $("redemption-preview").textContent = "";
    lifecycleStatus(error instanceof Error ? error.message : "Preview failed.", "error", );
  }
}

async function redeemTokens() {
  if (!provider || !account || !lifecycleReady()) {
    lifecycleStatus("Connect to the lifecycle deployment first.", "error");
    return;
  }

  const wallet = provider;
  const investor = account;
  const chainId = contracts.chainId;
  const connection = connectionId;
  const button = $<HTMLButtonElement>("redeem-tokens");
  button.disabled = true;

  let confirmed = false;
  let approvalConfirmed = false;

  try {
    const signer = await wallet.getSigner(investor);
    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    const token = getToken(signer);
    const lifecycle = getLifecycle(signer);
    const lifecycleAddress = await lifecycle.getAddress();
    const decimals = Number(await token.decimals());
    const amount = parseUnits($<HTMLInputElement>("redeem-amount").value.trim(), decimals,);

    if (amount <= 0n) {
      throw new Error("Enter a token amount greater than zero.");
    }

    const [block, maturity, eligible, balance, principal, reserve] = await Promise.all([
      wallet.send("eth_getBlockByNumber", ["latest", false]),
      token.maturityAt(),
      getRegistry(wallet).isEligible(investor),
      token.balanceOf(investor),
      lifecycle.previewRedemption(amount),
      lifecycle.principalReserve(),
    ]);

    if (connection !== connectionId) return;

    if (!block) {
      throw new Error("Could not read the latest blockchain time.");
    }

    if (BigInt(block.timestamp) < maturity) {
      throw new Error("Redemption is blocked: the Sukuk has not matured.");
    }

    if (!eligible) {
      throw new Error("Connect an approved investor account.");
    }

    if (amount > balance) {
      throw new Error("You do not have enough TSUK.");
    }

    if (principal === 0n) {
      throw new Error("This token amount rounds to a zero principal payment.");
    }

    if (principal > reserve) {
      throw new Error("The issuer must fund more principal before redemption.");
    }

    const allowance = await token.allowance(investor, lifecycleAddress);

    if (allowance < amount) {
      await assertRegistryWallet(wallet, chainId, investor);
      if (connection !== connectionId) return;

      lifecycleStatus(
        "Step 1: approve the redemption token amount in MetaMask.",
      );

      const approval = await token.approve(lifecycleAddress, amount);
      await approval.wait();
      approvalConfirmed = true;
    }

    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    lifecycleStatus(`Step 2: confirm redemption for ${formatUnits(principal, 18)} test ETH.`, );

    const tx = await lifecycle.redeem(amount);

    if (connection === connectionId) {
      lifecycleStatus(`Waiting for redemption confirmation: ${tx.hash}`);
    }

    await tx.wait();
    confirmed = true;

    if (connection !== connectionId) return;

    await refresh();
    $("redemption-preview").textContent = "";

    lifecycleStatus("Redemption confirmed: tokens burned and principal paid.", "ok", );
  } catch (error) {
    if (connection === connectionId) { 
      const message = error instanceof Error ? error.message : "Redemption failed.";
      lifecycleStatus( confirmed ? "Redemption confirmed, but refreshing failed. Reconnect to view it."
        : approvalConfirmed ? `Token approval succeeded, but redemption did not complete. ${message}`
        : message, "error",
      );
    }
  } finally {
    if (connection === connectionId) {
      button.disabled = button.dataset.matured !== "true";
    }
  }
}

async function fundPrincipalReserve() {
  if (!provider || !account || !lifecycleReady()) {
    lifecycleStatus("Connect to the lifecycle deployment first.", "error");
    return;
  }

  const wallet = provider;
  const investor = account;
  const chainId = contracts.chainId;
  const connection = connectionId;
  const button = $<HTMLButtonElement>("fund-principal");

  button.disabled = true;

  try {
    const amount = parseUnits($<HTMLInputElement>("principal-amount").value.trim(), 18, );

    if (amount <= 0n) {
      throw new Error("Enter a funding amount greater than zero.");
    }

    const signer = await wallet.getSigner(investor);
    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;
    
    const lifecycle = getLifecycle(signer);
    const owner = String(await lifecycle.owner());

    if (owner.toLowerCase() !== investor.toLowerCase()) {
      throw new Error("Connect the lifecycle owner's account to fund principal.");
    }

    await assertRegistryWallet(wallet, chainId, investor);
    if (connection !== connectionId) return;

    lifecycleStatus("Confirm principal funding in MetaMask.");

    const tx = await lifecycle.fundPrincipal({ value: amount });

    if (connection === connectionId) {
      lifecycleStatus(`Waiting for funding confirmation: ${tx.hash}`);
    }

    await tx.wait();

    if (connection !== connectionId) return;
    await refresh();
    lifecycleStatus("Principal funding confirmed.", "ok");
  } catch (error) {
    if (connection === connectionId) {
      lifecycleStatus(error instanceof Error ? error.message : "Principal funding failed.", "error", );
    }
  } finally {
    button.disabled = false;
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
  $("investor-record").hidden = false;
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
    $("investor-record").hidden = false;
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
  const eth = await ethereum();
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
  $("investor-record").hidden = true;
  approvalStatus("");
});

$("mint").addEventListener("click", () => {
  void allocate();
});
$("watch").addEventListener("click", () => {
  void watchAsset();
});

$("fund-principal").addEventListener("click", () => { void fundPrincipalReserve(); });
$("load-mock-profits").addEventListener("click", () => { void loadMockDistribution(); });
$("create-profit").addEventListener("click", () => { void createProfitDistribution(); });
$("refresh-profits").addEventListener("click", () => {
  const connection = connectionId;
  void refresh().catch((error: unknown) => {
    if (connection === connectionId) {
      lifecycleStatus(error instanceof Error ? error.message : "Could not refresh distributions.", "error");
    }
  });
});
$("preview-redemption").addEventListener("click", () => { void previewPrincipal(); });
$("redeem-tokens").addEventListener("click", () => { void redeemTokens(); });

void connect();
