"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings } = require("../lib/accounting-settings");
const { writeLedgerAccount } = require("../lib/ledger-accounts");
const { writeJournalEntry } = require("../lib/journal-entries");

const acceptanceRun = process.env.ALNAWAA_ACCEPTANCE_RUN;
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;

test("historical invoice evidence upgrade preserves stored invoices and restricts evidence access", {
  skip: !(acceptanceRun && databaseUrl) && "Requires isolated PostgreSQL acceptance launcher",
}, async () => {
  assert.ok(acceptanceRun && databaseUrl);
  const schema = `invoice_evidence_${randomBytes(8).toString("hex")}`;
  const ownerUrl = new URL(databaseUrl);
  assert.equal(ownerUrl.hostname, "127.0.0.1");
  assert.equal(ownerUrl.port, "55474");
  assert.equal(ownerUrl.pathname, `/alnawaa_regression_phase1_${acceptanceRun}`);
  ownerUrl.searchParams.set("schema", schema);
  const runtimeUrl = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  assert.equal(runtimeUrl.host, ownerUrl.host);
  assert.equal(runtimeUrl.pathname, ownerUrl.pathname);
  runtimeUrl.searchParams.set("schema", schema);
  const old = fs.mkdtempSync(path.join(os.tmpdir(), "invoice-evidence-baseline-"));
  const prismaPath = path.resolve("node_modules/prisma/build/index.js");
  const owner = new PrismaClient({ datasourceUrl: ownerUrl.href });
  const runtime = new PrismaClient({ datasourceUrl: runtimeUrl.href });
  const migrate = (/** @type {string} */ file, url = ownerUrl) => execFileSync(process.execPath,
    [prismaPath, "migrate", "deploy", "--schema", file],
    { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
  try {
    const oldMigrations = path.join(old, "migrations");
    fs.mkdirSync(oldMigrations);
    for (const entry of fs.readdirSync("prisma/migrations")) {
      if (entry >= "20261129100000_historical_invoice_evidence" && entry !== "migration_lock.toml") continue;
      fs.cpSync(path.join("prisma/migrations", entry), path.join(oldMigrations, entry), { recursive: true });
    }
    const oldSchema = path.join(old, "schema.prisma");
    fs.writeFileSync(oldSchema, 'datasource db {\n provider = "postgresql"\n url = env("DATABASE_URL")\n}\n');
    migrate(oldSchema);
    const migrated = await owner.$queryRaw`SELECT count(*)::int AS count FROM "_prisma_migrations"
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    assert.deepEqual(migrated, [{ count: 26 }]);
    await owner.customer.create({ data: { id: "historical-client", name: "Synthetic", phone: "", createdAt: new Date("2020-01-02Z") } });
    await owner.sale.create({ data: { id: "historical-sale", invoiceNumber: "HIST-1", date: new Date("2020-02-20Z"),
      customerId: "historical-client", total: "11.111", totalPaid: 0, remainingBalance: "11.111",
      paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date("2020-01-03Z"), createdById: null } });
    const source = await owner.sale.findUniqueOrThrow({ where: { id: "historical-sale" } });
    await owner.companySettings.create({ data: { companyName: "Synthetic historical upgrade" } });
    const actor = { id: "fixture-owner", name: "Synthetic journal actor" };
    await owner.user.create({ data: { ...actor, email: "fixture-owner@example.test", role: "Admin" } });
    await writeAccountingSettings(owner, "configure", {
      cutoverDate: "2027-01-01", effectiveDate: "2027-01-01", reason: "Synthetic upgrade fixture",
    }, actor, undefined);
    const year = (await writeAccountingSettings(owner, "fiscal-years", {
      code: "EVIDENCE-2027", startDate: "2027-01-01", endDate: "2027-12-31",
    }, actor, undefined)).body.record;
    await writeAccountingSettings(owner, "periods", {
      fiscalYearId: year.id, code: "EVIDENCE-JAN", startDate: "2027-01-01", endDate: "2027-01-31",
    }, actor, undefined);
    const cash = (await writeLedgerAccount(owner, "create", {
      code: "EVIDENCE-CASH", name: "Synthetic cash", type: "asset", reason: "Synthetic account",
    }, actor, undefined, undefined)).body.account;
    const equity = (await writeLedgerAccount(owner, "create", {
      code: "EVIDENCE-EQUITY", name: "Synthetic equity", type: "equity", reason: "Synthetic account",
    }, actor, undefined, undefined)).body.account;
    const lines = [{ accountId: cash.id, debit: "11.111" }, { accountId: equity.id, credit: "11.111" }];
    const draft = (await writeJournalEntry(owner, "create", { postingDate: "2027-01-03", lines,
      description: "Synthetic historical invoice journal", source: { type: "sale", id: source.id, snapshot: { amount: "11.111", date: "2020-02-20" } },
    }, actor, undefined, undefined)).body.journal;
    await writeJournalEntry(owner, "post", { expectedRevision: draft.revision }, actor, undefined, draft.id);
    const journal = () => owner.journalEntry.findUniqueOrThrow({ where: { id: draft.id },
      include: { lines: { orderBy: { id: "asc" } } } });
    const postedBefore = await journal();
    const auditBefore = await owner.accountingAuditEvent.findMany({ orderBy: { id: "asc" } });
    const evidenceMigration = "20261129100000_historical_invoice_evidence";
    fs.cpSync(path.join("prisma/migrations", evidenceMigration), path.join(oldMigrations, evidenceMigration), { recursive: true });
    migrate(oldSchema);
    assert.deepEqual(await journal(), postedBefore);
    assert.deepEqual(await owner.accountingAuditEvent.findMany({ orderBy: { id: "asc" } }), auditBefore);
    const migration = fs.readFileSync(
      "prisma/migrations/20261129110000_historical_invoice_transaction_gate/migration.sql", "utf8");
    const doomed = migration.replace(/COMMIT;\s*$/, "SELECT 1 / 0;\nCOMMIT;");
    assert.notEqual(doomed, migration);
    assert.throws(() => execFileSync("psql", ["-Xq", "-v", "ON_ERROR_STOP=1"],
      { input: `SET search_path TO "${schema}", pg_catalog;\n${doomed}`,
        env: { ...process.env, PGHOST: ownerUrl.hostname, PGPORT: ownerUrl.port,
          PGUSER: decodeURIComponent(ownerUrl.username), PGPASSWORD: decodeURIComponent(ownerUrl.password),
          PGDATABASE: ownerUrl.pathname.slice(1) }, stdio: "pipe" }), /division by zero/i);
    assert.deepEqual(await owner.$queryRaw`SELECT to_regclass('"HistoricalInvoiceIntegrityEpoch"')::text AS relation`,
      [{ relation: null }]);
    assert.deepEqual(await journal(), postedBefore);
    const gateMigration = "20261129110000_historical_invoice_transaction_gate";
    fs.cpSync(path.join("prisma/migrations", gateMigration), path.join(oldMigrations, gateMigration), { recursive: true });
    migrate(oldSchema);
    assert.deepEqual(await journal(), postedBefore);
    assert.deepEqual(await owner.accountingAuditEvent.findMany({ orderBy: { id: "asc" } }), auditBefore);
    const nullableCostMigration = "20261129150000_historical_sale_cost_storage";
    for (const name of fs.readdirSync("prisma/migrations").sort()) {
      if (name <= gateMigration || name >= nullableCostMigration) continue;
      fs.cpSync(path.join("prisma/migrations", name), path.join(oldMigrations, name), { recursive: true });
    }
    migrate(oldSchema);
    const column = () => owner.$queryRaw`SELECT is_nullable FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'SaleItem' AND column_name = 'unitCost'`;
    assert.deepEqual(await column(), [{is_nullable: "NO"}]);
    const costSql = fs.readFileSync(path.join("prisma/migrations", nullableCostMigration, "migration.sql"), "utf8");
    const failedCostSql = costSql.replace(/COMMIT;\s*$/, "SELECT 1 / 0;\nCOMMIT;");
    assert.notEqual(failedCostSql, costSql);
    assert.throws(() => execFileSync("psql", ["-Xq", "-v", "ON_ERROR_STOP=1"],
      {input: `SET search_path TO "${schema}", pg_catalog;\n${failedCostSql}`,
        env: {...process.env, PGHOST: ownerUrl.hostname, PGPORT: ownerUrl.port,
          PGUSER: decodeURIComponent(ownerUrl.username), PGPASSWORD: decodeURIComponent(ownerUrl.password),
          PGDATABASE: ownerUrl.pathname.slice(1)}, stdio: "pipe"}), /division by zero/i);
    assert.deepEqual(await column(), [{is_nullable: "NO"}]);
    assert.deepEqual(await journal(), postedBefore);
    const started = performance.now();
    migrate(path.resolve("prisma/schema.prisma"));
    assert.deepEqual(await column(), [{is_nullable: "YES"}]);
    console.log(`Evidence upgrade command on one synthetic invoice: ${Math.round(performance.now() - started)} ms`);
    assert.deepEqual(await owner.sale.findUniqueOrThrow({ where: { id: source.id } }), source);
    assert.deepEqual(await journal(), postedBefore);
    assert.deepEqual(await owner.accountingAuditEvent.findMany({ orderBy: { id: "asc" } }), auditBefore);

    const evidence = (/** @type {number} */ revision) => owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","evidenceReference","evidenceHash","observerId")
      VALUES ('sale',${source.id},'date',${revision},'invalid',true,to_jsonb('2020-02-30'::text),
      'synthetic fixture',${createHash("sha256").update("2020-02-30").digest("hex")},'fixture-owner')`;
    await assert.rejects(owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","evidenceReference","evidenceHash","observerId")
      VALUES ('sale','absent-source','date',1,'missing',false,'fixture',${"0".repeat(64)},'fixture-owner')`, /source is unavailable/);
    assert.ok(process.env.ALNAWAA_ACCEPTANCE_PYTHON);
    execFileSync(process.env.ALNAWAA_ACCEPTANCE_PYTHON, ["scripts/acceptance/run.py", "grant-runtime", schema], { stdio: "pipe" });
    await runtime.$transaction(async tx => {
      assert.deepEqual(await tx.sale.findUniqueOrThrow({ where: { id: source.id } }), source);
      // A separate connection commits evidence after this serializable snapshot.
      await evidence(1);
      await assert.rejects(tx.sale.update({ where: { id: source.id }, data: { notes: "Stale decision" } }),
        /could not serialize|write conflict/i);
      // Roll the aborted PostgreSQL transaction back explicitly.
      throw new Error("fixture rollback");
    }, { isolationLevel: "Serializable" }).then(
      () => assert.fail("The stale transaction unexpectedly committed"),
      error => assert.match(error.message, /fixture rollback/),
    );
    await assert.rejects(owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","effectiveValue","evidenceReference","evidenceHash","observerId")
      VALUES ('sale',${source.id},'date',2,'verified-recorded',true,to_jsonb('2020-02-20'::text),
      to_jsonb('2020-02-20'::text),'fixture',${"0".repeat(64)},'fixture-owner')`, /verification is unavailable/);
    await assert.rejects(evidence(3), /revision conflict/);
    await evidence(2);
    const facts = await owner.$queryRaw`SELECT "revision","originalValue","effectiveValue" FROM "HistoricalInvoiceEvidence"
      ORDER BY "revision"`;
    assert.deepEqual(facts, [
      { revision: 1, originalValue: "2020-02-30", effectiveValue: null },
      { revision: 2, originalValue: "2020-02-30", effectiveValue: null },
    ]);
    await assert.rejects(owner.$executeRaw`DELETE FROM "HistoricalInvoiceEvidence"`, /evidence is protected/);
    await assert.rejects(owner.$executeRaw`TRUNCATE "HistoricalInvoiceEvidence"`, /evidence is protected/);
    await assert.rejects(runtime.$queryRaw`SELECT "originalValue" FROM "HistoricalInvoiceEvidence"`, /permission denied/);
    await assert.rejects(runtime.$executeRaw`UPDATE "HistoricalInvoiceEvidence" SET "revision" = 3`, /permission denied/);
    await assert.rejects(runtime.$executeRaw`UPDATE "HistoricalInvoiceIntegrityEpoch" SET revision = 0`, /permission denied/);
    await assert.rejects(runtime.sale.update({ where: { id: source.id }, data: { notes: "Attempted edit" } }),
      /Historical invoice evidence requires review/);
    await assert.rejects(runtime.sale.delete({ where: { id: source.id } }), /Historical invoice evidence requires review/);
    assert.deepEqual(await runtime.sale.findUniqueOrThrow({ where: { id: source.id } }), source);
    const reversal = (await writeJournalEntry(runtime, "reverse", {
      expectedRevision: postedBefore.revision, postingDate: "2027-01-04", reason: "Authorized synthetic reversal",
    }, actor, undefined, postedBefore.id)).body.journal;
    assert.equal(reversal.status, "posted");
    assert.equal(reversal.originalJournalId, postedBefore.id);
    assert.deepEqual(await journal(), postedBefore);

    // Scoped logical round trip. A production backup product is not exercised.
    /** @param {PrismaClient} client */
    const capture = async (client) => {
      /** @type {{payload: string}[]} */
      const rows = await client.$queryRaw`
      SELECT jsonb_build_object(
        'customer', (SELECT to_jsonb(c) FROM "Customer" c WHERE id = ${source.customerId}),
        'sale', (SELECT to_jsonb(s) FROM "Sale" s WHERE id = ${source.id}),
        'evidence', (SELECT jsonb_agg(to_jsonb(e) ORDER BY "revision") FROM "HistoricalInvoiceEvidence" e
          WHERE "sourceType" = 'sale' AND "sourceId" = ${source.id})
      )::text AS payload`;
      return rows;
    };
    const [record] = await capture(owner);
    const backup = path.join(old, "scoped-backup.json");
    fs.writeFileSync(backup, record.payload, { mode: 0o600 });
    const restoreUrl = new URL(ownerUrl);
    const restoreSchema = `${schema}_restore`;
    assert.match(restoreSchema, /^invoice_evidence_[a-f0-9]{16}_restore$/);
    restoreUrl.searchParams.set("schema", restoreSchema);
    let restored;
    try {
      migrate(path.resolve("prisma/schema.prisma"), restoreUrl);
      restored = new PrismaClient({ datasourceUrl: restoreUrl.href });
      const payload = fs.readFileSync(backup, "utf8");
      await restored.$transaction(async tx => {
        await tx.$executeRaw`INSERT INTO "Customer"
          SELECT * FROM jsonb_populate_record(NULL::"Customer", ${payload}::jsonb->'customer')`;
        await tx.$executeRaw`INSERT INTO "Sale"
          SELECT * FROM jsonb_populate_record(NULL::"Sale", ${payload}::jsonb->'sale')`;
        await tx.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
          SELECT * FROM jsonb_populate_recordset(NULL::"HistoricalInvoiceEvidence", ${payload}::jsonb->'evidence')
          ORDER BY "revision"`;
      });
      assert.deepEqual(await capture(restored), [record]);
      await assert.rejects(restored.sale.delete({ where: { id: source.id } }), /Historical invoice evidence requires review/);
    } finally {
      try {
        await restored?.$disconnect();
      } finally {
        await owner.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${restoreSchema}" CASCADE`);
      }
    }

  } finally {
    await runtime.$disconnect();
    await owner.$disconnect();
    fs.rmSync(old, { recursive: true, force: true });
  }
});
