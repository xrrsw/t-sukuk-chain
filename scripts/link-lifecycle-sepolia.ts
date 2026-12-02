import { network } from "hardhat";

const { ethers } = await network.create({ network: "sepolia" });

if ((await ethers.provider.getNetwork()).chainId !== 11155111n) {
    throw new Error("Expected Sepolia.");
}

const tokenAddress ="0x75c9c79d3243eeb17046ce7d9a195ea88ffc3d67";
const lifecycleAddress ="0xd1d1d626939acc6c4b44b95c33c7334a2781d1c7";
const [signer] = await ethers.getSigners();
const token = await ethers.getContractAt("SukukToken", tokenAddress);
const lifecycle = await ethers.getContractAt("SukukLifecycle", lifecycleAddress,);
const owner = await token.owner();

if (signer.address.toLowerCase() !== owner.toLowerCase()) {
    throw new Error("Use the token-owner wallet.");
}

if ((await lifecycle.token()).toLowerCase() !== tokenAddress.toLowerCase()) {
    throw new Error("Lifecycle references a different token.");
}

if ((await lifecycle.owner()).toLowerCase() !== owner.toLowerCase()) {
    throw new Error("Unexpected lifecycle owner.");
}

const current = await token.lifecycleContract();

if (current.toLowerCase() === lifecycleAddress.toLowerCase()) {
    console.log("Already linked correctly.");
} else {
    if (current !== ethers.ZeroAddress) {
        throw new Error(`Already linked to another lifecycle: ${current}`);
    }

    const transaction = await token.setLifecycleContract(lifecycleAddress);
    console.log("Transaction:", transaction.hash);

    await transaction.wait();

    if ((await token.lifecycleContract()).toLowerCase() !== lifecycleAddress.toLowerCase()) {
        throw new Error("Link verification failed.");
    }
    
    console.log("Lifecycle linked successfully.");
}