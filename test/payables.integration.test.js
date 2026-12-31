"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writePayable: write, readPayableWorkflows } = require("../lib/payables-write");
const { readPayables: report } = require("../lib/payables-reports");
const { writeJournalEntry } = require("../lib/journal-entries");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const admin = { id: "apw-admin", name: "AP Reviewer" }, maker = { id: "apw-maker", name: "AP Maker" }, purchases = { id: "apw-purchases", name: "AP Purchases" };
const date = value => new Date(`${value}T00:00:00Z`), q = { asOf: "2026-02-28" };
let prisma, schema, ap, cash, expense, supplier, other, fullInvoice, partialInvoice, splitA, splitB, incrementalInvoice, fullPayment;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
function idem(action, body, key = crypto.randomBytes(20).toString("hex"), actor = maker) {
  return { userId: actor.id, method: "POST", path: `/ap-test/${action}`, key, requestHash: crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex") };
}
async function create(kind, reference, value, allocations = [], extra = {}, actor = maker, idempotency) {
  const input = { postingDate: kind === "invoice" ? "2026-01-01" : "2026-02-10", counterAccountId: kind === "payment" ? cash.id : expense.id,
    description: `Synthetic ${kind}`, ...(kind === "invoice" ? { purchaseId: reference, dueDate: "2026-01-31" } : extra.legacyPaymentId ? {} : { reference, supplierId: supplier.id, amount: value }), allocations, ...extra };
  return (await write(prisma, "create", input, actor, idempotency, undefined, kind)).body.workflow;
}
const approve = async row => (await write(prisma, "approve", { expectedRevision: row.revision, reason: "Independent synthetic approval" }, admin, undefined, row.id)).body.workflow;
const post = async (row, idempotency) => (await write(prisma, "post", { expectedRevision: row.revision }, maker, idempotency, row.id)).body.workflow;
async function complete(kind, ref, value, allocations, extra) { return post(await approve(await create(kind, ref, value, allocations, extra))); }
async function purchaseSource(ref, amount = "100", party = supplier, invoiceNumber = `INV-${ref}`) {
  return prisma.purchase.create({ data: { id: ref, invoiceNumber, date: date("2026-01-01"), supplierId: party.id, total: amount, paidAmount: "0", remainingBalance: amount, medicineId: "ap-medicine", quantity: 1, unitCost: amount, paymentStatus: "Unpaid", createdAt: new Date() } });
}
async function invoice(ref, amount = "100", party = supplier) {
  await purchaseSource(ref, amount, party);
  return complete("invoice", ref);
}
async function agingItem(document) { return (await report(prisma, "aging", q)).openItems.find(row => row.id === document.id); }
const allocation = (credit, reference, plan, idempotency) => write(prisma, "allocate", { paymentDocumentId: credit.id, reference, date: "2026-02-11", allocations: plan, reason: "Synthetic allocation" }, maker, idempotency);
const footprint = async () => JSON.stringify({ journals: await prisma.journalEntry.count(), claims: await prisma.journalSourceClaim.count(), refs: await prisma.payableDocument.count(),
  events: await prisma.journalEvent.count(), counters: await prisma.journalNumberCounter.findMany(), batches: await prisma.payableAllocationBatch.count(), allocations: await prisma.payableAllocationEvent.count(), workflowEvents: await prisma.payableWorkflowEvent.count() });

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl); assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)); assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `apwrite_${crypto.randomBytes(10).toString("hex")}`; url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "AP write test" } });
  for (const [actor, role] of [[admin, "Admin"], [maker, "Accountant"], [purchases, "Sales"]]) await prisma.user.create({ data: { id: actor.id, name: actor.name, role, email: `${actor.id}@example.org`, status: "Active" } });
  supplier = await prisma.supplier.create({ data: { id: "apw-supplier", name: "AP Supplier", phone: "test", createdAt: new Date() } });
  other = await prisma.supplier.create({ data: { id: "apw-other", name: "Other Supplier", phone: "test", createdAt: new Date() } });
  await prisma.medicine.create({ data: { id: "ap-medicine", name: "Synthetic medicine", sku: "AP-MED", category: "test", batch: "test", stock: 1, reorderLevel: 0,
    cost: "1", price: "1", supplierId: supplier.id, expiry: date("2028-01-01"), createdAt: new Date() } });
  await settings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Synthetic foundation" }, admin);
  const fy = (await settings(prisma, "fiscal-years", { code: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" }, admin)).body.record;
  await settings(prisma, "periods", { fiscalYearId: fy.id, code: "AP2026", startDate: "2026-01-01", endDate: "2026-12-31" }, admin);
  for (const [code, type] of [["AP", "liability"], ["CASH", "asset"], ["PURCHASES", "expense"]]) {
    const account = (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic account" }, admin)).body.account;
    if (code === "AP") ap = account; if (code === "CASH") cash = account; if (code === "PURCHASES") expense = account;
  }
  await assert.rejects(write(prisma, "configure", { accountId: cash.id, reason: "Wrong asset classification" }, admin), { statusCode: 409 });
  await write(prisma, "configure", { accountId: ap.id, reason: "Reviewed control" }, admin);
  await assert.rejects(write(prisma, "configure", { accountId: cash.id, reason: "Cannot change mapping" }, admin), { statusCode: 409 });
});
after(async () => { if (prisma) { await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`); await prisma.$disconnect(); } });

pgTest("AP write creates unpaid invoice recognition through draft, independent approval and journal posting", async () => {
  fullInvoice = await invoice("apw-full");
  const journal = fullInvoice.postedDocument.journalEntry;
  assert.equal(journal.lines[0].accountId, expense.id); assert.equal(journal.lines[0].debit, "100.000");
  assert.equal(journal.lines[1].accountId, ap.id); assert.equal(journal.lines[1].credit, "100.000");
  assert.equal((await agingItem(fullInvoice.postedDocument)).settlement, "unpaid");
});
pgTest("AP payment creation does not post before approval; full payment posts cash/AP and settles once", async () => {
  const sources = await prisma.purchase.findMany();
  const count = await prisma.journalEntry.count();
  const draft = await create("payment", "RECEIPT-FULL", "100", [{ invoiceId: fullInvoice.postedDocumentId, amount: "100" }]);
  assert.equal(draft.state, "draft"); assert.equal(await prisma.journalEntry.count(), count);
  await assert.rejects(post(draft), { statusCode: 409 });
  fullPayment = await post(await approve(draft));
  assert.equal(fullPayment.state, "posted");
  assert.equal(fullPayment.postedDocument.journalEntry.lines[0].debit, "100.000");
  assert.equal(fullPayment.postedDocument.journalEntry.lines[0].accountId, ap.id);
  assert.equal((await agingItem(fullInvoice.postedDocument)).settlement, "settled");
  assert.deepEqual(await prisma.purchase.findMany(), sources);
});
pgTest("AP partial payment, multiple payments and one payment across invoices settle correctly", async () => {
  partialInvoice = await invoice("apw-partial");
  await complete("payment", "PARTIAL-30", "30", [{ invoiceId: partialInvoice.postedDocumentId, amount: "30" }]);
  assert.equal((await agingItem(partialInvoice.postedDocument)).outstanding, "70.000");
  await complete("payment", "PARTIAL-70", "70", [{ invoiceId: partialInvoice.postedDocumentId, amount: "70" }]);
  splitA = await invoice("apw-split-a", "60"); splitB = await invoice("apw-split-b", "40");
  await complete("payment", "SPLIT-100", "100", [{ invoiceId: splitA.postedDocumentId, amount: "60" }, { invoiceId: splitB.postedDocumentId, amount: "40" }]);
  for (const row of [partialInvoice, splitA, splitB]) assert.equal((await agingItem(row.postedDocument)).settlement, "settled");
});
pgTest("AP incremental allocations use immutable batches without duplicating a payment journal", async () => {
  incrementalInvoice = await invoice("apw-incremental");
  const payment = await complete("payment", "INCREMENTAL", "100", [{ invoiceId: incrementalInvoice.postedDocumentId, amount: "30" }]);
  assert.equal((await agingItem(incrementalInvoice.postedDocument)).outstanding, "70.000");
  const count = await prisma.journalEntry.count();
  const body = { paymentDocumentId: payment.postedDocumentId, reference: "TOPUP-70", date: "2026-02-11", allocations: [{ invoiceId: incrementalInvoice.postedDocumentId, amount: "70" }], reason: "Synthetic allocation" };
  const key = idem("allocate", body);
  const first = await write(prisma, "allocate", body, maker, key);
  assert.deepEqual(await write(prisma, "allocate", body, maker, key), first);
  assert.equal(await prisma.journalEntry.count(), count);
  assert.equal((await agingItem(incrementalInvoice.postedDocument)).outstanding, "0.000");
  assert.equal(await prisma.payableAllocationEvent.count({ where: { paymentId: payment.postedDocumentId } }), 2);
});
pgTest("AP rejects payment over-allocation, invoice over-allocation and cross-supplier allocations", async () => {
  const target = await invoice("apw-over"); const outsider = await invoice("apw-other-invoice", "100", other);
  await assert.rejects(create("payment", "OVER-TOTAL", "100", [{ invoiceId: target.postedDocumentId, amount: "100.001" }]), { statusCode: 400 });
  await assert.rejects(create("payment", "OVER-INVOICE", "200", [{ invoiceId: target.postedDocumentId, amount: "100.001" }]), { statusCode: 409 });
  await assert.rejects(create("payment", "CROSS-CUSTOMER", "10", [{ invoiceId: outsider.postedDocumentId, amount: "10" }]), { statusCode: 409 });
});
pgTest("AP duplicate retries and concurrent creation/posting cannot duplicate the business payment", async () => {
  const input = { supplierId: supplier.id, reference: "RETRY-RECEIPT", amount: "10", postingDate: "2026-02-10", counterAccountId: cash.id, description: "Retry payment", allocations: [] };
  const key = idem("create", input);
  const first = await write(prisma, "create", input, maker, key, undefined, "payment");
  assert.deepEqual(await write(prisma, "create", input, maker, key, undefined, "payment"), first);
  await assert.rejects(write(prisma, "create", input, maker, idem("create", input), undefined, "payment"), { statusCode: 409 });
  const approved = await approve(first.body.workflow);
  const postBody = { expectedRevision: approved.revision }, postKey = idem("post", postBody);
  const results = await Promise.allSettled([post(approved, postKey), post(approved, postKey)]);
  assert.ok(results.some(r => r.status === "fulfilled"));
  const replay = await post(approved, postKey);
  assert.equal(replay.postedDocumentId, results.find(r => r.status === "fulfilled").value.postedDocumentId);
  assert.equal(await prisma.journalSourceClaim.count({ where: { sourceType: "ap-payment", sourceId: "RETRY-RECEIPT" } }), 1);
  const concurrent = { ...input, reference: "RACE-CREATE" };
  const creations = await Promise.allSettled([1, 2].map(() => write(prisma, "create", concurrent, maker, idem("create", concurrent), undefined, "payment")));
  assert.equal(creations.filter(r => r.status === "fulfilled").length, 1);
});
pgTest("AP concurrent allocation batches cannot exceed payment capacity", async () => {
  const a = await invoice("apw-capacity-a"), b = await invoice("apw-capacity-b");
  const payment = await complete("payment", "CAPACITY", "100");
  const result = await Promise.allSettled([allocation(payment.postedDocument, "CAP-A", [{ invoiceId: a.postedDocumentId, amount: "80" }]), allocation(payment.postedDocument, "CAP-B", [{ invoiceId: b.postedDocumentId, amount: "80" }])]);
  assert.equal(result.filter(r => r.status === "fulfilled").length, 1);
  const total = await prisma.payableAllocationEvent.aggregate({ where: { paymentId: payment.postedDocumentId }, _sum: { amount: true } });
  assert.equal(total._sum.amount.toFixed(3), "80.000");
});
pgTest("AP debit notes and both supplier adjustment directions require approval and generate correct entries", async () => {
  const target = await invoice("apw-credit");
  const draft = await create("debit-note", "CN-20", "20", [{ invoiceId: target.postedDocumentId, amount: "20" }]);
  await assert.rejects(post(draft), { statusCode: 409 });
  const note = await post(await approve(draft));
  assert.equal(note.postedDocument.journalEntry.lines[1].accountId, expense.id);
  assert.equal(note.postedDocument.journalEntry.lines[1].credit, "20.000");
  assert.equal((await agingItem(target.postedDocument)).outstanding, "80.000");
  const debit = await complete("credit-adjustment", "DA-5", "5", [], { dueDate: "2026-02-28" });
  const credit = await complete("debit-adjustment", "CA-3", "3");
  assert.equal(debit.postedDocument.journalEntry.lines[1].accountId, ap.id);
  assert.equal(credit.postedDocument.journalEntry.lines[0].accountId, ap.id);
});
pgTest("AP authorization rejects role spoofing, self-approval and unauthorized posting/reversal", async () => {
  await assert.rejects(write(prisma, "configure", { accountId: ap.id, reason: "Not Admin" }, maker), { statusCode: 403 });
  await assert.rejects(create("payment", "FORGED-ROLE", "1", [], {}, { ...purchases, role: "Admin" }), { statusCode: 403 });
  const row = await create("payment", "ROLE-BOUNDAPY", "1");
  await assert.rejects(write(prisma, "approve", { expectedRevision: row.revision, reason: "Not Admin" }, maker, undefined, row.id), { statusCode: 403 });
  await assert.rejects(write(prisma, "post", { expectedRevision: row.revision }, purchases, undefined, row.id), { statusCode: 403 });
  await assert.rejects(write(prisma, "void", { expectedRevision: row.revision, reason: "Not Admin" }, maker, undefined, row.id), { statusCode: 403 });
  const own = await create("debit-note", "SELF-APPROVE", "1", [], {}, admin);
  await assert.rejects(write(prisma, "approve", { expectedRevision: own.revision, reason: "Self approval" }, admin, undefined, own.id), { statusCode: 409 });
});
pgTest("AP voids unposted drafts and reverses posted payments without deleting accounting evidence", async () => {
  const draft = await create("payment", "VOID-DRAFT", "1");
  const voided = (await write(prisma, "void", { expectedRevision: draft.revision, reason: "Cancel pending request" }, admin, undefined, draft.id)).body.workflow;
  assert.equal(voided.state, "voided");
  assert.notEqual((await create("payment", "VOID-DRAFT", "1")).id, draft.id);
  const original = await prisma.journalEntry.findUnique({ where: { id: fullPayment.postedDocument.journalEntryId }, include: { lines: true } });
  const allocCount = await prisma.payableAllocationEvent.count({ where: { paymentId: fullPayment.postedDocumentId } });
  const reversed = (await write(prisma, "void", { expectedRevision: fullPayment.revision, postingDate: "2026-02-12", reason: "Reverse incorrect payment" }, admin, undefined, fullPayment.id)).body.workflow;
  assert.equal(reversed.state, "reversed");
  assert.deepEqual(await prisma.journalEntry.findUnique({ where: { id: original.id }, include: { lines: true } }), original);
  assert.equal(await prisma.payableAllocationEvent.count({ where: { paymentId: fullPayment.postedDocumentId } }), allocCount);
  assert.equal((await agingItem(fullInvoice.postedDocument)).outstanding, "100.000");
  await assert.rejects(write(prisma, "void", { expectedRevision: fullPayment.revision, postingDate: "2026-02-12", reason: "Duplicate reversal" }, admin, undefined, fullPayment.id), { statusCode: 409 });
});
pgTest("AP failure after journal posting rolls back the journal, claims, references, events and idempotency result", async () => {
  const target = await invoice("apw-rollback");
  const row = await approve(await create("payment", "ROLLBACK-POST", "100", [{ invoiceId: target.postedDocumentId, amount: "100" }]));
  const before = await footprint(), body = { expectedRevision: row.revision }, key = idem("post", body);
  await prisma.$executeRawUnsafe(`CREATE FUNCTION test_ar_fail_doc() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceId"='ROLLBACK-POST' THEN RAISE EXCEPTION 'Synthetic AP link failure' USING ERRCODE='23514'; END IF; RETURN NEW; END $$`);
  await prisma.$executeRawUnsafe('CREATE TRIGGER test_ar_fail_doc BEFORE INSERT ON "PayableDocument" FOR EACH ROW EXECUTE FUNCTION test_ar_fail_doc()');
  try {
    await assert.rejects(post(row, key), { statusCode: 409 });
    assert.equal(await footprint(), before);
    assert.equal((await readPayableWorkflows(prisma, row.id)).workflow.state, "approved");
  } finally {
    await prisma.$executeRawUnsafe('DROP TRIGGER test_ar_fail_doc ON "PayableDocument"');
    await prisma.$executeRawUnsafe('DROP FUNCTION test_ar_fail_doc()');
  }
  assert.equal((await post(row, key)).state, "posted");
});
pgTest("AP writes preserve statement/aging/GL parity and posted payload immutability", async () => {
  const recon = await report(prisma, "reconciliation", q);
  assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
  const statement = await report(prisma, "statement", { from: "2026-01-01", to: q.asOf }, supplier.id);
  const aging = await report(prisma, "aging", { ...q, supplierId: supplier.id });
  assert.equal(statement.closingBalance, aging.balance);
  const record = await prisma.payableWorkflow.findUnique({ where: { id: fullPayment.id } });
  await assert.rejects(prisma.payableWorkflow.update({ where: { id: record.id }, data: { amount: "1" } }), /immutable/);
  await assert.rejects(prisma.payableAllocationEvent.deleteMany(), /cannot be changed/);
  await assert.rejects(prisma.payableWorkflowEvent.deleteMany(), /cannot be changed/);
});

pgTest("AP protects internal allocation references and committed batch totals", async () => {
  const target = await invoice("apw-internal-batch");
  const payment = await complete("payment", "INTERNAL-BATCH", "100");
  await assert.rejects(allocation(payment.postedDocument, "POST:RESERVED", [{ invoiceId: target.postedDocumentId, amount: "10" }]), { statusCode: 400 });
  const result = await allocation(payment.postedDocument, "SEALED-BATCH", [{ invoiceId: target.postedDocumentId, amount: "10" }]);
  const second = await invoice("apw-internal-batch-other");
  await assert.rejects(prisma.payableAllocationEvent.create({ data: { batchId: result.body.batch.id, paymentId: payment.postedDocumentId,
    invoiceId: second.postedDocumentId, date: date("2026-02-11"), amount: "1", allocatedById: maker.id, allocatedByName: maker.name, reason: "Cannot supplement committed batch" } }), /batch total/i);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "90.000");
});

pgTest("AP recognizes legacy payments exactly once without changing operational sources", async () => {
  const target = await invoice("apw-legacy-invoice", "40");
  await prisma.bankAccount.create({ data: { id: "apw-bank", name: "Synthetic cash", type: "Cashbox", openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0", createdAt: new Date() } });
  const source = await prisma.supplierPayment.create({ data: { id: "apw-legacy-payment", voucherNumber: "LEGACY-RECEIPT", purchaseId: target.sourceId,
    supplierId: supplier.id, amount: "40", date: date("2026-02-10"), method: "Cash", supplierName: supplier.name,
    bankAccountId: "apw-bank", bankAccountName: "Synthetic cash", createdAt: new Date() } });
  const draft = await create("payment", "unused", "40", [], { legacyPaymentId: source.id });
  const recognized = await post(await approve(draft));
  assert.equal((await agingItem(target.postedDocument)).outstanding, "0.000");
  assert.equal(await prisma.payableAllocationEvent.count({ where: { paymentId: recognized.postedDocumentId } }), 0);
  await assert.rejects(allocation(recognized.postedDocument, "LEGACY-EXPLICIT", [{ invoiceId: target.postedDocumentId, amount: "1" }]), { statusCode: 409 });
  await assert.rejects(create("payment", source.voucherNumber.toLowerCase(), "40"), { statusCode: 409 });
  assert.deepEqual(await prisma.supplierPayment.findUnique({ where: { id: source.id } }), source);
});

pgTest("AP stale operational sources require a new reviewed request", async () => {
  const target = await invoice("apw-stale-invoice");
  await write(prisma, "reverse", { postingDate: "2026-02-12", reason: "Synthetic source reversal" }, admin, undefined, target.postedDocumentId);
  await prisma.purchase.create({ data: { id: "apw-stale-draft", invoiceNumber: "STALE-DRAFT", date: date("2026-01-01"),
    supplierId: supplier.id, medicineId: "ap-medicine", quantity: 1, unitCost: "10", total: "10", paidAmount: "0", remainingBalance: "10", paymentStatus: "Unpaid", createdAt: new Date() } });
  const draft = await create("invoice", "apw-stale-draft");
  await prisma.purchase.update({ where: { id: "apw-stale-draft" }, data: { invoiceNumber: "CHANGED-STORED-REFERENCE" } });
  await assert.rejects(approve(draft), { statusCode: 409 });
  assert.equal((await readPayableWorkflows(prisma, draft.id)).workflow.state, "draft");
});

pgTest("AP concurrent payments cannot over-settle the same invoice", async () => {
  const target = await invoice("apw-invoice-race");
  const a = await complete("payment", "INVOICE-RACE-A", "100"), b = await complete("payment", "INVOICE-RACE-B", "100");
  const results = await Promise.allSettled([allocation(a.postedDocument, "INVOICE-RACE-ALLOC-A", [{ invoiceId: target.postedDocumentId, amount: "80" }]),
    allocation(b.postedDocument, "INVOICE-RACE-ALLOC-B", [{ invoiceId: target.postedDocumentId, amount: "80" }])]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "20.000");
});

pgTest("AP supplier statements, due-date aging and source drill-down agree with the liability GL", async () => {
  const party = await prisma.supplier.create({ data: { id: "ap-report-supplier", name: "Report supplier", phone: "test", createdAt: new Date() } });
  const first = await invoice("ap-report-one", "100.001", party);
  await purchaseSource("ap-report-two", "50", party);
  await complete("invoice", "ap-report-two", undefined, [], { dueDate: "2026-03-01" });
  await complete("payment", "REPORT-PAYMENT", "30.001", [{ invoiceId: first.postedDocumentId, amount: "30.001" }], { supplierId: party.id, postingDate: "2026-02-01" });
  await complete("debit-note", "REPORT-NOTE", "10", [{ invoiceId: first.postedDocumentId, amount: "10" }], { supplierId: party.id, postingDate: "2026-02-02" });
  await complete("credit-adjustment", "REPORT-INCREASE", "5", [], { supplierId: party.id, dueDate: "2026-02-28", postingDate: "2026-02-02" });
  const statement = await report(prisma, "statement", { from: "2026-02-01", to: q.asOf }, party.id);
  const aging = await report(prisma, "aging", { ...q, supplierId: party.id });
  assert.equal(statement.openingBalance, "150.001"); assert.equal(statement.totals.debit, "40.001"); assert.equal(statement.totals.credit, "5.000");
  assert.equal(statement.closingBalance, "115.000"); assert.equal(aging.balance, "115.000");
  assert.equal(aging.aging.days1to30, "60.000"); assert.equal(aging.aging.current, "55.000");
  assert.equal(aging.legacyCoverageComplete, true);
  const source = await report(prisma, "source", {}, first.sourceId, "purchase");
  assert.equal(source.source.id, first.sourceId);
  assert.ok(statement.transactions.every(row => row.sourceHref.startsWith("/api/payables/sources/") && row.journalHref.startsWith("/api/journals/")));
  const reconciliation = await report(prisma, "reconciliation", q);
  assert.equal(reconciliation.postedScopeReconciled, true);
  assert.equal(reconciliation.supplierBalances.find(row => row.supplierId === party.id).balance, "115.000");
  const gl = await prisma.journalLine.aggregate({ where: { accountId: ap.id, journalEntry: { status: "posted", postingDate: { lte: date(q.asOf) } } }, _sum: { debit: true, credit: true } });
  assert.equal(reconciliation.generalLedgerBalance, gl._sum.credit.minus(gl._sum.debit).toFixed(3));
});

pgTest("AP preserves missing due dates and blocks ambiguous legacy invoice numbers without mutation", async () => {
  const source = await purchaseSource("ap-missing-number", "1", supplier, null);
  const recognized = await complete("invoice", source.id, undefined, [], { dueDate: undefined });
  assert.equal((await agingItem(recognized.postedDocument)).dueDate, null);
  const one = await purchaseSource("ap-duplicate-one", "10", supplier, " SAME-INVOICE ");
  const two = await purchaseSource("ap-duplicate-two", "10", supplier, "same-invoice");
  await assert.rejects(create("invoice", one.id), { statusCode: 409 });
  await assert.rejects(create("invoice", two.id), { statusCode: 409 });
  const independent = await purchaseSource("ap-independent", "10", other, "same-invoice");
  assert.equal((await complete("invoice", independent.id)).state, "posted");
  const coverage = (await report(prisma, "legacy", q)).legacyCoverage;
  assert.ok(coverage.issues.some(row => row.sourceId === source.id && row.type === "missing-reviewed-due-date"));
  assert.equal(coverage.issues.filter(row => row.type === "ambiguous-supplier-invoice-number").length, 2);
  assert.deepEqual(await prisma.purchase.findUnique({ where: { id: one.id } }), one);
  assert.deepEqual(await prisma.purchase.findUnique({ where: { id: two.id } }), two);
});

pgTest("AP database rejects backdated allocation exceeding an existing future allocation", async () => {
  const target = await invoice("ap-temporal-capacity");
  const payment = await complete("payment", "TEMPORAL-PAYMENT", "100");
  const body = { paymentDocumentId: payment.postedDocumentId, reference: "FUTURE-80", date: "2026-02-20", reason: "Future allocation", allocations: [{ invoiceId: target.postedDocumentId, amount: "80" }] };
  await write(prisma, "allocate", body, maker);
  const before = await footprint();
  await assert.rejects(write(prisma, "allocate", { ...body, reference: "BACKDATE-50", date: "2026-02-11", allocations: [{ invoiceId: target.postedDocumentId, amount: "50" }] }, maker), { statusCode: 409 });
  assert.equal(await footprint(), before);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "20.000");
});

pgTest("AP rejects invalid, inactive and parent counter accounts", async () => {
  const leaf = (await accounts(prisma, "create", { code: "AP-INACTIVE", name: "Inactive cash", type: "asset", active: false, reason: "Synthetic account" }, admin)).body.account;
  const parent = (await accounts(prisma, "create", { code: "AP-PARENT", name: "Nonposting cash parent", type: "asset", isPosting: false, reason: "Synthetic account" }, admin)).body.account;
  for (const counterAccountId of ["missing-account", leaf.id, parent.id]) {
    await assert.rejects(create("payment", `BAD-${counterAccountId}`, "1", [], { counterAccountId }), { statusCode: 409 });
  }
  await assert.rejects(create("payment", "CONTROL-COUNTER", "1", [], { counterAccountId: ap.id }), { statusCode: 400 });
  await assert.rejects(create("debit-note", "BAD-NOTE-COUNTER", "1", [], { counterAccountId: cash.id }), { statusCode: 400 });
});

pgTest("AP reports exclude drafts and use one read-only snapshot across concurrent posting", async () => {
  const draft = await create("payment", "SNAPSHOT-PAYMENT", "7");
  const before = await report(prisma, "reconciliation", q);
  const approved = await approve(draft);
  assert.equal((await report(prisma, "reconciliation", q)).postedApBalance, before.postedApBalance);
  const proxy = { $transaction: (work, options) => prisma.$transaction(tx => work(new Proxy(tx, {
    get(target, key) {
      if (key !== "payableControl") return target[key];
      return new Proxy(target.payableControl, { get(model, field) {
        if (field !== "findUnique") return model[field];
        return async args => {
          const result = await model.findUnique(args);
          const [mode] = await tx.$queryRaw`SELECT current_setting('transaction_read_only') AS readonly, current_setting('transaction_isolation') AS isolation`;
          assert.equal(mode.readonly, "on"); assert.equal(mode.isolation, "repeatable read");
          await post(approved);
          return result;
        };
      } });
    },
  })), options) };
  const concurrent = await report(proxy, "reconciliation", q);
  assert.equal(concurrent.postedApBalance, before.postedApBalance);
  assert.equal(concurrent.generalLedgerBalance, before.generalLedgerBalance);
  assert.equal(concurrent.postedScopeReconciled, true);
  const fresh = await report(prisma, "reconciliation", q);
  assert.equal(fresh.postedScopeReconciled, true); assert.notEqual(fresh.postedApBalance, before.postedApBalance);
});

pgTest("AP reconciliation flags even a zero-net unattributed control journal", async () => {
  const fy = (await settings(prisma, "fiscal-years", { code: "AP2027", startDate: "2027-01-01", endDate: "2027-12-31" }, admin)).body.record;
  await settings(prisma, "periods", { fiscalYearId: fy.id, code: "AP2027", startDate: "2027-01-01", endDate: "2027-12-31" }, admin);
  const draft = (await writeJournalEntry(prisma, "create", { postingDate: "2027-01-01", description: "Unattributed control journal", lines: [{ accountId: ap.id, debit: "1" }, { accountId: ap.id, credit: "1" }] }, admin)).body.journal;
  const journal = (await writeJournalEntry(prisma, "post", { expectedRevision: draft.revision }, admin, undefined, draft.id)).body.journal;
  const recon = await report(prisma, "reconciliation", { asOf: "2027-01-31" });
  assert.equal(recon.difference, "0.000"); assert.equal(recon.postedScopeReconciled, false); assert.equal(recon.fullyReconciled, false);
  assert.ok(recon.unattributedJournals.some(row => row.id === journal.id));
});

pgTest("AP adopts eligible historical posted journals without reposting and rejects locked periods", async () => {
  const input = { postingDate: "2026-02-10", description: "Historical manual AP payment", source: { type: "ap-payment", id: "MANUAL-RECEIPT",
    snapshot: { supplierId: supplier.id, supplierName: supplier.name, amount: "7.001" } }, lines: [{ accountId: ap.id, debit: "7.001" }, { accountId: cash.id, credit: "7.001" }] };
  const draft = (await writeJournalEntry(prisma, "create", input, admin)).body.journal;
  const journal = (await writeJournalEntry(prisma, "post", { expectedRevision: draft.revision }, admin, undefined, draft.id)).body.journal;
  const count = await prisma.journalEntry.count();
  await assert.rejects(write(prisma, "adopt", { journalId: journal.id, reason: "Cannot approve own historical journal" }, admin), { statusCode: 409 });
  const reviewer = await prisma.user.create({ data: { id: "ap-independent-reviewer", name: "Independent reviewer", role: "Admin", email: "ap-independent@example.org", status: "Active" } });
  const linked = await write(prisma, "adopt", { journalId: journal.id, reason: "Reviewed historical journal reference" }, reviewer);
  assert.equal(linked.body.document.amount, "7.001"); assert.equal(await prisma.journalEntry.count(), count);
  await assert.rejects(write(prisma, "adopt", { journalId: journal.id, reason: "Duplicate adoption" }, reviewer), { statusCode: 409 });
  const ready = await approve(await create("payment", "LOCKED-PERIOD", "1"));
  const period = await prisma.accountingPeriod.findFirst({ where: { code: "AP2026" } });
  await settings(prisma, "lock", { id: period.id, reason: "Synthetic lock" }, admin);
  const before = await footprint();
  await assert.rejects(post(ready), { statusCode: 409 });
  await assert.rejects(write(prisma, "reverse", { postingDate: "2026-02-12", reason: "Locked reversal" }, admin, undefined, linked.body.document.id), { statusCode: 409 });
  assert.equal(await footprint(), before);
  const recon = await report(prisma, "reconciliation", q);
  assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
});
