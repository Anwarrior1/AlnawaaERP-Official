"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("banking history icons use existing per-action permissions and accessible labels", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
  const code = source.slice(source.indexOf("function canManageBankingHistory("), source.indexOf("function resetBankingEdit("));
  const state = { permissions: ["all"] }, context = { AlnawaaI18n: require("./helpers/localization-stub"), state, escapeHtml: s=>s, iconSvg: name=>`<svg data-icon="${name}"></svg>` };
  vm.createContext(context);vm.runInContext(code,context);
  for (const kind of ["withdrawal", "transfer"]) {
    const html = context.bankingHistoryActions(kind, { id:"record-1", transferNumber:"TRF-1", type:"Withdrawal" });
    assert.match(html, /data-icon="pencilLine"/);assert.match(html, /data-icon="trash"/);
    assert.ok(html.includes(`data-edit-${kind}="record-1"`));assert.ok(html.includes(`data-delete-${kind}="record-1"`));
    assert.match(html,/aria-label="Edit /);assert.match(html,/aria-label="Delete /);assert.doesNotMatch(html,/>Edit<|>Delete</);
  }
  state.permissions=["viewBankAccounts"];
  assert.equal(context.bankingHistoryActions("withdrawal",{id:"1"}),"");assert.equal(context.bankingHistoryActions("transfer",{id:"1"}),"");
  state.permissions=["manageAccounting"];
  assert.equal(context.canManageBankingHistory("withdrawal"),true);assert.equal(context.canManageBankingHistory("transfer"),false);
});
