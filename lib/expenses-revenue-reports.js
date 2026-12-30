"use strict";
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { fields, fail } = require("./cash-bank");
const { authorize, canonical } = require("./cash-bank-write");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { workflowInclude, present } = require("./expenses-revenue-write");
function page(rows, params) {
  const limit = params.limit === undefined ? 100 : Number(params.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (params.limit !== undefined && !/^[1-9][0-9]{0,2}$/.test(params.limit))) throw fail("Use page limit 1–100");
  const cursor = params.cursor ? assertRecordId(params.cursor, "Page cursor") : null, index = cursor ? rows.findIndex(r => r.id === cursor) : -1;
  if (cursor && index < 0) throw fail("Unknown page cursor");
  const selected = rows.slice(index + 1, index + 1 + limit);
  return { rows: selected, nextCursor: index + 1 + limit < rows.length ? selected.at(-1).id : null };
}
async function workflowPage(tx, params) {
  page([], { limit: params.limit });
  const limit = Number(params.limit ?? 100), where = params.documentId ? { documentId: params.documentId } : {};
  const cursor = params.cursor ? assertRecordId(params.cursor, "Page cursor") : null;
  if (cursor && !await tx.expenseRevenueWorkflow.findFirst({ where: { ...where, id: cursor }, select: { id: true } })) throw fail("Unknown page cursor");
  const rows = await tx.expenseRevenueWorkflow.findMany({ where, take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { id: "asc" }, include: workflowInclude });
  return { rows: rows.slice(0, limit).map(present), nextCursor: rows.length > limit ? rows[limit - 1].id : null };
}
function totals(rows) {
  const result = {};
  for (const kind of ["expense", "revenue"]) {
    const sums = Object.fromEntries(["recognized", "funded", "settled", "accruedBalance", "deferralBalance", "unrecognized"].map(key => [key, 0n]));
    for (const row of rows.filter(r => r.kind === kind)) for (const key of Object.keys(sums)) sums[key] += decimalUnits(row.state[key]);
    result[kind] = Object.fromEntries(Object.entries(sums).map(([key, value]) => [key, formatUnits(value)]));
  }
  return result;
}
async function readExpensesRevenue(prisma, action, params = {}, id, identity) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await authorize(tx, identity);
    fields(params, action === "workflow" ? [] : action === "events" ? ["limit", "cursor"] : action === "workflows" ? ["documentId", "limit", "cursor"] : action === "classifications" ? ["kind", "limit", "cursor"] : ["asOf", ...(["documents", "subledger", "schedule"].includes(action) ? ["limit", "cursor"] : []), ...(["documents", "subledger", "reconciliation"].includes(action) ? ["kind", "classificationId"] : [])]);
    if (id) assertRecordId(id, "Expense/revenue record id");
    if (params.kind && !["expense", "revenue"].includes(params.kind)) throw fail("Use expense or revenue filter");
    if (params.classificationId) assertRecordId(params.classificationId, "Classification filter");
    const asOf = dateOnly(params.asOf ?? new Date().toISOString().slice(0, 10));
    if (action === "classifications") return canonical(page(await tx.expenseRevenueClass.findMany({ where: params.kind ? { kind: params.kind } : {}, orderBy: { id: "asc" } }), params));
    if (action === "workflows") {
      if (params.documentId) assertRecordId(params.documentId, "Document filter");
      return canonical(await workflowPage(tx, params));
    }
    if (action === "workflow") {
      const row = await tx.expenseRevenueWorkflow.findUnique({ where: { id }, include: workflowInclude });
      if (!row) throw fail("Expense/revenue workflow not found", 404);
      return canonical({ workflow: present(row), events: await tx.expenseRevenueEvent.findMany({ where: { workflowId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] }) });
    }
    if (["document", "schedule", "events"].includes(action)) {
      const document = await tx.expenseRevenueDocument.findUnique({ where: { id }, include: { classification: true, adoptedJournal: { select: { id: true, journalNumber: true, postingDate: true, sourceType: true, sourceId: true } } } });
      if (!document) throw fail("Expense/revenue document not found", 404);
      if (action === "events") return canonical(page(await tx.expenseRevenueEvent.findMany({ where: { documentId: id }, orderBy: { id: "asc" } }), params));
      const [row] = await tx.$queryRaw`SELECT er_state(${id}::text,${asOf}::date) AS state`;
      const effective = new Date(`${asOf}T00:00:00Z`), active = await tx.expenseRevenueWorkflow.findMany({ where: { documentId: id, status: "posted", postingDate: { lte: effective }, OR: [{ reversalDate: null }, { reversalDate: { gt: effective } }] }, orderBy: { sequence: "asc" }, include: workflowInclude });
      const numbers = new Map(active.filter(w => ["recognize", "allocate"].includes(w.kind) && w.payload.number).map(w => [w.payload.number, w.id]));
      const schedule = (await tx.expenseRevenueSchedule.findMany({ where: { documentId: id }, orderBy: { number: "asc" }, include: { period: true } })).map(s => ({ ...s, postedWorkflowId: numbers.get(s.number) ?? null }));
      return canonical(action === "schedule" ? { ...page(schedule, params), asOf } : { document, asOf, state: row.state, schedule, activeWorkflows: active.map(w => ({ ...present(w), journalHref: `/api/journals/${w.journalEntryId}` })) });
    }
    if (!["documents", "subledger", "reconciliation"].includes(action)) throw fail("Unknown expense/revenue report", 404);
    const all = await tx.$queryRaw`SELECT d.*,c.kind,er_state(d.id,${asOf}::date) AS state FROM "ExpenseRevenueDocument" d JOIN "ExpenseRevenueClass" c ON c.id=d."classificationId" ORDER BY d.id`;
    const selected = all.filter(d => (!params.kind || d.kind === params.kind) && (!params.classificationId || d.classificationId === params.classificationId));
    const summary = totals(selected);
    if (action !== "reconciliation") return canonical({ ...page(selected, params), asOf, totalsByKind: summary });
    const classes = await tx.expenseRevenueClass.findMany({ where: { ...(params.kind ? { kind: params.kind } : {}), ...(params.classificationId ? { id: params.classificationId } : {}) } }), byId = new Map(classes.map(c => [c.id, c])), expected = new Map();
    for (const c of classes) for (const key of ["recognitionAccountId", "accruedAccountId", "deferralAccountId"]) expected.set(c[key], 0n);
    for (const d of selected) {
      const c = byId.get(d.classificationId), side = c.kind === "expense" ? 1n : -1n;
      expected.set(c.recognitionAccountId, expected.get(c.recognitionAccountId) + side * decimalUnits(d.state.recognized));
      expected.set(c.accruedAccountId, expected.get(c.accruedAccountId) - side * decimalUnits(d.state.accruedBalance));
      expected.set(c.deferralAccountId, expected.get(c.deferralAccountId) + side * decimalUnits(d.state.deferralBalance));
    }
    const gl = await tx.$queryRaw`SELECT l."accountId",sum(l.debit-l.credit)::text AS balance FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted' AND j."postingDate"<=${asOf}::date GROUP BY l."accountId"`, balances = new Map(gl.map(r => [r.accountId, decimalUnits(r.balance)]));
    const accounts = [...expected].sort(([a], [b]) => a.localeCompare(b)).map(([accountId, amount]) => ({ accountId, subledgerBalance: formatUnits(amount), glBalance: formatUnits(balances.get(accountId) ?? 0n), difference: formatUnits(amount - (balances.get(accountId) ?? 0n)) }));
    return { asOf, totalsByKind: summary, accounts, reconciled: accounts.every(a => a.difference === "0.000"), note: "Differences include unattributed legacy/manual recognition; attribution never creates another financial event." };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
module.exports = { readExpensesRevenue };
