"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { randomBytes, createHash } = require("node:crypto");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");

const acceptanceRun = process.env.ALNAWAA_ACCEPTANCE_RUN;
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;

test("historical invoice profiles keep amount-only decisions distinct from line-cost recognition", {
  skip: !(acceptanceRun && databaseUrl) && "Requires isolated PostgreSQL acceptance launcher",
}, async () => {
  assert.ok(acceptanceRun && databaseUrl && process.env.ALNAWAA_ACCEPTANCE_PYTHON);
  const schema = `invoice_profile_${randomBytes(8).toString("hex")}`;
  const ownerUrl = new URL(databaseUrl);
  assert.equal(ownerUrl.host, "127.0.0.1:55474");
  assert.equal(ownerUrl.pathname, `/alnawaa_regression_phase1_${acceptanceRun}`);
  ownerUrl.searchParams.set("schema", schema);
  const runtimeUrl = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  assert.equal(runtimeUrl.host, ownerUrl.host);
  assert.equal(runtimeUrl.pathname, ownerUrl.pathname);
  runtimeUrl.searchParams.set("schema", schema);
  const owner = new PrismaClient({ datasourceUrl: ownerUrl.href });
  const runtime = new PrismaClient({ datasourceUrl: runtimeUrl.href });
  try {
    execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"],
      { env: { ...process.env, DATABASE_URL: ownerUrl.href }, stdio: "pipe" });
    const date = new Date("2020-02-20T00:00:00Z");
    await owner.customer.create({ data: { id: "client-fixture", name: "Synthetic client", phone: "", createdAt: date } });
    await owner.supplier.create({ data: { id: "supplier-fixture", name: "Synthetic supplier", phone: "", createdAt: date } });
    await owner.medicine.create({ data: { id: "medicine-fixture", name: "Synthetic medicine", sku: "M",
      category: "", batch: "B", supplierId: "supplier-fixture", price: "99.999", cost: "95.500", createdAt: date } });
    await owner.sale.create({ data: { id: "sale-fixture", invoiceNumber: "HIST-PROFILE-1", date, customerId: "client-fixture",
      total: "11.111", totalPaid: 0, remainingBalance: "11.111", paymentStatus: "Unpaid",
      deliveryStatus: "Ready", createdAt: date } });
    await owner.saleItem.create({ data: { id: "line-fixture", saleId: "sale-fixture", lineNo: 1, kind: "NORMAL",
      medicineId: "medicine-fixture", name: "Synthetic line", quantity: 1, unitPrice: "11.111",
      unitCost: "3.100", lineTotal: "11.111" } });
    const inspect = () => owner.$queryRaw`SELECT
      historical_invoice_has_issue('sale', 'sale-fixture', NULL, false) AS amount,
      historical_invoice_has_issue('sale', 'sale-fixture', NULL, true) AS cost,
      auto_source('sale', 'sale-fixture')->>'review' AS review`;
    assert.deepEqual(await inspect(), [{ amount: false, cost: false, review: null }]);
    const costHash = createHash("sha256").update("3.100").digest("hex");
    await owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","evidenceReference","evidenceHash","observerId")
      VALUES ('sale-item','line-fixture','unitCost',1,'unverified-legacy-fallback',true,to_jsonb('3.100'::text),
        'synthetic profile fixture',${costHash},'fixture-owner')`;
    assert.deepEqual(await inspect(), [{ amount: false, cost: true, review: "Historical invoice evidence requires review" }]);
    execFileSync(process.env.ALNAWAA_ACCEPTANCE_PYTHON, ["scripts/acceptance/run.py", "grant-runtime", schema], { stdio: "pipe" });
    await assert.rejects(runtime.$queryRaw`SELECT historical_invoice_has_issue('sale', 'sale-fixture', NULL, false)`, /permission denied/);
    await assert.rejects(runtime.saleItem.update({ where: { id: "line-fixture" }, data: { unitCost: "8.000" } }),
      /Historical invoice evidence requires review/);

    const receipt = { id: "delivery-fixture", receiptNumber: "HIST-DELIVERY-1", saleId: "sale-fixture",
      invoiceNumber: "HIST-PROFILE-1", date, customerId: "client-fixture", customerName: "Synthetic client",
      total: "11.111", createdAt: date };
    await runtime.deliveryReceipt.create({ data: receipt });
    const dateHash = createHash("sha256").update("2020-02-30").digest("hex");
    await owner.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","evidenceReference","evidenceHash","observerId")
      VALUES ('sale','sale-fixture','date',1,'invalid',true,to_jsonb('2020-02-30'::text),
        'synthetic date fixture',${dateHash},'fixture-owner')`;
    assert.deepEqual(await inspect(), [{ amount: true, cost: true, review: "Historical invoice evidence requires review" }]);
    await assert.rejects(runtime.deliveryReceipt.create({ data: { ...receipt, id: "delivery-blocked", receiptNumber: "HIST-DELIVERY-2" } }),
      /Historical invoice evidence requires review/);
    assert.equal(await runtime.deliveryReceipt.count(), 1);
  } finally {
    await runtime.$disconnect();
    await owner.$disconnect();
  }
});
