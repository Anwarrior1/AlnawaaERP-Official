"use strict";
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { test, before, after } = require("node:test");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { initializeEmptyPostgresDatabase, loadDatabaseFromPostgres } = require("../lib/postgres-store");
const { normalizeDatabase } = require("../lib/json-normalize");

const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const run = process.env.ALNAWAA_ACCEPTANCE_RUN;
let owner, restricted;

before(async () => {
  if (!databaseUrl || !run) return;
  const url = new URL(databaseUrl);
  assert.equal(url.host, "127.0.0.1:55474");
  assert.equal(url.pathname, `/alnawaa_regression_phase1_${run}`);
  const schema = `nullable_cost_${randomBytes(8).toString("hex")}`;
  url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    {env: {...process.env, DATABASE_URL: url.href}, stdio: "pipe"});
  owner = new PrismaClient({datasourceUrl: url.href});
  execFileSync(process.env.ALNAWAA_ACCEPTANCE_PYTHON, ["scripts/acceptance/run.py", "grant-runtime", schema], {stdio: "pipe"});
  const app = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL);
  app.searchParams.set("schema", schema);
  restricted = new PrismaClient({datasourceUrl: app.href});
});
after(async () => {
  await restricted?.$disconnect();
  await owner?.$disconnect();
});

function fixture() {
  const createdAt = "2025-03-01T09:00:00.000Z";
  const base = normalizeDatabase({});
  base.suppliers.push({id: "supplier", name: "Fixture supplier", type: "Supplier", phone: "", email: "", address: "", createdAt});
  base.customers.push({id: "customer", name: "Fixture customer", type: "Customer", phone: "", email: "", address: "", creditLimit: 0, medicalRepId: "", createdAt});
  base.medicines.push({id: "medicine", supplierId: "supplier", name: "Fixture medicine", sku: "", category: "", batch: "", location: "", stock: 10, price: 23, cost: 21, createdAt});
  base.sales.push({id: "sale-fixture", customerId: "customer", invoiceNumber: "INV-HIST", total: 10.001, date: "2025-03-01", createdAt, notes: "", createdBy: "",
    items: [{medicineId: "medicine", quantity: 1, unitPrice: 10.001, lineTotal: 10.001, unitCost: "invalid historical cost"}],
    bonusItems: [{medicineId: "medicine", quantity: 1, unitPrice: 0, lineTotal: 0, unitCost: 0}]});
  return base;
}
const pgTest = (name, fn) => test(name, {skip: !(databaseUrl && run) && "Requires isolated PostgreSQL"}, fn);

pgTest("Nullable historical cost import rolls back sources when evidence insertion fails", async () => {
  await owner.$executeRaw`CREATE FUNCTION fixture_block_cost_evidence() RETURNS trigger
    LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic evidence rejection'; END $$`;
  await owner.$executeRaw`CREATE TRIGGER fixture_block_cost_evidence AFTER INSERT ON "HistoricalInvoiceEvidence"
    FOR EACH ROW EXECUTE FUNCTION fixture_block_cost_evidence()`;
  try {
    await assert.rejects(initializeEmptyPostgresDatabase(owner, fixture()), /Synthetic evidence rejection/);
    assert.equal(await owner.sale.count(), 0);
    assert.equal(await owner.saleItem.count(), 0);
    assert.deepEqual(await owner.$queryRaw`SELECT count(*)::int AS n FROM "HistoricalInvoiceEvidence"`, [{n: 0}]);
  } finally {
    await owner.$executeRaw`DROP TRIGGER fixture_block_cost_evidence ON "HistoricalInvoiceEvidence"`;
    await owner.$executeRaw`DROP FUNCTION fixture_block_cost_evidence()`;
  }
});

