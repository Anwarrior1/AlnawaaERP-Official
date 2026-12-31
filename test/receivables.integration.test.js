"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writeJournalEntry: journals } = require("../lib/journal-entries");
const { readGeneralLedger } = require("../lib/accounting-reports");
const { readReceivables: read } = require("../lib/receivables-reports");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const admin = { id: "ar-admin", name: "AR Admin" }, accountant = { id: "ar-accountant", name: "AR Accountant" };
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
const date = value => new Date(`${value}T00:00:00Z`);
let prisma, schema, control, cash, revenue, returns, customer, other, period, bankAccount, refs = {}, legacyPayment, receiptNumber = 1;
const q = { asOf: "2026-02-15" };
const createAccount = async (code, type) => (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic AR test" }, admin)).body.account;
async function invoiceSource(id, amount, party = customer, dueDate = "2026-01-31") {
  return prisma.sale.create({ data: { id, invoiceNumber: `INV-${id}`, date: date("2026-01-01"), dueDate: dueDate ? date(dueDate) : null, customerId: party.id,
    total: amount, totalPaid: "0", remainingBalance: amount, paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date() } });
}
async function posted(kind, amount, sourceId, party = customer, sourceType) {
  sourceType ||= kind === "invoice" ? "sale" : kind === "payment" ? "ar-receipt" : kind === "credit-note" ? "ar-credit-note" : "ar-adjustment";
  const positive = ["invoice", "debit-adjustment"].includes(kind);
  const snapshot = { amount, customerId: party.id, customerName: party.name, kind, reference: sourceId, dueDate: positive ? "2026-01-31" : null };
  const created = (await journals(prisma, "create", { postingDate: kind === "invoice" ? "2026-01-01" : "2026-02-01", description: "Synthetic AR journal",
    source: { type: sourceType, id: sourceId, snapshot }, lines: positive
      ? [{ accountId: control.id, debit: amount }, { accountId: revenue.id, credit: amount }]
      : [{ accountId: kind === "payment" ? cash.id : returns.id, debit: amount }, { accountId: control.id, credit: amount }] }, admin)).body.journal;
  return (await journals(prisma, "post", { expectedRevision: created.revision }, admin, undefined, created.id)).body.journal;
}
async function link(kind, amount, journal, sourceId, party = customer, sourceType) {
  return prisma.receivableDocument.create({ data: { kind, customerId: party.id, customerName: party.name, sourceId,
    sourceType: sourceType || journal.sourceType, journalEntryId: journal.id, date: date("2026-01-01"), amount,
    approvedById: admin.id, approvedByName: admin.name, approvalReason: "Approved synthetic reference" } });
}
async function doc(kind, amount, sourceId, party = customer, sourceType) {
  const journal = await posted(kind, amount, sourceId, party, sourceType);
  return link(kind, amount, journal, sourceId, party, sourceType);
}
const allocation = (credit, debit, amount, extra = {}) => prisma.receivableAllocation.create({ data: { creditId: credit.id, debitId: debit.id, amount, date: date("2026-02-10"), allocatedById: accountant.id, allocatedByName: accountant.name, reason: "Synthetic allocation", ...extra } });

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)); assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `ac05_${crypto.randomBytes(10).toString("hex")}`; url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "Synthetic AC05" } });
  for (const actor of [admin, accountant]) await prisma.user.create({ data: { id: actor.id, name: actor.name, email: `${actor.id}@example.org`, role: actor === admin ? "Admin" : "Accountant", status: "Active" } });
  customer = await prisma.customer.create({ data: { id: "ar-customer", name: "AR Customer", phone: "test", createdAt: new Date() } });
  other = await prisma.customer.create({ data: { id: "ar-other", name: "Other Customer", phone: "test", createdAt: new Date() } });
  await settings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "AR test foundation" }, admin);
  const year = (await settings(prisma, "fiscal-years", { code: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" }, admin)).body.record;
  period = (await settings(prisma, "periods", { fiscalYearId: year.id, code: "AR-PERIOD", startDate: "2026-01-01", endDate: "2026-12-31" }, admin)).body.record;
  control = await createAccount("1100-AR", "asset"); cash = await createAccount("1000-CASH", "asset"); revenue = await createAccount("4000", "income"); returns = await createAccount("5000", "expense");
  await prisma.receivableControl.create({ data: { accountId: control.id, configuredById: admin.id, configuredByName: admin.name, reason: "Approved control" } });
  bankAccount = await prisma.bankAccount.create({ data: { id: "ar-bank", name: "Synthetic bank", type: "Cashbox", openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0", createdAt: new Date() } });
  for (const id of ["unpaid", "full", "partial", "multiple", "split1", "split2", "credit"]) {
    await invoiceSource(id, "100"); refs[id] = await doc("invoice", "100", id);
  }
  legacyPayment = await prisma.customerPayment.create({ data: { id: "legacy-payment", receiptNumber: `RCPT-${receiptNumber++}`, date: date("2026-02-01"), saleId: "full", customerId: customer.id,
    invoiceNumber: "INV-full", invoiceTotal: "100", amount: "100", method: "Cash", bankAccountId: bankAccount.id, bankAccountName: bankAccount.name, createdAt: new Date() } });
  await prisma.sale.update({ where: { id: "full" }, data: { totalPaid: "100", remainingBalance: "0", paymentStatus: "Paid" } });
  refs.legacyPayment = await doc("payment", "100", legacyPayment.id, customer, "customer-payment");
  refs.partialPayment = await doc("payment", "30", "receipt-partial"); await allocation(refs.partialPayment, refs.partial, "30");
  const m1 = await doc("payment", "40", "receipt-m1"), m2 = await doc("payment", "60", "receipt-m2");
  await allocation(m1, refs.multiple, "40"); await allocation(m2, refs.multiple, "60");
  const split = await doc("payment", "120", "receipt-split"), split2 = await doc("payment", "80", "receipt-split2");
  await allocation(split, refs.split1, "70"); await allocation(split, refs.split2, "50");
  await allocation(split2, refs.split1, "30"); await allocation(split2, refs.split2, "50");
  refs.note = await doc("credit-note", "20", "credit-note-1"); await allocation(refs.note, refs.credit, "20");
  refs.debitAdjustment = await doc("debit-adjustment", "5", "debit-adjustment-1");
  refs.creditAdjustment = await doc("credit-adjustment", "3", "credit-adjustment-1"); await allocation(refs.creditAdjustment, refs.credit, "3");
});
after(async () => { if (prisma) { await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`); await prisma.$disconnect(); } });

pgTest("AC05 reports unpaid, full, partial, multiple and split-payment settlement exactly once", async () => {
  const report = await read(prisma, "aging", q);
  const items = new Map(report.openItems.map(row => [row.sourceId, row]));
  assert.equal(items.get("unpaid").outstanding, "100.000");
  assert.equal(items.get("full").settlement, "settled"); assert.equal(items.get("partial").outstanding, "70.000");
  for (const id of ["multiple", "split1", "split2"]) assert.equal(items.get(id).outstanding, "0.000");
  assert.equal(items.get("credit").outstanding, "77.000"); assert.equal(report.balance, "252.000");
  assert.equal(report.unappliedCredit, "0.000"); assert.equal(report.aging.days1to30, "252.000");
});
pgTest("AC05 statements count receipts and credits once, not again as allocations", async () => {
  const report = await read(prisma, "statement", { from: "2026-02-01", to: q.asOf }, customer.id);
  assert.equal(report.openingBalance, "700.000");
  assert.equal(report.totals.debit, "5.000"); assert.equal(report.totals.credit, "453.000");
  assert.equal(report.closingBalance, "252.000"); assert.equal(report.settlement.balance, report.closingBalance);
  assert.equal(report.allocations.filter(row => row.derived).length, 1);
  assert.equal(report.allocations.find(row => row.derived).relationship, "CustomerPayment.saleId");
  const invoice = await read(prisma, "source", {}, "full", "sale"); assert.equal(invoice.source.invoiceNumber, "INV-full");
  const receipt = await read(prisma, "source", {}, legacyPayment.id, "customer-payment"); assert.equal(receipt.source.saleId, "full");
  const credit = await read(prisma, "source", {}, "credit-note-1", "ar-credit-note"); assert.equal(credit.source.amount, "20");
});
pgTest("AC05 recognized customer balances reconcile with the AC04 control ledger", async () => {
  const report = await read(prisma, "reconciliation", q);
  assert.equal(report.postedArBalance, "252.000"); assert.equal(report.generalLedgerBalance, "252.000");
  assert.equal(report.difference, "0.000"); assert.equal(report.postedScopeReconciled, true); assert.equal(report.fullyReconciled, true);
  assert.equal(report.operationalBridge.difference, "0.000");
  const gl = await readGeneralLedger(prisma, { accountId: control.id, periodId: period.id });
  assert.equal(gl.closingBalance.signed, report.generalLedgerBalance);
});
pgTest("AC05 database guards duplicate recognition, immutable approval, control mapping and invalid allocations", async () => {
  const existing = await prisma.receivableDocument.findUnique({ where: { id: refs.unpaid.id } });
  const { id, ...data } = existing;
  await assert.rejects(prisma.receivableDocument.create({ data }), /Unique constraint/);
  await assert.rejects(posted("invoice", "100", "unpaid"), { statusCode: 409 });
  await assert.rejects(prisma.receivableDocument.update({ where: { id }, data: { amount: "1" } }), /cannot be changed/);
  await assert.rejects(prisma.receivableControl.update({ where: { companyId: "default" }, data: { accountId: cash.id } }), /immutable/);
  await assert.rejects(allocation(refs.legacyPayment, refs.full, "1"), /Legacy receipts/);
  await assert.rejects(allocation(refs.partialPayment, refs.unpaid, "1"), /exceeds document/);
  const otherInvoice = await invoiceSource("other-invoice", "10", other);
  const otherDoc = await doc("invoice", "10", otherInvoice.id, other);
  await assert.rejects(allocation(refs.partialPayment, otherDoc, "1"), /customer/);
  const journal = await posted("credit-note", "1", "not-approved");
  await assert.rejects(prisma.receivableDocument.create({ data: { kind: "credit-note", customerId: customer.id, customerName: customer.name, sourceType: "ar-credit-note", sourceId: "not-approved", journalEntryId: journal.id,
    date: date("2026-02-01"), amount: "1", approvedById: accountant.id, approvedByName: accountant.name, approvalReason: "Not Admin" } }), /Admin approval/);
});
pgTest("AC05 unknown journals and unlinked legacy sources are reported, never silently backfilled", async () => {
  await invoiceSource("unlinked-legacy", "13");
  const report = await read(prisma, "reconciliation", q);
  assert.ok(report.legacyCoverage.invoices.some(row => row.id === "unlinked-legacy" && !row.arDocumentId));
  assert.equal(report.fullyReconciled, false);
  // The unapproved credit journal from the previous test remains explicitly unattributed.
  assert.equal(report.postedScopeReconciled, false);
  assert.ok(report.unattributedJournals.some(row => row.sourceId === "not-approved"));
});
pgTest("AC05 concurrent allocations cannot exceed one receipt", async () => {
  for (const id of ["capacity-a", "capacity-b"]) await invoiceSource(id, "80");
  const a = await doc("invoice", "80", "capacity-a"), b = await doc("invoice", "80", "capacity-b"), receipt = await doc("payment", "100", "capacity-receipt");
  const result = await Promise.allSettled([allocation(receipt, a, "60"), allocation(receipt, b, "60")]);
  assert.equal(result.filter(row => row.status === "fulfilled").length, 1);
  const sum = await prisma.receivableAllocation.aggregate({ where: { creditId: receipt.id }, _sum: { amount: true } });
  assert.equal(sum._sum.amount.toFixed(3), "60.000");
});
pgTest("AC05 a journal reversal releases allocations without mutating their historical records", async () => {
  const before = await prisma.receivableDocument.findUnique({ where: { id: refs.legacyPayment.id } });
  const journal = await prisma.journalEntry.findUnique({ where: { id: before.journalEntryId } });
  await journals(prisma, "reverse", { expectedRevision: journal.revision, postingDate: "2026-02-11", reason: "Reverse synthetic receipt" }, admin, undefined, journal.id);
  const report = await read(prisma, "aging", q);
  assert.equal(report.openItems.find(row => row.sourceId === "full").outstanding, "100.000");
  assert.deepEqual(await prisma.receivableDocument.findUnique({ where: { id: refs.legacyPayment.id } }), before);
});
pgTest("AC05 reports preserve all source, journal, approval and allocation records", async () => {
  const capture = async () => JSON.stringify({ sales: await prisma.sale.findMany(), payments: await prisma.customerPayment.findMany(), docs: await prisma.receivableDocument.findMany(),
    allocations: await prisma.receivableAllocation.findMany(), control: await prisma.receivableControl.findMany(), journalCount: await prisma.journalEntry.count(), eventCount: await prisma.journalEvent.count() });
  const before = await capture();
  await read(prisma, "configuration", {}); await read(prisma, "aging", q); await read(prisma, "reconciliation", q);
  await read(prisma, "legacy", q); await read(prisma, "statement", { from: "2026-01-01", to: q.asOf }, customer.id);
  assert.equal(await capture(), before);
  await assert.rejects(read(prisma, "aging", { asOf: "2026-02-30" }), { statusCode: 400 });
});


pgTest("AC05 one read-only snapshot keeps AR references and GL totals consistent during an atomic commit", async () => {
  await invoiceSource("snapshot-invoice", "7");
  const before = await read(prisma, "reconciliation", q);
  const created = (await journals(prisma, "create", { postingDate: "2026-02-02", description: "Concurrent AR reference",
    source: { type: "sale", id: "snapshot-invoice", snapshot: { customerId: customer.id, customerName: customer.name, amount: "7", dueDate: "2026-02-10" } },
    lines: [{ accountId: control.id, debit: "7" }, { accountId: revenue.id, credit: "7" }] }, admin)).body.journal;
  const proxy = { $transaction: (work, options) => prisma.$transaction(tx => work(new Proxy(tx, {
    get(target, key) {
      if (key !== "receivableControl") return target[key];
      return new Proxy(target.receivableControl, { get(model, field) {
        if (field !== "findUnique") return model[field];
        return async args => {
          const result = await model.findUnique(args);
          const [mode] = await tx.$queryRaw`SELECT current_setting('transaction_read_only') AS readonly, current_setting('transaction_isolation') AS isolation`;
          assert.equal(mode.readonly, "on"); assert.equal(mode.isolation, "repeatable read");
          await prisma.$transaction(async writer => {
            await writer.$queryRaw`SELECT accounting_post_journal(${created.id}::text, ${created.revision}::integer, ${admin.id}::text, ${admin.name}::text)`;
            await writer.receivableDocument.create({ data: { kind: "invoice", customerId: customer.id, customerName: customer.name, sourceType: "sale", sourceId: "snapshot-invoice",
              journalEntryId: created.id, date: date("2026-02-02"), amount: "7", approvedById: admin.id, approvedByName: admin.name, approvalReason: "Atomic synthetic link" } });
          });
          return result;
        };
      } });
    },
  })), options) };
  const report = await read(proxy, "reconciliation", q);
  assert.equal(report.postedArBalance, before.postedArBalance);
  assert.equal(report.generalLedgerBalance, before.generalLedgerBalance);
  const after = await read(prisma, "reconciliation", q);
  const { decimalUnits, formatUnits } = require("../lib/accounting-reports");
  assert.equal(after.postedArBalance, formatUnits(decimalUnits(before.postedArBalance) + 7000n));
  assert.equal(after.generalLedgerBalance, formatUnits(decimalUnits(before.generalLedgerBalance) + 7000n));
});

pgTest("AC05 missing live invoice/receipt sources remain visible even when their net balance is zero", async () => {
  await invoiceSource("missing-source", "9");
  const invoiceRef = await doc("invoice", "9", "missing-source");
  await prisma.customerPayment.create({ data: { id: "missing-source-payment", receiptNumber: `RCPT-${receiptNumber++}`, date: date("2026-02-01"), saleId: "missing-source", customerId: customer.id,
    invoiceNumber: "INV-missing-source", invoiceTotal: "9", amount: "9", method: "Cash", bankAccountId: bankAccount.id, bankAccountName: bankAccount.name, createdAt: new Date() } });
  await doc("payment", "9", "missing-source-payment", customer, "customer-payment");
  // Simulate disappearance through an old restore/reset, not an AR write flow.
  await prisma.sale.delete({ where: { id: "missing-source" } });
  const report = await read(prisma, "reconciliation", q);
  assert.ok(report.legacyCoverage.issues.some(row => row.type === "source-not-present-in-current-as-of-records" && row.sourceId === "missing-source"));
  assert.equal(report.fullyReconciled, false);
  const source = await read(prisma, "source", {}, "missing-source", "sale");
  assert.equal(source.basis, "immutable-journal-snapshot-missing-operational-source");
  assert.equal(source.journalHref, `/api/journals/${invoiceRef.journalEntryId}`);
  assert.equal(source.source.amount, "9");
});
