"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("expense actions use accessible icons and existing permissions", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
  const code = source.slice(source.indexOf("function canManageExpenseActions()"), source.indexOf("function resetExpenseEdit("));
  const state = { permissions: ["manageExpenses"], salaryPayments: [] };
  const context = { AlnawaaI18n: require("./helpers/localization-stub"), state, iconSvg: name => `<svg data-icon="${name}"></svg>`, escapeHtml: s => s };
  vm.createContext(context);vm.runInContext(code, context);
  const expense = { id: "exp-test", expenseNumber: "EXP-1" };
  const html = context.expenseActions(expense);
  assert.match(html, /data-edit-expense="exp-test"/);
  assert.match(html, /data-delete-expense="exp-test"/);
  assert.match(html, /data-icon="pencilLine"/);
  assert.match(html, /data-icon="trash"/);
  assert.doesNotMatch(html, />Edit<|>Delete</);
  assert.match(html, /aria-label="Edit EXP-1"/);
  assert.match(html, /aria-label="Delete EXP-1"/);
  state.permissions = ["viewExpenses"];
  assert.equal(context.expenseActions(expense), "");
  state.permissions = ["all"];
  assert.match(context.expenseActions({ ...expense, source: "salary" }), /disabled/);
});
