"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateProfit, profitUnits, presentProfitUnits } = require("../public/profit-calculation");

test("linked payroll is already included in general expenses (confirmed totals)", () => {
  assert.equal(calculateProfit(175563, [{ id: "pay", amount: 4000 }, { amount: 45640 }],
    [{ expenseId: "pay", netPaidAmount: 4000 }]), 125923);
});
test("standalone salaries are deducted exactly once", () => {
  assert.equal(calculateProfit(10000, [{ amount: 1000 }], [{ netPaidAmount: 4000 }]), 5000);
});
test("no salaries preserves the calculation and three decimal money", () => {
  assert.equal(calculateProfit(0.3, [{ amount: 0.1 }], []), 0.2);
});
test("multiple months and historical references are read without mutation", () => {
  const expenses = [{ id: "jan", date: "2020-01-31", amount: 1000 }, { id: "feb", date: "2020-02-28", amount: 2000 }];
  const salaries = [{ expenseId: "jan", netPaidAmount: 1000 }, { expenseId: "feb", netPaidAmount: 2000 }, { netPaidAmount: 500 }];
  const before = JSON.stringify({ expenses, salaries });
  assert.equal(calculateProfit(10000, expenses, salaries), 6500);
  assert.equal(calculateProfit(10000, expenses.slice(0, 1), salaries.slice(0, 1)), 9000);
  assert.equal(JSON.stringify({ expenses, salaries }), before);
});
test("unmatched references and unrelated equal amounts remain separate events", () => {
  assert.equal(calculateProfit(10000, [{ id: "other", amount: 1000 }],
    [{ expenseId: "missing", netPaidAmount: 1000 }]), 8000);
});

test("Reports and the legacy Dashboard aggregate use the same profit for the same period", () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const { calculateDashboardPeriodTotals } = require("../lib/dashboard-period-totals");
  const source = fs.readFileSync(require.resolve("../public/app.js"), "utf8");
  const state = {
    sales: [{ date: "2026-01-01", total: 175563 }], purchases: [],
    expenses: [{ id: "pay", date: "2026-01-31", amount: 4000, source: "salary",
      paidFromAccountId: "cash", description: "Salary payment for Amina Ali 2026-01" },
      { date: "2026-01-01", amount: 45640 }],
    salaryPayments: [{ date: "2026-01-31", employeeName: "Amina Ali", month: "2026-01",
      paidFromAccountId: "cash", netPaidAmount: 4000 }],
    withdrawals: [], medicines: [], customerPayments: [], supplierPayments: [],
  };
  const before = JSON.stringify(state);
  const totals = calculateDashboardPeriodTotals({ ...state, through: "2026-01-31" });
  const context = vm.createContext({ state, isOperatingExpense: require("../public/expense-policy").isOperatingExpense, calculateProfit, profitUnits, presentProfitUnits, financialStatus: () => "ready",
    reportFilters: () => ({ from: "", to: "2026-01-31" }),
    inDateRange: (date, from, to) => (!from || date >= from) && (!to || date <= to),
    saleItemCostTotal: () => 0n,
  });
  const reportStart = source.indexOf("function renderReports()");
  const reportEnd = source.indexOf("  elements.financialReport.innerHTML", reportStart);
  vm.runInContext(source.slice(reportStart, reportEnd) + "return netProfit; }", context);
  assert.equal(context.renderReports(), 125923);
  assert.equal(context.renderReports(), totals.netProfit);
  assert.equal(JSON.stringify(state), before);
});

const legacySalary = (overrides = {}) => ({ employeeName: "Amina Ali", month: "2020-01",
  date: "2020-01-31", netPaidAmount: 1000.125, paidFromAccountId: "cash", ...overrides });
const legacyExpense = (salary, overrides = {}) => ({ id: "legacy", source: "salary",
  date: salary.date, amount: salary.netPaidAmount, paidFromAccountId: salary.paidFromAccountId,
  description: `Salary payment for ${salary.employeeName} ${salary.month}`, ...overrides });

