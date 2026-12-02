# Evaluation notes

Issuance/ownership (Student B) local gas results: see `issuance.md`.

# Financial Lifecycle Evaluation

## Environment and method

Five runs were performed on independent Hardhat simulated chains with automining. Each run deployed fresh contracts and verified report storage, distribution funding, profit claiming, and principal redemption.

The test investor held 100 TSUK. Profit was 0.01 test ETH. Principal was 0.1 test ETH. Simulated time was advanced to maturity before redemption.

Raw results: transactions-31337.jsonl

Evaluation script: scripts/evaluate-lifecycle-local.ts

## Results

| Operation | Samples | Mean gas used | Mean total time (ms) |
|---|---:|---:|---:|
| Mock report delivery | 5 | 100758 | 3.0 |
| Create distribution | 5 | 193483 | 3.8 |
| Claim profit | 5 | 107340 | 4.0 |
| Fund principal | 5 | 50173 | 2.8 |
| Approve redemption | 5 | 46963 | 2.6 |
| Redeem principal | 5 | 150857 | 5.8 |

All five runs completed successfully.

## Measurement limitations

Total time measures the script's transaction call through receipt confirmation. It excludes user interaction in MetaMask.

These small-sample local measurements do not represent Sepolia confirmation times, network finality, or live Chainlink delivery. Report delivery used MockReportForwarder.

Gas results apply to this contract build, input, and initial state.

## Reproduction

From the repository root:

npx.cmd hardhat run scripts/evaluate-lifecycle-local.ts

Each execution appends six records to the raw results file.
Preserve the existing dataset when collecting a new experiment.

## Sepolia progress and pending work

The lifecycle has been deployed using the team's Sepolia token.

Frontend lifecycle reads and principal preview were verified.

Test investor eligibility was confirmed on-chain.

Remaining:
- Configure the token-to-lifecycle link.
- Allocate tokens to the test investor.
- Deploy and configure the oracle receiver.
- Demonstrate funded profit claims on Sepolia.
- Demonstrate redemption using a separate short-maturity test token.
- Record Sepolia gas usage and transaction timings.
- Complete hosted CRE delivery if access becomes available.

The shared token matures on January 1, 2027.

Detailed deployment status is recorded in sepolia-status.md.