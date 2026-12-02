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

## Pending at the last check

- Token allocation to the test investor.
- Token-owner configuration of the lifecycle link.
- Oracle receiver deployment and configuration.
- Funded profit distribution and investor claim.
- Principal funding and successful redemption.
- Sepolia transaction measurements.

Recheck on-chain status before updating these items.

## Maturity limitation

The shared token matures on January 1, 2027, at 00:00 UTC (04:00 UAE time). Successful redemption on this token cannot
be demonstrated before maturity.

A separate short-maturity Sepolia test deployment is needed to demonstrate successful redemption before the presentation. Local redemption has already been verified in isolated tests.

## Oracle limitation

CRE simulation and mock report delivery were verified locally.
Live hosted CRE delivery has not been completed.

The lifecycle currently has no configured oracle receiver. Until one is configured, its owner can create distributions
without an oracle report. Such a demonstration must be labelled as owner-funded rather than oracle-backed.