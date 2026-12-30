"use strict";
const { moneyUnits } = require("./journal-entries");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { dateOnly } = require("./accounting-settings");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
function fields(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported cash/bank field");
}
function text(value, label, max = 2000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw fail(`${label} is required (maximum ${max} characters)`);
  return value.trim();
}
function reference(value) {
  const result = text(value, "Business reference", 120).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_.:/-]{0,119}$/.test(result)) throw fail("Invalid business reference");
  return result;
}
function signedAmount(value) {
  if (typeof value !== "string" || !/^-?\d{1,11}(\.\d{1,3})?$/.test(value)) throw fail("Use an exact LYD decimal string with at most three decimal places");
  return formatUnits(decimalUnits(value));
}
function cashLines(kind, value, mapping, destination, counter) {
  const units = moneyUnits(value);
  if (units <= 0n) throw fail("Cash movement amount must be positive");
  const amount = formatUnits(units);
  if (kind === "transfer") {
    if (!destination || destination.ledgerAccountId === mapping.ledgerAccountId || counter) throw fail("A transfer requires two distinct cash/bank mappings");
    return [{ accountId: destination.ledgerAccountId, debit: amount }, { accountId: mapping.ledgerAccountId, credit: amount }];
  }
  const types = { "expense-payment": ["expense"], "payroll-payment": ["expense", "liability"], "owner-withdrawal": ["equity"], "employee-advance": ["asset"], deposit: ["asset", "liability", "equity"], withdrawal: ["asset", "liability", "equity"] };
  if (!counter || !types[kind]?.includes(counter.type) || destination || counter.id === mapping.ledgerAccountId) throw fail("Invalid counter-account classification for this cash movement");
  return kind === "deposit" ? [{ accountId: mapping.ledgerAccountId, debit: amount }, { accountId: counter.id, credit: amount }]
    : [{ accountId: counter.id, debit: amount }, { accountId: mapping.ledgerAccountId, credit: amount }];
}
function normalizeStatement(input, startDate, endDate) {
  dateOnly(startDate); dateOnly(endDate);
  if (startDate > endDate || !Array.isArray(input) || input.length > 500) throw fail("Use a valid period and at most 500 bank statement lines");
  const seen = new Set();
  return input.map((row, index) => {
    fields(row, ["externalId", "date", "amount", "reference"]);
    const externalId = reference(row.externalId), date = dateOnly(row.date), amount = signedAmount(row.amount);
    if (seen.has(externalId) || date < startDate || date > endDate || decimalUnits(amount) === 0n) throw fail("Duplicate statement identity, invalid period date or zero movement");
    seen.add(externalId);
    return { lineNumber: index + 1, externalId, date, amount, reference: text(row.reference, "Statement reference", 200) };
  });
}
function reconciliationMath({ opening, closing, statementAmounts, bookClosing, outstandingAmounts }) {
  const outstanding = outstandingAmounts.reduce((sum, amount) => sum + decimalUnits(amount), 0n);
  const calculated = decimalUnits(opening) + statementAmounts.reduce((sum, amount) => sum + decimalUnits(amount), 0n);
  const adjusted = decimalUnits(closing) + outstanding;
  return { statementDifference: formatUnits(calculated - decimalUnits(closing)), outstandingTotal: formatUnits(outstanding), adjustedStatementClosing: formatUnits(adjusted), bookClosing: formatUnits(decimalUnits(bookClosing)), bookDifference: formatUnits(decimalUnits(bookClosing) - adjusted) };
}
module.exports = { fields, text, reference, signedAmount, cashLines, normalizeStatement, reconciliationMath, fail };
