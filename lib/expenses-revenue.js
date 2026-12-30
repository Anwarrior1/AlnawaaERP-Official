"use strict";
const { moneyUnits } = require("./journal-entries");
const { formatUnits } = require("./accounting-reports");
const { assertRecordId } = require("./security");
const { fields, fail } = require("./cash-bank");
const { inventoryLines: expenseRevenueLines } = require("./inventory-accounting");
function positive(value) {
  const units = moneyUnits(value);
  if (units <= 0n) throw fail("Positive exact monetary amount required");
  return formatUnits(units);
}
function allocationPolicy(mode, input) {
  let rows = [], amount;
  if (mode === "recurring") {
    const perPeriod = positive(input.periodAmount);
    if (!Array.isArray(input.periodIds)) throw fail("Explicit recurring accounting periods required");
    rows = input.periodIds.map(periodId => ({ periodId, amount: perPeriod }));
    amount = positive(formatUnits(moneyUnits(perPeriod) * BigInt(rows.length)));
  } else {
    amount = positive(input.amount);
    if (["prepaid", "deferred"].includes(mode)) {
      if (!Array.isArray(input.allocations)) throw fail("Explicit period allocations required");
      rows = input.allocations.map(row => { fields(row, ["periodId", "amount"]); return { periodId: row.periodId, amount: positive(row.amount) }; });
    } else if (mode !== "accrual") throw fail("Unsupported expense/revenue policy");
  }
  if (mode !== "accrual" && (rows.length < 1 || rows.length > 1200)) throw fail("Use 1–1200 explicit accounting periods");
  const seen = new Set();
  for (const row of rows) { assertRecordId(row.periodId, "Accounting period id"); if (seen.has(row.periodId)) throw fail("Duplicate accounting period"); seen.add(row.periodId); }
  if (rows.length && rows.reduce((total, row) => total + moneyUnits(row.amount), 0n) !== moneyUnits(amount)) throw fail("Period allocations must equal the document amount exactly");
  return { amount, rows };
}
module.exports = { positive, allocationPolicy, expenseRevenueLines };
