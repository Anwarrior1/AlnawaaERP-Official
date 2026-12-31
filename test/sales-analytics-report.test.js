"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");

const filters = { from: "2026-01-01", to: "2026-01-31", view: "product" };
const invoice = { id: "journal-a", saleId: "sale-a", kind: "invoice", clientId: "client-a", clientName: "Recorded client",
  representativeId: null, representativeName: null, gross: "20.003", discount: "0.000", returns: "0.000",
  lines: [{ productId: "batch-a", productName: "Recorded product", category: "Recorded category", amount: "20.003" }] };
const report = (rows, input = filters) => readSalesAnalytics({ $transaction: work => work({
  $executeRaw: () => {}, $queryRaw: () => rows,
}) }, input, () => true);

test("product totals retain exact posted face value while document concessions stay separate", async () => {
  const result = await report([invoice, { ...invoice, id: "journal-b", kind: "return", gross: "0", returns: "3.002" }]);
  assert.equal(result.rows[0].gross, "20.003");
  assert.equal(result.rows[0].returns, null);
  assert.equal(result.rows[0].quantity, null);
  assert.equal(result.rows[0].net, null);
  assert.equal(result.documentAdjustments.returns, "3.002");
  assert.equal(result.net, null);
});

test("client reporting sums signed reversals and keeps an explicitly selected unknown representative", async () => {
  const result = await report([invoice, { ...invoice, id: "journal-b", gross: "-20.003" }], { ...filters, view: "client", representativeId: "unknown" });
  assert.equal(result.rows[0].gross, "0.000");
  assert.equal(result.rows[0].id, "client-a");
  assert.equal(result.net, null);
});

test("legacy invoice face value stays in the unknown product group and incomplete line amounts never allocate", async () => {
  const result = await report([{ ...invoice, lines: [{ ...invoice.lines[0], amount: "1.000" }] }], { ...filters, productId: "unknown" });
  assert.equal(result.rows[0].id, null);
  assert.equal(result.rows[0].gross, "20.003");
  assert.equal(result.documentAdjustments, null);
});

test("validates dates, drill filters and warehouse scope and rejects unauthorized reads before selecting", async () => {
  await assert.rejects(report([], { ...filters, warehouseId: "unverified-site" }), { statusCode: 400 });
  await assert.rejects(report([], { ...filters, from: "2026-02-30" }), { statusCode: 400 });
  const tx = { $executeRaw: () => {}, $queryRaw: () => assert.fail("Report rows must remain unread") };
  await assert.rejects(readSalesAnalytics({ $transaction: work => work(tx) }, filters, () => false), { statusCode: 403 });
});

test("withholds truncated samples and fails on duplicate or malformed monetary evidence", async () => {
  const overflow = await report(Array(1001).fill(invoice));
  assert.equal(overflow.rows, null);
  assert.equal(overflow.coverage, "event-limit-exceeded");
  await assert.rejects(report([invoice, invoice]), { statusCode: 500 });
  await assert.rejects(report([{ ...invoice, gross: 20 }]), { statusCode: 500 });
});
