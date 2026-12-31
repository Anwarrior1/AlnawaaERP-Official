"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { moneyNumber, sumMoney, multiplyMoney, formatMoney } = require("../lib/operational-money");

test("LYD HALF_UP and signed exact millimes follow the stored scale", () => {
  assert.equal(moneyNumber("1.0005"), 1.001);
  assert.equal(moneyNumber("-1.0005", true), -1.001);
  assert.equal(moneyNumber("-0.0001"), null);
  assert.equal(sumMoney(Array(1000).fill("0.001")), 1);
  assert.equal(sumMoney(["0.100", "0.200", "-0.299"]), 0.001);
  assert.equal(formatMoney("99999999999.999"), "99999999999.999");
  assert.equal(multiplyMoney("0.333", 3), 0.999);
});

test("malformed and overflowing LYD inputs or composed totals are rejected", () => {
  for (const value of [Infinity, NaN, [], true, "0xff", "", "99999999999.9991", "100000000000.000"]) {
    assert.equal(moneyNumber(value), null);
  }
  assert.throws(() => sumMoney(["99999999999.999", "0.001"]), /LYD range/);
  assert.throws(() => multiplyMoney("99999999999.999", 2), /LYD range/);
});

test("normalization retains recorded historical figures and preserves an unknown receipt date", () => {
  const { normalizeDatabase } = require("../lib/json-normalize");
  const db = normalizeDatabase({
    sales: [{ id: "historical-invoice", date: "2026-01-05", total: "9.999",
      items: [{ quantity: 1, unitPrice: "10.000", unitCost: "2.000", lineTotal: "9.999" }] }],
    customerPayments: [{ id: "historical-receipt", saleId: "historical-invoice", date: "", amount: "0.001" }],
  });
  assert.equal(db.sales[0].items[0].lineTotal, 9.999);
  assert.equal(db.sales[0].total, 9.999);
  assert.equal(db.sales[0].remainingBalance, 9.998);
  assert.equal(db.customerPayments[0].date, "");
});

test("snapshot validation preserves historical nulls and rejects malformed collections before normalization", () => {
  const { normalizeDatabase } = require("../lib/json-normalize");
  const fixture = {
    users: null,
    customers: [{ id: "historical-client", name: "Historical client", medicalRepId: null }],
    sales: [{ id: "historical-sale", customerId: "historical-client", createdBy: null,
      date: "2020-01-02", total: "11.111", items: [{ quantity: 1, unitPrice: "11.111", lineTotal: "11.111" }] }],
    customerPayments: [{ id: "historical-payment", saleId: "historical-sale", createdBy: null, amount: "0.111" }],
    bankAccounts: [{ id: "inactive-account", active: false, openingBalance: "9.991" }],
  };
  const normalized = normalizeDatabase(fixture);
  assert.equal(normalized.sales[0].createdBy, null);
  assert.equal(normalized.sales[0].total, 11.111);
  assert.equal(normalized.sales[0].date, "2020-01-02");
  assert.equal(normalized.customerPayments[0].date, "");
  assert.equal(normalized.customerPayments[0].amount, 0.111);
  assert.equal(normalized.bankAccounts[0].active, false);
  assert.deepEqual(normalized.users, []);
  for (const bad of [{ supplierPayments: { id: "not-an-array" } }, { sales: [null] },
    { sales: [{ items: [42] }] }, { expenseCategories: [false] }]) {
    const before = structuredClone(bad);
    assert.throws(() => normalizeDatabase(bad), { statusCode: 400 });
    assert.deepEqual(bad, before);
  }
});
