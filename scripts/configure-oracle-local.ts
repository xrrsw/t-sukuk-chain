import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create({network: "localhost",});

const chain = await ethers.provider.getNetwork();
if (chain.chainId !== 31337n) {
    throw new Error("Hardhat Local only.");
}

const contracts = JSON.parse(await readFile("frontend/public/contracts.json", "utf8"),);
const deployment = JSON.parse(await readFile("sukuk-oracle/local-deployment.json", "utf8"),);

if (deployment.mode !== "local-mock" || deployment.chainId !== 31337 ||
    Number(contracts.chainId) !== 31337 || deployment.token.toLowerCase() !== 
    contracts.token.address.toLowerCase()) {
        throw new Error("Deployment files do not match.");
}

const lifecycle = await ethers.getContractAt("SukukLifecycle",contracts.lifecycle.address,);
const receiver = await ethers.getContractAt("SukukOracleReceiver", deployment.receiver, );

if ((await lifecycle.token()).toLowerCase() !== deployment.token.toLowerCase() ||
    (await receiver.forwarder()).toLowerCase() !== deployment.forwarder.toLowerCase() ||
    (await receiver.expectedWorkflowId()) !== deployment.workflowId) {
        throw new Error("Contract configuration does not match.");
}

const current = await lifecycle.oracleReceiver();

if (current === ethers.ZeroAddress) {
    const tx = await lifecycle.configureOracleReceiver(deployment.receiver,);
    await tx.wait();
} else if (current.toLowerCase() !== deployment.receiver.toLowerCase()) {
    throw new Error("A different receiver is already configured.");
}

const configured = await lifecycle.oracleReceiver();
if (configured.toLowerCase() !== deployment.receiver.toLowerCase()) {
    throw new Error("Receiver verification failed.");
}

console.log("Oracle receiver configured:", configured);
console.log("New distributions now require a matching stored report.");