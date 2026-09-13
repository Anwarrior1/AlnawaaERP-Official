"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { calculateCustomerStatement } = require("../lib/customer-statement");
const { renderCustomerStatementPdf, statementFilename } = require("../lib/customer-statement-pdf");

const customer = { id: "cust-1", name: "Al Noor Pharmacy", phone: "0910000000" };

function sale(id, date, total) {
  return { id, customerId: customer.id, invoiceNumber: `INV-${id}`, date, total, createdAt: `${date}T08:00:00.000Z` };
}

function payment(id, saleId, date, amount) {
  return {
    id, saleId, customerId: customer.id, receiptNumber: `RCPT-${id}`, invoiceNumber: `INV-${saleId}`,
    date, amount, createdAt: `${date}T09:00:00.000Z`,
  };
}

test("statement with invoices only records debits and reconciles closing balance", () => {
  const result = calculateCustomerStatement({ customer, sales: [sale("1", "2026-01-01", 125.125)], payments: [] });
  assert.equal(result.openingBalance, "0.000");
  assert.equal(result.transactions[0].debit, "125.125");
  assert.equal(result.transactions[0].credit, "0.000");
  assert.equal(result.totals.closingBalance, "125.125");
});

test("partial payment is a credit and reduces the invoice running balance", () => {
  const sales = [sale("1", "2026-01-01", 100)];
  const payments = [payment("1", "1", "2026-01-05", 35.25)];
  const result = calculateCustomerStatement({ customer, sales, payments });
  assert.deepEqual(result.transactions.map((row) => row.runningBalance), ["100.000", "64.750"]);
  assert.equal(result.totals.credit, "35.250");
  assert.equal(result.totals.closingBalance, "64.750");
});

test("multiple invoices and payments are ordered chronologically with invoices before same-day payments", () => {
  const sales = [sale("2", "2026-02-01", 80), sale("1", "2026-01-01", 100)];
  const payments = [payment("2", "2", "2026-02-01", 20), payment("1", "1", "2026-01-10", 40)];
  const result = calculateCustomerStatement({ customer, sales, payments });
  assert.deepEqual(result.transactions.map((row) => row.sourceType), ["sale", "customer-payment", "sale", "customer-payment"]);
  assert.deepEqual(result.transactions.map((row) => row.runningBalance), ["100.000", "60.000", "140.000", "120.000"]);
});

test("custom date range computes opening balance immediately before From", () => {
  const sales = [sale("1", "2026-01-01", 100), sale("2", "2026-02-01", 80)];
  const payments = [payment("1", "1", "2026-01-15", 25), payment("2", "2", "2026-02-10", 30)];
  const result = calculateCustomerStatement({ customer, sales, payments, from: "2026-02-01", to: "2026-02-28" });
  assert.equal(result.openingBalance, "75.000");
  assert.deepEqual(result.transactions.map((row) => row.runningBalance), ["155.000", "125.000"]);
  assert.equal(result.totals.closingBalance, "125.000");
});

test("money calculations retain the ERP three-decimal precision without cumulative float drift", () => {
  const sales = [sale("1", "2026-01-01", 0.1), sale("2", "2026-01-02", 0.2)];
  const payments = [payment("1", "1", "2026-01-03", 0.3)];
  const result = calculateCustomerStatement({ customer, sales, payments });
  assert.equal(result.totals.debit, "0.300");
  assert.equal(result.totals.credit, "0.300");
  assert.equal(result.totals.closingBalance, "0.000");
});

test("payment rows retain source ids and cannot duplicate unrelated or orphan payment records", () => {
  const sales = [sale("1", "2026-01-01", 50)];
  const payments = [
    payment("valid", "1", "2026-01-02", 10),
    payment("orphan", "missing", "2026-01-03", 10),
    { ...payment("other", "1", "2026-01-04", 10), customerId: "cust-other" },
  ];
  const result = calculateCustomerStatement({ customer, sales, payments });
  assert.equal(result.transactions.length, 2);
  assert.equal(result.transactions[1].sourceId, "valid");
  assert.equal(result.transactions[1].sourceSaleId, "1");
});

test("empty statement returns zero opening, totals, and closing balance", () => {
  const result = calculateCustomerStatement({ customer, sales: [], payments: [] });
  assert.deepEqual(result.transactions, []);
  assert.equal(result.openingBalance, "0.000");
  assert.deepEqual(result.totals, {
    debit: "0.000", credit: "0.000", closingBalance: "0.000", invoiced: "0.000", paid: "0.000",
  });
});

test("invalid or incomplete statement ranges are rejected", () => {
  assert.throws(
    () => calculateCustomerStatement({ customer, from: "2026-03-01", to: "2026-02-01" }),
    (error) => error.statusCode === 400 && /cannot be after/.test(error.message),
  );
  assert.throws(
    () => calculateCustomerStatement({ customer, from: "2026-02-30", to: "2026-03-01" }),
    (error) => error.statusCode === 400 && /valid YYYY-MM-DD/.test(error.message),
  );
  assert.throws(
    () => calculateCustomerStatement({ customer, from: "2026-02-01" }),
    (error) => error.statusCode === 400 && /Both From and To/.test(error.message),
  );
});

test("PDF renderer creates an A4 document from the same statement data with a safe filename", async () => {
  const arabicCustomer = { ...customer, name: "صيدلية النور Al Noor" };
  const statement = calculateCustomerStatement({
    customer: arabicCustomer,
    sales: [sale("1", "2026-01-01", 42.125)],
    payments: [],
    from: "2026-01-01",
    to: "2026-01-31",
  });
  const pdf = await renderCustomerStatementPdf(statement, {
    companyName: "مجموعة النوى الطبية Alnawaa",
    companySubtitle: "Medical Group",
    currency: "LYD",
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 10_000);
  assert.match(statementFilename(statement), /^customer-statement-.+-2026-01-01-2026-01-31\.pdf$/u);
});
