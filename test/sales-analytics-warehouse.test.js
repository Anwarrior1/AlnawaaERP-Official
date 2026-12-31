"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { validateWarehouseLines } = require("../lib/sales-analytics-attribution");

test("an observed split must match the actual sale lines entirely and use only distinct vetted warehouses", () => {
  const lines = [{ kind: "NORMAL", lineNumber: 1, allocations: [
    { warehouseId: "wh-a", quantity: 2 }, { warehouseId: "wh-b", quantity: 3 },
  ] }];
  const sale = { items: [{ quantity: 5 }], bonusItems: [] };
  assert.deepEqual(validateWarehouseLines(lines, sale), lines);
  assert.deepEqual(validateWarehouseLines(undefined, sale), []);
  for (const input of [
    lines.concat(lines),
    [{ ...lines[0], lineNumber: 2 }],
    [{ ...lines[0], allocations: [{ warehouseId: "wh-a", quantity: 4 }] }],
    [{ ...lines[0], allocations: [{ warehouseId: "wh-a", quantity: -1 }, { warehouseId: "wh-b", quantity: 6 }] }],
    [{ ...lines[0], allocations: [{ warehouseId: "wh-a", quantity: 2 }, { warehouseId: "wh-a", quantity: 3 }] }],
    [{ ...lines[0], allocations: [{ warehouseId: "wh-a", quantity: 5, name: "client label" }] }],
    [{ ...lines[0], allocations: [{ warehouseId: "unknown", quantity: 5 }] }],
  ]) assert.throws(() => validateWarehouseLines(input, sale), { statusCode: 400 });
});

test("a known warehouse filter withholds mixed-warehouse money instead of prorating it", async () => {
  const { readSalesAnalytics } = require("../lib/sales-analytics-report");
  const { $transaction } = { $transaction: work => work({
    $executeRaw: async () => {},
    $queryRaw: async () => [{ id: "sale", kind: "invoice", gross: "5.010", discount: "0", returns: "0", adjustments: "0",
      lines: [{ productId: "batch", productName: "Synthetic", amount: "5.010", warehouseAllocations: [
        { warehouseId: "wh-a", warehouseName: "A", quantity: 2 }, { warehouseId: "wh-b", warehouseName: "B", quantity: 3 },
      ] }] }],
  }) };
  const filters = { from: "2026-01-01", to: "2026-01-31", view: "product" };
  const read = input => readSalesAnalytics({ $transaction }, { ...filters, ...input }, () => true);
  assert.equal((await read({})).rows[0].gross, "5.010");
  assert.equal((await read({ warehouseId: "wh-a" })).rows[0].gross, null);
  assert.equal((await read({ warehouseId: "wh-a" })).documentAdjustments, null);
  assert.deepEqual((await read({ warehouseId: "unknown" })).rows, []);
});
