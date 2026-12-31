"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: write, readAccountingSettings: read, assertPostingDate } = require("../lib/accounting-settings");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const actor = { id: "ac01-reviewer", name: "AC01 Reviewer" };
let prisma, schema, year;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
const date = value => new Date(`${value}T00:00:00Z`);
const range = (code, startDate, endDate) => ({ code, startDate, endDate });
before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `ac01_${crypto.randomBytes(10).toString("hex")}`;
  url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe",
  });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "Synthetic AC01" } });
  await write(prisma, "configure", { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Test foundation" }, actor);
});
after(async () => {
  if (prisma) {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
});
pgTest("AC01 fiscal years reject reversed ranges, duplicate codes, and inclusive overlaps", async () => {
  year = (await write(prisma, "fiscal-years", range("FY-2026", "2026-01-01", "2026-12-31"), actor)).body.record;
  await assert.rejects(write(prisma, "fiscal-years", range("BAD", "2028-12-31", "2028-01-01"), actor));
  await assert.rejects(write(prisma, "fiscal-years", range("fy-2026", "2027-01-01", "2027-12-31"), actor));
  await assert.rejects(write(prisma, "fiscal-years", range("OVERLAP", "2026-12-31", "2027-12-31"), actor));
  // Bypass the server to verify database enforcement.
  await assert.rejects(prisma.accountingFiscalYear.create({ data: { id: "direct-bad", code: "DIRECT", startDate: date("2029-12-31"), endDate: date("2029-01-01"), createdById: actor.id } }));
  await assert.rejects(prisma.accountingFiscalYear.create({ data: { id: "direct-overlap", code: "DIRECT", startDate: date("2026-06-01"), endDate: date("2026-07-01"), createdById: actor.id } }));
  const results = await Promise.allSettled(["A", "B"].map(code => write(prisma, "fiscal-years", range(`FY2027-${code}`, "2027-01-01", "2027-12-31"), actor)));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
});
pgTest("AC01 periods enforce containment and no overlapping or duplicate boundaries", async () => {
  const input = { fiscalYearId: year.id, ...range("2026-01", "2026-01-01", "2026-01-31") };
  await write(prisma, "periods", input, actor);
  await assert.rejects(write(prisma, "periods", { ...input, code: "OVER", startDate: "2026-01-31", endDate: "2026-02-28" }, actor));
  await assert.rejects(write(prisma, "periods", { ...input, code: "OUT", startDate: "2025-12-01", endDate: "2025-12-31" }, actor));
  await assert.rejects(prisma.accountingPeriod.create({ data: { id: "direct-period", fiscalYearId: year.id, code: "OUT", startDate: date("2025-12-01"), endDate: date("2025-12-31"), createdById: actor.id } }));
  await write(prisma, "periods", { fiscalYearId: year.id, ...range("2026-02", "2026-02-01", "2026-02-28") }, actor);
});
pgTest("AC01 posting-date guard rejects gaps and cutover violations; locks are permanent", async () => {
  const settings = await read(prisma);
  const january = settings.periods.find(p => p.code === "2026-01");
  assert.equal(await prisma.$transaction(tx => assertPostingDate(tx, "2026-01-31")), january.id);
  for (const value of ["2025-12-31", "2026-03-01", "2026-02-30"]) {
    await assert.rejects(prisma.$transaction(tx => assertPostingDate(tx, value)));
  }
  await assert.rejects(write(prisma, "lock", { id: january.id, reason: "" }, actor));
  await write(prisma, "lock", { id: january.id, reason: "Reviewed" }, actor);
  const locked = await prisma.accountingPeriod.findUnique({ where: { id: january.id } });
  assert.equal(locked.lockedById, actor.id);
  assert.equal(locked.lockReason, "Reviewed");
  assert.ok(locked.lockedAt);
  await assert.rejects(prisma.$transaction(tx => assertPostingDate(tx, "2026-01-15")));
  await assert.rejects(prisma.accountingPeriod.update({ where: { id: january.id }, data: { status: "open", lockedById: null, lockedByName: null, lockedAt: null, lockReason: null } }));
  await assert.rejects(prisma.accountingPeriod.delete({ where: { id: january.id } }));
  await assert.rejects(prisma.accountingFiscalYear.update({ where: { id: year.id }, data: { endDate: date("2026-12-30") } }));
});
pgTest("AC01 cutover changes are audited, validated, and freeze when posting begins", async () => {
  await assert.rejects(write(prisma, "configure", { cutoverDate: "2025-12-31", reason: "Before effective policy" }, actor));
  await assert.rejects(write(prisma, "configure", { cutoverDate: "2026-02-30", reason: "Invalid date" }, actor));
  const count = await prisma.accountingSettingsChange.count();
  await write(prisma, "configure", { cutoverDate: "2026-02-01", reason: "Revised cutover" }, actor);
  assert.equal(await prisma.accountingSettingsChange.count(), count + 1);
  await assert.rejects(prisma.accountingSettingsChange.deleteMany());
  // Synthetic marker only: no journal or financial transaction is created.
  await prisma.accountingSettings.update({ where: { companyId: "default" }, data: { postingStartedAt: new Date() } });
  await assert.rejects(write(prisma, "configure", { cutoverDate: "2026-03-01", reason: "After posting" }, actor));
  await assert.rejects(prisma.accountingSettings.update({ where: { companyId: "default" }, data: { postingStartedAt: null } }));
  for (const data of [{ baseCurrency: "USD" }, { precision: 2 }]) {
    await assert.rejects(prisma.accountingSettings.update({ where: { companyId: "default" }, data }));
  }
  await assert.rejects(prisma.companySettings.update({ where: { id: "default" }, data: { currency: "USD" } }));
});
pgTest("AC01 policies are append-only and effective dates increase", async () => {
  const record = (await write(prisma, "policy-versions", { effectiveDate: "2026-02-01", reason: "Reviewed policy" }, actor)).body.record;
  assert.equal(record.authorId, actor.id);
  await assert.rejects(write(prisma, "policy-versions", { effectiveDate: "2026-01-15", reason: "Backdated" }, actor));
  await assert.rejects(prisma.accountingPolicyVersion.update({ where: { id: record.id }, data: { reason: "Changed" } }));
  await assert.rejects(prisma.accountingPolicyVersion.delete({ where: { id: record.id } }));
  await assert.rejects(prisma.$executeRawUnsafe('TRUNCATE "AccountingPolicyVersion"'));
  assert.equal(await prisma.sale.count(), 0);
  assert.equal(await prisma.expense.count(), 0);
  assert.equal(await prisma.accountTransaction.count(), 0);
});
