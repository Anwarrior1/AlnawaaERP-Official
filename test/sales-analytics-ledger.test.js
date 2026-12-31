"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");

test("only complete two-sided ledger coverage publishes unfiltered net in each posting period", async () => {
  const event = (id, gross, discount, returns, adjustments) => ({
    id, kind: "invoice", clientId: "client", gross, discount, returns, adjustments,
  });
  const sales = [
    event("manual-ar", "17.005", "0", "0", "0"), event("manual-sales", "20.003", "2.001", "1.003", "0"),
    event("automatic-sales", "65.000", "5.000", "5.000", "1.002"),
  ];
  function read(events, ledger, filters = {}) {
    const tx = { $executeRaw: async () => {}, $queryRaw: async strings =>
      strings.join(" ").includes("AS configured") ? [ledger] : events };
    return readSalesAnalytics({ $transaction: run => run(tx) },
      { from: "2026-01-01", to: "2026-01-31", view: "client", ...filters }, () => true);
  }
  const audit = { configured: true, complete: true, taxReady: true, debit: "14.006", credit: "102.008" };
  const period = await read(sales, audit);
  assert.equal(period.net, "88.002");
  assert.equal(period.rows[0].net, null);
  assert.equal((await read(sales, { ...audit, complete: false })).net, null);
  assert.equal((await read(sales, { ...audit, debit: "14.007", credit: "102.009" })).net, null);
  assert.equal((await read(sales, { ...audit, taxReady: false })).net, null);
  assert.equal((await read(sales, audit, { clientId: "client" })).net, null);
  const reversals = [event("sales-reversal", "-20.003", "-2.001", "-1.003", "0"),
    event("return-reversal", "0", "0", "-5.000", "0")];
  assert.equal((await read(reversals, { ...audit, debit: "20.003", credit: "8.004" })).net, "-11.999");
});
