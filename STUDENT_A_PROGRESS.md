# Student A — Eligibility and Identity Integrity

Last updated: 3 November 2026

## Instructions for Codex

This file defines Student A's responsibilities, progress and next tasks.

Before performing Student A work, Codex must:

1. Read this entire file.
2. Inspect the current Git branch and `git status`.
3. Inspect relevant existing contracts and tests.
4. Preserve teammate work and unrelated changes.
5. Explain unfamiliar Solidity, TypeScript and Hardhat syntax.
6. Work incrementally and run relevant tests.
7. Never mark work complete without verification.
8. Update this file after verified progress.
9. Never commit, push, merge or modify `main` unless explicitly requested.
10. Never use real personal information, identity documents, private keys,
    passwords, seed phrases or production credentials.

Codex must not assume that unchecked tasks are complete.

---

## Student A Contribution

Student A owns:

- Investor eligibility
- Fictional KYC records
- Investor approval and revocation
- Access-control testing
- SHA-256 document hashing
- IPFS document commitments
- Connecting investor eligibility to token ownership
- Registry deployment to Sepolia
- Registry security and cost evaluation
- Demonstration of hybrid on-chain/off-chain storage

This file tracks Student A's contribution only. Work completed by teammates must
not be claimed as Student A's contribution.

---

## Project Scope

This is a student proof-of-concept for blockchain-based T-Sukuk tokenization.

It does not provide:

- Real KYC verification
- Real investor onboarding
- Regulatory approval
- Shari'ah certification
- Government integration
- Real AED settlement
- Production security guarantees

Only fictional data and test assets may be used.

---

## Security and Privacy Boundaries

Never store or commit:

- Real names or identity information
- Emirates ID or passport details
- Real KYC documents
- Wallet private keys
- Seed phrases
- Passwords
- Encryption keys
- API secrets
- `.env` files

Ethereum may store:

- Investor wallet address
- Eligibility status
- SHA-256 document hash
- Fictional IPFS CID
- Approval timestamp
- Approval and revocation events

All blockchain data must be treated as publicly visible. Solidity `private`
variables are not confidential.

---

## Technical Decisions

| Area | Decision |
|---|---|
| Blockchain development | Hardhat local Ethereum network |
| Public test deployment | Ethereum Sepolia |
| Smart contracts | Solidity `0.8.34` |
| Contract library | OpenZeppelin Contracts |
| Registry access control | OpenZeppelin `Ownable` |
| Application language | TypeScript |
| Blockchain library | ethers |
| Testing | Hardhat, Mocha and Chai |
| Document fingerprint | SHA-256 stored as `bytes32` |
| Off-chain storage | IPFS |
| Data | Fictional demonstration data only |

---

## Eight-Week Plan

| Week | Student A task | Deliverable | Status |
|---:|---|---|---|
| 1 | Specify registry functions, events and KYC boundaries | Registry specification and privacy rules | Complete |
| 2 | Build and test `InvestorRegistry.sol` | Approval, revocation, reads, events and tests | Registry tests pass on feature branch; combined main verification pending |
| 3 | Connect eligibility to token ownership rules | Only eligible wallets can receive and transfer tokens | Existing team integration identified; remaining review next |
| 4 | Build fictional KYC application slice | Browser hashing and direct MetaMask approval interface | Document approval demonstrated; independent hash comparison pending |
| 5 | Add IPFS integration | Fictional encrypted upload and hash/CID commitment | Not started |
| 6 | Deploy registry to Sepolia | Deployment, transactions and event evidence | Not started |
| 7 | Perform security and cost evaluation | Authorization, privacy, integrity, gas and storage results | Not started |
| 8 | Finalize contribution | Demonstration, diagrams and evaluation | Not started |

---

## Completed Work

- [x] Defined the investor record
- [x] Added administrator ownership using OpenZeppelin `Ownable`
- [x] Added `approveInvestor`
- [x] Added `revokeInvestor`
- [x] Added `isEligible`
- [x] Added `getInvestorRecord`
- [x] Stored document hashes as `bytes32`
- [x] Stored fictional IPFS CIDs
- [x] Stored approval timestamps
- [x] Added custom errors
- [x] Added approval and revocation events
- [x] Compiled `InvestorRegistry.sol`
- [x] Tested constructor ownership
- [x] Tested default ineligible state
- [x] Tested successful approval
- [x] Verified all 18 registry tests on `feature/token-eligibility-integration`
- [x] Tested record preservation after revocation
- [x] Tested reapproval with replacement document details and a newer timestamp
- [x] Added a fictional document approval section to the existing team frontend
- [x] Calculated a selected fictional file's SHA-256 hash in the browser
- [x] Demonstrated owner approval and displayed the saved investor record (user-confirmed, 3 November 2026)

