"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { authorizeSalesAnalytics } = require("../lib/sales-analytics-access");
const { exportSalesAnalytics, salesAnalyticsExportRows } = require("../lib/sales-analytics-export");

function session(role, hidden = [], allowed = true, revokedAt = null) {
  return {
    session: { findUnique: async () => ({ userId: "user-a", revokedAt, expiresAt: new Date("2100-01-01") }) },
    user: { findUnique: async () => ({ role, status: "Active" }) },
    hiddenFeature: { findMany: async () => hidden },
    $queryRaw: async () => [{ allowed }],
  };
}

test("checks current session, organization-wide role, feature visibility and AC15 before reading or exporting", async () => {
  const context = { userId: "user-a", tokenHash: "synthetic", exporting: false };
  assert.equal(await authorizeSalesAnalytics(session("Manager"), context), true);
  assert.equal(await authorizeSalesAnalytics(session("Manager"), { ...context, exporting: true }), false);
  assert.equal(await authorizeSalesAnalytics(session("Admin"), { ...context, exporting: true }), true);
  assert.equal(await authorizeSalesAnalytics(session("Manager", [{}]), context), false);
  assert.equal(await authorizeSalesAnalytics(session("Admin", [], false), context), false);
  assert.equal(await authorizeSalesAnalytics(session("Sales"), context), false);
  assert.equal(await authorizeSalesAnalytics(session("Admin", [], true, new Date()), context), false);
  assert.equal(await authorizeSalesAnalytics(session("Admin"), { ...context, userId: "other" }), false);
});

test("exports the authorized report with exact decimal text, formula-safe XLSX cells and Arabic PDF", async () => {
  const report = { filters: { from: "2026-01-01", to: "2026-01-02", view: "product" }, currency: "LYD",
    coverage: "posted-invoice-and-ac08-movements", net: null, documentAdjustments: null,
    rows: [{ id: "product-a", label: "=1+1 <منتج>", gross: "99999999999999.001", discount: null, returns: null, adjustments: null, quantity: null, net: null }] };
  const rows = salesAnalyticsExportRows(report, "ar");
  assert.ok(rows.some(row => row.includes("=1+1 <منتج>") && row.includes("99999999999999.001")));
  const workbook = await exportSalesAnalytics(report, "ar", "xlsx");
  assert.equal(workbook.subarray(0, 4).toString("hex"), "504b0304");
  const xml = workbook.toString();
  assert.match(xml, /xl\/worksheets\/sheet1\.xml/);
  assert.match(xml, /rightToLeft="1"/);
  assert.match(xml, /<c t="inlineStr"><is><t xml:space="preserve">=1\+1 &lt;منتج&gt;<\/t>/);
  assert.match(xml, /99999999999999\.001/);
  assert.doesNotMatch(xml, /<f(?:>| )/);
  const pdf = await exportSalesAnalytics(report, "ar", "pdf");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.match(pdf.toString("latin1"), /%%EOF/);
  await assert.rejects(exportSalesAnalytics({ ...report, rows: null }, "en", "xlsx"), { statusCode: 409 });
});
