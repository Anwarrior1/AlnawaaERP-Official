"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("inventory stacks full-width panels without changing form, filters or columns", () => {
  const root = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const inventory = html.slice(html.indexOf('id="inventoryView"'), html.indexOf('id="salesView"'));
  assert.match(css, /#inventoryView > \.split-layout\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /#inventoryView \.form-panel\s*\{\s*position: static;/);
  assert.match(css, /#inventoryView \.table-wrap,\s*#inventoryView table\s*\{\s*width: 100%;/);
  assert.ok(inventory.indexOf('id="medicineForm"') < inventory.indexOf("Medicine Inventory"));
  assert.match(inventory, /id="medicineForm" class="form-grid"/);
  assert.match(inventory, /type="submit">Save medicine/);
  assert.equal((inventory.match(/<th>/g) || []).length, 8);
  for (const filter of ["all", "low", "expiry"]) assert.ok(inventory.includes(`data-inventory-filter="${filter}"`));
  assert.match(css, /\.form-grid\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
});
