"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSaleAttributionSelection } = require("../lib/sales-analytics-attribution");

test("an ordinary invoice edit cannot assign or clear event-time representative evidence", () => {
  const context = { postgres: true, maySelectRep: true, reps: [{ id: "rep-a" }], editing: true };
  assert.equal(readSaleAttributionSelection({}, context), undefined);
  for (const representativeId of ["rep-a", null]) {
    assert.throws(() => readSaleAttributionSelection({ representativeId }, context), { statusCode: 409 });
  }
});
