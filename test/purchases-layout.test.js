"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("purchases stacks full-width panels and preserves form and history columns", () => {
  const root = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const purchases = html.slice(html.indexOf('id="purchasesView"'), html.indexOf('id="suppliersView"'));
  assert.match(css, /#purchasesView > \.split-layout\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /#purchasesView \.form-panel\s*\{\s*position: static;/);
  assert.match(css, /#purchasesView \.table-wrap,\s*#purchasesView table\s*\{\s*width: 100%;/);
  assert.ok(purchases.indexOf('id="purchaseForm"') < purchases.indexOf("Purchase History"));
  assert.match(purchases, /id="purchaseForm" class="form-grid"/);
  assert.match(purchases, /type="submit">Save purchase/);
  assert.equal((purchases.match(/<th>/g) || []).length, 8);
  for (const field of ["Barcode", "Supplier", "Medicine", "Quantity", "Cost", "Date", "PaidAmount", "PaymentMethod", "PaymentAccount"]) {
    assert.ok(purchases.includes(`id="purchase${field}"`));
  }
});
