"use strict";
const { moneyUnits } = require("./journal-entries");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { dateOnly } = require("./accounting-settings");
const { fail } = require("./cash-bank");

function depreciationSchedule(policy) {
  const cost = moneyUnits(policy.cost), residual = moneyUnits(policy.residualValue);
  dateOnly(policy.inServiceDate);
  const life = policy.usefulLifeMonths;
  if (cost === 0n || residual > cost || !Number.isInteger(life) || life < 1 || life > 1200 || policy.convention !== "monthly-full-month") throw fail("Invalid asset cost, residual value, life or convention");
  if (!["straight-line", "reducing-balance"].includes(policy.method) || (policy.method === "straight-line" && policy.annualRateBps != null) || (policy.method === "reducing-balance" && (!Number.isInteger(policy.annualRateBps) || policy.annualRateBps < 1 || policy.annualRateBps > 10000))) throw fail("Explicit valid depreciation method/rate required");
  const start = new Date(`${policy.inServiceDate}T00:00:00Z`), result = [];
  let remaining = cost - residual;
  for (let number = 1; number <= life; number++) {
    const due = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + number, 0));
    if (due.getUTCFullYear() > 9999) throw fail("Depreciation schedule exceeds supported date range");
    let amount = number === life ? remaining : policy.method === "straight-line" ? (cost - residual) / BigInt(life) : (remaining + residual) * BigInt(policy.annualRateBps) / 120000n;
    if (amount > remaining) amount = remaining;
    remaining -= amount;
    result.push({ number, dueDate: due.toISOString().slice(0, 10), amount: formatUnits(amount), closingValue: formatUnits(remaining + residual) });
  }
  return result;
}
function fixedAssetLines(components) {
  const sums = new Map();
  for (const row of components) sums.set(row.accountId, (sums.get(row.accountId) || 0n) + decimalUnits(row.signed));
  if ([...sums.values()].reduce((a, b) => a + b, 0n) !== 0n) throw fail("Fixed asset journal must balance");
  return [...sums].sort(([a], [b]) => a.localeCompare(b)).filter(([, amount]) => amount !== 0n).map(([accountId, amount]) => ({ accountId, ...(amount > 0n ? { debit: formatUnits(amount) } : { credit: formatUnits(-amount) }) }));
}
module.exports = { depreciationSchedule, fixedAssetLines };
