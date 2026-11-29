import { describe, expect, test } from "bun:test";
import { decodeAbiParameters, keccak256, stringToHex } from "viem";
import { encodeProfitReport, type ProfitReportInput } from "./report.js";

const valid = {
  chainId: 31337n,
  receiver: "0x1111111111111111111111111111111111111111" as const,
  periodId: "DEMO-PERIOD-001",
  sukukId: "TSUK-2026-01",
  totalProfitWei: "10000000000000000",
  observedAt: 1800000000n,
} satisfies ProfitReportInput;

describe("Profit report encoding", () => {
  test("encodes all six fields in the receiver's expected order", () => {
    const payload = encodeProfitReport(valid);

    const decoded = decodeAbiParameters(
      [{ type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint256" },
        { type: "uint256" },
      ],payload,
    );

    expect(decoded).toEqual([
      valid.chainId,
      valid.receiver,
      keccak256(stringToHex(valid.periodId)),
      keccak256(stringToHex(valid.sukukId)),
      10000000000000000n,
      valid.observedAt,
    ]);

    // Six ABI words, each 32 bytes.
    expect((payload.length - 2) / 2).toBe(192);
  });

  test("preserves large wei amounts exactly", () => {
    const amount = "900719925474099312345";
    const payload = encodeProfitReport({...valid, totalProfitWei: amount,});
    const decoded = decodeAbiParameters(
      [
        { type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint256" },
        { type: "uint256" },
      ],payload,
    );

    expect(decoded[4]).toBe(BigInt(amount));
  });

  test("rejects invalid and zero receiver addresses", () => {
    for (const receiver of ["invalid", "0x0000000000000000000000000000000000000000",]) {
      expect(() => encodeProfitReport({ ...valid, receiver }),).toThrow();
    }
  });

  test("rejects invalid profit amounts", () => {
    for (const totalProfitWei of ["0", "-1", "0.01", "1e16", "abc", (1n << 256n).toString(),]) {
      expect(() => encodeProfitReport({ ...valid, totalProfitWei }),).toThrow();
    }
  });

  test("rejects missing identifiers and invalid numeric fields", () => {
    const invalid: Partial<ProfitReportInput>[] = [
      { periodId: "" },
      { sukukId: "   " },
      { chainId: 0n },
      { chainId: 1n << 256n },
      { observedAt: 0n },
      { observedAt: 1n << 256n },
    ];

    for (const overrides of invalid) {
      expect(() => encodeProfitReport({ ...valid, ...overrides }), ).toThrow();
    }
  });
});