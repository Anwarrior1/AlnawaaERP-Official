"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("expense histories stack full-width while entry forms and columns stay intact", () => {
  const root = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const expenses = html.slice(html.indexOf('id="expensesView"'), html.indexOf('id="payrollView"'));
  assert.match(css, /#expensesView > \.expenses-history-grid\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /\.expenses-entry-grid\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.expenses-history-grid\s*\{\s*margin-top: 16px;/);
  assert.ok(expenses.includes('id="expenseForm" class="form-grid"'));
  assert.ok(expenses.includes('id="vendorExpenseForm" class="form-grid"'));
  assert.ok(expenses.indexOf("General Expense History") < expenses.indexOf("Vendor Expense History"));
  const histories = expenses.slice(expenses.indexOf('class="split-layout expenses-history-grid"'));
  assert.equal((histories.match(/<th>/g) || []).length, 15);
  assert.ok(histories.includes('id="generalExpenseTable"'));
  assert.ok(histories.includes('id="vendorExpenseTable"'));
});
