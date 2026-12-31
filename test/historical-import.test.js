"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { classifyHistoricalImport, prepareHistoricalImport } = require("../lib/historical-import");

function fixture() {
  return {
    customers: [{id: "customer"}],
    medicines: [{id: "medicine", price: "999.999", cost: "200.000"}],
    sales: [{id: "invoice", date: "2000-02-29", customerId: "customer", total: "10.000",
      items: [{medicineId: "medicine", quantity: 1, unitPrice: "10.000", unitCost: "0.000", lineTotal: "10.000"}]}],
    customerPayments: [{id: "receipt", saleId: "invoice", customerId: "customer", date: "2000-03-01", amount: "2.345",
      invoiceTotal: "10.000", bankAccountId: "cash", accountTransactionId: "deposit"}],
    accountTransactions: [{id: "deposit", source: "customer_payment", sourceId: "receipt", type: "deposit",
      accountId: "cash", date: "2000-03-01", amount: "2.345"}],
  };
}

for (const [name, change, source, field, original, status] of [
  ["absent invoice date", input => { delete input.sales[0].date; }, "sale", "date", {kind: "absent"}, "missing"],
  ["impossible invoice date", input => { input.sales[0].date = "1900-02-29"; }, "sale", "date", {kind: "literal", value: "1900-02-29"}, "invalid"],
  ["empty payment date", input => { input.customerPayments[0].date = ""; }, "customer-payment", "date", {kind: "empty", value: ""}, "missing"],
  ["absent line price", input => { delete input.sales[0].items[0].unitPrice; }, "sale-item", "unitPrice", {kind: "absent"}, "missing"],
  ["null line cost", input => { input.sales[0].items[0].unitCost = null; }, "sale-item", "unitCost", {kind: "null", value: null}, "missing"],
  ["absent line total", input => { delete input.sales[0].items[0].lineTotal; }, "sale-item", "lineTotal", {kind: "absent"}, "missing"],
  ["unlinked customer receipt", input => { input.customerPayments[0].customerId = "different"; }, "customer-payment", "customerId", {kind: "literal", value: "different"}, "invalid"],
  ["inconsistent deposit amount", input => { input.accountTransactions[0].amount = "2.346"; }, "account-transaction", "amount", {kind: "literal", value: "2.346"}, "invalid"],
]) {
  test(`historical preflight captures ${name} before normalization`, () => {
    const input = fixture();
    change(input);
    const baseline = structuredClone(input);
    const result = classifyHistoricalImport(input);
    assert.equal(result.state, "unresolved");
    const issue = result.issues.find(fact => fact.source.type === source && fact.fieldPath === field);
    assert.deepEqual(issue.original, original);
    assert.equal(issue.status, status);
    assert.deepEqual(input, baseline);
    assert.deepEqual(classifyHistoricalImport(input), result);
    assert.throws(() => prepareHistoricalImport(input), {statusCode: 422});
    assert.deepEqual(result.facts.find(fact => fact.source.type === "sale" && fact.fieldPath === "total").original,
      {kind: "literal", value: "10.000"});
  });
}

test("historical preflight preserves recorded zero and never upgrades untrusted or previously persisted facts", () => {
  const input = fixture();
  input.sales[0].items[0].provenance = "verified-recorded";
  const result = classifyHistoricalImport(input);
  assert.equal(result.state, "eligible");
  assert.deepEqual(result.facts.find(fact => fact.fieldPath === "unitCost").original, {kind: "literal", value: "0.000"});
  assert.ok(result.facts.every(fact => fact.status === "recorded"));
  assert.ok(classifyHistoricalImport(input, "persisted").facts.every(fact => fact.status === "unclassified"));
});

test("historical preflight does not source facts from today or the catalog", (t) => {
  const input = fixture();
  delete input.sales[0].date;
  delete input.sales[0].items[0].unitCost;
  t.mock.timers.enable({apis: ["Date"], now: 0});
  const before = classifyHistoricalImport(input);
  t.mock.timers.setTime(Date.parse("2036-01-01"));
  input.medicines[0].price = 30;
  input.medicines[0].cost = 40;
  assert.deepEqual(classifyHistoricalImport(input), before);
});

test("complete flat-sale aliases preserve the observed line total through normalization", () => {
  const input = fixture();
  delete input.sales[0].items;
  Object.assign(input.sales[0], { productId: "medicine", qty: "3", price: "3.333", cost: "0.000", lineTotal: "10.000" });
  const prepared = prepareHistoricalImport(input);
  assert.equal(prepared.sales[0].items[0].lineTotal, "10.000");
  const normalized = require("../lib/json-normalize").normalizeDatabase(prepared);
  assert.equal(normalized.sales[0].items[0].lineTotal, 10);
  assert.equal(normalized.sales[0].total, 10);
  assert.equal(input.sales[0].items, undefined);
});

test("legacy JSON startup retains the original file and refuses unknown mandatory dates", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "alnawaa-historical-boot-"));
  try {
    const input = fixture();
    delete input.sales[0].items[0].unitCost;
    delete input.sales[0].date;
    const file = path.join(directory, "database.json");
    const bytes = JSON.stringify(input);
    fs.writeFileSync(file, bytes);
    const child = spawnSync(process.execPath, ["server.js"], {
      env: {PATH: process.env.PATH, DATABASE_URL: "", NODE_ENV: "test", ALNAWAA_DATA_DIR: directory},
      timeout: 4000, encoding: "utf8",
    });
    assert.equal(child.status, 1, child.stderr);
    assert.match(child.stderr, /Historical import requires complete invoice and payment evidence/);
    assert.equal(fs.readFileSync(file, "utf8"), bytes);
  } finally {
    fs.rmSync(directory, {recursive: true, force: true});
  }
});

test("owner PostgreSQL preflight admits a missing cost but still rejects an unknown price or date", () => {
  const { preparePostgresHistoricalImport } = require("../lib/historical-import");
  const input = fixture();
  delete input.sales[0].items[0].unitCost;
  const cost = preparePostgresHistoricalImport(input);
  assert.deepEqual(cost.evidence.map(fact => [fact.source.id, fact.fieldPath, fact.original.kind]),
    [["invoice:normal:1", "unitCost", "absent"]]);
  delete input.sales[0].items[0].unitPrice;
  assert.throws(() => preparePostgresHistoricalImport(input), {statusCode: 422});
  input.sales[0].items[0].unitPrice = "10.000";
  delete input.sales[0].date;
  assert.throws(() => preparePostgresHistoricalImport(input), {statusCode: 422});
});

test("explicitly line-free AR invoices do not fabricate missing flat-sale facts", () => {
  const input = fixture();
  input.sales[0].items = [];
  const header = classifyHistoricalImport(input);
  assert.equal(header.state, "eligible");
  assert.ok(!header.facts.some(fact => fact.source.type === "sale-item"));
  Object.assign(input.sales[0], { medicineId: "medicine", quantity: 1, unitPrice: 10, lineTotal: 10 });
  const legacy = classifyHistoricalImport(input);
  assert.equal(legacy.state, "unresolved");
  assert.ok(legacy.issues.some(fact => fact.source.type === "sale-item" && fact.fieldPath === "unitCost"));
});