Previously reported team milestone: current team work was merged into `main`.
This session did not verify that merge or perform a merge.

---

## Week 2 Verification Checklist

Week 2 is complete only after the latest combined `main` passes these checks:

### Project verification

- [ ] `npm install` succeeds
- [ ] `npx hardhat compile` succeeds
- [ ] `npx hardhat test` succeeds

### Registry behavior

The checked behavior below was verified on `feature/token-eligibility-integration`
on 4 October 2026. It does not certify the latest combined `main`.

- [x] Complete investor record is stored correctly
- [x] `InvestorApproved` event is emitted
- [x] Non-owner approval is rejected
- [x] Zero investor address is rejected
- [x] Zero document hash is rejected
- [x] Empty CID is rejected
- [x] A 128-byte CID is accepted
- [x] A 129-byte CID is rejected
- [x] Duplicate approval is rejected
- [x] Owner can revoke an investor
- [x] `InvestorRevoked` event is emitted
- [x] Non-owner revocation is rejected
- [x] Revoking an unapproved investor is rejected
- [x] Record remains after revocation while eligibility becomes `false` (verified on `feature/token-eligibility-integration`)
- [x] Reapproval behavior after revocation is decided and tested (verified on `feature/token-eligibility-integration`)

Current policy: the owner may reapprove a revoked investor. Reapproval restores
eligibility and replaces the stored document hash, CID and approval timestamp.
The latest combined `main` still requires the project verification listed above.

Do not mark Week 2 complete until these checks are verified against the current
combined repository.

---

## Current Position

Student A is currently at:

**Week 4 complete; Week 5 partially implemented — automatic Pinata upload and real CID approval added; encryption and retrieval/integrity verification remain**

All 18 registry tests pass. The complete project suite passes with 31 tests.
Hardhat build, frontend build, and frontend-only TypeScript checking pass.
Nine mocked upload/API tests pass. Repository-wide TypeScript checking still
reports frontend/configuration mismatch and `test/SukukToken.ts` typing errors.

Week 2 combined `main` verification and the remaining Week 3 checks are still
pending. Completing Week 4 does not mark those milestones complete.

Resume here next session:
1. Confirm the live approval outcome: user reported setup and demo steps done,
   but eligibility, real CID, and transaction hash were not explicitly captured.
2. Add browser-side document encryption and decide how the administrator safely
   retains the decryption key. Current uploads are unencrypted fictional text.
3. Retrieve the file from IPFS, decrypt it, and compare the original document's
   SHA-256 hash with the on-chain hash.
4. Modify the recovered document and demonstrate a hash mismatch.
Do not mark Week 5 complete until these checks are verified.

The token already calls the registry through `IInvestorRegistry`. This existing
team functionality must be preserved and is not claimed as new Student A work.

---

## Current Branch

The current branch is:

`feature/token-eligibility-integration`

The branch already exists. Its relationship to the latest remote `main` has not
been verified in this session. Do not recreate it or claim that it is based on
the latest verified `main` without checking.

---

## Week 3 Objective

Connect `InvestorRegistry.isEligible(address)` to the T-Sukuk token.

Expected rules:

- An ineligible wallet cannot receive T-Sukuk tokens.
- Minting to an ineligible investor must fail.
- Transfers between eligible investors must succeed.
- Transfers to an ineligible investor must fail.
- Revoked investors must follow an explicitly documented policy.
- Unauthorized minting must fail.
- Burning during redemption must continue to work.
- Zero-address behavior must remain compatible with ERC-20.
- Registry configuration must be access-controlled.

Before implementation, inspect the teammate's existing token contract and tests.
Do not replace or duplicate existing teammate functionality.

---

## Week 3 Repository Inspection

Before changing code, inspect:

- The current T-Sukuk token contract
- Its OpenZeppelin version
- Its inheritance structure
- Its constructor
- Its minting function
- Its transfer implementation
- Any `_update` override
- Existing token tests
- Existing registry interfaces
- Deployment scripts
- Current compilation and test results

Codex must report compatibility concerns before editing the token contract.

---

## Week 3 Test Checklist

- [ ] Minting to an eligible investor succeeds
- [ ] Minting to an ineligible investor fails
- [ ] Transfer between eligible investors succeeds
- [ ] Transfer to an ineligible investor fails
- [ ] Revoked-investor behavior is tested
- [ ] Unauthorized minting fails
- [ ] Burning and redemption remain functional
- [ ] Registry configuration is access-controlled
- [ ] Zero-address behavior remains ERC-20 compatible
- [ ] Existing token tests continue to pass

---

## Later Work

