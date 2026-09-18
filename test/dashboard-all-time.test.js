"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");

test("dashboard period KPIs include historical and current records while preserving the existing future cutoff", () => {
  const metricGrid = { innerHTML: "" };
  const state = {
    dashboardPeriodTotals: {
      totalSales: 150, totalPurchases: 50, paymentsReceived: 25, supplierPayments: 15,
      expenses: 11, salaries: 7, withdrawals: 5, cogs: 30,
    },
    sales: [
      { date: "2026-08-15", total: 100, items: [{ quantity: 2, unitCost: 10 }] },
      { date: "2026-09-10", total: 50, items: [{ quantity: 1, unitCost: 10 }] },
      { date: "2026-10-01", total: 999, items: [{ quantity: 1, unitCost: 1 }] },
    ],
    purchases: [{ date: "2026-08-16", total: 20 }, { date: "2026-09-11", total: 30 }, { date: "2026-10-01", total: 999 }],
    customerPayments: [{ date: "2026-08-17", amount: 12 }, { date: "2026-09-12", amount: 13 }, { date: "2026-10-01", amount: 999 }],
    supplierPayments: [{ date: "2026-08-18", amount: 7 }, { date: "2026-09-13", amount: 8 }, { date: "2026-10-01", amount: 999 }],
    expenses: [
      { date: "2026-08-19", amount: 5, source: "manual" },
      { date: "2026-09-14", amount: 6, source: "manual" },
      { date: "2026-08-20", amount: 500, source: "salary" },
      { date: "2026-10-01", amount: 999, source: "manual" },
    ],
    salaryPayments: [{ date: "2026-08-20", netPaidAmount: 3 }, { date: "2026-09-15", netPaidAmount: 4 }, { date: "2026-10-01", netPaidAmount: 999 }],
    withdrawals: [{ date: "2026-08-21", amount: 2 }, { date: "2026-09-16", amount: 3 }, { date: "2026-10-01", amount: 999 }],
    medicines: [],
    bankAccounts: [
      { name: "Main Cashbox", currentBalance: 101 },
      { name: "Al Nouran Bank", currentBalance: 202 },
      { name: "Jumhouria Bank", currentBalance: 303 },
    ],
  };
  const context = vm.createContext({
    state,
    elements: { metricGrid, dashboardAlerts: { innerHTML: "" }, recentSales: { innerHTML: "" } },
    currentMonthStart: () => "2026-09-01",
    currentMonthEnd: () => "2026-09-30",
    sumByDate: (items, field, from, to) => items.filter((item) => (!from || item.date >= from) && (!to || item.date <= to))
      .reduce((sum, item) => sum + Number(item[field] || 0), 0),
    inDateRange: (date, from, to) => (!from || date >= from) && (!to || date <= to),
    saleItemCostTotal: (sale) => [...(sale.items || []), ...(sale.bonusItems || [])]
      .reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitCost || 0), 0),
    customerBalances: () => [{ balance: 404 }],
    supplierBalances: () => [{ balance: 505 }],
    accountByName: (name) => state.bankAccounts.find((account) => account.name === name),
    formatMoney: (value) => String(value),
    escapeHtml: String,
    metricValueMarkup: String,
    iconSvg: () => "",
    animateDashboardMetricCards: () => {},
    daysUntil: () => 999,
    dashboardAlertRow: () => "",
    emptyTableRow: () => "",
    customerName: () => "Customer",
    saleItemsLabel: () => "Items",
  });
  vm.runInContext(source.slice(source.indexOf("function renderDashboard()"), source.indexOf("function renderInventory()")), context);

  context.renderDashboard();

  for (const [label, value] of [
    ["Sales — All time", 150], ["Purchases — All time", 50], ["Gross profit — All time", 120],
    ["Net profit estimate — All time", 102], ["Payments received — All time", 25],
    ["Supplier payments — All time", 15], ["Withdrawals — All time", 5],
    ["Expenses — All time", 11], ["Salaries — All time", 7],
  ]) {
    assert.match(metricGrid.innerHTML, new RegExp(`${label}[\\s\\S]*?>${value}<`));
  }
  for (const [label, value] of [
    ["Customer receivables", 404], ["Supplier payables", 505], ["Cashbox balance", 101],
    ["Al Nouran Bank", 202], ["Jumhouria Bank", 303],
  ]) {
    assert.match(metricGrid.innerHTML, new RegExp(`${label}[\\s\\S]*?>${value}<`));
  }
  assert.doesNotMatch(metricGrid.innerHTML, />999</);
});
