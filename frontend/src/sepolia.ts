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
