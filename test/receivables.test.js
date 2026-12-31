"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateReceivables, customerStatement } = require("../lib/receivables");
const invoice = (id, amount, extra = {}) => ({ id, customerId: "c1", kind: "invoice", date: "2026-01-01", dueDate: "2026-01-31", amount, ...extra });
const payment = (id, amount, extra = {}) => ({ id, customerId: "c1", kind: "payment", date: "2026-02-01", amount, ...extra });
const allocate = (creditId, debitId, amount, extra = {}) => ({ id: `${creditId}-${debitId}`, creditId, debitId, amount, date: "2026-02-01", ...extra });
const calculate = (documents, allocations = [], asOf = "2026-02-15") => calculateReceivables({ documents, allocations, asOf });

test("AR unpaid, full and partial settlement are computed from allocations", () => {
  const docs = [invoice("unpaid", "100"), invoice("full", "100"), invoice("partial", "100"), payment("p1", "100"), payment("p2", "30")];
  const report = calculate(docs, [allocate("p1", "full", "100"), allocate("p2", "partial", "30")]);
  assert.deepEqual(report.openItems.map(row => [row.id, row.outstanding, row.settlement]), [["unpaid", "100.000", "unpaid"], ["full", "0.000", "settled"], ["partial", "70.000", "partial"]]);
  assert.equal(report.balance, "170.000");
});
test("AR multiple receipts and one receipt allocated across invoices are counted once", () => {
  const docs = [invoice("i1", "100"), invoice("i2", "100"), payment("p1", "120"), payment("p2", "80")];
  const allocations = [allocate("p1", "i1", "70"), allocate("p1", "i2", "50"), allocate("p2", "i1", "30"), allocate("p2", "i2", "50")];
  const report = calculate(docs, allocations);
  assert.equal(report.balance, "0.000"); assert.ok(report.openItems.every(row => row.settlement === "settled"));
  assert.equal(customerStatement({ documents: docs, customerId: "c1", from: "2026-01-01", to: "2026-02-15" }).totals.credit, "200.000");
});
test("AR credit notes and approved debit/credit adjustments affect the customer once", () => {
  const docs = [invoice("i1", "100"), payment("cn1", "20", { kind: "credit-note" }),
    invoice("da1", "5", { kind: "debit-adjustment" }), payment("ca1", "3", { kind: "credit-adjustment" })];
  const report = calculate(docs, [allocate("cn1", "i1", "20"), allocate("ca1", "i1", "3")]);
  assert.equal(report.balance, "82.000"); assert.equal(report.openItems[0].outstanding, "77.000");
});
test("AR aging uses due dates, separates missing due dates and unapplied credit", () => {
  const docs = [invoice("current", "1", { dueDate: "2026-02-15" }), invoice("d30", "2", { dueDate: "2026-01-16" }),
    invoice("d31", "3", { dueDate: "2026-01-15" }), invoice("d61", "4", { dueDate: "2025-12-16" }),
    invoice("d91", "5", { dueDate: "2025-11-16" }), invoice("unknown", "6", { dueDate: null }), payment("prepay", "7")];
  const report = calculate(docs);
  assert.deepEqual(report.aging, { current: "1.000", days1to30: "2.000", days31to60: "3.000", days61to90: "4.000", days91plus: "5.000", unknownDueDate: "6.000" });
  assert.equal(report.unappliedCredit, "7.000"); assert.equal(report.balance, "14.000");
});
test("AR statements carry opening balances and ignore future documents and allocations", () => {
  const docs = [invoice("i1", "100"), payment("p1", "30"), payment("future", "100", { date: "2026-03-01" })];
  const result = customerStatement({ documents: docs, customerId: "c1", from: "2026-02-01", to: "2026-02-28" });
  assert.equal(result.openingBalance, "100.000"); assert.equal(result.totals.credit, "30.000"); assert.equal(result.closingBalance, "70.000");
  const report = calculate(docs, [allocate("p1", "i1", "30", { date: "2026-03-01" })]);
  assert.equal(report.openItems[0].outstanding, "100.000"); assert.equal(report.unappliedCredit, "30.000");
});
test("AR rejects duplicate documents/allocations, over-allocation and cross-customer allocation", () => {
  const docs = [invoice("i1", "100"), payment("p1", "30")];
  for (const [documents, allocations] of [[docs.concat(docs[0]), []], [docs, [allocate("p1", "i1", "31")]],
    [docs, [allocate("p1", "i1", "10"), allocate("p1", "i1", "10")]],
    [[docs[0], { ...docs[1], customerId: "c2" }], [allocate("p1", "i1", "10")]]]) {
    assert.throws(() => calculate(documents, allocations));
  }
});


test("AR reversed statement movements link to the reversal journal and preserve the original reference", () => {
  const doc = invoice("i1", "100", { reversedOn: "2026-02-01", journalEntryId: "j1", journalHref: "/api/journals/j1", reversalJournalId: "r1" });
  const statement = customerStatement({ documents: [doc], customerId: "c1", from: "2026-02-01", to: "2026-02-15" });
  assert.equal(statement.openingBalance, "100.000"); assert.equal(statement.closingBalance, "0.000");
  assert.equal(statement.transactions[0].journalHref, "/api/journals/r1");
  assert.equal(statement.transactions[0].originalJournalHref, "/api/journals/j1");
  assert.equal(calculate([doc]).balance, "0.000");
});
