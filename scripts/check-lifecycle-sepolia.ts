import fs from "node:fs";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });
const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const deployment = JSON.parse(fs.readFileSync("deployments/sepolia-lifecycle.json", "utf8"),);

if (deployment.chainId !== 11155111) {
    throw new Error("Deployment record is not for Sepolia.");
}

const token = await ethers.getContractAt("SukukToken", deployment.token,);
const lifecycle = await ethers.getContractAt("SukukLifecycle", deployment.lifecycle,);
const [wallet] = await ethers.getSigners();
if (!wallet) throw new Error("No wallet configured.");

const registry = new ethers.Contract(await token.registry(), ["function isEligible(address) view returns (bool)"], ethers.provider,);

// Pin reads to one block for a consistent result.
const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

const options = { blockTag: block.number };
const linkedAddress = await token.lifecycleContract(options);
const lifecycleToken = await lifecycle.token(options);
const tokenOwner = await token.owner(options);
const lifecycleOwner = await lifecycle.owner(options);

if (lifecycleToken.toLowerCase() !== deployment.token.toLowerCase()) {
    throw new Error("Lifecycle references an unexpected token.");
}

const maturity = await token.maturityAt(options);
const balance = await token.balanceOf(wallet.address, options);
const decimals = await token.decimals(options);

console.log("Checked block:", block.number);
console.log("Wallet:", wallet.address);
console.log("Token:", deployment.token);
console.log("Lifecycle:", deployment.lifecycle);
console.log("Token owner:", tokenOwner);
console.log("Lifecycle owner:", lifecycleOwner);
console.log("Linked correctly:", linkedAddress.toLowerCase() === deployment.lifecycle.toLowerCase(),);
console.log("Current token lifecycle:", linkedAddress);
console.log("Your investor eligibility:", await registry.isEligible(wallet.address, options),);
console.log("Your token balance:", ethers.formatUnits(balance, decimals), "TSUK", );
console.log("Total token supply:", ethers.formatUnits(await token.totalSupply(options), decimals), "TSUK",);
console.log("Principal reserve:", ethers.formatEther(await lifecycle.principalReserve(options)), "Sepolia ETH",);
console.log("Distribution count:", (await lifecycle.distributionCount(options)).toString(),);
console.log("Oracle receiver:", await lifecycle.oracleReceiver(options),);
console.log("Maturity (UTC):", new Date(Number(maturity) * 1000).toISOString(),);
console.log("Matured:", BigInt(block.timestamp) >= maturity);