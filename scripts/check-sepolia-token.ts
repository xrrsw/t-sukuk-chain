import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const address = ethers.getAddress(
    "0x75c9c79d3243eeb17046ce7d9a195ea88ffc3d67",
);

if (await ethers.provider.getCode(address) === "0x") {
    throw new Error("No contract found at this address.");
}

const token = await ethers.getContractAt("SukukToken", address);
const block = await ethers.provider.getBlock("latest");
if (!block) throw new Error("Latest block unavailable.");

console.log("Token:", address);
console.log("Owner:", await token.owner());
console.log("Registry:", await token.registry());
console.log("Sukuk ID:", await token.sukukId());

const maturity = await token.maturityAt();
console.log("Maturity (UTC):", new Date(Number(maturity) * 1000).toISOString(),);

try {
    const lifecycle = await token.lifecycleContract();
    
    console.log("Lifecycle:", lifecycle);
    console.log("Lifecycle configured:", lifecycle !== ethers.ZeroAddress,);
    console.log("Historical supply:", (await token.totalSupplyAt(block.number - 1)).toString(),);
    console.log("Historical owner balance:",
        (await token.balanceOfAt(await token.owner(), block.number - 1, )).toString(),);    
    console.log("Required lifecycle and snapshot read functions responded.");

} catch (error) {
    console.error("Compatibility check failed. This may be older token code or an RPC error.",);
    throw error;
}