"use strict";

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
    .reduce((total, record) => total + Number(record[field] || 0), 0);
  const periodSales = sales.filter(inPeriod);
  return {
    totalSales: sum(sales, "total"),
    totalPurchases: sum(purchases, "total"),
    paymentsReceived: sum(customerPayments, "amount"),
    supplierPayments: sum(supplierPayments, "amount"),
    expenses: sum(expenses.filter((expense) => expense.source !== "salary"), "amount"),
    salaries: sum(salaryPayments, "netPaidAmount"),
    withdrawals: sum(withdrawals, "amount"),
    cogs: periodSales.reduce((total, sale) => total + [...(sale.items || []), ...(sale.bonusItems || [])]
      .reduce((saleTotal, item) => saleTotal + Number(item.quantity || 0) * Number(item.unitCost || 0), 0), 0),
  };
}

module.exports = { calculateDashboardPeriodTotals };
