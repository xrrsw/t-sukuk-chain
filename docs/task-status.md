# T-Sukuk task status

Last updated: 2026-12-02  
Sepolia token redeploy + lifecycle link: on `main` (`0x75c9…3D67` ↔ lifecycle `0xd1d1…d1C7`)  
Week 7 issuance gas: local samples in `evaluation/issuance.md`

Status key: **Done** · **In progress** · **Not started** · **Blocked / waiting**

---

## Overview

| Week | Theme | A — Eligibility | B — Issuance | C — Financial lifecycle | Shared milestone |
|---|---|---|---|---|---|
| 1 | Foundation and specification | Done | Done | Done | Interfaces frozen for A/B/C in code |
| 2 | Independent Solidity modules | Done | Done | Done | A/B/C contracts + tests in repo |
| 3 | Contract integration | Done | Done | Done | Local allocate/transfer + lifecycle hooks |
| 4 | Independent application slices | Done | Done | Done | A/B/C UIs on local Hardhat |
| 5 | External integrations | Done | Done | In progress | A Pinata; B runtime deploy; C oracle/CRE in repo |
| 6 | Sepolia | Done (registry) | Done (token + lifecycle link) | In progress (lifecycle live; claims demo open) | Registry + token + lifecycle linked; transfers/claims proof still open |
| 7 | Security and evaluation | In progress | In progress (local gas done) | In progress | B local allocate/transfer gas table checked in; Sepolia transfer proof + A costs still open |
| 8 | Finalization | Not started | Not started | Not started | Report / presentation / backup demo |

---

## Student A — Eligibility and compliance

| Week | Task | Status | Evidence / notes |
|---|---|---|---|
| 1 | Specify registry functions, events, KYC data boundaries | Done | `InvestorRegistry`, `IInvestorRegistry` |
| 2 | Build `InvestorRegistry.sol` with approval/revocation tests | Done | `contracts/registry/InvestorRegistry.sol`, `test/InvestorRegistry.ts` |
| 3 | Connect registry eligibility to token ownership rules | Done | Token calls `isEligible` on mint/transfer |
| 4 | Fictional KYC admin UI (SHA-256, wallet, document, approve/revoke) | Done | `frontend/src/document-upload.ts`, issuer section in `main.ts` |
| 5 | IPFS upload + on-chain document hash/CID | Done | `server/pinata.mjs`, `server/start.mjs`, Pinata flow in UI |
| 6 | Deploy/test registry on Sepolia; verify approval events | Done | PR #7 — Sepolia registry `0xc1cd1781d874ED408717117f215F10C630048597` (`frontend/src/sepolia.ts`, Ignition `chain-11155111`) |
| 7 | Access-control, privacy, document-integrity tests; whitelist/IPFS costs | In progress | Functional tests exist; cost measurements not checked in |
| 8 | Present compliance / hybrid-storage feature | Not started | — |

**Out of scope for others:** KYC API design, Pinata/IPFS, admin approve/revoke UI.

**Sepolia note:** Approve investor wallets that will **receive** TSUK. Issuer wallet does not need approval only to call `allocate`.

---

## Student B — Issuance and ownership

| Week | Task | Status | Evidence / notes |
|---|---|---|---|
| 1 | Specify token fields, supply, allocation, transfer rules | Done | Captured in `SukukToken` metadata + cap |
| 2 | Base T-Sukuk ERC-20 with issuance tests | Done | `contracts/token/SukukToken.sol`, `test/SukukToken.ts` |
| 3 | Integrate registry checks into allocation and transfers | Done | `_update` + `allocate` |
| 4 | MetaMask connect, balance, allocation, transfer screen | Done | Portfolio / transfer / issuer allocate in `frontend/src/main.ts` |
| 5 | Finalize deployment config and contract-address handling | Done | Merged in PR #6; runtime `/contracts.json` load |
| 6 | Deploy token, configure frontend, verify transfers on Etherscan | Done (deploy + allocate); transfer Etherscan proof open | Live token `0x75c9c79D3243eeb17046ce7D9A195ea88fFC3D67`; allocate tx `0x5a4975…7274`; linked lifecycle tx `0x214b769b…d051` |
| 7 | Supply / transfer / unauthorized-action tests; issuance/transfer gas | In progress | Tests expanded in `test/SukukToken.ts`; local gas report `evaluation/issuance.md` (allocate 217859, transfer 181674 mean gas) |
| 8 | Present tokenization / ownership feature | Not started | — |

**Current focus:** finish Week 6 transfer Etherscan proof; optional Sepolia gas samples; Week 8 presentation.

**Not this lane:** KYC, Pinata, Chainlink, profit/redemption UI ownership (C).

---

## Student C — Financial lifecycle

| Week | Task | Status | Evidence / notes |
|---|---|---|---|
| 1 | Specify profit, maturity, redemption, oracle rules | Done | Lifecycle + oracle modules in repo (`feature/financial-lifecycle` → `main`) |
| 2 | Profit/redemption prototype + calculation tests (mock token) | Done | `test/SukukLifecycle.ts`, related tests |
| 3 | Integrate lifecycle with balances, burning, maturity | Done | Token checkpoints, `setLifecycleContract`, `redeemBurn` |
| 4 | Mock distribution API + profit/claim/redemption screen | Done | `server/distributions.mjs`, lifecycle UI in `frontend/src/main.ts` |
| 5 | Chainlink Functions + external distribution API | In progress | CRE workflow under `sukuk-oracle/`; Sepolia oracle end-to-end not confirmed |
| 6 | Deploy lifecycle/oracle; demonstrate claims/redemption on Sepolia | In progress | Lifecycle live `0xd1d1D626939AcC6C4b44b95c33C7334a2781d1C7` (token already linked by B); claims/redemption demo still open |
| 7 | Double-claim, early-redemption, oracle tests; latency | In progress | Tests in repo; evaluation notes not checked in |
| 8 | Present financial / oracle feature | Not started | — |

**Blocked on:** B’s token owner for `setLifecycleContract` — **done** (tx above). Remaining: Sepolia claim/redemption demo with funded/approved investors.

---

## Shared milestones

| Milestone | Status |
|---|---|
| All machines pass tests; interfaces frozen | Partial — A/B/C tests in repo; confirm CI/local green together |
| Every student demonstrates Solidity + passing tests | Done for A/B/C modules in repo |
| Complete contract lifecycle passes locally | In progress — issue/allocate/transfer/eligibility + lifecycle UI locally; full oracle path varies |
| Each student demonstrates feature through an interface | In progress — A/B/C UI slices present |
| Full local system + one oracle demo | In progress |
| Public Sepolia PoC | In progress — registry + token + lifecycle linked; allocate/transfer + claims proof still open |
| Security matrix and evaluation dataset | In progress — C lifecycle + B issuance local gas tables |
| Code freeze, report, presentation, backup demo | Not started |

---

## Suggested next actions

1. **A:** Approve B’s second investor wallet if needed; week 7 whitelist/IPFS cost notes.  
2. **B:** Capture a Sepolia eligible→eligible transfer Etherscan link; Week 8 presentation. Local Week 7 gas is in `evaluation/issuance.md`.  
3. **C:** Finish Sepolia claims/redemption demo against linked lifecycle `0xd1d1…d1C7` / token `0x75c9…3D67`; confirm oracle path if required for the demo.
