// Fictional distribution data for the prototype.
// Amounts are in wei, stored as strings to preserve precision.
// This API supplies data only; it does not send funds.

import { error } from "console";

const distributions = [{
    periodId: "DEMO-PERIOD-001",
    sukukId: "TSUK-2026-01",
    totalProfitWei: "10000000000000000",
    currency: "TEST_ETH",
    fictional: true,
}, {
    periodId: "DEMO-PERIOD-002",
    sukukId: "TSUK-2026-01",
    totalProfitWei: "20000000000000000",
    currency: "TEST_ETH",
    fictional: true,
}];

export function handleDistributionRequest(req, res) {
    const url = new URL(req.url, "http://localhost");

    if(url.pathname !== "/api/distributions" && !url.pathname.startsWith("/api/distributions/")) {
        return false;
    }

    const json = (status, body ) => {
        res.writeHead(status, {"Content-Type": "application/json",
            "Cache-Control": "no-store", });
        res.end(JSON.stringify(body));
    };

    if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        json(405, { error: "Use GET." });
        return true;
    }

    if (url.pathname === "/api/distributions") {
        json(200, { fictional: true, distributions });
        return true;
    }

    const periodId = url.pathname.slice("/api/distributions/".length);
    const distribution = distributions.find((item) => item.periodId === periodId,);

    if (!distribution) {
        json(404, { error: "Distribution not found." });
        return true;
    }

    json(200, distribution);
    return true;
}