"use strict";

// General expenses are authoritative for matched payroll; unmatched salaries
// remain expenses too. Calculate in thousandths, the existing LYD precision.
/** @param {unknown} value */
function profitUnits(value) {
  if (typeof value === "bigint") return value;
  const text = String(value ?? 0);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return 0n;
  const fraction = (match[3] || "").padEnd(4, "0");
  const units = BigInt(match[2]) * 1000n + BigInt(fraction.slice(0, 3)) + (fraction[3] >= "5" ? 1n : 0n);
  return match[1] ? -units : units;
}

/** @param {bigint} units */
function presentProfitUnits(units) {
  const magnitude = units < 0n ? -units : units;
  const exact = `${units < 0n ? "-" : ""}${magnitude / 1000n}.${String(magnitude % 1000n).padStart(3, "0")}`;
  const numeric = Number(exact);
  return profitUnits(numeric) === units ? numeric : exact;
}

function calculateProfit(grossProfit, expenses = [], salaryPayments = []) {
  expenses = expenses.filter(e => !e.voided && !e.assetRoutingPending && e.expenseRoute !== "ASSET_PENDING");
  salaryPayments = salaryPayments.filter(s => !s.voided);
  const units = profitUnits;
  const text = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
  const used = new Set();
  const matched = new Set();
  // Reserve explicit links first so legacy matching cannot consume their expenses.
  salaryPayments.forEach((salary, salaryIndex) => {
    const index = salary.expenseId ? expenses.findIndex((expense, index) =>
      !used.has(index) && expense.id === salary.expenseId) : -1;
    if (index >= 0) {
      used.add(index);
      matched.add(salaryIndex);
    }
  });
  salaryPayments.forEach((salary, salaryIndex) => {
    if (matched.has(salaryIndex) || !text(salary.employeeName) || !text(salary.month) || !salary.date) return;
    const reference = text(`Salary payment for ${salary.employeeName} ${salary.month}`);
    const index = expenses.findIndex((expense, index) => {
      if (used.has(index) || (text(expense.source) !== "salary" && text(expense.category) !== "salaries")) return false;
      const sameAccount = salary.paidFromAccountId && expense.paidFromAccountId
        ? salary.paidFromAccountId === expense.paidFromAccountId
        : Boolean(text(salary.paidFromAccountName))
          && text(salary.paidFromAccountName) === text(expense.paidFromAccountName);
      return sameAccount && expense.date === salary.date
        && units(expense.amount) === units(salary.netPaidAmount)
        && (text(expense.description) === reference || text(expense.notes) === reference);
    });
    if (index >= 0) {
      used.add(index);
      matched.add(salaryIndex);
    }
  });
  const expenseUnits = expenses.reduce((total, expense) => total + units(expense.amount), 0n);
  const salaryUnits = salaryPayments.reduce((total, salary, index) =>
    total + (matched.has(index) ? 0n : units(salary.netPaidAmount)), 0n);
  return presentProfitUnits(units(grossProfit) - expenseUnits - salaryUnits);
}

if (typeof module !== "undefined" && module.exports) module.exports = { calculateProfit, profitUnits, presentProfitUnits };
