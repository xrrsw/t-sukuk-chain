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
- Evidence: sepolia-redemption-result.json and
  transactions-11155111.jsonl.
- Standalone mock forwarder and oracle receiver deployed on Sepolia.
- Local distribution API returned the expected fictional test data.
- Shared token lifecycle link verified at Sepolia block 12256806.

## Pending at the last check

- Token allocation to the test investor.
- Funded profit distribution and investor claim on the shared token.
- Deliver and verify a mock report on the Sepolia receiver.
- Configure the shared lifecycle's oracle receiver.
- Principal funding and redemption on the shared token; successful redemption was verified separately.
- Record Sepolia measurements for report delivery, distribution funding, and profit claiming. Separate demo redemption measurements are already recorded.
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

## Oracle simulation blocker

JavaScript bundling succeeded, but WASM compilation failed because Windows Application Control blocked javy.exe. The simulation did not complete, and no mock report was delivered to Sepolia.