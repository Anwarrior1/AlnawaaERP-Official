"use strict";
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { fields, fail } = require("./cash-bank");
const { authorize, canonical } = require("./cash-bank-write");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { workflowInclude, present } = require("./fixed-assets-write");
function page(rows, params) {
  const limit = params.limit === undefined ? 100 : Number(params.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (params.limit !== undefined && !/^[1-9][0-9]{0,2}$/.test(params.limit))) throw fail("Use a page limit of 1–100");
  const index = params.cursor ? rows.findIndex(r => r.id === assertRecordId(params.cursor, "Page cursor")) : -1;
  if (params.cursor && index < 0) throw fail("Unknown page cursor");
  const selected = rows.slice(index + 1, index + 1 + limit);
  return { rows: selected, nextCursor: index + 1 + limit < rows.length ? selected.at(-1).id : null };
}
async function readFixedAssets(prisma, action, params = {}, id, identity) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await authorize(tx, identity);
    fields(params, action === "categories" ? ["limit", "cursor"] : action === "workflows" ? ["assetId", "limit", "cursor"] : action === "workflow" ? [] : action === "events" ? ["limit", "cursor"] : ["asOf", ...(["register", "schedule"].includes(action) ? ["limit", "cursor"] : []), ...(action === "register" ? ["categoryId"] : [])]);
    if (id) assertRecordId(id, "Fixed asset record id");
    const asOf = dateOnly(params.asOf ?? new Date().toISOString().slice(0, 10));
    if (action === "categories") return canonical(page(await tx.fixedAssetCategory.findMany({ orderBy: { id: "asc" } }), params));
    if (action === "workflows") {
      if (params.assetId) assertRecordId(params.assetId, "Asset filter");
      return canonical(page((await tx.fixedAssetWorkflow.findMany({ where: params.assetId ? { assetId: params.assetId } : {}, orderBy: { id: "asc" }, include: workflowInclude })).map(present), params));
    }
    if (action === "workflow") {
      const row = await tx.fixedAssetWorkflow.findUnique({ where: { id }, include: workflowInclude });
      if (!row) throw fail("Asset workflow not found", 404);
      return canonical({ workflow: present(row), reversalJournal: row.reversalJournalId ? await tx.journalEntry.findUnique({ where: { id: row.reversalJournalId }, include: { lines: { orderBy: { lineNumber: "asc" } } } }) : null, events: await tx.fixedAssetEvent.findMany({ where: { workflowId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] }) });
    }
    if (["asset", "schedule", "events"].includes(action)) {
      const asset = await tx.fixedAsset.findUnique({ where: { id }, include: { category: true, purchaseWorkflow: { select: { id: true, purchaseId: true, supplierId: true, supplierName: true, journalEntryId: true, discountJournalEntryId: true, apDocumentId: true, status: true } } } });
      if (!asset) throw fail("Asset not found", 404);
      if (action === "events") return canonical(page(await tx.fixedAssetEvent.findMany({ where: { assetId: id }, orderBy: { id: "asc" } }), params));
      const [row] = await tx.$queryRaw`SELECT fixed_asset_state(${id}::text,${asOf}::date) AS state`;
      const active = await tx.fixedAssetWorkflow.findMany({ where: { assetId: id, status: "posted", postingDate: { lte: new Date(`${asOf}T00:00:00Z`) }, OR: [{ reversalDate: null }, { reversalDate: { gt: new Date(`${asOf}T00:00:00Z`) } }] }, orderBy: { sequence: "asc" }, include: workflowInclude });
      const installments = new Map(active.filter(w => w.kind === "depreciation").map(w => [w.payload.number, w.id]));
      const schedule = (await tx.fixedAssetSchedule.findMany({ where: { assetId: id }, orderBy: { number: "asc" } })).map(r => ({ ...r, postedWorkflowId: installments.get(r.number) ?? null }));
      return canonical(action === "schedule" ? { ...page(schedule, params), asOf } : { asset, asOf, state: row.state, schedule, activeWorkflows: active.map(present) });
    }
    if (!["register", "reconciliation"].includes(action)) throw fail("Unknown fixed asset report", 404);
    if (params.categoryId) assertRecordId(params.categoryId, "Category filter");
    const assets = await tx.$queryRaw`SELECT a.*,fixed_asset_state(a.id,${asOf}::date) AS state FROM "FixedAsset" a ORDER BY a.id`;
    const selected = assets.filter(a => !params.categoryId || a.state.categoryId === params.categoryId);
    const summary = { cost: 0n, accumulatedDepreciation: 0n, carryingValue: 0n };
    for (const asset of selected) for (const key of Object.keys(summary)) summary[key] += decimalUnits(asset.state[key]);
    const totals = Object.fromEntries(Object.entries(summary).map(([key, amount]) => [key, formatUnits(amount)]));
    if (action === "register") return canonical({ ...page(selected, params), asOf, totals });
    const categories = await tx.fixedAssetCategory.findMany(), byId = new Map(categories.map(c => [c.id, c])), expected = new Map();
    for (const c of categories) { expected.set(c.costAccountId, 0n); expected.set(c.accumulatedAccountId, 0n); }
    for (const a of assets) {
      const c = byId.get(a.state.categoryId);
      expected.set(c.costAccountId, expected.get(c.costAccountId) + decimalUnits(a.state.cost));
      expected.set(c.accumulatedAccountId, expected.get(c.accumulatedAccountId) - decimalUnits(a.state.accumulatedDepreciation));
    }
    const gl = await tx.$queryRaw`SELECT l."accountId",sum(l.debit-l.credit)::text AS balance FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted' AND j."postingDate"<=${asOf}::date GROUP BY l."accountId"`;
    const balances = new Map(gl.map(r => [r.accountId, decimalUnits(r.balance)]));
    const accounts = [...expected].sort(([a], [b]) => a.localeCompare(b)).map(([accountId, value]) => ({ accountId, assetBalance: formatUnits(value), glBalance: formatUnits(balances.get(accountId) ?? 0n), difference: formatUnits(value - (balances.get(accountId) ?? 0n)) }));
    return { asOf, totals, accounts, reconciled: accounts.every(r => r.difference === "0.000") };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
module.exports = { readFixedAssets };
