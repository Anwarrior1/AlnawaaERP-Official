"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const queue = require("../lib/historical-review-queue");

const sale = { id: "sale-original", invoiceNumber: "INV-1007", date: "2026-08-04", total: 30450, paymentMethod: "Cash" };
const receipt = { id: "payment-original", saleId: sale.id, receiptNumber: "RCPT-1002", date: sale.date, amount: sale.total, invoiceTotal: sale.total,
  bankAccountId: "acct-cashbox", accountTransactionId: "txn-original" };
const movement = { id: "txn-original", source: "customer_payment", sourceId: receipt.id, date: receipt.date,
  amount: receipt.amount, accountId: "acct-cashbox", type: "deposit", reversed: true };
const data = { sales: [sale], purchases: [], receipts: [receipt], payments: [], expenses: [], movements: [movement] };
const actor = { id: "admin-local", name: "Local reviewer" };

test("queue preserves the original document and flags conflicting cash and existing journal references", () => {
  const before = structuredClone(data);
  const cases = queue.buildQueue({ ...data, claims: [{ sourceType: "sale", sourceId: sale.id, journalEntryId: "journal-original" }] });
  const original = cases.find(row => row.source === "sale");
  const payment = cases.find(row => row.source === "customer-payment");
  assert.deepEqual(original.originalJournalIds, ["journal-original"]);
  assert.ok(original.reasons.includes("already-linked"));
  assert.deepEqual(payment.reasons, ["parent-needs-review", "cash-evidence-conflict"]);
  assert.notEqual(payment.sourceVersion, queue.buildQueue({ ...data, movements: [{ ...movement, amount: 1 }] })
    .find(row => row.source === "customer-payment").sourceVersion);
  assert.deepEqual(data, before);
});

test("feature only enables on the named local recovery database outside production", () => {
  const env = { DATABASE_URL: "postgresql://review@127.0.0.1/alnawaa_historical_backfill_review", ALNAWAA_HISTORICAL_REVIEW_DIR: "/private/review" };
  assert.equal(queue.enabled(env), true);
  for (const change of [
    { NODE_ENV: "production" }, { HOST: "0.0.0.0" },
    { DATABASE_URL: env.DATABASE_URL.replace("127.0.0.1", "db.example") },
    { DATABASE_URL: env.DATABASE_URL.replace("alnawaa_historical_backfill_review", "alnawaa_erp") },
    { DATABASE_URL: env.DATABASE_URL + "?host=db.example" },
  ]) assert.equal(queue.enabled({ ...env, ...change }), false);
});

test("review reads refuse a different database before querying business data", async () => {
  let readOnly = false;
  const prisma = { $transaction: (fn, options) => {
    assert.equal(options.isolationLevel, "RepeatableRead");
    return fn({ $executeRaw: (text) => { readOnly = text[0] === "SET TRANSACTION READ ONLY"; },
      $queryRaw: () => [{ name: "alnawaa_erp", local: true }] });
  } };
  await assert.rejects(queue.readCases(prisma), { statusCode: 503 });
  assert.equal(readOnly, true);
});

test("reclassification requires evidence, is replayable once, and cannot replace an audited decision", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aln-review-test-"));
  try {
    const item = queue.buildQueue(data).find(row => row.source === "customer-payment");
    const base = { action: "reclassify", sourceVersion: item.sourceVersion, reason: "Matched original cash receipt",
      classification: "Verified cash receipt" };
    const valid = { ...base, evidenceReference: "review-receipt-2" };
    assert.throws(() => queue.recordDecision(dir, item, base, actor), { statusCode: 400 });
    assert.throws(() => queue.recordDecision(dir, item, { ...valid, sourceVersion: "stale" }, actor), { statusCode: 409 });
    assert.deepEqual(fs.readdirSync(dir), []);
    const event = queue.recordDecision(dir, item, valid, actor);
    assert.deepEqual(queue.recordDecision(dir, item, valid, actor), event);
    assert.throws(() => queue.recordDecision(dir, item, { ...valid, action: "exclude" }, actor), { statusCode: 409 });
    assert.deepEqual(fs.readdirSync(dir), [item.key + ".json"]);
    assert.deepEqual(queue.readDecision(dir, item.key), event);
    assert.equal(event.sourceId, receipt.id);
    assert.equal(event.classification, valid.classification);
    assert.equal(event.journalEntryId, undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Approve and Exclude record decisions without posting; Exclude needs only a reason", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aln-review-test-"));
  try {
    const [first, second] = queue.buildQueue(data);
    const action = { action: "approve", sourceVersion: first.sourceVersion, reason: "Source reviewed" };
    assert.throws(() => queue.recordDecision(dir, first, action, actor), { statusCode: 400 });
    const approved = queue.recordDecision(dir, first, { ...action, evidenceReference: "receipt-file-2" }, actor);
    const excluded = queue.recordDecision(dir, second, { action: "exclude", sourceVersion: second.sourceVersion,
      reason: "Source movement is reversed" }, actor);
    assert.equal(approved.action, "approve");
    assert.equal(excluded.evidenceReference, null);
    assert.equal(excluded.action, "exclude");
    assert.equal(fs.readdirSync(dir).length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the proposal view resolves only approved active posting accounts and changes the approval fingerprint on a remap", () => {
  const credit = { ...sale, paymentMethod: "Credit / On Account" };
  const dataset = { ...data, sales: [credit], receipts: [], movements: [],
    salesSettings: { receivableAccountId: "ar", revenueAccountId: "rev" },
    accounts: [{ id: "ar", code: "1200", name: "Customer receivables", active: true, isPosting: true, companyId: "default" },
      { id: "rev", code: "4000", name: "Revenue", active: false, isPosting: true, companyId: "default" }] };
  assert.deepEqual(queue.buildQueue(dataset), []);
  const [proposal] = queue.buildQueue(dataset, { includeProposals: true });
  assert.equal(proposal.proposal.debit.account.code, "1200");
  assert.equal(proposal.proposal.credit.account, null);
  const [changed] = queue.buildQueue({ ...dataset, receivableControl: { accountId: "different" } }, { includeProposals: true });
  assert.equal(changed.proposal.debit.account, null);
  assert.notEqual(proposal.sourceVersion, changed.sourceVersion);
});

test("a confirmed internal transfer proposes one debit and credit while an unrelated reversed movement remains exclusion-only", () => {
  const transfer = { id: "transfer-1", amount: 6000, date: "2026-09-25", fromAccountId: "cash", toAccountId: "bank",
    outTransactionId: "out", inTransactionId: "in" };
  const line = { source: "internal_transfer", sourceId: transfer.id, date: transfer.date, reversed: false };
  const result = queue.buildQueue({ ...data, sales: [], receipts: [], transfers: [transfer], movements: [
    { ...line, id: "out", accountId: "cash", amount: -6000, type: "withdrawal" },
    { ...line, id: "in", accountId: "bank", amount: 6000, type: "deposit" },
    { ...line, id: "old", accountId: "bank", amount: 6000, type: "deposit", reversed: true },
  ] }, { includeProposals: true });
  assert.equal(result.length, 2);
  const proposal = result.find(item => item.source === "internal-transfer").proposal;
  assert.equal(proposal.debit.reference, "bank");
  assert.equal(proposal.credit.reference, "cash");
  const reversed = result.find(item => item.source === "account-transaction");
  assert.equal(reversed.proposal.debit, null);
  assert.throws(() => queue.recordDecision("/not-used", reversed,
    { action: "approve", sourceVersion: reversed.sourceVersion }, actor), { statusCode: 409 });
});
