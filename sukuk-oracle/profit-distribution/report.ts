import {
    encodeAbiParameters,
    isAddress,
    keccak256,
    stringToHex,
} from "viem";

export type ProfitReportInput = {
    chainId: bigint;
    receiver: string;
    periodId: string;
    sukukId: string;
    totalProfitWei: string;
    observedAt: bigint;
};

export function encodeProfitReport(input: ProfitReportInput) {
    if (!isAddress(input.receiver) || /^0x0{40}$/i.test(input.receiver)) {
        throw new Error("A valid receiver contract address is required.");
    }
    
    if (input.chainId <= 0n || input.observedAt <= 0n || !input.periodId.trim() || !input.sukukId.trim()) {
        throw new Error("Invalid report identifiers or timestamp.");
    }
    
    if (!/^[1-9][0-9]{0,77}$/.test(input.totalProfitWei)) {
        throw new Error("Profit must be a positive integer string.");
    }

    const profit = BigInt(input.totalProfitWei);
    const uint256Limit = 1n << 256n;

    if (profit >= uint256Limit || input.chainId >= uint256Limit || input.observedAt >= uint256Limit) {
        throw new Error("Report value exceeds uint256.");
    }
    
    return encodeAbiParameters([{ type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint256" },
        { type: "uint256" },
    ],[input.chainId,
        input.receiver,
        keccak256(stringToHex(input.periodId)),
        keccak256(stringToHex(input.sukukId)),
        profit,
        input.observedAt,
    ],);
}