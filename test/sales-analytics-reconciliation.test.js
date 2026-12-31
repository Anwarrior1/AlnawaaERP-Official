"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");

test("documents with no line allocation remain unallocated and filter choices come from report evidence", async () => {
  const invoice = { id: "posting", kind: "invoice", clientId: "c-1", clientName: "Client",
    representativeId: "r-1", representativeName: "Representative", gross: "102.008", discount: "7.001",
    returns: "0", adjustments: "0", lines: [{ productId: "p-1", productName: "Product", category: "Category", amount: "102.008" }] };
  const movements = [invoice, { ...invoice, id: "external-credit", kind: "adjustment", gross: "0",
    discount: "0", returns: "0", adjustments: "1.002", lines: null }];
  const prisma = { $transaction: work => work({ $executeRaw: async () => {}, $queryRaw: async () => movements }) };
  const scope = { from: "2026-01-01", to: "2026-01-31", view: "product" };
  const report = await readSalesAnalytics(prisma, scope, () => true);
  assert.deepEqual(report.choices.Products, [{ id: "p-1", label: "Product" }]);
  assert.deepEqual(report.choices.Clients, [{ id: "c-1", label: "Client" }]);
  assert.deepEqual(report.choices.Categories, [{ id: "Category", label: "Category" }]);
  assert.deepEqual(report.choices.Reps, [{ id: "r-1", label: "Representative" }]);
  assert.equal(report.rows[0].adjustments, null);
  assert.equal(report.documentAdjustments.adjustments, "1.002");
  assert.equal(report.net, null);
  const filtered = await readSalesAnalytics(prisma, { ...scope, productId: "other" }, () => true);
  assert.deepEqual(filtered.choices.Clients, []);
  assert.deepEqual(filtered.rows, []);
  assert.equal(filtered.documentAdjustments, null);
});
