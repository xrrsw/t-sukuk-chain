export const SEPOLIA_CHAIN_ID = 11155111;

export const sepoliaRegistry = {
  address: "0xc1cd1781d874ED408717117f215F10C630048597",
  abi: [
    "function owner() view returns (address)",
    "function isEligible(address investor) view returns (bool)",
    "function getInvestorRecord(address investor) view returns (tuple(bool eligible, bytes32 documentHash, string documentCid, uint64 approvedAt))",
    "function approveInvestor(address investor, bytes32 documentHash, string documentCid)",
    "function revokeInvestor(address investor)",
  ],
};

export const sepoliaToken = {
  address: "0x75c9c79D3243eeb17046ce7D9A195ea88fFC3D67",
  abi: [
    "function owner() view returns (address)",
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function sukukId() view returns (string)",
    "function balanceOf(address account) view returns (uint256)",
    "function totalSupply() view returns (uint256)",
    "function issuanceCap() view returns (uint256)",
    "function allocate(address investor, uint256 amount)",
    "function transfer(address to, uint256 amount) returns (bool)",
    "function decimals() view returns (uint8)",
    "function maturityAt() view returns (uint64)",
    "function lifecycleContract() view returns (address)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
  ],
};

export const sepoliaLifecycle = {
  address: "0xd1d1d626939acc6c4b44b95c33c7334a2781d1c7",
  abi: [
    "function owner() view returns (address)",
    "function token() view returns (address)",
    "function oracleReceiver() view returns (address)",
    "function principalReserve() view returns (uint256)",
    "function distributionCount() view returns (uint256)",
    "function distributions(uint256) view returns (bytes32 periodId, uint256 snapshotBlock, uint256 totalSupplyAtSnapshot, uint256 totalProfit, uint256 totalClaimed)",
    "function claimableProfit(uint256 distributionId, address investor) view returns (uint256)",
    "function hasClaimed(uint256 distributionId, address investor) view returns (bool)",
    "function claimProfit(uint256 distributionId)",
    "function previewRedemption(uint256 tokenAmount) view returns (uint256)",
    "function redeem(uint256 tokenAmount)",
    "function createDistribution(bytes32 periodId) payable",
    "function fundPrincipal() payable",
  ],
};
