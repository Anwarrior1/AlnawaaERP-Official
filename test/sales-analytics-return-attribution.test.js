"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { returnWarehouseLines } = require("../lib/sales-analytics-attribution");

test("only checked restock movements may carry a warehouse destination for a return", () => {
  const input = [{ kind: "NORMAL", lineNumber: 1, allocations: [{ warehouseId: "wh-return", quantity: 3 }] }];
  const movement = { quantity: 3, physicalQuantity: 3, returnedMovementId: "movement-a", medicineId: "batch-a" };
  const workflow = { kind: "sales-return", payload: { disposition: "restock" }, snapshot: { lines: [movement] } };
  assert.equal(returnWarehouseLines(input, workflow)[0].returnedMovementId, "movement-a");
  assert.throws(() => returnWarehouseLines(input, { ...workflow, kind: "issue" }), { statusCode: 400 });
  assert.throws(() => returnWarehouseLines(input, { ...workflow, payload: { disposition: "write-off" } }), { statusCode: 400 });
  assert.throws(() => returnWarehouseLines(input, { ...workflow, snapshot: { lines: [{ ...movement, physicalQuantity: 2 }] } }), { statusCode: 400 });
});

test("AC-16 return intent is valid only for a complete, exact approved physical restock", () => {
  const { automaticReturnWarehouseLines } = require("../lib/sales-analytics-attribution");
  const movement = { quantity: 3, physicalQuantity: 3, returnedMovementId: "movement-a", medicineId: "batch-a" };
  const stock = { key: "stock-return", module: "inventory", input: { kind: "sales-return", disposition: "restock" },
    movementLines: [movement, { ...movement, returnedMovementId: "movement-b" }] };
  const plan = { semantics: { steps: [{ key: "concession", module: "sales" }, stock] } };
  const warehouseLines = [1, 2].map(lineNumber => ({ kind: "NORMAL", lineNumber,
    allocations: [{ warehouseId: "wh-return", quantity: 3 }] }));
  assert.deepEqual(automaticReturnWarehouseLines(warehouseLines, plan).map(line => line.returnedMovementId), ["movement-a", "movement-b"]);
  assert.throws(() => automaticReturnWarehouseLines(warehouseLines.slice(0, 1), plan), { statusCode: 400 });
  assert.throws(() => automaticReturnWarehouseLines(warehouseLines, { ...plan, originalPlanId: "original" }), { statusCode: 400 });
  assert.throws(() => automaticReturnWarehouseLines(warehouseLines, { semantics: { steps: plan.semantics.steps.slice(0, 1) } }), { statusCode: 400 });
  assert.throws(() => automaticReturnWarehouseLines(warehouseLines, { semantics: { steps: [{ ...stock, input: { ...stock.input, disposition: "write-off" } }] } }), { statusCode: 400 });
});

test("AC-16 final evidence rejects changed movement identity before inserting the immutable capture", async () => {
  const { postAutomaticReturnAttribution } = require("../lib/sales-analytics-attribution");
  const movement = { id: "posted-movement", kind: "sales-return", lineNumber: 1, quantity: 3, physicalQuantity: 3,
    returnedMovementId: "original-issue", medicineId: "batch-a" };
  const payload = { kind: "sales-return", disposition: "restock" };
  const plan = { id: "plan", fingerprint: "approved", semantics: { steps: [
    { key: "stock-return", module: "inventory", input: payload, movementLines: [movement] },
  ] } };
  const intent = { actorId: "observer", fingerprint: "approved", representativeId: null,
    lines: [{ ...movement, kind: "NORMAL", allocations: [{ warehouseId: "wh-return", warehouseName: "Vetted", quantity: 3 }] }] };
  const workflow = { id: "workflow", kind: "sales-return", status: "posted", payload,
    snapshot: { lines: [movement] }, movements: [movement] };
  const inserts = [];
  const tx = { $queryRaw: async () => [{ id: "wh-return", name: "Vetted" }],
    $executeRaw: async (_sql, ...values) => { inserts.push(values); } };
  await assert.rejects(postAutomaticReturnAttribution(tx, plan, { ...workflow,
    movements: [{ ...movement, returnedMovementId: "different-issue" }],
  }, intent), { statusCode: 409 });
  assert.equal(inserts.length, 0);
  await postAutomaticReturnAttribution(tx, plan, workflow, intent);
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0][1], "observer");
  assert.equal(JSON.parse(inserts[0][4])[0].postedMovementId, "posted-movement");
  assert.equal(inserts[0].at(-1), "plan");
});

test("AC-16 preparation rejects a missing representative before retaining destination intent", async () => {
  const { prepareAutomaticReturnAttribution } = require("../lib/sales-analytics-attribution");
  const plan = { id: "p", fingerprint: "f", semantics: { steps: [{
    key: "stock-return", module: "inventory", input: { kind: "sales-return", disposition: "restock" },
    movementLines: [{ returnedMovementId: "issue", medicineId: "batch", quantity: 1, physicalQuantity: 1 }],
  }] } };
  let writes = 0;
  const tx = { $queryRaw: async () => [{ id: "wh-a", name: "Directory" }],
    medicalRep: { findUnique: async () => null }, $executeRaw: async () => { writes++; } };
  await assert.rejects(prepareAutomaticReturnAttribution(tx, plan, "actor", {
    representativeId: "missing", warehouseLines: [{ kind: "NORMAL", lineNumber: 1,
      allocations: [{ warehouseId: "wh-a", quantity: 1 }] }],
  }), { statusCode: 409 });
  assert.equal(writes, 0);
});
