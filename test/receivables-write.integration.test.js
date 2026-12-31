"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writeReceivable: write, readReceivableWorkflows } = require("../lib/receivables-write");
const { readReceivables: report } = require("../lib/receivables-reports");
const { writeJournalEntry } = require("../lib/journal-entries");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const admin = { id: "aw-admin", name: "AR Reviewer" }, maker = { id: "aw-maker", name: "AR Maker" }, sales = { id: "aw-sales", name: "AR Sales" };
const date = value => new Date(`${value}T00:00:00Z`), q = { asOf: "2026-02-28" };
let prisma, schema, ar, cash, income, expense, customer, other, fullInvoice, partialInvoice, splitA, splitB, incrementalInvoice, fullReceipt;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
function idem(action, body, key = crypto.randomBytes(20).toString("hex"), actor = maker) {
  return { userId: actor.id, method: "POST", path: `/ar-test/${action}`, key, requestHash: crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex") };
}
async function create(kind, reference, value, allocations = [], extra = {}, actor = maker, idempotency) {
  const input = { postingDate: kind === "invoice" ? "2026-01-01" : "2026-02-10", counterAccountId: kind === "invoice" ? income.id : kind === "payment" ? cash.id : expense.id,
    description: `Synthetic ${kind}`, ...(kind === "invoice" ? { saleId: reference } : extra.legacyPaymentId ? {} : { reference, customerId: customer.id, amount: value }), allocations, ...extra };
  return (await write(prisma, "create", input, actor, idempotency, undefined, kind)).body.workflow;
}
const approve = async row => (await write(prisma, "approve", { expectedRevision: row.revision, reason: "Independent synthetic approval" }, admin, undefined, row.id)).body.workflow;
const post = async (row, idempotency) => (await write(prisma, "post", { expectedRevision: row.revision }, maker, idempotency, row.id)).body.workflow;
async function complete(kind, ref, value, allocations, extra) { return post(await approve(await create(kind, ref, value, allocations, extra))); }
async function invoice(ref, amount = "100", party = customer) {
  await prisma.sale.create({ data: { id: ref, invoiceNumber: `INV-${ref}`, date: date("2026-01-01"), dueDate: date("2026-01-31"), customerId: party.id, total: amount, totalPaid: "0", remainingBalance: amount, paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date() } });
  return complete("invoice", ref);
}
async function agingItem(document) { return (await report(prisma, "aging", q)).openItems.find(row => row.id === document.id); }
const allocation = (credit, reference, plan, idempotency) => write(prisma, "allocate", { creditDocumentId: credit.id, reference, date: "2026-02-11", allocations: plan, reason: "Synthetic allocation" }, maker, idempotency);
const footprint = async () => JSON.stringify({ journals: await prisma.journalEntry.count(), claims: await prisma.journalSourceClaim.count(), refs: await prisma.receivableDocument.count(),
  events: await prisma.journalEvent.count(), counters: await prisma.journalNumberCounter.findMany(), batches: await prisma.receivableAllocationBatch.count(), allocations: await prisma.receivableAllocationEvent.count(), workflowEvents: await prisma.receivableWorkflowEvent.count() });

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl); assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)); assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `arwrite_${crypto.randomBytes(10).toString("hex")}`; url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "AR write test" } });
  for (const [actor, role] of [[admin, "Admin"], [maker, "Accountant"], [sales, "Sales"]]) await prisma.user.create({ data: { id: actor.id, name: actor.name, role, email: `${actor.id}@example.org`, status: "Active" } });
  customer = await prisma.customer.create({ data: { id: "aw-customer", name: "AR Customer", phone: "test", createdAt: new Date() } });
  other = await prisma.customer.create({ data: { id: "aw-other", name: "Other Customer", phone: "test", createdAt: new Date() } });
  await settings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Synthetic foundation" }, admin);
  const fy = (await settings(prisma, "fiscal-years", { code: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" }, admin)).body.record;
  await settings(prisma, "periods", { fiscalYearId: fy.id, code: "AR2026", startDate: "2026-01-01", endDate: "2026-12-31" }, admin);
  for (const [code, type] of [["AR", "asset"], ["CASH", "asset"], ["INCOME", "income"], ["RETURNS", "expense"]]) {
    const account = (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic account" }, admin)).body.account;
    if (code === "AR") ar = account; if (code === "CASH") cash = account; if (code === "INCOME") income = account; if (code === "RETURNS") expense = account;
  }
  await write(prisma, "configure", { accountId: ar.id, reason: "Reviewed control" }, admin);
});
after(async () => { if (prisma) { await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`); await prisma.$disconnect(); } });

pgTest("AR write creates unpaid invoice recognition through draft, independent approval and journal posting", async () => {
  fullInvoice = await invoice("aw-full");
  const journal = fullInvoice.postedDocument.journalEntry;
  assert.equal(journal.lines[0].accountId, ar.id); assert.equal(journal.lines[0].debit, "100.000");
  assert.equal(journal.lines[1].accountId, income.id); assert.equal(journal.lines[1].credit, "100.000");
  assert.equal((await agingItem(fullInvoice.postedDocument)).settlement, "unpaid");
});
pgTest("AR receipt creation does not post before approval; full payment posts cash/AR and settles once", async () => {
  const sources = await prisma.sale.findMany();
  const count = await prisma.journalEntry.count();
  const draft = await create("payment", "RECEIPT-FULL", "100", [{ invoiceId: fullInvoice.postedDocumentId, amount: "100" }]);
  assert.equal(draft.state, "draft"); assert.equal(await prisma.journalEntry.count(), count);
  await assert.rejects(post(draft), { statusCode: 409 });
  fullReceipt = await post(await approve(draft));
  assert.equal(fullReceipt.state, "posted");
  assert.equal(fullReceipt.postedDocument.journalEntry.lines[0].debit, "100.000");
  assert.equal(fullReceipt.postedDocument.journalEntry.lines[0].accountId, cash.id);
  assert.equal((await agingItem(fullInvoice.postedDocument)).settlement, "settled");
  assert.deepEqual(await prisma.sale.findMany(), sources);
});
pgTest("AR partial payment, multiple payments and one receipt across invoices settle correctly", async () => {
  partialInvoice = await invoice("aw-partial");
  await complete("payment", "PARTIAL-30", "30", [{ invoiceId: partialInvoice.postedDocumentId, amount: "30" }]);
  assert.equal((await agingItem(partialInvoice.postedDocument)).outstanding, "70.000");
  await complete("payment", "PARTIAL-70", "70", [{ invoiceId: partialInvoice.postedDocumentId, amount: "70" }]);
  splitA = await invoice("aw-split-a", "60"); splitB = await invoice("aw-split-b", "40");
  await complete("payment", "SPLIT-100", "100", [{ invoiceId: splitA.postedDocumentId, amount: "60" }, { invoiceId: splitB.postedDocumentId, amount: "40" }]);
  for (const row of [partialInvoice, splitA, splitB]) assert.equal((await agingItem(row.postedDocument)).settlement, "settled");
});
pgTest("AR incremental allocations use immutable batches without duplicating a receipt journal", async () => {
  incrementalInvoice = await invoice("aw-incremental");
  const receipt = await complete("payment", "INCREMENTAL", "100", [{ invoiceId: incrementalInvoice.postedDocumentId, amount: "30" }]);
  assert.equal((await agingItem(incrementalInvoice.postedDocument)).outstanding, "70.000");
  const count = await prisma.journalEntry.count();
  const body = { creditDocumentId: receipt.postedDocumentId, reference: "TOPUP-70", date: "2026-02-11", allocations: [{ invoiceId: incrementalInvoice.postedDocumentId, amount: "70" }], reason: "Synthetic allocation" };
  const key = idem("allocate", body);
  const first = await write(prisma, "allocate", body, maker, key);
  assert.deepEqual(await write(prisma, "allocate", body, maker, key), first);
  assert.equal(await prisma.journalEntry.count(), count);
  assert.equal((await agingItem(incrementalInvoice.postedDocument)).outstanding, "0.000");
  assert.equal(await prisma.receivableAllocationEvent.count({ where: { creditId: receipt.postedDocumentId } }), 2);
});
pgTest("AR rejects receipt over-allocation, invoice over-allocation and cross-customer allocations", async () => {
  const target = await invoice("aw-over"); const outsider = await invoice("aw-other-invoice", "100", other);
  await assert.rejects(create("payment", "OVER-TOTAL", "100", [{ invoiceId: target.postedDocumentId, amount: "100.001" }]), { statusCode: 400 });
  await assert.rejects(create("payment", "OVER-INVOICE", "200", [{ invoiceId: target.postedDocumentId, amount: "100.001" }]), { statusCode: 409 });
  await assert.rejects(create("payment", "CROSS-CUSTOMER", "10", [{ invoiceId: outsider.postedDocumentId, amount: "10" }]), { statusCode: 409 });
});
pgTest("AR duplicate retries and concurrent creation/posting cannot duplicate the business receipt", async () => {
  const input = { customerId: customer.id, reference: "RETRY-RECEIPT", amount: "10", postingDate: "2026-02-10", counterAccountId: cash.id, description: "Retry receipt", allocations: [] };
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
  assert.equal(await prisma.journalSourceClaim.count({ where: { sourceType: "ar-receipt", sourceId: "RETRY-RECEIPT" } }), 1);
  const concurrent = { ...input, reference: "RACE-CREATE" };
  const creations = await Promise.allSettled([1, 2].map(() => write(prisma, "create", concurrent, maker, idem("create", concurrent), undefined, "payment")));
  assert.equal(creations.filter(r => r.status === "fulfilled").length, 1);
});
pgTest("AR concurrent allocation batches cannot exceed receipt capacity", async () => {
  const a = await invoice("aw-capacity-a"), b = await invoice("aw-capacity-b");
  const receipt = await complete("payment", "CAPACITY", "100");
  const result = await Promise.allSettled([allocation(receipt.postedDocument, "CAP-A", [{ invoiceId: a.postedDocumentId, amount: "80" }]), allocation(receipt.postedDocument, "CAP-B", [{ invoiceId: b.postedDocumentId, amount: "80" }])]);
  assert.equal(result.filter(r => r.status === "fulfilled").length, 1);
  const total = await prisma.receivableAllocationEvent.aggregate({ where: { creditId: receipt.postedDocumentId }, _sum: { amount: true } });
  assert.equal(total._sum.amount.toFixed(3), "80.000");
});
pgTest("AR credit notes and both customer adjustment directions require approval and generate correct entries", async () => {
  const target = await invoice("aw-credit");
  const draft = await create("credit-note", "CN-20", "20", [{ invoiceId: target.postedDocumentId, amount: "20" }]);
  await assert.rejects(post(draft), { statusCode: 409 });
  const note = await post(await approve(draft));
  assert.equal(note.postedDocument.journalEntry.lines[0].accountId, expense.id);
  assert.equal(note.postedDocument.journalEntry.lines[1].credit, "20.000");
  assert.equal((await agingItem(target.postedDocument)).outstanding, "80.000");
  const debit = await complete("debit-adjustment", "DA-5", "5", [], { dueDate: "2026-02-28" });
  const credit = await complete("credit-adjustment", "CA-3", "3");
  assert.equal(debit.postedDocument.journalEntry.lines[0].accountId, ar.id);
  assert.equal(credit.postedDocument.journalEntry.lines[1].accountId, ar.id);
});
pgTest("AR authorization rejects role spoofing, self-approval and unauthorized posting/reversal", async () => {
  await assert.rejects(write(prisma, "configure", { accountId: ar.id, reason: "Not Admin" }, maker), { statusCode: 403 });
  await assert.rejects(create("payment", "FORGED-ROLE", "1", [], {}, { ...sales, role: "Admin" }), { statusCode: 403 });
  const row = await create("payment", "ROLE-BOUNDARY", "1");
  await assert.rejects(write(prisma, "approve", { expectedRevision: row.revision, reason: "Not Admin" }, maker, undefined, row.id), { statusCode: 403 });
  await assert.rejects(write(prisma, "post", { expectedRevision: row.revision }, sales, undefined, row.id), { statusCode: 403 });
  await assert.rejects(write(prisma, "void", { expectedRevision: row.revision, reason: "Not Admin" }, maker, undefined, row.id), { statusCode: 403 });
  const own = await create("credit-note", "SELF-APPROVE", "1", [], {}, admin);
  await assert.rejects(write(prisma, "approve", { expectedRevision: own.revision, reason: "Self approval" }, admin, undefined, own.id), { statusCode: 409 });
});
pgTest("AR voids unposted drafts and reverses posted receipts without deleting accounting evidence", async () => {
  const draft = await create("payment", "VOID-DRAFT", "1");
  const voided = (await write(prisma, "void", { expectedRevision: draft.revision, reason: "Cancel pending request" }, admin, undefined, draft.id)).body.workflow;
  assert.equal(voided.state, "voided");
  assert.notEqual((await create("payment", "VOID-DRAFT", "1")).id, draft.id);
  const original = await prisma.journalEntry.findUnique({ where: { id: fullReceipt.postedDocument.journalEntryId }, include: { lines: true } });
  const allocCount = await prisma.receivableAllocationEvent.count({ where: { creditId: fullReceipt.postedDocumentId } });
  const reversed = (await write(prisma, "void", { expectedRevision: fullReceipt.revision, postingDate: "2026-02-12", reason: "Reverse incorrect receipt" }, admin, undefined, fullReceipt.id)).body.workflow;
  assert.equal(reversed.state, "reversed");
  assert.deepEqual(await prisma.journalEntry.findUnique({ where: { id: original.id }, include: { lines: true } }), original);
  assert.equal(await prisma.receivableAllocationEvent.count({ where: { creditId: fullReceipt.postedDocumentId } }), allocCount);
  assert.equal((await agingItem(fullInvoice.postedDocument)).outstanding, "100.000");
  await assert.rejects(write(prisma, "void", { expectedRevision: fullReceipt.revision, postingDate: "2026-02-12", reason: "Duplicate reversal" }, admin, undefined, fullReceipt.id), { statusCode: 409 });
});
pgTest("AR failure after journal posting rolls back the journal, claims, references, events and idempotency result", async () => {
  const target = await invoice("aw-rollback");
  const row = await approve(await create("payment", "ROLLBACK-POST", "100", [{ invoiceId: target.postedDocumentId, amount: "100" }]));
  const before = await footprint(), body = { expectedRevision: row.revision }, key = idem("post", body);
  await prisma.$executeRawUnsafe(`CREATE FUNCTION test_ar_fail_doc() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceId"='ROLLBACK-POST' THEN RAISE EXCEPTION 'Synthetic AR link failure' USING ERRCODE='23514'; END IF; RETURN NEW; END $$`);
  await prisma.$executeRawUnsafe('CREATE TRIGGER test_ar_fail_doc BEFORE INSERT ON "ReceivableDocument" FOR EACH ROW EXECUTE FUNCTION test_ar_fail_doc()');
  try {
    await assert.rejects(post(row, key), { statusCode: 409 });
    assert.equal(await footprint(), before);
    assert.equal((await readReceivableWorkflows(prisma, row.id)).workflow.state, "approved");
  } finally {
    await prisma.$executeRawUnsafe('DROP TRIGGER test_ar_fail_doc ON "ReceivableDocument"');
    await prisma.$executeRawUnsafe('DROP FUNCTION test_ar_fail_doc()');
  }
  assert.equal((await post(row, key)).state, "posted");
});
pgTest("AR writes preserve statement/aging/GL parity and posted payload immutability", async () => {
  const recon = await report(prisma, "reconciliation", q);
  assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
  const statement = await report(prisma, "statement", { from: "2026-01-01", to: q.asOf }, customer.id);
  const aging = await report(prisma, "aging", { ...q, customerId: customer.id });
  assert.equal(statement.closingBalance, aging.balance);
  const record = await prisma.receivableWorkflow.findUnique({ where: { id: fullReceipt.id } });
  await assert.rejects(prisma.receivableWorkflow.update({ where: { id: record.id }, data: { amount: "1" } }), /immutable/);
  await assert.rejects(prisma.receivableAllocationEvent.deleteMany(), /cannot be changed/);
  await assert.rejects(prisma.receivableWorkflowEvent.deleteMany(), /cannot be changed/);
});

pgTest("AR protects internal allocation references and committed batch totals", async () => {
  const target = await invoice("aw-internal-batch");
  const receipt = await complete("payment", "INTERNAL-BATCH", "100");
  await assert.rejects(allocation(receipt.postedDocument, "POST:RESERVED", [{ invoiceId: target.postedDocumentId, amount: "10" }]), { statusCode: 400 });
  const result = await allocation(receipt.postedDocument, "SEALED-BATCH", [{ invoiceId: target.postedDocumentId, amount: "10" }]);
  const second = await invoice("aw-internal-batch-other");
  await assert.rejects(prisma.receivableAllocationEvent.create({ data: { batchId: result.body.batch.id, creditId: receipt.postedDocumentId,
    debitId: second.postedDocumentId, date: date("2026-02-11"), amount: "1", allocatedById: maker.id, allocatedByName: maker.name, reason: "Cannot supplement committed batch" } }), /batch total/i);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "90.000");
});

pgTest("AR recognizes legacy receipts exactly once without changing operational sources", async () => {
  const target = await invoice("aw-legacy-invoice", "40");
  await prisma.bankAccount.create({ data: { id: "aw-bank", name: "Synthetic cash", type: "Cashbox", openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0", createdAt: new Date() } });
  const source = await prisma.customerPayment.create({ data: { id: "aw-legacy-receipt", receiptNumber: "LEGACY-RECEIPT", saleId: target.sourceId,
    customerId: customer.id, amount: "40", date: date("2026-02-10"), method: "Cash", invoiceNumber: "INV-aw-legacy-invoice", invoiceTotal: "40",
    bankAccountId: "aw-bank", bankAccountName: "Synthetic cash", createdAt: new Date() } });
  const draft = await create("payment", "unused", "40", [], { legacyPaymentId: source.id });
  const recognized = await post(await approve(draft));
  assert.equal((await agingItem(target.postedDocument)).outstanding, "0.000");
  assert.equal(await prisma.receivableAllocationEvent.count({ where: { creditId: recognized.postedDocumentId } }), 0);
  await assert.rejects(allocation(recognized.postedDocument, "LEGACY-EXPLICIT", [{ invoiceId: target.postedDocumentId, amount: "1" }]), { statusCode: 409 });
  await assert.rejects(create("payment", source.receiptNumber.toLowerCase(), "40"), { statusCode: 409 });
  assert.deepEqual(await prisma.customerPayment.findUnique({ where: { id: source.id } }), source);
});

pgTest("AR stale operational sources require a new reviewed request", async () => {
  const target = await invoice("aw-stale-invoice");
  await write(prisma, "reverse", { postingDate: "2026-02-12", reason: "Synthetic source reversal" }, admin, undefined, target.postedDocumentId);
  await prisma.sale.create({ data: { id: "aw-stale-draft", invoiceNumber: "STALE-DRAFT", date: date("2026-01-01"), dueDate: date("2026-01-31"),
    customerId: customer.id, total: "10", totalPaid: "0", remainingBalance: "10", paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date() } });
  const draft = await create("invoice", "aw-stale-draft");
  await prisma.sale.update({ where: { id: "aw-stale-draft" }, data: { dueDate: date("2026-02-01") } });
  await assert.rejects(approve(draft), { statusCode: 409 });
  assert.equal((await readReceivableWorkflows(prisma, draft.id)).workflow.state, "draft");
});

pgTest("AR concurrent receipts cannot over-settle the same invoice", async () => {
  const target = await invoice("aw-invoice-race");
  const a = await complete("payment", "INVOICE-RACE-A", "100"), b = await complete("payment", "INVOICE-RACE-B", "100");
  const results = await Promise.allSettled([allocation(a.postedDocument, "INVOICE-RACE-ALLOC-A", [{ invoiceId: target.postedDocumentId, amount: "80" }]),
    allocation(b.postedDocument, "INVOICE-RACE-ALLOC-B", [{ invoiceId: target.postedDocumentId, amount: "80" }])]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "20.000");
});

pgTest("AR capacity includes old allocations and new allocation events together", async () => {
  const target = await invoice("aw-mixed-allocations");
  const receipt = await complete("payment", "MIXED-ALLOCATIONS", "200");
  const old = await prisma.receivableAllocation.create({ data: { creditId: receipt.postedDocumentId, debitId: target.postedDocumentId, amount: "20",
    date: date("2026-02-10"), allocatedById: maker.id, allocatedByName: maker.name, reason: "Existing allocation representation" } });
  await allocation(receipt.postedDocument, "MIXED-TOPUP", [{ invoiceId: target.postedDocumentId, amount: "80" }]);
  assert.equal((await agingItem(target.postedDocument)).outstanding, "0.000");
  await assert.rejects(allocation(receipt.postedDocument, "MIXED-OVER", [{ invoiceId: target.postedDocumentId, amount: "1" }]), { statusCode: 409 });
  const otherReceipt = await complete("payment", "MIXED-OTHER-RECEIPT", "1");
  await assert.rejects(prisma.receivableAllocation.create({ data: { creditId: otherReceipt.postedDocumentId, debitId: target.postedDocumentId, amount: "1",
    date: date("2026-02-11"), allocatedById: maker.id, allocatedByName: maker.name, reason: "Raw write cannot exceed combined balance" } }), /exceeds document balance/);
  assert.deepEqual(await prisma.receivableAllocation.findUnique({ where: { id: old.id } }), old);
});

pgTest("AR amount-only recognition can precede settlement without certifying missing cost", async () => {
  const id = "aw-historical-cost";
  await prisma.sale.create({data: {id, invoiceNumber: "INV-HIST-AR", date: date("2026-01-01"), customerId: customer.id,
    total: "10", totalPaid: "0", remainingBalance: "10", paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date()}});
  await prisma.supplier.create({data: {id: "aw-cost-supplier", name: "Cost fixture", phone: "", createdAt: new Date()}});
  await prisma.medicine.create({data: {id: "aw-cost-med", name: "Cost fixture", sku: "C", category: "", batch: "C",
    supplierId: "aw-cost-supplier", cost: "5", price: "10", createdAt: new Date()}});
  await prisma.saleItem.create({data: {id: "aw-cost-line", saleId: id, kind: "NORMAL", lineNo: 1, medicineId: "aw-cost-med",
    name: "Cost fixture", unitCost: "5", unitPrice: "10", lineTotal: "10", quantity: 1}});
  const bank = await prisma.bankAccount.create({data: {id: "aw-cost-bank", name: "Cash fixture", type: "Cashbox", createdAt: new Date(),
    openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0"}});
  const receipt = await prisma.customerPayment.create({data: {id: "aw-cost-receipt", receiptNumber: "AW-COST-REC", saleId: id, customerId: customer.id,
    invoiceNumber: "INV-HIST-AR", date: date("2026-02-10"), invoiceTotal: "10", amount: "2", method: "Cash", bankAccountId: bank.id,
    bankAccountName: bank.name, createdAt: new Date()}});
  const hash = crypto.createHash("sha256").update("missing cost").digest("hex");
  await prisma.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence" ("sourceType","sourceId","fieldPath","revision",
    status,"originalPresent","evidenceReference","evidenceHash","observerId") VALUES
    ('sale-item','aw-cost-line','unitCost',1,'missing',false,'synthetic missing cost',${hash},'fixture-owner')`;
  const original = await footprint();
  await assert.rejects(create("payment", "", "", [], {legacyPaymentId: receipt.id}), {statusCode: 409});
  assert.equal(await footprint(), original);
  const recognized = await complete("invoice", id);
  const settled = await complete("payment", "", "", [], {legacyPaymentId: receipt.id});
  assert.equal(settled.state, "posted");
  assert.equal((await agingItem(recognized.postedDocument)).outstanding, "8.000");
  assert.deepEqual(await prisma.$queryRaw`SELECT auto_source('sale', ${id})->>'review' AS review`,
    [{review: "Historical invoice evidence requires review"}]);
});

pgTest("AR adopts eligible historical posted journals without reposting and rejects locked periods", async () => {
  const input = { postingDate: "2026-02-10", description: "Historical manual AR receipt", source: { type: "ar-receipt", id: "MANUAL-RECEIPT",
    snapshot: { customerId: customer.id, customerName: customer.name, amount: "7.001" } }, lines: [{ accountId: cash.id, debit: "7.001" }, { accountId: ar.id, credit: "7.001" }] };
  const draft = (await writeJournalEntry(prisma, "create", input, admin)).body.journal;
  const journal = (await writeJournalEntry(prisma, "post", { expectedRevision: draft.revision }, admin, undefined, draft.id)).body.journal;
  const count = await prisma.journalEntry.count();
  const linked = await write(prisma, "adopt", { journalId: journal.id, reason: "Reviewed historical journal reference" }, admin);
  assert.equal(linked.body.document.amount, "7.001"); assert.equal(await prisma.journalEntry.count(), count);
  await assert.rejects(write(prisma, "adopt", { journalId: journal.id, reason: "Duplicate adoption" }, admin), { statusCode: 409 });
  const ready = await approve(await create("payment", "LOCKED-PERIOD", "1"));
  const period = await prisma.accountingPeriod.findFirst();
  await settings(prisma, "lock", { id: period.id, reason: "Synthetic lock" }, admin);
  const before = await footprint();
  await assert.rejects(post(ready), { statusCode: 409 });
  await assert.rejects(write(prisma, "reverse", { postingDate: "2026-02-12", reason: "Locked reversal" }, admin, undefined, linked.body.document.id), { statusCode: 409 });
  assert.equal(await footprint(), before);
  const recon = await report(prisma, "reconciliation", q);
  assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
});
