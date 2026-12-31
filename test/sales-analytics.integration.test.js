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
const { readClientInvoiceFaceValues } = require("../lib/sales-analytics");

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
           (pg_catalog.pg_control_system()).system_identifier::text AS system_id
    FROM pg_catalog.pg_database d WHERE d.datname = current_database()`;
  assert.deepEqual(identity, { db: url.pathname.slice(1), role: url.username, session_role: url.username,
    owner: url.username, schema, system_id: systemId });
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

// This authorizes only this synthetic scope. It is not an HTTP authorization contract.
async function authorizeFixture(tx, filters) {
  const [access] = await tx.$queryRaw`SELECT ac_access(${admin.id}, 'sales.read') AS allowed`;
  const user = await tx.user.findUnique({ where: { id: admin.id }, select: { status: true, role: true } });
  return access.allowed && user?.status === "Active" && user.role === "Admin" &&
    (filters.clientId === undefined || [clientA, clientB].includes(filters.clientId));
}

test("live Sales Analytics reads only canonical currently unreversed posted invoices from the disposable schema", {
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
    const read = (filters = range) => readClientInvoiceFaceValues(prisma, filters, authorizeFixture);
    const empty = await read();
    assert.deepEqual(empty.rows, []);
    assert.deepEqual(empty.invoiceFaceValue, { status: "available", amount: "0.000" });

    await saleSource(prisma, "analytics-sale-ar", clientA, "17.005");
    const ar = (await writeReceivable(prisma, "create", { saleId: "analytics-sale-ar", postingDate: range.from,
      counterAccountId: revenueAccountId, description: "Synthetic AC05 invoice", allocations: [],
    }, maker, undefined, undefined, "invoice")).body.workflow;
    await approveAndPost(writeReceivable, prisma, ar);

    const sales = async (id, amount) => {
      await saleSource(prisma, id, clientB, amount);
      return (await writeSalesAccounting(prisma, "create", { saleId: id, mode: "credit", recognitionDate: range.to,
        description: "Synthetic AC08 invoice", discountAmount: "2.001",
      }, maker, undefined, undefined, "invoice")).body.workflow;
    };
    const draft = await sales("analytics-sale-ac08", "20.003");
    assert.deepEqual((await read({ ...range, clientId: clientB })).rows, []);
    const posted = await approveAndPost(writeSalesAccounting, prisma, draft);
    assert.equal(await prisma.journalSourceClaim.count({ where: { sourceType: "sale" } }), 2);
    const result = await read();
    assert.deepEqual(result.rows, [
      { clientId: clientA, invoiceCount: 1, invoiceFaceValue: "17.005" },
      { clientId: clientB, invoiceCount: 1, invoiceFaceValue: "20.003" },
    ]);
    assert.deepEqual(result.invoiceFaceValue, { status: "available", amount: "37.008" });
    assert.deepEqual(result.netSales, { status: "unavailable", amount: null, reason: "returns-and-adjustments-not-reconciled" });
    assert.deepEqual((await read({ ...range, clientId: clientB })).rows, [result.rows[1]]);
    assert.deepEqual((await read({ from: "2026-01-11", to: "2026-01-30" })).rows, []);

    await writeSalesAccounting(prisma, "reverse", { expectedRevision: posted.revision, recognitionDate: "2026-02-02",
      reason: "Reviewed synthetic reversal",
    }, admin, undefined, posted.id);
    assert.deepEqual((await read()).rows, [result.rows[0]]);
    assert.deepEqual((await read({ from: "2026-02-02", to: "2026-02-02" })).rows, []);
  } finally {
    try {
      await prisma?.$disconnect();
    } finally {
      try {
        if (created) {
          await verifyTarget(control, base, "public");
          await control.$executeRaw`DROP SCHEMA ${schemaIdentifier} CASCADE`;
        }
      } finally {
        await control.$disconnect();
      }
    }
  }
});
