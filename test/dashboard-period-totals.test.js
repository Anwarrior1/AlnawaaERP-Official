"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateDashboardPeriodTotals } = require("../lib/dashboard-period-totals");

test("server dashboard totals cover all active history through the existing cutoff", () => {
  const totals = calculateDashboardPeriodTotals({
    through: "2026-09-30",
    sales: [
      { date: "2026-08-15", total: 100, items: [{ quantity: 2, unitCost: 10 }] },
      { date: "2026-09-10", total: 50, items: [{ quantity: 1, unitCost: 10 }], bonusItems: [{ quantity: 1, unitCost: 5 }] },
      { date: "2026-10-01", total: 999, items: [{ quantity: 1, unitCost: 1 }] },
    ],
    purchases: [{ date: "2026-08-16", total: 20 }, { date: "2026-09-11", total: 30 }, { date: "2026-10-01", total: 999 }],
    customerPayments: [{ date: "2026-08-17", amount: 12 }, { date: "2026-09-12", amount: 13 }],
    supplierPayments: [{ date: "2026-08-18", amount: 7 }, { date: "2026-09-13", amount: 8 }],
    expenses: [
      { date: "2026-08-19", amount: 5, source: "manual" },
      { date: "2026-09-14", amount: 6, source: "manual" },
      { date: "2026-08-20", amount: 500, source: "salary" },
    ],
    salaryPayments: [{ date: "2026-08-20", netPaidAmount: 3 }, { date: "2026-09-15", netPaidAmount: 4 }],
    withdrawals: [{ date: "2026-08-21", amount: 2 }, { date: "2026-09-16", amount: 3 }],
  });

  assert.deepEqual(totals, {
    totalSales: 150,
    totalPurchases: 50,
    paymentsReceived: 25,
    supplierPayments: 15,
    expenses: 11,
    salaries: 7,
    withdrawals: 5,
    cogs: 35,
    netProfit: -403,
  });
});
