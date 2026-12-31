"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { Prisma } = require("@prisma/client");
const { readClientInvoiceFaceValues } = require("../lib/sales-analytics");

const input = { from: "2024-02-29", to: "2024-03-02" };
const authorize = async () => true;

function invoice(sourceId, customerId, amount, source = "sales") {
  const evidence = { kind: "invoice", customerId, amount: new Prisma.Decimal(amount) };
  return {
    id: `journal-${sourceId}`,
    sourceClaim: { sourceId },
    salesPrimary: source === "sales" ? { ...evidence, status: "posted", saleId: sourceId, grossAmount: evidence.amount } : null,
    receivableDocument: source === "sales" || source === "ar" ? { ...evidence, sourceType: "sale", sourceId } : null,
  };
}

function fixture(rows = []) {
  const calls = [];
  const tx = {
    $executeRaw: async ([sql]) => { calls.push(["sql", sql]); },
    journalEntry: { findMany: async query => { calls.push(["find", query]); return rows; } },
  };
  return {
    calls, tx,
    prisma: { $transaction: async (work, options) => { calls.push(["transaction", options]); return work(tx); } },
  };
}

test("validates literal dates and filters before touching storage", async () => {
  const { prisma, calls } = fixture();
  for (const filters of [null, [], {}, { ...input, from: "2023-02-29" }, { ...input, from: "0000-01-01" },
    { ...input, to: "2024-02-28" }, { ...input, to: "2025-03-01" }, { ...input, from: "2024-02-29T00:00:00Z" },
    { ...input, clientId: ["client-a"] }, { ...input, clientId: "client-a%2F" }, { ...input, clientId: undefined },
    ...["productId", "category", "warehouseId", "repId", "limit"].map(key => ({ ...input, [key]: "anything" }))]) {
    await assert.rejects(readClientInvoiceFaceValues(prisma, filters, authorize), { statusCode: 400 });
  }
  assert.deepEqual(calls, []);
});

test("requires caller authorization in the same read-only snapshot before selecting invoices", async () => {
  const { prisma, tx, calls } = fixture();
  await assert.rejects(readClientInvoiceFaceValues(prisma, input), { statusCode: 403 });
  assert.deepEqual(calls, []);
  for (const answer of [false, undefined, "yes"]) {
    await assert.rejects(readClientInvoiceFaceValues(prisma, { ...input, clientId: "client-a" }, async (snapshot, filters) => {
      assert.equal(snapshot, tx);
      assert.deepEqual(filters, { ...input, clientId: "client-a" });
      assert.equal(Object.isFrozen(filters), true);
      assert.deepEqual(calls.map(([kind]) => kind), ["transaction", "sql"]);
      return answer;
    }), { statusCode: 403 });
    assert.equal(calls.some(([kind]) => kind === "find"), false);
    calls.length = 0;
  }
});

test("selects a bounded canonical posted-original invoice set with literal client and UTC posting dates", async () => {
  const { prisma, calls } = fixture();
  await readClientInvoiceFaceValues(prisma, { ...input, clientId: "client-a" }, authorize);
  assert.deepEqual(calls[0], ["transaction", { isolationLevel: "RepeatableRead", timeout: 5000 }]);
  assert.deepEqual(calls[1], ["sql", "SET TRANSACTION READ ONLY"]);
  const [kind, query] = calls[2];
  assert.equal(kind, "find");
  assert.equal(query.take, 1001);
  assert.deepEqual(query.orderBy, [{ postingDate: "asc" }, { id: "asc" }]);
  assert.deepEqual(query.where, {
    companyId: "default",
    sourceType: "sale",
    status: "posted",
    originalJournalId: null,
    reversal: { is: null },
    sourceClaim: { is: { sourceType: "sale" } },
    postingDate: { gte: new Date("2024-02-29T00:00:00Z"), lte: new Date("2024-03-02T00:00:00Z") },
    OR: [
      { salesPrimary: { is: { kind: "invoice", status: "posted", customerId: "client-a" } } },
      { salesPrimary: { is: null }, receivableDocument: { is: { kind: "invoice", sourceType: "sale", customerId: "client-a" } } },
    ],
  });
});

test("aggregates exact invoice face values by client and counts shared AR evidence only once", async () => {
  const cash = invoice("sale-c", "client-a", "2.005");
  cash.salesPrimary.amount = new Prisma.Decimal("1.005");
  cash.receivableDocument = null;
  const { prisma } = fixture([
    invoice("sale-a", "client-z", "0.013", "ar"),
    invoice("sale-b", "client-a", "99999999999.999"),
    cash,
    invoice("sale-d", "client-a", "0.001", "ar"),
  ]);
  const report = await readClientInvoiceFaceValues(prisma, input, authorize);
  assert.equal(report.basis, "currently-unreversed-posted-ac05-ac08-invoice-face-value");
  assert.equal(report.currency, "LYD");
  assert.deepEqual(report.rows, [
    { clientId: "client-a", invoiceCount: 3, invoiceFaceValue: "100000000002.005" },
    { clientId: "client-z", invoiceCount: 1, invoiceFaceValue: "0.013" },
  ]);
  assert.deepEqual(report.invoiceFaceValue, { status: "available", amount: "100000000002.018" });
  assert.deepEqual(report.netSales, { status: "unavailable", amount: null, reason: "returns-and-adjustments-not-reconciled" });
});

test("uses exact decimal aggregation above safe integer thousandths", async () => {
  const { prisma } = fixture(Array.from({ length: 1000 }, (_, i) => invoice(`sale-${i}`, "client-a", "99999999999.999")));
  const report = await readClientInvoiceFaceValues(prisma, input, authorize);
  assert.equal(report.invoiceFaceValue.amount, "99999999999999.000");
});

test("withholds overflow instead of returning plausible partial totals and keeps empty distinct", async () => {
  const overflow = fixture(Array.from({ length: 1001 }, (_, i) => invoice(`sale-${i}`, "client-a", "1")));
  const report = await readClientInvoiceFaceValues(overflow.prisma, input, authorize);
  assert.equal(report.rows, null);
  assert.deepEqual(report.invoiceFaceValue, { status: "unavailable", amount: null, reason: "invoice-limit-exceeded" });
  const empty = await readClientInvoiceFaceValues(fixture().prisma, input, authorize);
  assert.deepEqual(empty.rows, []);
  assert.deepEqual(empty.invoiceFaceValue, { status: "available", amount: "0.000" });
  assert.equal(empty.netSales.amount, null);
});

test("fails closed on duplicate or conflicting source evidence and inexact amounts", async () => {
  const first = invoice("sale-a", "client-a", "5");
  const conflict = invoice("sale-b", "client-a", "5");
  conflict.receivableDocument.customerId = "client-b";
  const malformed = invoice("sale-c", "client-a", "5", "ar");
  malformed.receivableDocument.amount = 5;
  const wrongSource = invoice("sale-d", "client-a", "5", "ar");
  wrongSource.receivableDocument.sourceId = "sale-e";
  for (const rows of [[first, first], [conflict], [malformed], [wrongSource]]) {
    await assert.rejects(readClientInvoiceFaceValues(fixture(rows).prisma, input, authorize), { statusCode: 500 });
  }
});
