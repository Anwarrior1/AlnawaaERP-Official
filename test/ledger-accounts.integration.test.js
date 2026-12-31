"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings } = require("../lib/accounting-settings");
const { writeLedgerAccount: write, readLedgerAccounts: read, assertLedgerPostingAccount, reserveLedgerAccountReference } = require("../lib/ledger-accounts");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const actor = { id: "ac02-reviewer", name: "AC02 Reviewer" };
let prisma, schema, roots;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
const rawData = (code, extra = {}) => ({ code, name: code, type: "asset", updatedById: actor.id, updatedByName: actor.name, changeReason: "Synthetic test", ...extra });
const create = async (code, extra = {}) => (await write(prisma, "create", { code, name: code, type: "asset", reason: "Synthetic test", ...extra }, actor)).body.account;
const edit = async (account, data) => (await write(prisma, "update", { expectedRevision: account.revision, reason: "Synthetic edit", ...data }, actor, undefined, account.id)).body.account;
const guard = id => prisma.$transaction(tx => assertLedgerPostingAccount(tx, id));
const reference = (accountId, kind, sourceId) => prisma.$transaction(tx => reserveLedgerAccountReference(tx, { accountId, kind, sourceType: "synthetic-test", sourceId }, actor));

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `ac02_${crypto.randomBytes(10).toString("hex")}`;
  url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "Synthetic AC02" } });
  await writeAccountingSettings(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Test foundation" }, actor);
});
after(async () => {
  if (prisma) {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
});

pgTest("AC02 default roots require an explicit empty-chart seed and preserve all five types", async () => {
  assert.equal((await read(prisma)).accounts.length, 0);
  roots = (await write(prisma, "seed-defaults", { reason: "Approved synthetic roots" }, actor)).body.accounts;
  assert.equal(roots.length, 5);
  assert.ok(roots.every(a => !a.isPosting && !a.usedAt));
  await assert.rejects(write(prisma, "seed-defaults", { reason: "Do not replace chart" }, actor), { statusCode: 409 });
});
pgTest("AC02 normalized codes are unique through API service and direct SQL", async () => {
  const a = await create(" cash-01 ");
  assert.equal(a.code, "CASH-01");
  await assert.rejects(create("CASH-01"), { statusCode: 409 });
  const direct = await prisma.ledgerAccount.create({ data: rawData(" db-code ") });
  assert.equal(direct.code, "DB-CODE");
  await assert.rejects(prisma.ledgerAccount.create({ data: rawData("db-code") }), /Unique constraint/);
  await assert.rejects(prisma.ledgerAccount.create({ data: rawData("BADTYPE", { type: "bank" }) }), /constraint/);
});
pgTest("AC02 hierarchy rejects self-parenting, cycles, posting parents and mismatched types", async () => {
  const a = await create("TREE-A", { isPosting: false });
  const b = await create("TREE-B", { isPosting: false, parentId: a.id });
  await assert.rejects(edit(a, { parentId: b.id }), { statusCode: 409 });
  await assert.rejects(prisma.ledgerAccount.update({ where: { id: a.id }, data: { parentId: a.id } }), /own parent/);
  await assert.rejects(prisma.ledgerAccount.create({ data: rawData("SELF", { id: "self-parent", parentId: "self-parent" }) }), /own parent/);
  const leaf = await create("POSTING-LEAF");
  await assert.rejects(create("BADCHILD", { parentId: leaf.id }), { statusCode: 409 });
  await assert.rejects(create("BADTYPE-CHILD", { type: "expense", parentId: a.id }), { statusCode: 409 });
  await assert.rejects(edit(a, { isPosting: true }), { statusCode: 409 });
  await assert.rejects(prisma.ledgerAccount.delete({ where: { id: a.id } }), /cannot be deleted/);
});
pgTest("AC02 concurrent reparenting cannot form a cycle under repeatable-read snapshots", async () => {
  const a = await create("RACE-A", { isPosting: false });
  const b = await create("RACE-B", { isPosting: false });
  const results = await Promise.allSettled([[a, b], [b, a]].map(([child, parent]) =>
    prisma.$transaction(tx => tx.ledgerAccount.update({ where: { id: child.id }, data: { parentId: parent.id } }), { isolationLevel: "RepeatableRead" })));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const updated = await prisma.ledgerAccount.findMany({ where: { id: { in: [a.id, b.id] } } });
  assert.ok(updated.some(account => account.parentId === null));
});
pgTest("AC02 inactive accounts, inactive ancestors and parent accounts reject posting eligibility and references", async () => {
  const parent = await create("ELIGIBILITY-PARENT", { isPosting: false });
  let child = await create("ELIGIBILITY-CHILD", { parentId: parent.id });
  await guard(child.id);
  await assert.rejects(guard(parent.id), /active posting leaf/);
  await assert.rejects(reference(parent.id, "journal", "parent"), /active posting leaf/);
  child = await edit(child, { active: false });
  await assert.rejects(guard(child.id), /active posting leaf/);
  await assert.rejects(reference(child.id, "mapping", "inactive"), /active posting leaf/);
  child = await edit(child, { active: true });
  const inactiveParent = await edit(parent, { active: false });
  await assert.rejects(guard(child.id), /inactive ancestor/);
  await edit(inactiveParent, { active: true });
  await guard(child.id);
});
pgTest("AC02 journal and mapping reference reservations freeze classification and protect deletion", async () => {
  for (const kind of ["journal", "mapping"]) {
    const parent = await create(`${kind}-PARENT`, { isPosting: false });
    const child = await create(`${kind}-USED`, { parentId: parent.id });
    await reference(child.id, kind, `synthetic-${kind}`);
    const used = (await read(prisma, child.id)).account;
    assert.ok(used.usedAt);
    for (const data of [{ code: `${kind}-NEW` }, { type: "expense" }, { parentId: null }, { isPosting: false }, { usedAt: null }]) {
      await assert.rejects(prisma.ledgerAccount.update({ where: { id: child.id }, data }), /immutable/);
    }
    await assert.rejects(prisma.ledgerAccount.update({ where: { id: parent.id }, data: { code: `${kind}-NEWROOT` } }), /immutable/);
    await assert.rejects(prisma.ledgerAccount.delete({ where: { id: child.id } }), /cannot be deleted/);
    await assert.rejects(prisma.ledgerAccountReference.deleteMany({ where: { accountId: child.id } }), /cannot be changed/);
    const inactive = await edit(used, { active: false, name: "Renamed with audit trail" });
    assert.equal(inactive.active, false);
    await assert.rejects(guard(child.id), /active posting leaf/);
    const history = (await read(prisma, child.id)).history;
    assert.ok(history.some(h => h.before?.name === used.name && h.after?.name === "Renamed with audit trail"));
  }
});
pgTest("AC02 unused accounts can change classification or be deleted; stale edits fail and history remains", async () => {
  let account = await create("UNUSED");
  account = await edit(account, { type: "expense", isPosting: false });
  await assert.rejects(edit({ ...account, revision: 1 }, { name: "Stale" }), { statusCode: 409 });
  await write(prisma, "delete", { expectedRevision: account.revision, reason: "Remove synthetic unused account" }, actor, undefined, account.id);
  assert.equal(await prisma.ledgerAccount.findUnique({ where: { id: account.id } }), null);
  const history = await prisma.ledgerAccountHistory.findMany({ where: { accountId: account.id, action: "delete" } });
  assert.equal(history.length, 1);
  assert.equal(history[0].actorId, actor.id);
  await assert.rejects(prisma.ledgerAccountHistory.deleteMany({ where: { accountId: account.id } }), /cannot be changed/);
  await assert.rejects(prisma.$executeRawUnsafe('TRUNCATE "LedgerAccountReference"'), /cannot be changed/);
  assert.equal(await prisma.sale.count(), 0);
  assert.equal(await prisma.expense.count(), 0);
  assert.equal(await prisma.accountTransaction.count(), 0);
});
