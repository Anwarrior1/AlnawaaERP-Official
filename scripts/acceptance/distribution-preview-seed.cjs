// Synthetic local review sample derived from the verified distribution integration fixture.
"use strict";
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings } = require("../../lib/accounting-settings");
const { writeLedgerAccount } = require("../../lib/ledger-accounts");
const { writeReceivable } = require("../../lib/receivables-write");
const { writeSalesAccounting } = require("../../lib/sales-accounting-write");
const { writeInventoryAccounting } = require("../../lib/inventory-accounting-write");

const systemId = process.env.ALNAWAA_TEST_DATABASE_SYSTEM_ID;
const admin = { id: "analytics-admin", name: "Synthetic reviewer" };
const maker = { id: "analytics-maker", name: "Synthetic accountant" };
const clientA = "analytics-client-a", clientB = "analytics-client-b";
const date = value => new Date(`${value}T00:00:00Z`);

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


async function main() {
  const url = new URL(process.env.ALNAWAA_TEST_DATABASE_URL);
  const prisma = new PrismaClient({datasourceUrl: url.href});
  try {
    await verifyTarget(prisma, url, process.env.PREVIEW_SCHEMA);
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

    const fs = require("node:fs"), crypto = require("node:crypto");
    const login = JSON.parse(fs.readFileSync(process.env.PREVIEW_LOGIN_FILE, "utf8"));
    const salt = crypto.randomBytes(16).toString("hex");
    const digest = crypto.scryptSync(login.password, salt, 32, {N:32768,r:8,p:1,maxmem:64*1024*1024}).toString("hex");
    await prisma.user.update({where:{id:admin.id},data:{email:login.email,name:"Synthetic Preview Admin",salt,passwordHash:`scrypt$32768$8$1$${digest}`,createdAt:new Date()}});
    await prisma.companySettings.update({where:{id:"default"},data:{companyName:"Synthetic medicine distribution preview"}});
    console.log("Canonical synthetic sample created: 350 sold, 20 returned, 330 net for Anwar.");
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error("Synthetic preview seed failed"); process.exitCode=1; });
