"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { salesAnalyticsResponse } = require("../lib/sales-analytics-http");

test("download bound to a displayed report fails closed when posted values change", async () => {
  let gross = "20.003";
  const prisma = { $transaction: work => work({
    $executeRaw: async () => {},
    session: { findUnique: async () => ({ userId: "admin", expiresAt: new Date("2100-01-01") }) },
    user: { findUnique: async () => ({ role: "Admin", status: "Active" }) },
    $queryRaw: async sql => sql.join(" ").includes("ac_access") ? [{ allowed: true }]
      : [{ id: "invoice", kind: "invoice", gross, discount: "0", returns: "0", adjustments: "0" }],
  }) };
  const scope = new URLSearchParams({ from: "2026-01-01", to: "2026-01-31", view: "product" });
  const identity = { userId: "admin", tokenHash: "synthetic" };
  const report = await salesAnalyticsResponse(prisma, scope, identity);
  assert.match(report.body.reportVersion, /^[a-f0-9]{64}$/);
  const download = new URLSearchParams({ ...Object.fromEntries(scope), locale: "en", format: "xlsx", reportVersion: report.body.reportVersion });
  const match = await salesAnalyticsResponse(prisma, download, { ...identity, exporting: true });
  assert.match(match.body.toString(), /20\.003/);
  gross = "25.005";
  await assert.rejects(salesAnalyticsResponse(prisma, download, { ...identity, exporting: true }), { statusCode: 409 });
});
