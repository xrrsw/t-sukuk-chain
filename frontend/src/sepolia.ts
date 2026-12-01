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
  ],
};
