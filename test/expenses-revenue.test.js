"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { allocationPolicy, expenseRevenueLines } = require("../lib/expenses-revenue");
test("prepaid expense allocations preserve exact thousandths across explicit periods", () => {
  const result = allocationPolicy("prepaid", { amount: "1.001", allocations: [{ periodId: "jan", amount: "0.333" }, { periodId: "feb", amount: "0.334" }, { periodId: "mar", amount: "0.334" }] });
  assert.equal(result.amount, "1.001"); assert.equal(result.rows[1].amount, "0.334");
  assert.deepEqual(allocationPolicy("deferred", { amount: "1.001", allocations: result.rows }), result);
});
test("recurring expenses derive exact total and one fixed amount per period", () => {
  const result = allocationPolicy("recurring", { periodAmount: "100.125", periodIds: ["jan", "feb", "mar"] });
  assert.equal(result.amount, "300.375"); assert.deepEqual(result.rows.map(r => r.amount), ["100.125", "100.125", "100.125"]);
});
test("expense allocation rejects duplicate periods, zero and ambiguous money, excess and short schedules", () => {
  for (const data of [{ amount: "1", allocations: [] }, { amount: "1", allocations: [{ periodId: "jan", amount: "0.5" }] }, { amount: "1", allocations: [{ periodId: "jan", amount: "2" }] }, { amount: "1", allocations: [{ periodId: "jan", amount: "0" }, { periodId: "feb", amount: "1" }] }, { amount: "1", allocations: [{ periodId: "jan", amount: "0.5" }, { periodId: "jan", amount: "0.5" }] }, { amount: 1, allocations: [{ periodId: "jan", amount: "1" }] }]) assert.throws(() => allocationPolicy("prepaid", data));
  assert.throws(() => allocationPolicy("recurring", { periodAmount: "99999999999.999", periodIds: ["jan", "feb"] }));
  assert.throws(() => allocationPolicy("recurring", { periodAmount: "1", periodIds: ["jan", "jan"] }));
});
test("expense and revenue plans use exact balanced components and omit zero amounts", () => {
  assert.deepEqual(expenseRevenueLines([{ accountId: "expense", signed: "1.001" }, { accountId: "liability", signed: "-1.001" }]), [{ accountId: "expense", debit: "1.001" }, { accountId: "liability", credit: "1.001" }]);
  assert.throws(() => expenseRevenueLines([{ accountId: "income", signed: "-1" }]));
});
