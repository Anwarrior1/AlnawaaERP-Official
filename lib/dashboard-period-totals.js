"use strict";

const { isOperatingExpense } = require("../public/expense-policy");
const { calculateProfit, profitUnits, presentProfitUnits } = require("../public/profit-calculation");

function calculateDashboardPeriodTotals({
  through = "",
  sales = [],
  purchases = [],
  customerPayments = [],
  supplierPayments = [],
  expenses = [],
  salaryPayments = [],
  withdrawals = [],
} = {}) {
  const inPeriod = (record) => Boolean(record?.date) && (!through || record.date <= through);
  const sum = (records, field) => records.filter(inPeriod)
    .reduce((total, record) => total + profitUnits(record[field]), 0n);
  const periodSales = sales.filter(inPeriod);
  const totals = {
    totalSales: sum(sales, "total"),
    totalPurchases: sum(purchases, "total"),
    paymentsReceived: sum(customerPayments, "amount"),
    supplierPayments: sum(supplierPayments, "amount"),
    expenses: sum(expenses.filter(expense => isOperatingExpense(expense, salaryPayments)), "amount"),
    salaries: sum(salaryPayments, "netPaidAmount"),
    withdrawals: sum(withdrawals, "amount"),
    cogs: periodSales.reduce((total, sale) => total + [...(sale.items || []), ...(sale.bonusItems || [])]
      .reduce((saleTotal, item) => saleTotal + BigInt(item.quantity || 0) * profitUnits(item.unitCost), 0n), 0n),
  };
  return {
    ...Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, presentProfitUnits(value)])),
    netProfit: calculateProfit(totals.totalSales - totals.cogs,
      expenses.filter(inPeriod), salaryPayments.filter(inPeriod)),
  };
}

module.exports = { calculateDashboardPeriodTotals };
