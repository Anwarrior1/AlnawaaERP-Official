"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writeJournalEntry: write, readJournalEntries: read } = require("../lib/journal-entries");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const actor = { id: "ac03-author", name: "AC03 Author" };
let prisma, schema, cash, income, root, january, original;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
const createAccount = async (code, type, extra = {}) => (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic journal test", ...extra }, actor)).body.account;
const lines = (amount = "10.125", accountId) => [{ accountId: accountId || cash.id, debit: amount, credit: "0" }, { accountId: income.id, debit: "0", credit: amount }];
const payload = (sourceId, extra = {}) => ({ postingDate: "2026-01-15", description: "Synthetic journal", lines: lines(),
  ...(sourceId ? { source: { type: "manual", id: sourceId, snapshot: { documentNumber: sourceId, amount: "10.125" } } } : {}), ...extra });
const draft = async (sourceId, extra) => (await write(prisma, "create", payload(sourceId, extra), actor)).body.journal;
const post = async row => (await write(prisma, "post", { expectedRevision: row.revision }, actor, undefined, row.id)).body.journal;
const reverse = async (row, reason = "Correction", postingDate = "2026-02-01") =>
  (await write(prisma, "reverse", { expectedRevision: row.revision, reason, postingDate }, actor, undefined, row.id)).body.journal;
const footprint = async () => JSON.stringify({ counters: await prisma.journalNumberCounter.findMany(), claims: await prisma.journalSourceClaim.findMany(),
  settings: await prisma.accountingSettings.findMany(), refs: await prisma.ledgerAccountReference.findMany(), events: await prisma.journalEvent.count() });

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `ac03_${crypto.randomBytes(10).toString("hex")}`;
  url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "Synthetic AC03" } });
  await settings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Test foundation" }, actor);
  for (const year of [2026, 2027]) {
    const fy = (await settings(prisma, "fiscal-years", { code: `FY${year}`, startDate: `${year}-01-01`, endDate: `${year}-12-31` }, actor)).body.record;
    for (const [month, end] of year === 2026 ? [["01", "31"], ["02", "28"], ["03", "31"]] : [["01", "31"]]) {
      const period = (await settings(prisma, "periods", { fiscalYearId: fy.id, code: `${year}-${month}`, startDate: `${year}-${month}-01`, endDate: `${year}-${month}-${end}` }, actor)).body.record;
      if (year === 2026 && month === "01") january = period;
      if (year === 2026 && month === "03") await settings(prisma, "lock", { id: period.id, reason: "Locked test month" }, actor);
    }
  }
  root = await createAccount("1000", "asset", { isPosting: false });
  cash = await createAccount("1100", "asset", { parentId: root.id });
  income = await createAccount("4000", "income");
});
after(async () => {
  if (prisma) {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
});

pgTest("AC03 rejects unbalanced, insufficient and zero journals in service and direct SQL", async () => {
  for (const bad of [[], [lines()[0]], lines("0"), [lines()[0], { ...lines()[1], credit: "11" }], [...lines(), { accountId: cash.id, debit: "0", credit: "0" }]]) {
    const row = await draft(undefined, { lines: bad });
    const before = await footprint();
    await assert.rejects(post(row), { statusCode: 400 });
    await assert.rejects(prisma.journalEntry.update({ where: { id: row.id }, data: { status: "posted", postedById: actor.id, postedByName: actor.name } }), /non-zero balanced/);
    assert.equal(await footprint(), before);
  }
  assert.equal((await prisma.accountingSettings.findUnique({ where: { companyId: "default" } })).postingStartedAt, null);
  assert.equal(await prisma.journalNumberCounter.count(), 0);
});
pgTest("AC03 invalid, inactive, parent and inactive-ancestor accounts cannot be posted", async () => {
  await assert.rejects(draft(undefined, { lines: lines("10.125", "missing-account") }), { statusCode: 409 });
  const inactive = await createAccount("INACTIVE", "asset", { active: false });
  const inactiveRoot = await createAccount("DISABLEDROOT", "asset", { active: false, isPosting: false });
  const child = await createAccount("DISABLEDCHILD", "asset", { parentId: inactiveRoot.id });
  for (const account of [inactive, root, child]) {
    const row = await draft(undefined, { lines: lines("10.125", account.id) });
    await assert.rejects(post(row), { statusCode: 409 });
  }
});
pgTest("AC03 locked periods, period gaps and dates before cutover cannot post", async () => {
  for (const postingDate of ["2025-12-31", "2026-03-15", "2026-04-01"]) {
    await assert.rejects(post(await draft(undefined, { postingDate })), { statusCode: 409 });
  }
});
pgTest("AC03 posting assigns fiscal sequence, period, policy, source and exact snapshots", async () => {
  const row = await draft("DOC-ORIGINAL");
  original = await post(row);
  assert.equal(original.state, "posted");
  assert.equal(original.journalNumber, "FY2026-J000001");
  assert.equal(original.periodId, january.id);
  assert.ok(original.policyVersionId);
  assert.equal(original.lines[0].debit, "10.125");
  assert.equal(original.lines[0].accountSnapshot.code, "1100");
  assert.deepEqual(original.sourceSnapshot, { documentNumber: "DOC-ORIGINAL", amount: "10.125" });
  assert.ok((await prisma.accountingSettings.findUnique({ where: { companyId: "default" } })).postingStartedAt);
  assert.ok((await prisma.ledgerAccount.findUnique({ where: { id: root.id } })).usedAt);
  await assert.rejects(prisma.ledgerAccount.update({ where: { id: cash.id }, data: { type: "expense" } }), /immutable/);
  const nextYear = await post(await draft("NEXT-YEAR", { postingDate: "2027-01-10" }));
  assert.equal(nextYear.journalNumber, "FY2027-J000001");
});
pgTest("AC03 duplicate source posting and concurrent source claims permit only one original", async () => {
  await assert.rejects(post(await draft("DOC-ORIGINAL")), { statusCode: 409 });
  const a = await draft("CONCURRENT-SOURCE"), b = await draft("CONCURRENT-SOURCE");
  const result = await Promise.allSettled([post(a), post(b)]);
  assert.equal(result.filter(r => r.status === "fulfilled").length, 1);
  const failed = result[0].status === "rejected" ? a : b;
  await assert.rejects(post(failed), { statusCode: 409 });
  assert.equal(await prisma.journalSourceClaim.count({ where: { sourceId: "CONCURRENT-SOURCE" } }), 1);
});
pgTest("AC03 concurrent posting of one draft cannot allocate two numbers", async () => {
  const row = await draft("ONE-DRAFT");
  const before = await prisma.journalEntry.count({ where: { status: "posted" } });
  const results = await Promise.allSettled([post(row), post(row)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(await prisma.journalEntry.count({ where: { status: "posted" } }), before + 1);
  const sequences = await prisma.journalEntry.findMany({ where: { fiscalYearId: original.fiscalYearId }, select: { sequence: true } });
  assert.equal(new Set(sequences.map(s => s.sequence)).size, sequences.length);
});
pgTest("AC03 posted headers, lines, source claims and audit events are immutable", async () => {
  for (const data of [{ description: "Changed" }, { status: "draft" }, { sourceSnapshot: { forged: true } }, { postingDate: new Date("2026-02-01") }]) {
    await assert.rejects(prisma.journalEntry.update({ where: { id: original.id }, data }), /immutable/);
  }
  await assert.rejects(prisma.journalEntry.delete({ where: { id: original.id } }), /immutable/);
  await assert.rejects(prisma.journalLine.update({ where: { id: original.lines[0].id }, data: { debit: "100" } }), /immutable/);
  await assert.rejects(prisma.journalLine.delete({ where: { id: original.lines[0].id } }), /immutable/);
  await assert.rejects(prisma.journalLine.create({ data: { journalEntryId: original.id, lineNumber: 99, accountId: cash.id, debit: "0", credit: "1", accountSnapshot: {} } }), /immutable/);
  await assert.rejects(prisma.journalSourceClaim.delete({ where: { journalEntryId: original.id } }), /cannot be changed/);
  await assert.rejects(prisma.journalEvent.deleteMany({ where: { journalEntryId: original.id } }), /cannot be changed/);
  const lineCount = await prisma.journalLine.count();
  // AC-07 reconciliation matches reference journal lines. PostgreSQL may reject
  // the FK before invoking the original immutability trigger; CASCADE must also fail.
  await assert.rejects(prisma.$executeRawUnsafe('TRUNCATE "JournalLine"'), /cannot be changed|cannot truncate a table referenced/);
  await assert.rejects(prisma.$executeRawUnsafe('TRUNCATE "JournalLine" CASCADE'), /cannot be changed/);
  assert.equal(await prisma.journalLine.count(), lineCount);
});
pgTest("AC03 reversals are exact, reasoned, dated in an open period and do not mutate originals", async () => {
  const storedBefore = await prisma.journalEntry.findUnique({ where: { id: original.id }, include: { lines: true } });
  await assert.rejects(reverse(original, ""), { statusCode: 400 });
  await assert.rejects(reverse(original, "Closed month", "2026-03-15"), { statusCode: 409 });
  await assert.rejects(reverse(original, "Too early", "2026-01-01"), { statusCode: 409 });
  const reversed = await reverse(original);
  assert.equal(reversed.originalJournalId, original.id);
  assert.equal(reversed.reversalReason, "Correction");
  assert.equal(reversed.lines[0].credit, original.lines[0].debit);
  assert.equal(reversed.lines[1].debit, original.lines[1].credit);
  assert.equal((await read(prisma, original.id)).journal.state, "reversed");
  assert.deepEqual(await prisma.journalEntry.findUnique({ where: { id: original.id }, include: { lines: true } }), storedBefore);
  await assert.rejects(reverse(original), { statusCode: 409 });
  await assert.rejects(reverse(reversed), { statusCode: 409 });
  await assert.rejects(post(await draft("DOC-ORIGINAL")), { statusCode: 409 });
});
pgTest("AC03 database rejects a reversal whose balanced lines do not invert the original", async () => {
  const target = await post(await draft("FORGED-REVERSAL"));
  await assert.rejects(prisma.$transaction(async tx => {
    const row = await tx.journalEntry.create({ data: { postingDate: new Date("2026-02-01"), description: "Forged", originalJournalId: target.id, reversalReason: "Not exact", createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name } });
    for (const [index, line] of lines("20").entries()) await tx.journalLine.create({ data: { ...line, lineNumber: index + 1, journalEntryId: row.id, accountSnapshot: {} } });
    const current = await tx.journalEntry.findUnique({ where: { id: row.id } });
    await tx.$queryRaw`SELECT accounting_post_journal(${row.id}::text, ${current.revision}::int, ${actor.id}::text, ${actor.name}::text)`;
  }), /exactly invert/);
  assert.equal(await prisma.journalEntry.count({ where: { originalJournalId: target.id } }), 0);
});
pgTest("AC03 rollback after posting restores numbering, source claims, references, lines and events", async () => {
  const row = await draft("ROLLBACK-SOURCE");
  const before = await footprint();
  const draftBefore = await prisma.journalEntry.findUnique({ where: { id: row.id }, include: { lines: true } });
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT accounting_post_journal(${row.id}::text, ${row.revision}::int, ${actor.id}::text, ${actor.name}::text)`;
    throw new Error("Abort synthetic transaction");
  }), /Abort synthetic transaction/);
  assert.equal(await footprint(), before);
  assert.deepEqual(await prisma.journalEntry.findUnique({ where: { id: row.id }, include: { lines: true } }), draftBefore);
  assert.equal((await post(row)).state, "posted");
  assert.equal(await prisma.sale.count(), 0);
  assert.equal(await prisma.expense.count(), 0);
  assert.equal(await prisma.accountTransaction.count(), 0);
});

pgTest("AC03 distinct concurrent posts retain unique fiscal sequences after retry", async () => {
  const drafts = [await draft("DISTINCT-A"), await draft("DISTINCT-B")];
  const results = await Promise.allSettled(drafts.map(post));
  const completed = [];
  for (let index = 0; index < results.length; index++) {
    completed.push(results[index].status === "fulfilled" ? results[index].value : await post(drafts[index]));
  }
  assert.notEqual(completed[0].journalNumber, completed[1].journalNumber);
  assert.equal(completed[0].fiscalYearId, completed[1].fiscalYearId);
});
pgTest("AC03 concurrent reversals produce exactly one posted reversal", async () => {
  const target = await post(await draft("CONCURRENT-REVERSAL"));
  const result = await Promise.allSettled([reverse(target), reverse(target)]);
  assert.equal(result.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(await prisma.journalEntry.count({ where: { originalJournalId: target.id, status: "posted" } }), 1);
});
pgTest("AC03 draft replacement, stale-edit rejection and deletion preserve audit evidence", async () => {
  const row = await draft("REMOVE-DRAFT-SOURCE");
  const updated = (await write(prisma, "update", { ...payload(undefined), description: "Replacement", expectedRevision: row.revision }, actor, undefined, row.id)).body.journal;
  assert.equal(updated.sourceType, null);
  assert.equal(updated.sourceSnapshot, null);
  assert.equal(updated.lines.length, 2);
  await assert.rejects(write(prisma, "update", { ...payload(undefined), expectedRevision: row.revision }, actor, undefined, row.id), { statusCode: 409 });
  await write(prisma, "delete", { expectedRevision: updated.revision }, actor, undefined, row.id);
  assert.equal(await prisma.journalEntry.count({ where: { id: row.id } }), 0);
  assert.equal(await prisma.journalLine.count({ where: { journalEntryId: row.id } }), 0);
  assert.equal(await prisma.journalEvent.count({ where: { journalEntryId: row.id, action: "draft-delete" } }), 1);
});
pgTest("AC03 database rejects orphan source claims and unposted reversal drafts at commit", async () => {
  const row = await draft("UNPOSTED-CLAIM");
  await assert.rejects(prisma.journalSourceClaim.create({ data: { journalEntryId: row.id, sourceType: "manual", sourceId: "UNPOSTED-CLAIM" } }), /posted original/);
  const target = await post(await draft("UNPOSTED-REVERSAL"));
  await assert.rejects(prisma.journalEntry.create({ data: { postingDate: new Date("2026-02-01"), description: "Incomplete reversal", originalJournalId: target.id,
    reversalReason: "Must be atomic", createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name } }), /posted atomically/);
  assert.equal(await prisma.journalEntry.count({ where: { originalJournalId: target.id } }), 0);
});
