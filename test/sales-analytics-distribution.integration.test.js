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
const { writeInventoryAccounting } = require("../lib/inventory-accounting-write");
const { readSalesAccounting } = require("../lib/sales-accounting-reports");
const { salesAnalyticsResponse } = require("../lib/sales-analytics-http");

const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const systemId = process.env.ALNAWAA_TEST_DATABASE_SYSTEM_ID;
const admin = { id: "analytics-admin", name: "Synthetic reviewer" };
const maker = { id: "analytics-maker", name: "Synthetic accountant" };
const clientA = "analytics-client-a", clientB = "analytics-client-b";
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

async function approveAndPost(write, prisma, draft) {
  const { body: { workflow } } = await write(prisma, "approve", {
    expectedRevision: draft.revision, reason: "Independent synthetic approval",
  }, admin, undefined, draft.id);
  return (await write(prisma, "post", { expectedRevision: workflow.revision }, maker, undefined, workflow.id)).body.workflow;
}

test("isolated distribution report preserves canonical medicine/customer quantities, returns, filters and invoice links", {
  skip: !databaseUrl && "Requires an explicit isolated ALNAWAA_TEST_DATABASE_URL and system identifier",
}, async () => {
  const base = fixtureTarget(), schema = `distribution_${randomBytes(10).toString("hex")}`;
  const control = new PrismaClient({ datasourceUrl: base.href });
  let prisma, created = false;
  try {
    await verifyTarget(control, base, "public");
    await control.$executeRaw`CREATE SCHEMA ${Prisma.raw(`"${schema}"`)}`;
    created = true;
    const url = new URL(base); url.searchParams.set("schema", schema);
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe",
    });
    prisma = new PrismaClient({ datasourceUrl: url.href });
    await verifyTarget(prisma, base, schema);
    await seed(prisma);
    const [{ day }] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const account = async (code, type) => (await writeLedgerAccount(prisma, "create", { code, name: code, type, reason: "Synthetic distribution fixture" }, admin)).body.account.id;
    const inventory = { method: "recorded-transaction-cost", effectiveDate: day, reason: "Synthetic recorded unit costs" };
    for (const [key, type] of [["inventoryAccountId", "asset"], ["cogsAccountId", "expense"], ["writeoffAccountId", "expense"],
      ["adjustmentAccountId", "expense"], ["varianceAccountId", "expense"], ["openingAccountId", "equity"]]) inventory[key] = await account(`DIST-${key}`, type);
    await writeInventoryAccounting(prisma, "configure", inventory, admin);
    await prisma.supplier.create({ data: { id: "dist-supplier", name: "Synthetic supplier", phone: "test", createdAt: date(day) } });
    const completeStock = async (kind, input) => {
      let workflow = (await writeInventoryAccounting(prisma, "create", { kind, postingDate: day,
        evidenceReason: "Recorded synthetic source quantities", ...input }, maker)).body.workflow;
      workflow = (await writeInventoryAccounting(prisma, "approve", { expectedRevision: workflow.revision, reason: "Independent fixture approval" }, admin, undefined, workflow.id)).body.workflow;
      return (await writeInventoryAccounting(prisma, "post", { expectedRevision: workflow.revision }, maker, undefined, workflow.id)).body.workflow;
    };
    for (const [id, sku, name, price] of [["dist-a", "A500", "Anwar 500mg", "1"], ["dist-b", "B250", "Medicine B", "2"]]) {
      await prisma.medicine.create({ data: { id, sku, name, batch: id, category: "Medicines", supplierId: "dist-supplier",
        stock: 0, price, cost: "1", expiry: date("2028-12-31"), createdAt: date(day) } });
      await completeStock("opening", { medicineId: id, amount: "0" });
      await completeStock("adjustment-in", { medicineId: id, quantity: 1000, reference: `START-${id}` });
    }
    const sell = async (id, customerId, items) => {
      const total = items.reduce((n, item) => n + item[1] * item[2], 0).toFixed(3);
      await prisma.$transaction(async tx => {
        await tx.sale.create({ data: { id, customerId, invoiceNumber: `INV-${id}`, date: date(day), dueDate: date(day),
          total, totalPaid: "0", remainingBalance: total, paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: date(day) } });
        for (const [index, [medicineId, quantity, price]] of items.entries()) {
          const medicine = await tx.medicine.update({ where: { id: medicineId }, data: { stock: { decrement: quantity } } });
          await tx.saleItem.create({ data: { id: `${id}-${index}`, saleId: id, kind: "NORMAL", lineNo: index + 1,
            medicineId, name: medicine.name, sku: medicine.sku, batch: medicine.batch, expiry: medicine.expiry,
            quantity, unitCost: "1", unitPrice: String(price), lineTotal: (quantity * price).toFixed(3) } });
        }
      });
      let workflow = (await writeSalesAccounting(prisma, "create", { saleId: id, mode: "credit", recognitionDate: day,
        description: "Synthetic canonical medicine invoice" }, maker, undefined, undefined, "invoice")).body.workflow;
      await approveAndPost(writeSalesAccounting, prisma, workflow);
      return completeStock("issue", { saleId: id });
    };
    const issue = await sell("dist-one", clientA, [["dist-a", 200, 1], ["dist-b", 4, 2]]);
    await sell("dist-two", clientB, [["dist-a", 100, 1]]);
    await sell("dist-three", clientB, [["dist-a", 50, 1]]);
    let note = (await writeSalesAccounting(prisma, "create", { saleId: "dist-one", mode: "credit", reference: "DIST-RETURN", amount: "20.000", recognitionDate: day,
      description: "Recorded customer return" }, maker, undefined, undefined, "return")).body.workflow;
    note = await approveAndPost(writeSalesAccounting, prisma, note);
    await completeStock("sales-return", { noteWorkflowId: note.id, disposition: "restock", returns: [
      { movementId: issue.movements.find(m => m.medicineId === "dist-a").id, quantity: 20 },
    ] });
    await prisma.session.create({ data: { tokenHash: "dist-session", userId: admin.id, expiresAt: date("2100-01-01") } });
    const identity = { userId: admin.id, tokenHash: "dist-session" };
    const scope = { from: day, to: day, view: "product", detail: "distribution" };
    const read = async input => (await salesAnalyticsResponse(prisma, new URLSearchParams({ ...scope, ...input }), identity)).body;
    const report = await read({});
    const product = report.rows.find(row => row.id === "dist-a");
    assert.deepEqual([product.grossQuantity, product.returnedQuantity, product.netQuantity, product.customerCount, product.gross, product.productCode],
      ["350", "20", "330", 2, "350.000", "A500"]);
    assert.equal((await read({ view: "client" })).rows.find(row => row.id === clientA).grossQuantity, null);
    const breakdown = await read({ productId: "dist-a", view: "client" });
    assert.deepEqual(breakdown.rows.map(row => [row.id, row.grossQuantity, row.netQuantity]), [[clientA, "200", "180"], [clientB, "150", "150"]]);
    const medicines = await read({ clientId: clientA });
    assert.equal(medicines.rows.length, 2);
    const invoices = await read({ productId: "dist-a", clientId: clientA, level: "invoices" });
    assert.equal(invoices.rows[0].invoice.href, "/api/sales-accounting/invoices/dist-one");
    const detail = await readSalesAccounting(prisma, "invoice", {}, "dist-one");
    assert.equal(detail.source.record.invoiceNumber, "INV-dist-one");
    assert.equal((await read({ productSearch: "A500" })).rows.length, 1);
    assert.equal((await read({ clientSearch: clientA })).rows[0].grossQuantity, "200");
    assert.equal((await read({ from: "2026-01-01", to: "2026-01-01" })).rows.length, 0);
    assert.equal((await read({ category: "unknown" })).rows.length, 2);
    const paged = await read({ limit: "1" });
    assert.equal(paged.rows.length, 1);
    assert.equal(paged.pagination.total, 2);
    const xlsx = await salesAnalyticsResponse(prisma, new URLSearchParams({ ...breakdown.filters, format: "xlsx", locale: "en", reportVersion: breakdown.reportVersion }), { ...identity, exporting: true });
    assert.match(xlsx.body.toString(), /180/);
    const [{ difference }] = await prisma.$queryRaw`SELECT coalesce(sum(debit-credit),0)::text AS difference FROM "JournalLine"`;
    assert.equal(Number(difference), 0);
    const originalMovement = await prisma.inventoryMovement.findUniqueOrThrow({ where: { id: issue.movements[0].id } });
    await assert.rejects(prisma.inventoryMovement.update({ where: { id: issue.movements[0].id }, data: { quantity: -999 } }),
      error => error.message.includes('23514') && error.message.includes("Accounting history cannot be changed or removed"));
    assert.deepEqual(await prisma.inventoryMovement.findUniqueOrThrow({ where: { id: issue.movements[0].id } }), originalMovement);
  } finally {
    if (prisma) await prisma.$disconnect();
    if (created) await control.$executeRaw`DROP SCHEMA ${Prisma.raw(`"${schema}"`)} CASCADE`;
    await control.$disconnect();
  }
});
