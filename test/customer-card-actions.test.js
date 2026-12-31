"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");

test("every client row retains Edit, Debts and Delete without Print Receipt", () => {
  const cards = { innerHTML: "", querySelectorAll: () => [] };
  const context = vm.createContext({
    AlnawaaI18n:require("./helpers/localization-stub"),
    state: { customers: [{ id: "c1", name: "First" }, { id: "c2", name: "Second" }] },
    elements: { customerCards: cards }, getSearchTerm: () => "", customerBalances: () => [],
    matchesSearch: () => true, customerSales: () => 0, financialValue: String,
    t: String, medicalRepName: () => "", escapeHtml: String, ui: String,
    canUseFeature: () => true, hasAnyPermission: (...permissions) => permissions.includes("manageCustomers"),
    document: { getElementById: () => ({ hidden: false }) },
    salesRowAction: (icon, label, attribute, id) => `<button ${attribute}="${id}">${label}</button>`,
  });
  vm.runInContext(source.slice(source.indexOf("function renderCustomers()"), source.indexOf("function renderMedicalReps()")), context);
  context.renderCustomers();
  assert.doesNotMatch(cards.innerHTML, /Print Receipt|data-print-customer-receipt/);
  for (const id of ["c1", "c2"]) for (const action of ["edit-customer", "open-customer-debt", "delete-customer"]) {
    assert.ok(cards.innerHTML.includes(`data-${action}="${id}"`));
  }
});

test("shared external receipt printing still copies the receipt and invokes Print", () => {
  const receipt = '<section class="payment-receipt-paper">External receipt</section>';
  const printArea = { innerHTML: "" }; let printed = false;
  const context = vm.createContext({ elements: {printArea, receiptEditor: {querySelector: () => ({outerHTML: receipt})}}, window: {print: () => {printed = true;}} });
  vm.runInContext(source.slice(source.indexOf("function printManualReceipt()"), source.indexOf("function customerPaymentReceiptMarkup(payment)")), context);
  context.printManualReceipt();
  assert.equal(printArea.innerHTML, receipt);
  assert.equal(printed, true);
  assert.match(source, /getElementById\("printReceipt"\)\.addEventListener\("click", printManualReceipt\)/);
  assert.match(source, /getElementById\("downloadReceiptPdf"\)\.addEventListener\("click", printManualReceipt\)/);
});
