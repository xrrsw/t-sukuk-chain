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

## Financial security tests

A targeted local Hardhat run passed all 55 tests across:

- test/SukukLifecycle.ts — 15 tests
- test/SukukRedemption.ts — 16 tests
- test/SukukOracleFunding.ts — 9 tests
- test/SukukOracleReceiver.ts — 11 tests
- test/SukukReentrancy.ts — 4 tests

Coverage and limitations are documented in financial-security-evaluation.md.

## Sepolia results and remaining work

Completed:

- Deployed and linked the shared token and lifecycle.
- Confirmed investor eligibility and allocated 100 TSUK.
- Funded a 0.001 Sepolia ETH distribution and claimed it through the frontend.
- Verified a second profit claim using the measurement script: distribution #1, 0.001 Sepolia ETH, 278,830 gas, and 6.186 seconds total.
- Demonstrated principal redemption on a separate short-maturity deployment.
- Deployed a standalone oracle receiver and custom mock forwarder.
- Verified manual mock report delivery and delivery of a CRE-generated payload.
- Recorded gas usage and transaction timings for selected operations.
- Compiled and simulated the optional CRE write mode without broadcasting.

Remaining:

- Complete hosted CRE delivery if deployment access becomes available.

Limitations:

- The shared lifecycle has no configured oracle receiver.
- Mock delivery does not verify Chainlink signatures.
- Non-broadcast simulation does not prove on-chain receiver execution.
- Frontend claim duration was not measured.
- Script timing measures the transaction call through receipt confirmation, excluding preflight checks and keystore password entry.
- Sepolia measurements are single samples.
- Shared-token redemption awaits January 1, 2027 maturity. Successful redemption used a separate short-maturity deployment.

Detailed evidence and deployment status are recorded in sepolia-status.md.