"use strict";
// Bounded calendar projection only. Existing settings/history callers remain unchanged.
/** @typedef {Pick<import("@prisma/client").AccountingFiscalYear, "id" | "startDate">} CalendarCursorRow */
/** @typedef {"years" | "periods"} CalendarKind */
/** @param {string} message */
const fail = message => Object.assign(new Error(message), { statusCode: 400 });
const fields = /** @type {const} */ ( { id:true, code:true, startDate:true, endDate:true });
/** @param {CalendarKind} kind @param {CalendarCursorRow} row @param {string | null} [year] */
function encodeCursor(kind, row, year = null) {
  return Buffer.from(JSON.stringify({kind,year,id:row.id,date:row.startDate.toISOString().slice(0,10)})).toString('base64url');
}
/** @param {string | null} value @param {CalendarKind} kind @param {string | null} year */
function decodeCursor(value, kind, year) {
  if (!value) return null;
  try {
    if (value.length > 800 || !/^[A-Za-z0-9_-]+$/.test(value)) throw Error();
    /** @type {unknown} */
    const c = JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
    if (!c || typeof c !== 'object' || !('kind' in c) || !('year' in c) || !('id' in c) || !('date' in c)
      || Object.keys(c).sort().join(',') !== 'date,id,kind,year' || c.kind !== kind || c.year !== year
      || typeof c.id !== 'string' || !c.id || c.id.length > 128
      || typeof c.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)
      || new Date(c.date).toISOString().slice(0,10) !== c.date) throw Error();
    return { kind, year, id: c.id, date: c.date };
  } catch { throw fail('Invalid or out-of-scope accounting calendar cursor'); }
}
function calendarQuery(params = new URLSearchParams()) {
  for (const key of params.keys()) {
    if (!['limit','fiscalYearId','yearCursor','periodCursor'].includes(key) || params.getAll(key).length !== 1) throw fail('Unsupported or duplicate calendar filter');
  }
  const raw = params.get('limit') ?? '20';
  if (!/^[1-9]\d?$/.test(raw) || Number(raw) > 50) throw fail('Calendar limit must be 1–50');
  const fiscalYearId = params.get('fiscalYearId');
  if (fiscalYearId !== null && (!fiscalYearId || fiscalYearId.length > 128)) throw fail('Invalid fiscal year');
  for (const key of ['yearCursor','periodCursor']) if (params.has(key) && !params.get(key)) throw fail('Empty calendar cursor');
  if (params.has('periodCursor') && !fiscalYearId) throw fail('Period pagination requires a fiscal year');
  return {limit:Number(raw),fiscalYearId,yearCursor:decodeCursor(params.get('yearCursor'),'years',null),periodCursor:decodeCursor(params.get('periodCursor'),'periods',fiscalYearId)};
}
/** @param {ReturnType<typeof decodeCursor>} cursor @param {"asc" | "desc"} direction */
function after(cursor, direction) {
  if (!cursor) return {};
  const op = direction === 'asc' ? 'gt' : 'lt', startDate = new Date(cursor.date);
  return { OR:[{startDate:{[op]:startDate}},{startDate,id:{[op]:cursor.id}}] };
}
/** @template {CalendarCursorRow} T @param {T[]} rows @param {number} limit @param {CalendarKind} kind @param {string | null} [year] */
function page(rows, limit, kind, year = null) {
  const items = rows.slice(0,limit);
  const last = items.at(-1);
  return {items,nextCursor:last && rows.length > limit ? encodeCursor(kind,last,year) : null};
}
/** @param {import("@prisma/client").PrismaClient} prisma @param {URLSearchParams} params */
async function readAccountingCalendar(prisma, params) {
  const q = calendarQuery(params);
  return prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const settings = await tx.accountingSettings.findUnique({where:{companyId:'default'},select:{baseCurrency:true,precision:true,cutoverDate:true,postingStartedAt:true}});
    const years = await tx.accountingFiscalYear.findMany({where:{companyId:'default',...after(q.yearCursor,'desc')},select:fields,orderBy:[{startDate:'desc'},{id:'desc'}],take:q.limit+1});
    const fiscalYears = page(years,q.limit,'years');
    const selectedFiscalYear = q.fiscalYearId ? await tx.accountingFiscalYear.findFirst({where:{id:q.fiscalYearId,companyId:'default'},select:fields}) : fiscalYears.items[0] ?? null;
    if (q.fiscalYearId && !selectedFiscalYear) throw Object.assign(new Error('Fiscal year not found'),{statusCode:404});
    const rows = selectedFiscalYear ? await tx.accountingPeriod.findMany({where:{fiscalYearId:selectedFiscalYear.id,...after(q.periodCursor,'asc')},select:{...fields,fiscalYearId:true,status:true},orderBy:[{startDate:'asc'},{id:'asc'}],take:q.limit+1}) : [];
    return {status:settings ? 'configured' : 'unconfigured',settings,fiscalYears,selectedFiscalYear,periods:page(rows,q.limit,'periods',selectedFiscalYear?.id ?? null),limit:q.limit};
  },{isolationLevel:'RepeatableRead'});
}
module.exports = {calendarQuery,encodeCursor,readAccountingCalendar};
