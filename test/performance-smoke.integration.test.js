"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { randomBytes } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { Prisma, PrismaClient } = require("@prisma/client");
const { writeAccountingSettings } = require("../lib/accounting-settings");
const { writeLedgerAccount } = require("../lib/ledger-accounts");
const { writeReceivable } = require("../lib/receivables-write");
const { writeSalesAccounting } = require("../lib/sales-accounting-write");
const { salesAnalyticsResponse } = require("../lib/sales-analytics-http");

const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const systemId = process.env.ALNAWAA_TEST_DATABASE_SYSTEM_ID;
const admin = { id: "analytics-admin", name: "Synthetic reviewer" };
const maker = { id: "analytics-maker", name: "Synthetic accountant" };
const clientA = "analytics-client-a", clientB = "analytics-client-b";
const range = { from: "2026-01-10", to: "2026-01-31" };
const date = value => new Date(`${value}T00:00:00Z`);

// Supply the system identifier independently from the disposable cluster's control data.
function fixtureTarget() {
  let url;
  try { url = new URL(databaseUrl); } catch { assert.fail("Invalid explicit PostgreSQL fixture URL"); }
  assert.ok(url.protocol === "postgresql:" && url.hostname === "127.0.0.1" && !url.hash,
    "Expected a literal IPv4 loopback PostgreSQL fixture endpoint");
  assert.ok(Number(url.port) >= 1024 && ![4280, 4281, 4282, 5432, 55460, 55463].includes(Number(url.port)),
    "Expected a dedicated, explicit, non-protected fixture port");
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  assert.ok(/^[a-z_][a-z0-9_]*$/.test(url.username) && url.password.length > 0, "Expected fixture owner credentials");
  assert.ok(url.search === "" || url.search === "?schema=public", "Only the base public schema selector is allowed");
  assert.ok(/^[1-9]\d{0,19}$/.test(systemId ?? ""), "Pin the independently verified fixture system identifier");
  url.searchParams.set("schema", "public");
  return url;
}

async function verifyTarget(prisma, url, schema) {
  const [identity] = await prisma.$queryRaw`
    SELECT current_database() AS db, current_user AS role, session_user AS session_role,
           pg_catalog.pg_get_userbyid(d.datdba) AS owner, current_schema() AS schema,
           (pg_catalog.pg_control_system()).system_identifier::text AS system_id,
           current_setting('server_version_num')::int / 10000 AS major
    FROM pg_catalog.pg_database d WHERE d.datname = current_database()`;
  assert.deepEqual(identity, { db: url.pathname.slice(1), role: url.username, session_role: url.username,
    owner: url.username, schema, system_id: systemId, major: 18 });
}

async function seed(prisma) {
  await prisma.companySettings.create({ data: { companyName: "Synthetic sales analytics" } });
  for (const [actor, role] of [[admin, "Admin"], [maker, "Accountant"]]) {
    await prisma.user.create({ data: { ...actor, role, email: `${actor.id}@example.org`, status: "Active" } });
  }
  for (const id of [clientA, clientB]) {
    await prisma.customer.create({ data: { id, name: id, phone: "test", createdAt: date("2026-01-01") } });
  }
  await writeAccountingSettings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Synthetic foundation" }, admin);
  const { body: { record: year } } = await writeAccountingSettings(prisma, "fiscal-years", {
    code: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31",
  }, admin);
  await writeAccountingSettings(prisma, "periods", {
    fiscalYearId: year.id, code: "AN2026", startDate: "2026-01-01", endDate: "2026-12-31",
  }, admin);
  const account = async (code, type) => (await writeLedgerAccount(prisma, "create", {
    code, name: code, type, reason: "Synthetic chart account",
  }, admin)).body.account.id;
  const revenueAccountId = await account("AN-REVENUE", "income");
  const receivableAccountId = await account("AN-AR", "asset");
  const discountAccountId = await account("AN-DISCOUNT", "income");
  const returnsAccountId = await account("AN-RETURNS", "income");
  await writeReceivable(prisma, "configure", { accountId: receivableAccountId, reason: "Synthetic AR control" }, admin);
  await writeSalesAccounting(prisma, "configure", {
    revenueAccountId, receivableAccountId, discountAccountId, returnsAccountId, reason: "Synthetic sales policy",
  }, admin);
  return revenueAccountId;
}

