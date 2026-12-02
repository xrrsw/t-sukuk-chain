# Hardhat 3 Project (`mocha` and `ethers`)

This project showcases a Hardhat 3 project using `mocha` for tests and the `ethers` library for Ethereum interactions.


## Project Overview

This example project includes:

- A simple Hardhat configuration file.
- Foundry-compatible Solidity unit tests.
- TypeScript integration tests using `mocha` and ethers.js
- Examples demonstrating how to connect to different types of networks, including locally simulating OP mainnet.

## Usage

### Running Tests

To run all the tests in the project, execute the following command:

```shell
npx hardhat test
```

You can also selectively run the Solidity or `mocha` tests:

```shell
npx hardhat test solidity
npx hardhat test mocha
```

### Make a deployment to Sepolia

This project includes an example Ignition module to deploy the contract. You can deploy this module to a locally simulated chain or to Sepolia.

To run the deployment to a local chain:

```shell
npx hardhat ignition deploy ignition/modules/Counter.ts
```

To run the deployment to Sepolia, you need an account with funds to send the transaction. The provided Hardhat configuration includes a Configuration Variable called `SEPOLIA_PRIVATE_KEY`, which you can use to set the private key of the account you want to use.

You can set the `SEPOLIA_PRIVATE_KEY` variable using the `hardhat-keystore` plugin or by setting it as an environment variable.

To set the `SEPOLIA_PRIVATE_KEY` config variable using `hardhat-keystore`:

```shell
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

After setting the variable, you can run the deployment with the Sepolia network:

```shell
npx hardhat ignition deploy --network sepolia ignition/modules/Counter.ts
```

## Automatic fictional-document approval (Pinata)

Use Node 22.18+ or Node 24. Copy `.env.example` to `.env` in the repository root,
then set `PINATA_JWT` to your Pinata API JWT and `PINATA_GATEWAY` to your gateway
hostname (for example, your dedicated `*.mypinata.cloud` hostname). Both are
server-only settings. Never use `VITE_` prefixes or commit credentials. `.env`
is already ignored by Git. The JWT needs permission to create signed uploads.

Run these from the repository root:

1. `npm run demo:node` — leave running.
2. In a second terminal, `npm run demo:deploy` — wait for completion.
3. `npm run demo:api` — leave running; loads the root `.env`.
4. In another terminal, `npm run demo:ui` — open http://localhost:5173.

Connect the issuer wallet. Under Investor eligibility review, enter an
unapproved wallet, select a non-empty fictional `.txt` file (maximum 100,000
bytes), confirm it contains fictional data only, and click Approve investor.
The browser hashes the original bytes, requests a signed URL, uploads directly
to public IPFS, then asks MetaMask to approve the hash and returned CID on-chain.
The UI shows eligibility, hash, CID, approval time, and transaction hash.
The upload sends the selected filename to Pinata. Files with identical bytes
receive the same CID under the same IPFS settings, even with different filenames.

The API binds to loopback port 3001; Vite proxies `/api`. It accepts only the
local UI origins, limits requests, and asks Pinata for text-only upload URLs
that expire after 60 seconds with a 100 KB size cap. This is a local prototype,
not an authenticated public service: add server-side administrator authentication
before hosting it or exposing the endpoint. `PINATA_GATEWAY` is validated only
on the server and reserved for retrieval; uploading uses Pinata's upload API.

Files in this flow are **not encrypted** and are publicly retrievable by CID.
Use fictional content only. An upload may remain pinned even if MetaMask is
rejected or the blockchain transaction fails. Check the displayed transaction
hash before retrying after a confirmation failure; manage unused pins in Pinata.
Transaction hashes are displayed for the current session, not stored in the registry.

Verification: `npm run test:upload`, `npm --prefix frontend run build`,
`./node_modules/.bin/tsc --noEmit -p frontend/tsconfig.json`, and `npm test`.
Upload tests use mocked Pinata responses; complete a live approval with your own
credentials, compare `shasum -a 256 frontend/fictional-investor-a.txt` with the UI,
and verify the real CID in Pinata. Test a rejected MetaMask prompt as well.

API reference: https://docs.pinata.cloud/api-reference/endpoint/create-signed-upload-url
