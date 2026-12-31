"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("purchases and suppliers lead with full-width tables and keep their fields in accessible dialogs", () => {
  const root = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const purchases = html.slice(html.indexOf('id="purchasesView"'), html.indexOf('id="suppliersView"'));
  const suppliers = html.slice(html.indexOf('id="suppliersView"'), html.indexOf('id="customersView"'));
  assert.match(css, /:is\(#purchasesView, #suppliersView\) \.table-wrap\s*\{\s*width: 100%;/);
  assert.ok(purchases.indexOf('id="purchaseTable"') < purchases.indexOf('id="purchaseForm"'));
  assert.ok(suppliers.indexOf('id="supplierTable"') < suppliers.indexOf('id="supplierForm"'));
  assert.match(purchases, /id="purchaseDialog" aria-labelledby="purchaseDialogTitle" closedby="none"/);
  assert.match(suppliers, /id="supplierDialog" aria-labelledby="supplierDialogTitle" closedby="none"/);
  assert.equal((purchases.match(/<th scope="col"/g) || []).length, 8);
  assert.equal((suppliers.match(/<th scope="col"/g) || []).length, 7);
  for (const field of ["Barcode", "Supplier", "Medicine", "Quantity", "Cost", "Date", "PaidAmount", "PaymentMethod", "PaymentAccount"]) {
    assert.ok(purchases.includes(`id="purchase${field}"`));
  }
  for (const field of ["Name", "Phone", "Email", "Address"]) assert.ok(suppliers.includes(`id="supplier${field}"`));
});
