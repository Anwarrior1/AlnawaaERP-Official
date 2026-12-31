"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");
const { authorizeSalesAnalytics } = require("../lib/sales-analytics-access");

const scope = { from: "2026-12-01", to: "2026-12-31", view: "client" };
const invoice = { id: "invoice", kind: "invoice", clientId: "customer", clientName: "Customer",
  gross: "7.001", discount: "0", returns: "0", adjustments: "0",
  lines: [{ kind: "NORMAL", productId: "batch-a", productName: "Product A", quantity: 5, amount: "7.001",
    warehouseAllocations: [{ warehouseId: "wh-a", quantity: 2 }, { warehouseId: "wh-b", quantity: 3 }] }] };
const prisma = (...events) => ({ $transaction: work => work({
  $executeRaw: async () => {},
  $queryRaw: async sql => sql.join(" ").includes("AS configured") ? [{ configured: false }] : events,
}) });

test("both views report event-time stock counts per batch while mixed warehouse revenue stays unavailable", async () => {
  const db = prisma(invoice, { ...invoice, id: "reversal", gross: "-7.001", sign: -1 });
  const client = await readSalesAnalytics(db, scope, () => true);
  assert.equal(client.rows[0].quantity, "0");
  assert.equal(client.rows[0].quantityUnit, "Recorded stock units");
  const warehouse = await readSalesAnalytics(prisma(invoice), { ...scope, view: "product", warehouseId: "wh-a" }, () => true);
  assert.equal(warehouse.rows[0].quantity, "2");
  assert.equal(warehouse.rows[0].gross, null);
  assert.equal(warehouse.net, null);
  const legacy = await readSalesAnalytics(prisma({ ...invoice, lines: null }), scope, () => true);
  assert.equal(legacy.rows[0].quantity, null);
});

test("return detail projects signed physical destination quantities without financial attribution", async () => {
  const movement = { movementId: "m1", productId: "batch-a", productName: "Product A", clientId: "customer",
    clientName: "Customer", movementDate: "2026-12-11", quantity: -2,
    warehouseId: "wh-return", warehouseName: "Returns Dock" };
  const detail = { ...scope, detail: "returns", productId: "batch-a", warehouseId: "wh-return" };
  const report = await readSalesAnalytics(prisma(movement), detail, (_tx, filters) => filters.detail === "returns");
  assert.equal(report.rows[0].quantity, "-2");
  assert.equal(report.rows[0].warehouseName, "Returns Dock");
  assert.equal(report.rows[0].gross, null);
  assert.equal(report.rows[0].returns, null);
  assert.equal(report.net, null);
});

test("return drill requires current inventory authorization in addition to sales and reports", async () => {
  const tx = { session: { findUnique: async () => ({ userId: "actor", expiresAt: new Date("2100-01-01") }) },
    user: { findUnique: async () => ({ role: "Manager", status: "Active" }) },
    hiddenFeature: { findMany: async ({ where }) => where.featureKey.in.includes("inventory") ? [{ featureKey: "inventory" }] : [] },
    $queryRaw: async () => [{ allowed: true }] };
  const actor = { userId: "actor", tokenHash: "token" };
  assert.equal(await authorizeSalesAnalytics(tx, actor), true);
  assert.equal(await authorizeSalesAnalytics(tx, actor, { detail: "returns" }), false);
});

test("return exports carry the same destination, date and unit as the authorized projection", () => {
  const { salesAnalyticsExportRows } = require("../lib/sales-analytics-export");
  const report = { filters: { ...scope, detail: "returns", warehouseId: "wh-return" }, rows: [{
    movementDate: "2026-12-11", quantity: "-2", quantityUnit: "Recorded stock units",
    productName: "Product A", clientName: "Client", warehouseName: "Returns Dock",
  }] };
  const rows = salesAnalyticsExportRows(report, "en");
  assert.ok(rows.some(row => row.includes("Returns Dock") && row.includes("2026-12-11") && row.includes("-2 Recorded stock units")));
});
