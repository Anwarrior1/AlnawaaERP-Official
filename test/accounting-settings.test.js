"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { dateOnly, validateRange, validateSettings, validateCode } = require("../lib/accounting-settings");

test("fiscal and period dates must be real calendar dates and ordered", () => {
  assert.equal(dateOnly("2028-02-29"), "2028-02-29");
  for (const value of ["2026-02-29", "2026-13-01", "2026-01-01T00:00:00Z", "", null]) {
    assert.throws(() => dateOnly(value));
  }
  assert.doesNotThrow(() => validateRange({ startDate: "2026-01-01", endDate: "2026-12-31" }));
  assert.throws(() => validateRange({ startDate: "2026-12-31", endDate: "2026-01-01" }));
});
test("LYD and three-decimal precision cannot be changed; cutover must be valid", () => {
  assert.doesNotThrow(() => validateSettings({ cutoverDate: "2026-01-01", baseCurrency: "LYD", precision: 3 }));
  for (const change of [{ baseCurrency: "USD" }, { precision: 2 }, { precision: "3" }, { cutoverDate: "2026-02-30" }]) {
    assert.throws(() => validateSettings({ cutoverDate: "2026-01-01", ...change }));
  }
});
test("codes are canonical and nonblank", () => {
  assert.equal(validateCode("fy-2026"), "FY-2026");
  for (const value of ["", "bad code", "x".repeat(41)]) assert.throws(() => validateCode(value));
});
