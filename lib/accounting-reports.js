"use strict";
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

// Aggregates may exceed the range of one journal line or a JS safe integer.
/** @param {unknown} value */
function decimalUnits(value) {
  if (typeof value !== "string" || !/^-?\d+(\.\d{1,3})?$/.test(value)) throw fail("Invalid exact monetary value in accounting report", 500);
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const units = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
  return negative ? -units : units;
}
/** @param {bigint} value */
function formatUnits(value) {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? "-" : ""}${absolute / 1000n}.${String(absolute % 1000n).padStart(3, "0")}`;
}
/** @param {bigint} signed @param {string} type */
function presentBalance(signed, type) {
  if (!["asset", "liability", "equity", "income", "expense"].includes(type)) throw fail("Invalid account classification", 500);
  const normalSide = ["asset", "expense"].includes(type) ? "debit" : "credit";
  return { signed: formatUnits(signed), debit: formatUnits(signed > 0n ? signed : 0n), credit: formatUnits(signed < 0n ? -signed : 0n),
    side: signed > 0n ? "debit" : signed < 0n ? "credit" : "zero", normalSide, normalAmount: formatUnits(normalSide === "debit" ? signed : -signed) };
}
function accountSummary(row) {
  const opening = decimalUnits(row.opening), debit = decimalUnits(row.debit), credit = decimalUnits(row.credit);
  return { openingBalance: presentBalance(opening, row.type), periodDebit: formatUnits(debit), periodCredit: formatUnits(credit),
    closingBalance: presentBalance(opening + debit - credit, row.type) };
}
function trialTotals(rows) {
  const totals = { openingDebit: 0n, openingCredit: 0n, periodDebit: 0n, periodCredit: 0n, closingDebit: 0n, closingCredit: 0n };
  for (const row of rows) {
    totals.openingDebit += decimalUnits(row.openingBalance.debit); totals.openingCredit += decimalUnits(row.openingBalance.credit);
    totals.periodDebit += decimalUnits(row.periodDebit); totals.periodCredit += decimalUnits(row.periodCredit);
    totals.closingDebit += decimalUnits(row.closingBalance.debit); totals.closingCredit += decimalUnits(row.closingBalance.credit);
  }
  const differences = { opening: totals.openingDebit - totals.openingCredit, movement: totals.periodDebit - totals.periodCredit, closing: totals.closingDebit - totals.closingCredit };
  return { ...Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, formatUnits(value)])),
    differences: Object.fromEntries(Object.entries(differences).map(([key, value]) => [key, formatUnits(value)])),
    balanced: Object.values(differences).every(value => value === 0n) };
}
function allowed(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported accounting report filter");
}
function encodeCursor(query, row) {
  return Buffer.from(JSON.stringify({ v: 1, accountId: query.accountId, periodId: query.periodId, date: row.date,
    journalId: row.journalId, lineNumber: row.lineNumber, lineId: row.id })).toString("base64url");
}
function validateLedgerQuery(input) {
  allowed(input, ["accountId", "periodId", "limit", "cursor"]);
  const query = { accountId: assertRecordId(input.accountId, "Ledger account"), periodId: assertRecordId(input.periodId, "Accounting period"), limit: 50, cursor: null };
  if (input.limit !== undefined) {
    if (!/^\d{1,3}$/.test(String(input.limit)) || Number(input.limit) < 1 || Number(input.limit) > 100) throw fail("Ledger page limit must be 1–100");
    query.limit = Number(input.limit);
  }
  if (input.cursor !== undefined) {
    try {
      if (typeof input.cursor !== "string" || input.cursor.length > 2000 || !/^[A-Za-z0-9_-]+$/.test(input.cursor)) throw new Error();
      const cursor = JSON.parse(Buffer.from(input.cursor, "base64url").toString("utf8"));
      if (cursor.v !== 1 || cursor.accountId !== query.accountId || cursor.periodId !== query.periodId
        || !Number.isInteger(cursor.lineNumber) || cursor.lineNumber < 1 || cursor.lineNumber > 2147483647) throw new Error();
      dateOnly(cursor.date); assertRecordId(cursor.journalId); assertRecordId(cursor.lineId);
      query.cursor = cursor;
    } catch { throw fail("Invalid ledger cursor or cursor belongs to another account/period"); }
  }
  return query;
}
const isoDate = value => value.toISOString().slice(0, 10);
const accountInfo = row => ({ id: row.id, code: row.code, name: row.name, type: row.type, parentId: row.parentId, active: row.active, isPosting: row.isPosting });
async function reportContext(tx, periodId) {
  const period = await tx.accountingPeriod.findUnique({ where: { id: periodId } });
  if (!period) throw fail("Accounting period not found", 404);
  const [clock] = await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
  return { currency: "LYD", precision: 3, generatedAt: clock.generatedAt,
    period: { id: period.id, code: period.code, fiscalYearId: period.fiscalYearId, startDate: isoDate(period.startDate), endDate: isoDate(period.endDate), status: period.status } };
}
async function readOnly(prisma, work) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return work(tx);
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
async function readGeneralLedgerAccounts(prisma) {
  return readOnly(prisma, async tx => ({ accounts: await tx.ledgerAccount.findMany({
    where: { companyId: "default" }, orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, active: true },
  }) }));
}
async function readGeneralLedger(prisma, input) {
  const query = validateLedgerQuery(input);
  return readOnly(prisma, async tx => {
    const context = await reportContext(tx, query.periodId);
    const { startDate, endDate } = context.period;
    if (query.cursor && (query.cursor.date < startDate || query.cursor.date > endDate)) throw fail("Ledger cursor is outside the accounting period");
    const account = await tx.ledgerAccount.findUnique({ where: { id: query.accountId } });
    if (!account) throw fail("Ledger account not found", 404);
    const descendants = await tx.$queryRaw`
      WITH RECURSIVE tree AS (
        SELECT id, "isPosting" FROM "LedgerAccount" WHERE id = ${account.id}
        UNION SELECT a.id, a."isPosting" FROM "LedgerAccount" a JOIN tree p ON a."parentId" = p.id
      ) SELECT id FROM tree WHERE "isPosting"`;
    const ids = descendants.map(row => row.id);
    const [totals] = await tx.$queryRaw`
      SELECT coalesce(sum(l.debit - l.credit) FILTER (WHERE j."postingDate" < ${startDate}::date), 0)::text AS opening,
        coalesce(sum(l.debit) FILTER (WHERE j."postingDate" >= ${startDate}::date), 0)::text AS debit,
        coalesce(sum(l.credit) FILTER (WHERE j."postingDate" >= ${startDate}::date), 0)::text AS credit,
        count(*) FILTER (WHERE j."postingDate" >= ${startDate}::date)::text AS "lineCount"
      FROM "JournalLine" l JOIN "JournalEntry" j ON j.id = l."journalEntryId"
      WHERE l."accountId" = ANY(${ids}::text[]) AND j.status = 'posted' AND j."postingDate" <= ${endDate}::date`;
    const cursor = query.cursor;
    const rows = await tx.$queryRaw`
      WITH detail AS (
        SELECT l.id, l."lineNumber", l."accountId", l."accountSnapshot", l.narration,
          l.debit::text AS debit, l.credit::text AS credit, j.id AS "journalId", j."journalNumber",
          j."postingDate"::text AS date, j.description, j."sourceType", j."sourceId", j."originalJournalId",
          sum(l.debit - l.credit) OVER (ORDER BY j."postingDate", j.id, l."lineNumber", l.id ROWS UNBOUNDED PRECEDING)::text AS "movementBalance"
        FROM "JournalLine" l JOIN "JournalEntry" j ON j.id = l."journalEntryId"
        WHERE l."accountId" = ANY(${ids}::text[]) AND j.status = 'posted'
          AND j."postingDate" BETWEEN ${startDate}::date AND ${endDate}::date
      ) SELECT * FROM detail
      WHERE ${!cursor} OR (date::date, "journalId", "lineNumber", id) >
        (${cursor?.date || startDate}::date, ${cursor?.journalId || ""}::text, ${cursor?.lineNumber || 0}::integer, ${cursor?.lineId || ""}::text)
      ORDER BY date::date, "journalId", "lineNumber", id LIMIT ${query.limit + 1}`;
    const page = rows.slice(0, query.limit);
    const opening = decimalUnits(totals.opening);
    return { ...context, account: accountInfo(account), scope: account.isPosting ? "account" : "posting-descendants", postingAccountCount: ids.length,
      ...accountSummary({ ...totals, type: account.type }), lineCount: totals.lineCount,
      lines: page.map(row => {
        const journalHref = `/api/journals/${encodeURIComponent(row.journalId)}`;
        return { id: row.id, lineNumber: row.lineNumber, date: row.date, accountId: row.accountId, accountSnapshot: row.accountSnapshot,
          journalId: row.journalId, journalNumber: row.journalNumber, journalHref, description: row.description, narration: row.narration,
          debit: formatUnits(decimalUnits(row.debit)), credit: formatUnits(decimalUnits(row.credit)),
          runningBalance: presentBalance(opening + decimalUnits(row.movementBalance), account.type),
          source: row.sourceType ? { type: row.sourceType, id: row.sourceId, snapshotJournalHref: journalHref } : null,
          originalJournalHref: row.originalJournalId ? `/api/journals/${encodeURIComponent(row.originalJournalId)}` : null };
      }), nextCursor: rows.length > query.limit ? encodeCursor(query, page[page.length - 1]) : null };
  });
}
async function readTrialBalance(prisma, input) {
  allowed(input, ["periodId"]);
  const periodId = assertRecordId(input.periodId, "Accounting period");
  return readOnly(prisma, async tx => {
    const context = await reportContext(tx, periodId);
    const { startDate, endDate } = context.period;
    const data = await tx.$queryRaw`
      SELECT a.id, a.code, a.name, a.type, a."parentId", a.active, a."isPosting",
        coalesce(sum(m.debit - m.credit) FILTER (WHERE m.date < ${startDate}::date), 0)::text AS opening,
        coalesce(sum(m.debit) FILTER (WHERE m.date >= ${startDate}::date), 0)::text AS debit,
        coalesce(sum(m.credit) FILTER (WHERE m.date >= ${startDate}::date), 0)::text AS credit
      FROM "LedgerAccount" a LEFT JOIN (
        SELECT l."accountId", l.debit, l.credit, j."postingDate" AS date
        FROM "JournalLine" l JOIN "JournalEntry" j ON j.id = l."journalEntryId"
        WHERE j.status = 'posted' AND j."postingDate" <= ${endDate}::date
      ) m ON m."accountId" = a.id
      WHERE a."isPosting" GROUP BY a.id ORDER BY a.code`;
    const rows = data.map(row => ({ account: accountInfo(row), ...accountSummary(row) }));
    return { ...context, rows, totals: trialTotals(rows) };
  });
}
module.exports = { decimalUnits, formatUnits, presentBalance, accountSummary, trialTotals, encodeCursor, validateLedgerQuery, readGeneralLedgerAccounts, readGeneralLedger, readTrialBalance };
