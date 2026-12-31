"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writeJournalEntry: journals, readJournalEntries } = require("../lib/journal-entries");
const { readGeneralLedger: ledger, readTrialBalance: trial, decimalUnits, formatUnits } = require("../lib/accounting-reports");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const actor = { id: "ac04-accountant", name: "AC04 Accountant" };
let prisma, schema, cash, bank, root, income, equity, liability, expense, unused, january, february, april, nextYear, reversedOriginal;
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
const createAccount = async (code, type, extra = {}) => (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic report test", ...extra }, actor)).body.account;
const line = (account, debit, credit = "0") => ({ accountId: account.id, debit, credit });
async function draft(date, lines, id) {
  return (await journals(prisma, "create", { postingDate: date, description: "Synthetic report journal", lines,
    ...(id ? { source: { type: "manual", id, snapshot: { documentNumber: id } } } : {}) }, actor)).body.journal;
}
async function post(date, lines, id) {
  const row = await draft(date, lines, id);
  return (await journals(prisma, "post", { expectedRevision: row.revision }, actor, undefined, row.id)).body.journal;
}
const query = (account, period, extra = {}) => ({ accountId: account.id, periodId: period.id, ...extra });

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
  schema = `ac04_${crypto.randomBytes(10).toString("hex")}`;
  url.searchParams.set("schema", schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  await prisma.companySettings.create({ data: { companyName: "Synthetic AC04" } });
  await settings(prisma, "configure", { cutoverDate: "2025-12-01", effectiveDate: "2025-12-01", reason: "Report test foundation" }, actor);
  for (const year of [2025, 2026, 2027]) {
    const fy = (await settings(prisma, "fiscal-years", { code: `FY${year}`, startDate: `${year}-01-01`, endDate: `${year}-12-31` }, actor)).body.record;
    for (const [month, end] of year === 2025 ? [["12", "31"]] : year === 2026 ? [["01", "31"], ["02", "28"], ["04", "30"]] : [["01", "31"]]) {
      const period = (await settings(prisma, "periods", { fiscalYearId: fy.id, code: `${year}-${month}`, startDate: `${year}-${month}-01`, endDate: `${year}-${month}-${end}` }, actor)).body.record;
      if (year === 2026 && month === "01") january = period;
      if (year === 2026 && month === "02") february = period;
      if (year === 2026 && month === "04") april = period;
      if (year === 2027) nextYear = period;
    }
  }
  root = await createAccount("1000", "asset", { isPosting: false });
  cash = await createAccount("1100", "asset", { parentId: root.id });
  bank = await createAccount("1200", "asset", { parentId: root.id });
  unused = await createAccount("1300", "asset", { parentId: root.id, active: false });
  liability = await createAccount("2000", "liability");
  equity = await createAccount("3000", "equity");
  income = await createAccount("4000", "income");
  expense = await createAccount("5000", "expense");
  await post("2025-12-31", [line(cash, "1000.125"), line(bank, "200"), line(equity, "0", "1200.125")], "OPENING");
  await post("2026-01-05", [line(cash, "100.100"), line(income, "0", "100.100")], "SALE");
  await post("2026-01-10", [line(expense, "20.050"), line(cash, "0", "20.050")], "RENT");
  await post("2026-01-12", [line(bank, "30.001"), line(liability, "0", "30.001")], "LIABILITY");
  await post("2026-01-20", [line(cash, "0.100"), line(cash, "0.200"), line(income, "0", "0.300")], "EXACT");
  reversedOriginal = await post("2026-01-25", [line(cash, "10.005"), line(income, "0", "10.005")], "REVERSED-LATER");
  await journals(prisma, "reverse", { expectedRevision: reversedOriginal.revision, postingDate: "2026-02-05", reason: "Synthetic later reversal" }, actor, undefined, reversedOriginal.id);
  await draft("2026-01-15", [line(cash, "9999"), line(income, "0", "9999")], "EXCLUDED-DRAFT");
  await settings(prisma, "lock", { id: january.id, reason: "Locked report history" }, actor);
  cash = (await accounts(prisma, "update", { expectedRevision: (await prisma.ledgerAccount.findUnique({ where: { id: cash.id } })).revision,
    active: false, reason: "Inactive account with report history" }, actor, undefined, cash.id)).body.account;
});
after(async () => {
  if (prisma) {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
});

pgTest("AC04 locked-period ledger uses posted lines, excludes drafts, and retains inactive history", async () => {
  const report = await ledger(prisma, query(cash, january));
  assert.equal(report.period.status, "locked"); assert.equal(report.account.active, false);
  assert.equal(report.openingBalance.debit, "1000.125");
  assert.equal(report.periodDebit, "110.405"); assert.equal(report.periodCredit, "20.050");
  assert.equal(report.closingBalance.debit, "1090.480");
  assert.equal(report.lineCount, "5"); assert.equal(report.lines.length, 5);
  assert.ok(!report.lines.some(row => row.source?.id === "EXCLUDED-DRAFT"));
  const row = report.lines.find(row => row.journalId === reversedOriginal.id);
  assert.ok(row); // Later reversal never removes the January original.
  assert.equal(row.journalHref, `/api/journals/${row.journalId}`);
  const source = (await readJournalEntries(prisma, row.journalId)).journal.sourceSnapshot;
  assert.equal(source.documentNumber, "REVERSED-LATER");
});
pgTest("AC04 reversals affect their own period and opening balances carry across fiscal years", async () => {
  const feb = await ledger(prisma, query(cash, february));
  assert.equal(feb.openingBalance.debit, "1090.480");
  assert.equal(feb.periodCredit, "10.005"); assert.equal(feb.periodDebit, "0.000");
  assert.equal(feb.closingBalance.debit, "1080.475");
  assert.equal(feb.lines[0].originalJournalHref, `/api/journals/${reversedOriginal.id}`);
  const year = await ledger(prisma, query(cash, nextYear));
  assert.equal(year.openingBalance.debit, "1080.475");
  assert.equal(year.periodDebit, "0.000"); assert.equal(year.closingBalance.signed, year.openingBalance.signed);
});
pgTest("AC04 parent rollups include each descendant once; Trial Balance excludes parents", async () => {
  const parent = await ledger(prisma, query(root, january));
  assert.equal(parent.scope, "posting-descendants"); assert.equal(parent.postingAccountCount, 3);
  assert.equal(parent.openingBalance.debit, "1200.125");
  assert.equal(parent.periodDebit, "140.406"); assert.equal(parent.periodCredit, "20.050");
  assert.equal(parent.closingBalance.debit, "1320.481");
  const report = await trial(prisma, { periodId: january.id });
  assert.equal(report.rows.length, 7); assert.ok(!report.rows.some(row => row.account.id === root.id));
  assert.ok(report.rows.some(row => row.account.id === unused.id && row.closingBalance.signed === "0.000"));
  assert.equal(report.totals.periodDebit, "160.456"); assert.equal(report.totals.periodCredit, "160.456");
  assert.equal(report.totals.openingDebit, "1200.125"); assert.equal(report.totals.openingCredit, "1200.125");
  assert.equal(report.totals.closingDebit, "1340.531"); assert.equal(report.totals.closingCredit, "1340.531");
  assert.equal(report.totals.balanced, true);
  for (const account of [cash, bank, income, equity, liability, expense, unused]) {
    const single = await ledger(prisma, query(account, january));
    const row = report.rows.find(row => row.account.id === account.id);
    for (const field of ["openingBalance", "periodDebit", "periodCredit", "closingBalance"]) assert.deepEqual(single[field], row[field]);
  }
});
pgTest("AC04 keyset pagination preserves aggregate totals and running balances", async () => {
  const full = await ledger(prisma, query(cash, january));
  const rows = []; let cursor;
  do {
    const page = await ledger(prisma, query(cash, january, { limit: "1", ...(cursor ? { cursor } : {}) }));
    for (const field of ["openingBalance", "periodDebit", "periodCredit", "closingBalance", "lineCount"]) assert.deepEqual(page[field], full[field]);
    rows.push(...page.lines); cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(rows, full.lines); assert.equal(new Set(rows.map(row => row.id)).size, 5);
  assert.equal(rows[0].runningBalance.debit, "1100.225");
  assert.equal(rows[4].runningBalance.debit, "1090.480");
  const first = await ledger(prisma, query(cash, january, { limit: 1 }));
  await assert.rejects(ledger(prisma, query(bank, january, { cursor: first.nextCursor })), { statusCode: 400 });
});
pgTest("AC04 reports reject missing scope and make no configuration or financial writes", async () => {
  const before = await prisma.$queryRaw`SELECT (SELECT count(*) FROM "JournalEvent")::text AS events,
    (SELECT count(*) FROM "LedgerAccountHistory")::text AS history, (SELECT sum(revision) FROM "LedgerChartState")::text AS revision,
    (SELECT count(*) FROM "AccountingSettingsChange")::text AS settings`;
  await assert.rejects(ledger(prisma, query(cash, { id: "missing" })), { statusCode: 404 });
  await assert.rejects(ledger(prisma, query({ id: "missing" }, january)), { statusCode: 404 });
  await assert.rejects(trial(prisma, { periodId: january.id, accountId: cash.id }), { statusCode: 400 });
  await trial(prisma, { periodId: february.id });
  const after = await prisma.$queryRaw`SELECT (SELECT count(*) FROM "JournalEvent")::text AS events,
    (SELECT count(*) FROM "LedgerAccountHistory")::text AS history, (SELECT sum(revision) FROM "LedgerChartState")::text AS revision,
    (SELECT count(*) FROM "AccountingSettingsChange")::text AS settings`;
  assert.deepEqual(after, before);
});

// Inject a real concurrent writer after the report's first metadata read, without
// adding test hooks to the reporting implementation.
function concurrentRead(writer) {
  return { $transaction: (work, options) => prisma.$transaction(tx => work(new Proxy(tx, {
    get(target, prop) {
      if (prop === "accountingPeriod") return new Proxy(target.accountingPeriod, {
        get(model, key) {
          if (key !== "findUnique") return model[key];
          return async args => {
            const period = await model.findUnique(args);
            const [mode] = await tx.$queryRaw`SELECT current_setting('transaction_read_only') AS readonly, current_setting('transaction_isolation') AS isolation`;
            assert.equal(mode.readonly, "on"); assert.equal(mode.isolation, "repeatable read");
            await writer();
            return period;
          };
        },
      });
      return target[prop];
    },
  })), options) };
}
pgTest("AC04 one read-only database snapshot covers metadata, totals and detail despite concurrent commits", async () => {
  const report = await ledger(concurrentRead(() => post("2026-04-05", [line(bank, "0.007"), line(income, "0", "0.007")], "CONCURRENT-LEDGER")), query(bank, april));
  assert.equal(report.periodDebit, "0.000"); assert.equal(report.lines.length, 0);
  assert.equal((await ledger(prisma, query(bank, april))).periodDebit, "0.007");
  const tb = await trial(concurrentRead(() => post("2026-04-06", [line(bank, "0.009"), line(income, "0", "0.009")], "CONCURRENT-TRIAL")), { periodId: april.id });
  assert.equal(tb.totals.periodDebit, "0.007"); assert.equal(tb.totals.periodCredit, "0.007");
  const next = await trial(prisma, { periodId: april.id });
  assert.equal(next.totals.periodDebit, "0.016"); assert.equal(next.totals.balanced, true);
});
pgTest("AC04 uncommitted posting is excluded until its transaction commits", async () => {
  const row = await draft("2026-04-07", [line(bank, "0.111"), line(income, "0", "0.111")], "UNCOMMITTED");
  let release, ready;
  const gate = new Promise(resolve => { release = resolve; });
  const entered = new Promise(resolve => { ready = resolve; });
  const writer = prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT accounting_post_journal(${row.id}::text, ${row.revision}::integer, ${actor.id}::text, ${actor.name}::text)`;
    ready(); await gate;
  }, { timeout: 15000 });
  try {
    await Promise.race([entered, writer.then(() => { throw new Error("Writer ended before barrier"); })]);
    const report = await ledger(prisma, query(bank, april));
    assert.equal(report.periodDebit, "0.016"); assert.equal(report.lineCount, "2");
  } finally { release(); await writer; }
  assert.equal((await ledger(prisma, query(bank, april))).periodDebit, "0.127");
});
pgTest("AC04 SQL sums and running balances stay exact beyond JS safe integer thousandths", async () => {
  const debitLines = Array.from({ length: 100 }, () => line(bank, "99999999999.999"));
  const creditLines = Array.from({ length: 100 }, () => line(income, "0", "99999999999.999"));
  await post("2027-01-10", [...debitLines, ...creditLines], "LARGE-EXACT");
  const report = await ledger(prisma, query(bank, nextYear, { limit: 100 }));
  assert.equal(report.periodDebit, "9999999999999.900");
  const expected = formatUnits(decimalUnits(report.openingBalance.signed) + 9999999999999900n);
  assert.equal(report.closingBalance.signed, expected);
  assert.equal(report.lines[99].runningBalance.signed, expected);
  const tb = await trial(prisma, { periodId: nextYear.id });
  assert.equal(tb.totals.periodDebit, "9999999999999.900"); assert.equal(tb.totals.periodCredit, "9999999999999.900");
  assert.equal(tb.totals.balanced, true);
});