test("missing and broken expense references match the existing legacy payroll description", () => {
  for (const expenseId of [undefined, "missing"]) {
    const salary = legacySalary({ expenseId });
    const expense = legacyExpense(salary);
    assert.equal(calculateProfit(10000, [expense], [salary]), 8999.875);
  }
});
test("legacy salary without a matching expense is deducted once", () => {
  assert.equal(calculateProfit(10000, [], [legacySalary()]), 8999.875);
});
test("equal payroll amounts for different employees and months are matched individually", () => {
  const salaries = [legacySalary(), legacySalary({ employeeName: "Omar Ali" }), legacySalary({ month: "2020-02" })];
  const expenses = salaries.map((salary, index) => legacyExpense(salary, { id: `e${index}` }));
  const before = JSON.stringify({ salaries, expenses });
  assert.equal(calculateProfit(10000, expenses, salaries), 6999.625);
  assert.equal(calculateProfit(10000, [...expenses].reverse(), [...salaries].reverse()), 6999.625);
  assert.equal(JSON.stringify({ salaries, expenses }), before);
});
test("legacy matching requires payroll identity, date, amount, and account", () => {
  const salary = legacySalary();
  for (const overrides of [
    { description: "Office rent" }, { description: "Salary payment for Omar Ali 2020-01" },
    { description: "Salary payment for Amina Ali 2020-02" }, { date: "2020-02-01" },
    { amount: 1000.126 }, { paidFromAccountId: "bank" },
    { source: "expense", category: "Rent" },
  ]) {
    const expense = legacyExpense(salary, overrides);
    assert.equal(calculateProfit(10000, [expense], [salary]),
      (10000000 - Math.round(expense.amount * 1000) - 1000125) / 1000);
  }
});
test("explicit references reserve expenses before legacy matching; one expense covers one salary", () => {
  const salary = legacySalary();
  const linked = legacySalary({ expenseId: "legacy" });
  assert.equal(calculateProfit(10000, [legacyExpense(salary)], [salary, linked]), 7999.75);
  assert.equal(calculateProfit(10000, [legacyExpense(salary)], [linked, salary]), 7999.75);
});
test("legacy account names and generated notes support records without account IDs or description", () => {
  const salary = legacySalary({ paidFromAccountId: undefined, paidFromAccountName: "Main Cashbox" });
  const expense = legacyExpense(salary, { source: undefined, category: "Salaries",
    paidFromAccountName: "Main Cashbox", description: "", notes: "Salary payment for Amina Ali 2020-01" });
  assert.equal(calculateProfit(10000, [expense], [salary]), 8999.875);
  assert.equal(calculateProfit(10000, [{ ...expense, paidFromAccountName: "Bank" }], [salary]), 7999.75);
});

test("Operational financial presentation distinguishes zero from restricted, incomplete and absent inputs", () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const source = fs.readFileSync(require.resolve("../public/app.js"), "utf8");
  const context = vm.createContext({
    state: { financialCoverage: { sales: "ready", saleCosts: "unauthorized", purchases: "incomplete" } },
    formatMoney: value => value.toFixed(3),
    t: label => label,
  });
  vm.runInContext(source.slice(source.indexOf("function financialStatus("), source.indexOf("function renderReports()")), context);
  assert.equal(context.financialValue(0, "sales"), "0.000");
  assert.equal(context.financialValue(500, "sales", "saleCosts"), "financial.unauthorized");
  assert.equal(context.financialValue(0, "purchases"), "financial.incomplete");
  assert.equal(context.financialValue(0, "inventory"), "Not available");
  context.state.financialCoverage.sales = "unexpected";
  assert.equal(context.financialValue(500, "sales"), "Not available");
  context.state = null;
  assert.equal(context.financialValue(500, "sales"), "Not available");
});
