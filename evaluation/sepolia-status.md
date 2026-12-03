# Sepolia Financial Lifecycle Status

## Deployment

- Network: Ethereum Sepolia
- Chain ID: 11155111
- Token: 0x75c9c79D3243eeb17046ce7D9A195ea88fFC3D67
- Lifecycle: 0xd1d1d626939acc6c4b44b95c33c7334a2781d1c7
- Registry: 0xc1cd1781d874ED408717117f215F10C630048597
- Token and lifecycle owner: 0xfEF8fF67faC465f0777Cc91f2E938E3C5D0cF441
- Test investor: 0x44Aa83616f1FB55BED9DE8d7122d544416479e20

Deployment transaction details are stored in (deployments/sepolia-lifecycle.json)

## Verified

- Lifecycle deployment succeeded.
- Deployed token snapshot read functions responded.
- Lifecycle references the expected token.
- Token and lifecycle owners match.
- Frontend build passed.
- Frontend loaded live Sepolia lifecycle details.
- Principal preview for 10 TSUK returned 10000 wei.
- Test investor eligibility confirmed as true at Sepolia block 12256079.
- Separate short-maturity Sepolia demo redeemed 100 RTSUK and paid 0.0001 Sepolia ETH.
- Redemption verified at block 12256461.
- Approval used 128883 gas; total measured time: 16.700 seconds.
- Redemption used 427653 gas; total measured time: 10.825 seconds.
- These are single samples from the separate demo deployment.
- Evidence: sepolia-redemption-result.json and transactions-11155111.jsonl.
- Standalone mock forwarder and oracle receiver deployed on Sepolia.
- Local distribution API returned the expected fictional test data.
- Shared token lifecycle link verified at Sepolia block 12256806.
- Local contract test suite passed: 89 tests (3 Solidity, 86 Mocha).
- Frontend build passed after adding the redemption maturity guard.
- Test investor held 100 TSUK at checked block 12258206.
- Owner-funded distribution #0 created with 0.001 Sepolia ETH at block 12258332.
- Investor claimed 0.001 Sepolia ETH through the frontend at block 12258356.
- Frontend displayed “Already claimed” and zero unpaid share.
- This test used manual owner funding, without oracle delivery.
- Manually encoded mock report delivered to the standalone Sepolia receiver and verified at block 12258579.
- Stored report fields and ProfitReportReceived event matched the payload.
- Evidence: evaluation/sepolia-oracle-mock-result.json.
- Targeted financial security suite passed: 55 Mocha tests, including four adversarial reentrancy tests.
- Distribution #1 profit claim verified at block 12264572; 0.001 Sepolia ETH claimed with a total measured time of 6.186 seconds.

## Pending at the last check

- Configure the shared lifecycle's oracle receiver.
- Principal funding and redemption on the shared token; successful redemption was verified separately.
- Complete hosted Chainlink CRE delivery if access becomes available.

Recheck on-chain status before updating these items.

## Maturity limitation

The shared token matures on January 1, 2027, at 00:00 UTC (04:00 UAE time). Successful redemption on this token cannot be demonstrated before maturity.

Successful redemption was demonstrated on a separate short-maturity Sepolia deployment: 100 RTSUK were burned and 0.0001 Sepolia ETH was paid to the test investor.

This verifies redemption on Sepolia, but does not constitute a redemption test of the team's shared token.

## Oracle limitation

CRE simulation and mock report delivery were verified locally.
Live hosted CRE delivery has not been completed.

The lifecycle currently has no configured oracle receiver. Until one is configured, its owner can create distributions
without an oracle report. Such a demonstration must be labelled as owner-funded rather than oracle-backed.

## CRE compilation and simulation

Windows Application Control blocked the native Windows compiler. Compilation and simulation subsequently succeeded inside Ubuntu WSL using Bun 1.4.5 and CRE CLI 1.42.0.

The workflow fetched and validated fictional distribution API data and generated an encoded report. Its unchanged payload was then delivered to the standalone Sepolia receiver through MockReportForwarder.

This verifies local CRE execution followed by mock forwarding.

Hosted Chainlink delivery remains pending deployment access.
The shared lifecycle configuration remains unchanged.

## CRE simulation payload delivery measurement

- Period: DEMO-PERIOD-001.
- Reported profit: 0.01 test ETH; no funds were transferred.
- Confirmed at block 12262048.
- Gas used: 359130.
- Transaction fee: 10055640 wei.
- Submission time: 1.057 seconds.
- Confirmation wait: 3.497 seconds.
- Total measured time: 4.554 seconds.
- Single sample.
- Evidence: evaluation/sepolia-cre-simulation-result.json
  and sukuk-oracle/simulation-wsl.log.

## CRE write capability dry run

An optional writeReport mode was added to the CRE workflow.
TypeScript checking and WASM compilation passed.

A simulation with writeReport enabled completed successfully, exercising runtime.report() and EVMClient.writeReport().

The simulation ran without --broadcast. No Sepolia transaction was submitted, and receiver execution or storage changes were not verified by this test.

The existing receiver trusts our custom MockReportForwarder, not the forwarder used by CRE. This test configuration is for dry-run evaluation only, not hosted deployment.

Evidence: sukuk-oracle/simulation-write-dry-run.log.

## Shared-token distribution funding measurement

- Profit funded: 0.001 Sepolia ETH.
- Confirmed at block 12258332.
- Gas used: 709473.
- Submission time: 1.944 seconds.
- Confirmation wait: 12.710 seconds.
- Total measured time: 14.654 seconds.
- Single owner-funded transaction sample, without oracle delivery.

## Shared-token profit claim measurement

- Distribution ID: 0.
- Profit received: 0.001 Sepolia ETH.
- Confirmed at block 12258356.
- Gas used: 278818.
- Transaction fee: 0.00041822700278818 Sepolia ETH.
- Transaction hash: 0xd17c532dbd01308444b7dd65481193f260ae310346dc9b82ab8f4ea8f3c3b331.
- Single frontend claim sample; submission and confirmation durations were not measured.

## Manual mock report delivery measurement

- Period: SEPOLIA-MANUAL-MOCK-001.
- Confirmed at block 12258579.
- Gas used: 359142.
- Transaction fee: 55302480870 wei.
- Submission time: 1.053 seconds.
- Confirmation wait: 13.469 seconds.
- Total measured time: 14.522 seconds.
- Single manually encoded mock report sample.
- This test did not execute CRE or demonstrate live Chainlink delivery.
- No distribution funds were sent; shared lifecycle configuration was unchanged.

## Measured Sepolia profit claim

- Period: SEPOLIA-CLAIM-EVALUATION-002
- Distribution ID: 1
- Claimed: 0.001 Sepolia ETH
- Block: 12264572
- Gas used: 278830
- Fee: 1133722780 wei
- Submission time: 1320 ms
- Confirmation wait: 4866 ms
- Total time: 6186 ms
- Post-transaction storage verification: passed
- Transaction hash: 0x4442934b070f20126873bc3cbf65b22ef588e5a0879aa2bff381225c55ae94f4

Evidence:

- evaluation/sepolia-claim-evaluation-result.json
- evaluation/transactions-11155111.jsonl

This is one owner-funded test sample. Timing excludes preflight checks, keystore entry, and frontend interaction. It does not demonstrate oracle delivery.