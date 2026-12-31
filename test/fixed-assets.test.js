"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { depreciationSchedule, fixedAssetLines } = require("../lib/fixed-assets");

test("fixed asset straight-line depreciation conserves exact thousandths and residual value", () => {
  const rows = depreciationSchedule({ cost: "1.001", residualValue: "0.001", usefulLifeMonths: 3, method: "straight-line", convention: "monthly-full-month", inServiceDate: "2028-01-31" });
  assert.deepEqual(rows.map(r => r.amount), ["0.333", "0.333", "0.334"]);
  assert.deepEqual(rows.map(r => r.dueDate), ["2028-01-31", "2028-02-29", "2028-03-31"]);
  assert.equal(rows[2].closingValue, "0.001");
});
test("reducing-balance uses exact annual basis points and exhausts the basis at useful life", () => {
  const rows = depreciationSchedule({ cost: "100.000", residualValue: "10.000", usefulLifeMonths: 3, method: "reducing-balance", annualRateBps: 1200, convention: "monthly-full-month", inServiceDate: "2027-11-01" });
  assert.deepEqual(rows.map(r => r.amount), ["1.000", "0.990", "88.010"]);
  assert.equal(rows[2].dueDate, "2028-01-31");
  assert.equal(rows[2].closingValue, "10.000");
});
test("fixed asset policy rejects ambiguous methods, money, dates and life", () => {
  const policy = { cost: "20", residualValue: "0", usefulLifeMonths: 2, method: "straight-line", convention: "monthly-full-month", inServiceDate: "2027-01-01" };
  for (const patch of [{ cost: 20 }, { cost: "0" }, { residualValue: "21" }, { usefulLifeMonths: 0 }, { usefulLifeMonths: 1.5 }, { usefulLifeMonths: 1201 }, { method: "fifo" }, { annualRateBps: 5 }, { method: "reducing-balance" }, { method: "reducing-balance", annualRateBps: 10001 }, { convention: "daily" }, { inServiceDate: "2027-02-30" }]) assert.throws(() => depreciationSchedule({ ...policy, ...patch }));
  assert.equal(depreciationSchedule({ ...policy, residualValue: "20" })[0].amount, "0.000");
});
test("fixed asset journal components conserve gains and losses without zero lines", () => {
  assert.deepEqual(fixedAssetLines([{ accountId: "cost", signed: "-100" }, { accountId: "accum", signed: "30" }, { accountId: "proceeds", signed: "80" }, { accountId: "gain", signed: "-10" }]), [
    { accountId: "accum", debit: "30.000" }, { accountId: "cost", credit: "100.000" }, { accountId: "gain", credit: "10.000" }, { accountId: "proceeds", debit: "80.000" }
  ]);
  assert.deepEqual(fixedAssetLines([{ accountId: "same", signed: "1" }, { accountId: "same", signed: "-1" }]), []);
  assert.throws(() => fixedAssetLines([{ accountId: "cost", signed: "1" }]));
});
