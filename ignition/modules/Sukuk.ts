import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const ONE_TOKEN = 10n ** 18n;
const DEFAULT_CAP = 1_000_000n * ONE_TOKEN;
const DEFAULT_MATURITY = 1798761600n; // 2026-12-31

export default buildModule("SukukModule", (m) => {
  const owner = m.getAccount(0);
  const sukukId = m.getParameter("sukukId", "TSUK-2026-01");
  const description = m.getParameter(
    "description",
    "Tokenized sukuk prototype",
  );
  const faceValuePerToken = m.getParameter("faceValuePerToken", 1000n);
  const maturityAt = m.getParameter("maturityAt", DEFAULT_MATURITY);
  const issuanceCap = m.getParameter("issuanceCap", DEFAULT_CAP);

  const registry = m.contract("InvestorRegistry", [owner]);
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

  return { registry, token };
});
