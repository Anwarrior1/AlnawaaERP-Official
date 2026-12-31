"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function inventorySection(html) {
  return html.slice(html.indexOf('id="inventoryView"'), html.indexOf('<section class="view', html.indexOf('id="inventoryView"')));
}
test("inventory column scope excludes an adjacent workspace with its own headers", () => {
  const fixture = '<section class="view" id="inventoryView">' + '<th scope="col">Stock</th>'.repeat(8) +
    '</section><section class="view" id="salesAnalyticsView">' + '<th scope="col">Analytics</th>'.repeat(7) +
    '</section><section class="view" id="salesView"></section>';
  assert.equal((inventorySection(fixture).match(/<th scope="col"/g) || []).length, 8);
});

test("inventory leads with the full-width table and keeps the medicine form in a closed native dialog", () => {
  const root = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const inventory = inventorySection(html);
  assert.deepEqual(html.match(/<section class="view ui-kit" id="(?:inventory|purchases|suppliers)View">/g), [
    '<section class="view ui-kit" id="inventoryView">',
    '<section class="view ui-kit" id="purchasesView">',
    '<section class="view ui-kit" id="suppliersView">',
  ]);
  assert.match(css, /#inventoryView \.table-wrap,\s*#inventoryView table,/);
  assert.ok(inventory.indexOf('id="inventoryTable"') < inventory.indexOf('id="medicineForm"'));
  assert.match(inventory, /id="addMedicineButton"[^>]+aria-controls="medicineDialog"/);
  assert.match(inventory, /<dialog class="medicine-dialog" id="medicineDialog" aria-labelledby="medicineFormTitle" closedby="none">[\s\S]+id="medicineForm"[\s\S]+<\/dialog>/);
  assert.match(inventory, /type="submit" form="medicineForm">Save medicine/);
  assert.ok(!inventory.includes('id="salesAnalyticsView"'), "Inventory scope excludes adjacent workspaces");
  assert.equal((inventory.match(/<th scope="col"/g) || []).length, 8);
  assert.match(inventory, /class="table-wrap" role="region" aria-labelledby="medicineInventoryTitle" tabindex="0"/);
  for (const filter of ["all", "low", "expiry"]) {
    assert.ok(inventory.includes(`data-inventory-filter="${filter}" aria-pressed="${filter === "all"}" aria-controls="inventoryTable"`));
  }
  assert.match(css, /\.form-grid\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
});
