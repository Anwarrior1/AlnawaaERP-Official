"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculatePayables, supplierStatement } = require("../lib/payables");
const doc = (id, kind, amount, date = "2026-01-01", extra = {}) => ({ id, kind, supplierId: "s1", amount, date, dueDate: "2026-01-31", journalEntryId: `j-${id}`, journalHref: `/api/journals/j-${id}`, ...extra });
const data = () => ({ documents: [doc("i1", "invoice", "100.001"), doc("i2", "invoice", "50.000"), doc("p1", "payment", "70.001", "2026-02-01"),
  doc("n1", "debit-note", "10", "2026-02-02"), doc("a1", "credit-adjustment", "5", "2026-02-02"), doc("a2", "debit-adjustment", "2", "2026-02-02")],
  allocations: [{ id: "a", paymentId: "p1", invoiceId: "i1", amount: "50.001", date: "2026-02-01" }, { id: "b", paymentId: "p1", invoiceId: "i2", amount: "20", date: "2026-02-01" },
    { id: "c", paymentId: "n1", invoiceId: "i1", amount: "10", date: "2026-02-02" }], asOf: "2026-02-28" });
test("AP partial and split allocations, debit notes and approved adjustments use exact thousandths", () => {
  const report = calculatePayables(data());
  assert.equal(report.balance, "73.000"); assert.equal(report.openItems.find(row => row.id === "i1").outstanding, "40.000");
  assert.equal(report.openItems.find(row => row.id === "i2").outstanding, "30.000");
  assert.equal(report.openItems.find(row => row.id === "a1").kind, "credit-adjustment");
  assert.equal(report.payments.find(row => row.id === "n1").kind, "debit-note");
  assert.equal(report.unappliedDebit, "2.000"); assert.equal(report.aging.days1to30, "75.000");
  assert.ok(report.openItems.every(row => row.supplierId === "s1" && !("customerId" in row)));
});
test("AP statements present invoices as credits, payments as debits and credit-normal balances", () => {
  const statement = supplierStatement({ ...data(), supplierId: "s1", from: "2026-02-01", to: "2026-02-28" });
  assert.equal(statement.openingBalance, "150.001"); assert.equal(statement.totals.credit, "5.000"); assert.equal(statement.totals.debit, "82.001");
  assert.equal(statement.closingBalance, "73.000"); assert.equal(statement.transactions.find(row => row.id === "p1").debit, "70.001");
  assert.equal(statement.transactions.find(row => row.id === "a1").credit, "5.000");
});
test("AP aging preserves missing due dates and splits current and overdue invoices", () => {
  const report = calculatePayables({ documents: [doc("a", "invoice", "10", "2026-01-01", { dueDate: null }), doc("b", "invoice", "20", "2026-01-01", { dueDate: "2026-02-28" }),
    doc("c", "invoice", "30", "2026-01-01", { dueDate: "2026-01-01" })], asOf: "2026-02-28" });
  assert.equal(report.aging.unknownDueDate, "10.000"); assert.equal(report.aging.current, "20.000"); assert.equal(report.aging.days31to60, "30.000");
});
test("AP reversal reopens settlement on its posting date and preserves supplier statement history", () => {
  const input = data(); input.documents.find(row => row.id === "p1").reversedOn = "2026-02-15";
  input.documents.find(row => row.id === "p1").reversalJournalId = "reversal-j";
  assert.equal(calculatePayables({ ...input, asOf: "2026-02-14" }).balance, "73.000");
  assert.equal(calculatePayables(input).balance, "143.001");
  const reversal = supplierStatement({ ...input, supplierId: "s1", from: "2026-02-01", to: "2026-02-28" }).transactions.find(row => row.isReversal);
  assert.equal(reversal.credit, "70.001"); assert.equal(reversal.journalHref, "/api/journals/reversal-j");
});
test("AP rejects over-allocation and cross-supplier allocations", () => {
  const input = data(); input.allocations.push({ id: "over", paymentId: "p1", invoiceId: "i2", amount: "1", date: "2026-02-02" });
  assert.throws(() => calculatePayables(input), /exceeds/);
  const other = data(); other.documents[0].supplierId = "other";
  assert.throws(() => calculatePayables(other), /relationship/);
});
test("AP aggregate balances remain exact beyond JavaScript safe integer thousandths", () => {
  const documents = Array.from({ length: 200 }, (_, index) => doc(`large-${index}`, "invoice", "99999999999.999"));
  assert.equal(calculatePayables({ documents, asOf: "2026-02-28" }).balance, "19999999999999.800");
});
