import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });
const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const [wallet] = await ethers.getSigners();
if (!wallet) throw new Error("No deployment wallet configured.");

console.log("Chain ID:", chain.chainId.toString());
console.log("Wallet:", wallet.address);
console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(wallet.address)), "Sepolia ETH",);