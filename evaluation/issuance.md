# Issuance and ownership evaluation (Student B)

## Environment and method

Five runs were performed on independent Hardhat simulated chains (`hardhatMainnet`, chain ID 31337) with automining. Each run deployed a fresh `InvestorRegistry` and `SukukToken`, approved two investors, then measured:

1. `allocate` of 100 TSUK to investor 1  
2. `transfer` of 10 TSUK from investor 1 to investor 2  

Raw samples append to `transactions-31337.jsonl` with operation names `issuance-allocate-run-*` and `issuance-transfer-run-*`.

Evaluation script: `scripts/evaluate-issuance-local.ts`

Functional coverage for supply, transfer, and unauthorized actions lives in `test/SukukToken.ts` (cap, ineligible recipient/sender, non-owner allocate, post-maturity allocate, lifecycle configuration access).

## Results

| Operation | Samples | Mean gas used | Mean total time (ms) |
|---|---:|---:|---:|
| Allocate 100 TSUK | 5 | 217859 | 2.8 |
| Transfer 10 TSUK (eligible → eligible) | 5 | 181674 | 3.0 |

All five runs completed successfully. Gas used was identical across runs for each operation.

## Measurement limitations

Total time measures the script's transaction call through receipt confirmation. It excludes MetaMask prompts and public-network latency.

These local samples do not represent Sepolia confirmation times or gas price volatility. Fee wei values from the simulated chain are not used as cost estimates.

Gas results apply to this contract build, input sizes, and initial empty token balances for the allocate sample (first mint path).

## Reproduction

From the repository root:

```text
npx hardhat run scripts/evaluate-issuance-local.ts
```

Each execution appends ten records (five allocate + five transfer) to `evaluation/transactions-31337.jsonl`. Preserve the existing dataset when collecting a new experiment, or filter by `operation` prefix when summarizing.

## Sepolia note

Live allocate evidence already exists on Sepolia (`0x5a4975cef1a4aab2ad4c32b4c8f68acd115775ac2b04850815657df0d25f7274`). A registry-gated transfer Etherscan sample remains the open Week 6 proof item and can be added here once captured.
