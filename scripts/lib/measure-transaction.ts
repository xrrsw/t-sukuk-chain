import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import type { TransactionResponse } from "ethers";

export async function measureTransaction(operation: string, send: () => Promise<TransactionResponse>,) {
    const started = performance.now();
    const transaction = await send();
    const submitted = performance.now();
    const receipt = await transaction.wait(1);
    const confirmed = performance.now();

    if (!receipt || receipt.status !== 1) {
        throw new Error(`${operation}: transaction failed.`);
    }

    const network = await transaction.provider.getNetwork();
    const result = {
        operation,
        chainId: network.chainId.toString(),
        transactionHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString(),
        feeWei: receipt.fee.toString(),
        submissionMs: Math.round(submitted - started),
        confirmationWaitMs: Math.round(confirmed - submitted),
        totalMs: Math.round(confirmed - started),
        recordedAt: new Date().toISOString(),
    };
    const directory = path.resolve("evaluation");
    
    fs.mkdirSync(directory, { recursive: true });
    fs.appendFileSync(path.join(directory, `transactions-${network.chainId}.jsonl`),`${JSON.stringify(result)}\n`,);
    
    console.log(JSON.stringify(result, null, 2));
    return receipt;
}