### Week 4

- [x] Generate SHA-256 hashes off-chain
- [x] Build administrator approval screen
- [x] Connect the approval screen directly to registry transactions through MetaMask
- [x] Add a frontend revocation control using the existing registry function (build verified)
- [x] Demonstrate frontend revocation through MetaMask and confirm eligibility becomes `No` while document details remain (user confirmed 3 November 2026: hash, CID, and approval time unchanged)
- [x] Use fictional data only (verified for the demonstrated sample flow)
- [x] Independently compare the fictional file's SHA-256 hash with the saved on-chain hash (user confirmed matching UI hash on 3 November 2026; independent `shasum -a 256 frontend/fictional-investor-a.txt` result: `bb56b9cb38935d30169e11620bed083a03ef9b3564c69e4810dfd86655d57cce`)

At Week 4 completion, approvals used MetaMask with a locally calculated hash
and placeholder CID. Week 5 now replaces that placeholder with automatic
Pinata uploads and a real returned CID, using a minimal server-side signing endpoint.

Scope decision (3 November 2026): the user removed the backend KYC API and its
integration tasks from the plan. Direct administrator approval through MetaMask
is the chosen prototype flow. API work was removed from scope, not completed.

### Week 5

- [x] Implement automatic Pinata upload using short-lived signed upload URLs
- [x] Calculate the original fictional document's SHA-256 hash in the browser
- [x] Implement real CID and hash commitment through `approveInvestor`
- [x] Display eligibility, document hash, CID, and approval transaction hash
- [x] Document current privacy limitations and server setup in README
- [ ] Capture explicit live Pinata/MetaMask approval verification (CID and transaction hash)
- [ ] Encrypt the fictional document locally and define decryption-key handling
- [ ] Upload a fictional encrypted document to IPFS
- [ ] Retrieve, decrypt, and compare its original-content hash with the on-chain hash
- [ ] Detect document modification through hash comparison

The current implementation uploads unencrypted fictional `.txt` files, up to
100,000 bytes. The UI no longer accepts a placeholder or manually entered CID.
A minimal local signing API is now authorized for Pinata; this does not add a
backend KYC decision service. `PINATA_JWT` and `PINATA_GATEWAY` belong only in the
ignored root `.env`; example files must contain empty values. Do not record
secrets in this progress file.

Run `npm run demo:api` in addition to the local blockchain and Vite UI.
The API binds to loopback port 3001 and Vite proxies `/api`. It is intended for
local use; public hosting requires server-side administrator authentication.

### Week 6

- [ ] Configure Sepolia
- [ ] Protect RPC URLs and wallet keys using `.env`
- [ ] Deploy `InvestorRegistry`
- [ ] Verify the deployment
- [ ] Approve a fictional investor
- [ ] Revoke a fictional investor
- [ ] Record contract address and transaction hashes
- [ ] Confirm approval and revocation events

### Week 7

- [ ] Access-control testing
- [ ] Invalid-input testing
- [ ] Privacy review
- [ ] Document-integrity testing
- [ ] Gas measurement
- [ ] IPFS-versus-on-chain storage comparison
- [ ] Record evaluation results

### Week 8

- [ ] Freeze Student A code
- [ ] Prepare contribution summary
- [ ] Create registry and hybrid-storage diagrams
- [ ] Prepare demonstration steps
- [ ] Document limitations
- [ ] Record AI assistance
- [ ] Verify final tests
- [ ] Prepare backup demonstration evidence

---

## Definition of Done

A task is complete only when:

1. The implementation is understood by Student A.
2. The code compiles.
3. Relevant automated tests pass.
4. Existing tests continue to pass.
5. Security and privacy boundaries are preserved.
6. This file is updated.
7. Changes are reviewed before merging.

---

## AI Assistance Disclosure

Generative AI is used to:

- Explain Solidity, TypeScript and Hardhat syntax
- Suggest test scenarios
- Review code
- Assist with debugging
- Maintain development documentation

All AI-assisted work must be reviewed, understood, adapted and tested by the
student team.

The university's AI-use and disclosure requirements take priority over this
statement.

---

## Codex Progress-Update Procedure

After completing verified Student A work, Codex must:

1. Update `Last updated`.
2. Mark only verified tasks as complete.
3. Record the commands used for verification.
4. Update `Current Position` when a milestone changes.
5. Add a short entry to the progress log.
6. Never claim teammate work as Student A's contribution.
7. Show the user what was changed in this file.

---

## Progress Log

### 4 October 2026

- Student A registry implementation exists.
- Initial registry tests have passed.
- Combined `main` still requires final Week 2 verification.
- The next planned branch is `feature/token-eligibility-integration`.