pgTest("Nullable historical cost persists original evidence, preserves recorded zero and blocks cost recognition", async () => {
  const input = fixture();
  const original = structuredClone(input);
  await initializeEmptyPostgresDatabase(owner, input);
  assert.deepEqual(input, original);
  const line = await owner.saleItem.findUniqueOrThrow({where: {id: "sale-fixture:normal:1"}});
  const {sales} = await loadDatabaseFromPostgres(restricted);
  assert.equal(sales[0].items[0].unitCost, null);
  assert.equal(sales[0].bonusItems[0].unitCost, 0);
  assert.equal(sales[0].total, 10.001);
  assert.equal(line.unitCost, null);
  assert.deepEqual(await owner.$queryRaw`SELECT status, "originalValue", "effectiveValue" FROM "HistoricalInvoiceEvidence"`,
    [{status: "invalid", originalValue: "invalid historical cost", effectiveValue: null}]);
  await assert.rejects(restricted.saleItem.create({data: {...line, id: "runtime-null", lineNo: 2}}), /authorized historical import/);
  const source = await owner.sale.findUniqueOrThrow({where: {id: "sale-fixture"}});
  await owner.sale.create({data: {...source, id: "no-evidence-sale", invoiceNumber: "INV-NO-EVIDENCE"}});
  try {
    await assert.rejects(owner.saleItem.create({data: {...line, id: "owner-no-evidence", saleId: "no-evidence-sale"}}),
      /durable historical evidence/);
  } finally {
    await owner.sale.delete({where: {id: "no-evidence-sale"}});
  }
  await assert.rejects(owner.$queryRaw`SELECT accounting_sales_invoice_source('sale-fixture', false)`, /historical sales lines/);
  assert.deepEqual(await owner.$queryRaw`SELECT auto_source('sale', 'sale-fixture')->>'review' AS review`,
    [{review: "Historical invoice evidence requires review"}]);
});

