# Financial Lifecycle Security Evaluation

Date: 3 December 2026
Environment: Ubuntu WSL, local Hardhat test network
Result: 51 passing Mocha tests

## Test results

| Test file | Tests | Result |
|---|---:|---|
| test/SukukLifecycle.ts | 15 | Passed |
| test/SukukRedemption.ts | 16 | Passed |
| test/SukukOracleFunding.ts | 9 | Passed |
| test/SukukOracleReceiver.ts | 11 | Passed |
| Total | 51 | Passed |

## Verified coverage

| Area | Verified behaviour |
|---|---|
| Double claims | A second claim for the same distribution is rejected. Claims are tracked separately across periods. |
| Historical ownership | Profit follows snapshot balances. Later transfers and redemption preserve existing entitlements. |
| Access control | Only the owner can create distributions, fund principal, and configure the oracle receiver. |
| Investor eligibility | Revoked investors cannot claim profit or redeem principal. |
| Distribution validation | Empty periods, zero funding, duplicate periods, nonexistent distributions, and zero snapshot supply are rejected. |
| Profit calculation | Proportional payments and rounding are checked without overpayment. |
| Maturity | Early redemption is rejected. New allocations and distributions are blocked at maturity; existing claims remain available. |
| Redemption | Successful redemption burns tokens and pays the calculated principal. Burned tokens cannot be redeemed twice. |
| Principal protection | Insufficient reserves and missing allowances prevent redemption. Profit deposits do not count as principal funding. |
| Contract configuration | Lifecycle configuration is restricted and permitted once. Unauthorized direct burns are rejected. |
| Oracle-backed funding | Missing reports and incorrect funding amounts are rejected. Correct funding permits investor claims without consuming principal reserves. |
| Report validation | Unauthorized direct callers, incorrect workflow identities, malformed metadata, duplicate reports, stale/future timestamps, and invalid report fields are rejected. |

## Reproduction

Run from the project root:

```bash
npx hardhat test test/SukukLifecycle.ts test/SukukRedemption.ts test/SukukOracleFunding.ts test/SukukOracleReceiver.ts