### 4 October 2026 — remaining registry tests

- Added record-preservation and reapproval tests in `test/InvestorRegistry.ts`
  on `feature/token-eligibility-integration`.
- `./node_modules/.bin/hardhat test mocha test/InvestorRegistry.ts`: 18 passing.
- `./node_modules/.bin/hardhat test`: 31 passing (3 Solidity, 28 Mocha).
- `./node_modules/.bin/hardhat build`: succeeded; no contracts to compile.
- `./node_modules/.bin/tsc --noEmit`: failed with errors in the unchanged
  frontend files and `test/SukukToken.ts`; no registry test errors were reported.
- No installation or verification of the latest combined `main` was performed;
  Week 2 remains at final combined verification.

### 4 October 2026 — progress document reconciled

- Marked all registry behavior checks verified on the current feature branch.
- Updated Current Position and recorded that the planned branch already exists.
- Recorded the existing team token integration without claiming teammate work.
- Kept installation and combined `main` verification pending, along with
  unresolved TypeScript errors and the remaining Week 3 checks.

### 3 November 2026 — local fictional document approval demonstrated

- Reviewed `feature/token-eligibility-integration`; the fictional document UI
  and sample were committed as `15ddb9e`.
- Verification commands: `./node_modules/.bin/hardhat test` passed all 31 tests
  (18 registry tests included); `npm --prefix frontend run build` passed.
- `./node_modules/.bin/tsc --noEmit -p frontend/tsconfig.json` reported two
  existing ABI typing errors caused by `abi: unknown[]` in `frontend/src/main.ts`.
- User ran `npm run demo:node`, `npm run demo:deploy`, and `npm run demo:ui`,
  connected the local issuer wallet, and selected `frontend/fictional-investor-a.txt`.
- User confirmed the document approval flow displayed eligibility `Yes`,
  document hash `0xbb56b9cb38935d30169e11620bed083a03ef9b3564c69e4810dfd86655d57cce`,
  placeholder CID `fictional-cid-demo-a`, and approval time
  `03/11/2026, 8:11:49 PM` as shown in the browser.
- This is user-reported manual demonstration evidence; an independent comparison
  of the file hash against the saved record remains pending. No approval
  transaction hash was captured here.
- Week 4 is partially complete. The KYC API and API integration remain pending;
  real IPFS upload belongs to Week 5. A transfer to the newly approved wallet
  was explained but was not confirmed during this demonstration.

### 3 November 2026 — API removed from scope

- At the user's request, removed the KYC API and API integration from the active
  Week 4 checklist and deliverable.
- Retained the demonstrated browser hashing and direct MetaMask registry approval
  flow. No application backend is planned for this prototype.
- Independent hash comparison remains the next verification task; IPFS storage
  remains planned for Week 5. Earlier log entries describe the previous scope.

### 3 November 2026 — frontend revocation control

- Added Revoke eligibility to Investor eligibility review, using the wallet
  input without requiring a file. The handler validates the address and registry
  owner, checks eligibility, waits for the signed transaction, and rereads the
  saved record. Approval and revocation buttons are disabled during either action.
- Shared the saved-record display between approval and revocation. Existing
  Solidity contracts and teammate token functionality were not changed.
- `npm --prefix frontend run build` passed; `git diff --check` passed.
- `./node_modules/.bin/tsc --noEmit -p frontend/tsconfig.json` still reports
  the two existing ABI typing errors; no additional errors were reported.
- Manual MetaMask revocation verification remains pending. This change adds no
  backend API or IPFS upload.


### 3 November 2026 — pause after automatic Pinata integration

- User confirmed Week 4 revocation preserves document details and independently
  calculated SHA-256 matches the displayed record; Week 4 is complete.
- Implemented the minimal Pinata signing endpoint in `server/`, upload/hash helpers
  in `frontend/src/document-upload.ts`, and the approval UI integration. Added
  `.env.example`, `demo:api`, `test:upload`, Vite proxy, and setup documentation.
- Hashing, upload, MetaMask rejection, and blockchain failures have separate UI
  handling. Removed the synthetic-data approval shortcut; token functionality
  and Solidity contracts were preserved.
- Validation: 9 upload/API tests passed with mocked Pinata responses; all 31
  contract tests passed; Hardhat build and frontend build/type-check passed.
  No live Pinata upload was independently verified by the assistant.
- User reported configuring `.env` and completing the demo instructions. The
  precise live result and transaction hash remain unconfirmed in this record.
- No commit or push was performed by the assistant for this implementation.
- User is stopping work. Resume from Current Position above; Week 5 remains
  incomplete because encryption, retrieval verification, and modification
  detection are outstanding. Earlier log entries describe historical states.
