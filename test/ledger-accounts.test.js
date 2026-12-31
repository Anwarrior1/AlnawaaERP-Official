"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { normalizeAccount, DEFAULT_ACCOUNTS } = require("../lib/ledger-accounts");

test("ledger account codes and names are normalized", () => {
  assert.deepEqual(normalizeAccount({ code: " cash-01 ", name: " Main Cash ", type: "asset", parentId: null, active: true, isPosting: true }),
    { code: "CASH-01", name: "Main Cash", type: "asset", parentId: null, active: true, isPosting: true });
});
test("ledger account validation rejects invalid types, names, codes, flags and injected usage", () => {
  for (const input of [{ code: "bad code" }, { type: "bank" }, { name: " " }, { active: "true" }, { isPosting: 1 }, { usedAt: "2026-01-01" }, { revision: 99 }, { parentId: 1 }]) {
    assert.throws(() => normalizeAccount({ code: "1001", name: "Cash", type: "asset", ...input }));
  }
});
test("default roots are unique, cover the five account types and cannot receive postings", () => {
  assert.equal(new Set(DEFAULT_ACCOUNTS.map(a => a.code)).size, 5);
  assert.deepEqual(DEFAULT_ACCOUNTS.map(a => a.type), ["asset", "liability", "equity", "income", "expense"]);
  assert.ok(DEFAULT_ACCOUNTS.every(a => !a.isPosting && a.parentId === null));
});