pgTest("Logical PostgreSQL recovery preserves nullable historical cost and original evidence", async () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { createHash } = require("node:crypto");
  const source = new URL(databaseUrl);
  const target = new URL(process.env.ALNAWAA_ACCEPTANCE_RECOVERY_URL || "");
  assert.equal(source.host, "127.0.0.1:55474");
  assert.equal(target.host, source.host);
  assert.equal(source.pathname, `/alnawaa_regression_phase1_${run}`);
  assert.equal(target.pathname, source.pathname + "_recovery");
  assert.equal(target.username, source.username);
  const [{schema}] = await owner.$queryRaw`SELECT current_schema() AS schema`;
  assert.match(schema, /^nullable_cost_[a-f0-9]+$/);
  const digest = createHash("sha256").update("fixture revision two").digest("hex");
  await owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
    ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","evidenceReference","evidenceHash","observerId")
    VALUES ('sale-item','sale-fixture:normal:1','unitCost',2,'invalid',true,'"invalid historical cost"'::jsonb,
      'Retained second observation',${digest},'fixture-owner')`;

  const actor = {id: "recovery-admin", name: "Synthetic recovery admin"};
  const { writeAccountingSettings } = require("../lib/accounting-settings");
  const { writeLedgerAccount } = require("../lib/ledger-accounts");
  const { writeJournalEntry } = require("../lib/journal-entries");
  await owner.user.create({data: {...actor, email: "recovery-admin@example.test", role: "Admin"}});
  await writeAccountingSettings(owner, "configure", {cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Recovery fixture"}, actor);
  const year = (await writeAccountingSettings(owner, "fiscal-years", {code: "RECOVERY-2026", startDate: "2026-01-01", endDate: "2026-12-31"}, actor)).body.record;
  await writeAccountingSettings(owner, "periods", {fiscalYearId: year.id, code: "RECOVERY-JAN", startDate: "2026-01-01", endDate: "2026-01-31"}, actor);
  const debit = (await writeLedgerAccount(owner, "create", {code: "REC-D", name: "Recovery debit", type: "asset", reason: "Fixture"}, actor)).body.account;
  const credit = (await writeLedgerAccount(owner, "create", {code: "REC-C", name: "Recovery credit", type: "equity", reason: "Fixture"}, actor)).body.account;
  const draft = (await writeJournalEntry(owner, "create", {postingDate: "2026-01-10", description: "Independent posted opening",
    lines: [{accountId: debit.id, debit: "10.001", credit: "0"}, {accountId: credit.id, debit: "0", credit: "10.001"}]}, actor)).body.journal;
  await writeJournalEntry(owner, "post", {expectedRevision: draft.revision}, actor, undefined, draft.id);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "alnawaa-cost-recovery-"));
  const archive = path.join(directory, "schema.dump");
  const env = url => ({PATH: process.env.PATH, PGPASSWORD: decodeURIComponent(url.password),
    PGHOST: url.hostname, PGPORT: url.port, PGUSER: decodeURIComponent(url.username), PGDATABASE: url.pathname.slice(1)});
  target.searchParams.set("schema", schema);
  const recovered = new PrismaClient({datasourceUrl: target.href});
  const evidence = tx => tx.$queryRaw`SELECT * FROM "HistoricalInvoiceEvidence" ORDER BY "sourceId", revision`;
  const sale = tx => tx.sale.findUniqueOrThrow({where: {id: "sale-fixture"}, include: {items: {orderBy: {id: "asc"}}}});
  const journal = tx => tx.journalEntry.findUniqueOrThrow({where: {id: draft.id}, include: {lines: {orderBy: {id: "asc"}}}});
  try {
    assert.deepEqual(await recovered.$queryRaw`SELECT current_database() AS name`, [{name: target.pathname.slice(1)}]);
    await assert.rejects(sale(recovered), /does not exist/);
    execFileSync("pg_dump", ["--format=custom", "--schema", schema, "--file", archive], {env: env(source), stdio: "pipe"});
    execFileSync("pg_restore", ["--dbname", target.pathname.slice(1), "--exit-on-error", "--single-transaction", "--no-owner", archive],
      {env: env(target), stdio: "pipe"});
    assert.deepEqual(await sale(recovered), await sale(owner));
    assert.deepEqual(await journal(recovered), await journal(owner));
    const restoredEvidence = await evidence(recovered);
    assert.deepEqual(restoredEvidence, await evidence(owner));
    assert.equal(restoredEvidence.length, 2);
    await assert.rejects(recovered.$executeRaw`DELETE FROM "HistoricalInvoiceEvidence"`, /protected/);
    await assert.rejects(recovered.$queryRaw`SELECT accounting_sales_invoice_source('sale-fixture', false)`, /historical sales lines/);
    await assert.rejects(recovered.sale.update({where: {id: "sale-fixture"}, data: {notes: "Prohibited edit"}}), /requires review/);
    const snapshot = await sale(recovered);
    assert.throws(() => execFileSync("pg_restore", ["--dbname", target.pathname.slice(1), "--exit-on-error",
      "--single-transaction", "--no-owner", archive], {env: env(target), stdio: "pipe"}), /already exists/);
    assert.deepEqual(await sale(recovered), snapshot);
    assert.deepEqual(await evidence(recovered), restoredEvidence);
  } finally {
    await recovered.$disconnect();
    fs.rmSync(directory, {recursive: true, force: true});
  }
});

pgTest("Amount-only PostgreSQL payment succeeds with an actual NULL historical cost", async () => {
  const {persistDatabaseChanges} = require("../lib/postgres-store");
  const before = await loadDatabaseFromPostgres(restricted);
  const next = structuredClone(before);
  const date = "2026-01-15";
  const createdAt = date + "T12:00:00.000Z";
  next.accountTransactions.push({id: "cost-payment-deposit", accountId: "acct-cashbox", amount: 2,
    type: "deposit", source: "customer_payment", sourceId: "cost-payment", date, createdAt});
  next.customerPayments.push({id: "cost-payment", receiptNumber: "RCPT-NULL-COST", saleId: "sale-fixture",
    customerId: "customer", invoiceNumber: "INV-HIST", invoiceTotal: 10.001, amount: 2,
    method: "Cash", bankAccountId: "acct-cashbox", accountTransactionId: "cost-payment-deposit", date, createdAt});
  await persistDatabaseChanges(restricted, next, before);
  const after = await loadDatabaseFromPostgres(restricted);
  const invoice = after.sales.find(sale => sale.id === "sale-fixture");
  assert.equal(invoice.totalPaid, 2);
  assert.equal(invoice.remainingBalance, 8.001);
  assert.equal(invoice.items[0].unitCost, null);
  assert.equal(after.accountTransactions.filter(row => row.sourceId === "cost-payment").length, 1);
});
