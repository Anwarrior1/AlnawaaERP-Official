"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { moneyUnits, normalizeDraft, validatePostingLines } = require("../lib/journal-entries");

test("journal amounts use exact integer thousandths without floating point rounding", () => {
  assert.equal(moneyUnits("99999999999.999"), 99999999999999n);
  assert.equal(moneyUnits("0.001"), 1n);
  for (const value of [0.1, "0.0001", "-1", "NaN", "1e3", "100000000000.000"]) assert.throws(() => moneyUnits(value));
});
test("posting requires two non-zero, balanced lines", () => {
  const line = (debit, credit) => ({ accountId: "a", debit, credit });
  assert.doesNotThrow(() => validatePostingLines([line("0.100", "0"), line("0.200", "0"), line("0", "0.300")]));
  for (const lines of [[], [line("1", "0")], [line("1", "0"), line("0", "2")], [line("0", "0"), line("0", "0")], [line("1", "1"), line("0", "0")]]) {
    assert.throws(() => validatePostingLines(lines));
  }
});
test("drafts may be incomplete, normalize source types and reject protected fields", () => {
  const input = { postingDate: "2026-01-01", description: " Draft ", lines: [], source: { type: " MANUAL ", id: "DOC-1", snapshot: { reference: "DOC-1" } } };
  assert.equal(normalizeDraft(input).sourceType, "manual");
  assert.throws(() => normalizeDraft({ ...input, status: "posted" }));
  assert.throws(() => normalizeDraft({ ...input, source: { type: "manual", id: "DOC-1" } }));
  assert.throws(() => normalizeDraft({ ...input, postingDate: "2026-02-30" }));
});
