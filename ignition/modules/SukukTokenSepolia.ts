import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/** A's live InvestorRegistry on Sepolia (PR #7). */
const SEPOLIA_REGISTRY = "0xc1cd1781d874ED408717117f215F10C630048597";

const ONE_TOKEN = 10n ** 18n;
const DEFAULT_CAP = 1_000_000n * ONE_TOKEN;
const DEFAULT_MATURITY = 1798761600n; // 2026-12-31

/**
 * Deploys SukukToken only, pointed at the existing Sepolia registry.
 * Does not deploy a second InvestorRegistry.
 */
export default buildModule("SukukTokenSepoliaModule", (m) => {
  const owner = m.getAccount(0);
  const registry = m.getParameter("registry", SEPOLIA_REGISTRY);
  const sukukId = m.getParameter("sukukId", "TSUK-2026-01");
  const description = m.getParameter(
    "description",
    "Tokenized sukuk prototype",
  );
  const faceValuePerToken = m.getParameter("faceValuePerToken", 1000n);
  const maturityAt = m.getParameter("maturityAt", DEFAULT_MATURITY);
  const issuanceCap = m.getParameter("issuanceCap", DEFAULT_CAP);

  const token = m.contract("SukukToken", [
    "T-Sukuk",
    "TSUK",
    registry,
    owner,
    sukukId,
    description,
    faceValuePerToken,
    maturityAt,
    issuanceCap,
  ]);

  return { token };
});
