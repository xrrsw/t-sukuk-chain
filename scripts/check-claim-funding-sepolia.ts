import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

if ((await ethers.provider.getNetwork()).chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const lifecycle = await ethers.getContractAt("SukukLifecycle", "0xd1d1D626939AcC6C4b44b95c33C7334a2781d1C7",);

const funded = await lifecycle.periodUsed(ethers.id("SEPOLIA-CLAIM-EVALUATION-002"),);

console.log("Evaluation period funded:", funded);