async function saleSource(prisma, id, customerId, amount) {
  // The existing writers support header-only invoices. The fixture needs no inventory, FX or cost data.
  await prisma.sale.create({ data: { id, customerId, invoiceNumber: `INV-${id}`, date: date("2026-01-01"),
    dueDate: date("2026-01-31"), total: amount, totalPaid: "0", remainingBalance: amount,
    paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: date("2026-01-01") } });
}

async function approveAndPost(write, prisma, draft) {
  const { body: { workflow } } = await write(prisma, "approve", {
    expectedRevision: draft.revision, reason: "Independent synthetic approval",
  }, admin, undefined, draft.id);
  return (await write(prisma, "post", { expectedRevision: workflow.revision }, maker, undefined, workflow.id)).body.workflow;
}

test("isolated performance smoke baseline for canonical reporting", {
  skip: databaseUrl === undefined && "Requires an explicit isolated ALNAWAA_TEST_DATABASE_URL and system identifier",
}, async () => {
  const base = fixtureTarget();
  const schema = `sales_analytics_${randomBytes(12).toString("hex")}`;
  const schemaIdentifier = Prisma.raw(`"${schema}"`);
  const control = new PrismaClient({ datasourceUrl: base.href });
  let prisma, created = false;
  try {
    await verifyTarget(control, base, "public");
    const [publicState] = await control.$queryRaw`SELECT count(*)::int AS tables FROM pg_catalog.pg_tables WHERE schemaname = 'public'`;
    assert.equal(publicState.tables, 0, "Expected an empty public schema on the disposable target");
    await control.$executeRaw`CREATE SCHEMA ${schemaIdentifier}`;
    created = true;
    const fixtureUrl = new URL(base);
    fixtureUrl.searchParams.set("schema", schema);
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: fixtureUrl.href }, stdio: "pipe",
    });
    prisma = new PrismaClient({ datasourceUrl: fixtureUrl.href });
    await verifyTarget(prisma, base, schema);
    const revenueAccountId = await seed(prisma);
    const tokenHash = "synthetic-report-token";
    await prisma.session.create({ data: { tokenHash, userId: admin.id, expiresAt: date("2100-01-01") } });
    const identity = { userId: admin.id, tokenHash };
    const read = async (filters = {}, context = identity) => (await salesAnalyticsResponse(prisma,
      new URLSearchParams({ ...range, view: "client", ...filters }), context)).body;
    assert.deepEqual((await read()).rows, []);
    assert.equal(await prisma.salesAnalyticsCapture.count(), 0);

    await saleSource(prisma, "analytics-sale-ar", clientA, "17.005");
    const ar = (await writeReceivable(prisma, "create", { saleId: "analytics-sale-ar", postingDate: range.from,
      counterAccountId: revenueAccountId, description: "Synthetic AC05 invoice", allocations: [],
    }, maker, undefined, undefined, "invoice")).body.workflow;
    await approveAndPost(writeReceivable, prisma, ar);

    await saleSource(prisma, "analytics-sale-ac08", clientB, "20.003");
    const draft = (await writeSalesAccounting(prisma, "create", { saleId: "analytics-sale-ac08", mode: "credit",
      recognitionDate: range.to, description: "Synthetic AC08 invoice", discountAmount: "2.001",
    }, maker, undefined, undefined, "invoice")).body.workflow;
    assert.deepEqual((await read({ clientId: clientB })).rows, []);
    const posted = await approveAndPost(writeSalesAccounting, prisma, draft);
    assert.equal(await prisma.journalSourceClaim.count({ where: { sourceType: "sale" } }), 2);
    assert.equal(await prisma.salesAnalyticsPosting.count(), 0);

    const result = await read();
    assert.deepEqual(result.rows.map(row => [row.id, row.gross, row.discount, row.net]), [
      [clientA, "17.005", "0.000", null],
      [clientB, "20.003", "2.001", null],
    ]);
    assert.equal(result.net, "35.007");
    const product = await read({ view: "product", representativeId: "unknown", warehouseId: "unknown" });
    assert.deepEqual(product.rows.map(row => [row.id, row.gross]), [[null, "37.008"]]);
    const manager = "analytics-manager";
    await prisma.user.create({ data: { id: manager, name: "Synthetic manager", role: "Manager",
      email: "manager@example.org", status: "Active" } });
    await prisma.session.create({ data: { tokenHash: manager, userId: manager, expiresAt: date("2100-01-01") } });
    assert.deepEqual((await read({}, { userId: manager, tokenHash: manager })).rows, result.rows);
    const download = { format: "xlsx", locale: "ar", reportVersion: result.reportVersion };
    await assert.rejects(read(download, { userId: manager, tokenHash: manager, exporting: true }), { statusCode: 403 });
    const workbook = await read(download, { ...identity, exporting: true });
    assert.equal(workbook.subarray(0, 4).toString("hex"), "504b0304");
    assert.match(workbook.toString(), /20\.003/);

    await writeSalesAccounting(prisma, "reverse", { expectedRevision: posted.revision, recognitionDate: "2026-02-02",
      reason: "Reviewed synthetic reversal",
    }, admin, undefined, posted.id);
    assert.deepEqual((await read()).rows, result.rows);
    const reversal = await read({ from: "2026-02-02", to: "2026-02-02" });
    assert.deepEqual(reversal.rows.map(row => [row.id, row.gross, row.discount]), [[clientB, "-20.003", "-2.001"]]);
    assert.equal(reversal.net, "-18.002");

    const { performance } = require("node:perf_hooks");
    const { readSalesAnalytics } = require("../lib/sales-analytics-report");
    const { authorizeSalesAnalytics } = require("../lib/sales-analytics-access");
    const metrics = [];
    for (const concurrency of [1, 5, 10, 25, 50]) {
      const samples = [];
      const started = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (performance.now() - started < 10000) {
          const began = performance.now();
          let status = 200;
          try {
            const value = await readSalesAnalytics(prisma, { ...range, view: "client" },
              (tx, filters) => authorizeSalesAnalytics(tx, identity, filters));
            assert.equal(value.net, "35.007");
          } catch (error) { status = error.statusCode || 500; }
          samples.push({ ms: performance.now() - began, status, timeout: false });
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }));
      metrics.push({ module: "canonical-report-two-invoices", concurrency,
        durationSeconds: (performance.now() - started) / 1000, samples });
      require("node:fs").writeFileSync(process.env.ALNAWAA_PERFORMANCE_METRICS, JSON.stringify({ stages: metrics }) + "\n");
      assert.equal(samples.filter(sample => sample.status !== 200).length, 0,
        "Stop increasing concurrency on report or reconciliation failure");
    }
    const plan = await prisma.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
      SELECT j.id FROM "JournalEntry" j WHERE j.status = 'posted' AND j."companyId" = 'default'
        AND j."postingDate" BETWEEN '2026-01-10'::date AND '2026-01-31'::date ORDER BY j."postingDate", j.id LIMIT 1001`;
    require("node:fs").writeFileSync(process.env.ALNAWAA_PERFORMANCE_METRICS + ".plan.json", JSON.stringify(plan) + "\n");
  } finally {
    try {
      await prisma?.$disconnect();
    } finally {
      try {
        if (created) {
          await verifyTarget(control, base, "public");
          await control.$executeRaw`DROP SCHEMA ${schemaIdentifier} CASCADE`;
          const [cleanup] = await control.$queryRaw`SELECT
            NOT EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = ${schema}) AS removed,
            NOT EXISTS (SELECT 1 FROM pg_catalog.pg_tables WHERE schemaname = 'public') AS public_empty`;
          assert.deepEqual(cleanup, { removed: true, public_empty: true });
        }
      } finally {
        await control.$disconnect();
      }
    }
  }
});
