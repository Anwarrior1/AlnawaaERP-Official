/* global module */
"use strict";

// Shared by the operational UI and server; vendor ownership never determines type.
function isPayrollExpense(expense, salaries = []) {
  return ["salary", "payroll"].includes(String(expense.source || "").toLowerCase())
    || ["salary", "salaries", "payroll"].includes(String(expense.category || expense.categoryName || "").toLowerCase())
    || expense.expenseRoute === "PAYROLL" || Boolean(expense.id && salaries.some(s => s.expenseId === expense.id));
}
function isOperatingExpense(expense, salaries = []) {
  return !expense.voided && !expense.assetRoutingPending && expense.expenseRoute !== "ASSET_PENDING"
    && !isPayrollExpense(expense, salaries);
}
function validateExpenseType(value) {
  if (!["FIXED", "VARIABLE"].includes(value)) {
    throw Object.assign(new Error("expense_type must be FIXED or VARIABLE"), { statusCode: 400 });
  }
  return value;
}
if (typeof module !== "undefined" && module.exports) module.exports = { isPayrollExpense, isOperatingExpense, validateExpenseType };
