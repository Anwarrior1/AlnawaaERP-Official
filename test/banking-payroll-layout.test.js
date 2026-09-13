"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("banking histories span existing tracks without rearranging forms", () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const banking = html.slice(html.indexOf('id="bankingView"'), html.indexOf('id="settingsView"'));
  assert.match(css, /#bankingView \.banking-history-panel\s*\{\s*grid-column: 1 \/ -1;/);
  assert.equal((banking.match(/banking-history-panel/g) || []).length, 2);
  assert.match(banking, /id="bankAccountForm"[\s\S]*banking-history-panel[\s\S]*Withdrawal History[\s\S]*banking-history-panel[\s\S]*Transfer History/);
  assert.equal((banking.match(/<th>/g) || []).length, 12);
  for (const form of ["transferForm", "withdrawalForm", "bankAccountForm"]) assert.ok(banking.includes(`id="${form}" class="form-grid"`));
});

test("payroll stacks sections and retains responsive salary form and columns", () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const payroll = html.slice(html.indexOf('id="payrollView"'), html.indexOf('id="bankingView"'));
  assert.match(css, /#payrollView > \.split-layout\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /#payrollView \.form-panel\s*\{\s*position: static;/);
  assert.match(payroll, /Salary Payment[\s\S]*id="salaryForm" class="form-grid"[\s\S]*Salary History/);
  assert.equal((payroll.match(/<th>/g) || []).length, 6);
  for (const field of ["Employee", "Month", "Base", "Deductions", "Bonuses", "Advances", "Net", "Account", "Notes"]) assert.ok(payroll.includes(`id="salary${field}"`));
});
