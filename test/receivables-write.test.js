"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { normalizeReference, normalizeAllocationPlan } = require("../lib/receivables-write");
test("AR business references are canonical and bounded", () => {
  assert.equal(normalizeReference(" receipt-001 "), "RECEIPT-001");
  for (const value of ["", "bad reference", "x".repeat(121), null]) assert.throws(() => normalizeReference(value));
});
test("AR allocation plans reject duplicate invoices, nonpositive amounts and receipt over-allocation", () => {
  const plan = [{ invoiceId: "invoice-a", amount: "30.125" }, { invoiceId: "invoice-b", amount: "69.875" }];
  assert.equal(normalizeAllocationPlan(plan, "100").length, 2);
  for (const input of [[...plan, plan[0]], [{ invoiceId: "a", amount: "0" }], [{ invoiceId: "a", amount: "100.001" }], [{ invoiceId: "a", amount: 10 }]]) {
    assert.throws(() => normalizeAllocationPlan(input, "100"));
  }
});
