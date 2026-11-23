import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("InvestorRegistryModule", (m) => {
  const deployer = m.getAccount(0);
  const registry = m.contract("InvestorRegistry", [deployer], { from: deployer });

  return { registry };
});
