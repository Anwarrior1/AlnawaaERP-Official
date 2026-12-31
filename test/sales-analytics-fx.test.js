"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");

test("frozen FX basis is disclosed without converting a second time or treating adoption as another sale", async () => {
  const rows = [
    { id: "external", kind: "invoice", gross: "400.000", discount: "0", returns: "0", adjustments: "0",
      currencyCode: "USD", rate: "4.000000000000" },
    { id: "adoption", kind: "adjustment", gross: "0", discount: "0", returns: "0", adjustments: "60.000",
      currencyCode: "LYD", rate: "1.000000000000" },
  ];
  const tx = { $executeRaw: async () => {}, $queryRaw: async strings => {
    if (strings.join(" ").includes("AS configured")) return [{ configured: false }];
    assert.match(strings.join(" "), /tc-recognize/);
    return rows;
  } };
  const report = await readSalesAnalytics({ $transaction: work => work(tx) }, { from: "2026-01-01", to: "2026-01-31", view: "client" }, () => true);
  assert.equal(report.rows[0].gross, "400.000");
  assert.equal(report.rows[0].adjustments, "60.000");
  assert.equal(report.currency, "LYD");
  assert.deepEqual(report.frozenRates, [{ currencyCode: "LYD", rate: "1.000000000000" }, { currencyCode: "USD", rate: "4.000000000000" }]);
});
