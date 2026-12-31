"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readSaleAttributionSelection } = require("../lib/sales-analytics-attribution");

test("sale attribution accepts only explicit representative identities from the authorized directory", () => {
  const reps = [{ id: "rep-a", name: "Recorded directory entry" }];
  assert.equal(readSaleAttributionSelection({}, { postgres: true, maySelectRep: true, reps }), undefined);
  assert.deepEqual(readSaleAttributionSelection({ representativeId: null }, { postgres: true, reps }), { representativeId: null });
  assert.deepEqual(readSaleAttributionSelection({ representativeId: "rep-a" }, { postgres: true, maySelectRep: true, reps }), { representativeId: "rep-a" });
  assert.throws(() => readSaleAttributionSelection({ representativeId: "rep-a" }, { postgres: true, maySelectRep: false, reps }), { statusCode: 403 });
  assert.throws(() => readSaleAttributionSelection({ representativeId: "rep-b" }, { postgres: true, maySelectRep: true, reps }), { statusCode: 400 });
  assert.throws(() => readSaleAttributionSelection({ representativeId: { id: "rep-a", name: "Client label" } }, { postgres: true, maySelectRep: true, reps }), { statusCode: 400 });
  assert.throws(() => readSaleAttributionSelection({ representativeId: null }, { postgres: false, reps }), { statusCode: 409 });
});
