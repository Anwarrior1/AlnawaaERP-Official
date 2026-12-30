"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");
const crypto = require("node:crypto");
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { fields, text, reference, fail } = require("./cash-bank");
const { authorize, canonical } = require("./cash-bank-write");
const { moneyUnits, createJournalDraftInTransaction, postJournalInTransaction, reverseJournalInTransaction } = require("./journal-entries");
const { formatUnits } = require("./accounting-reports");
const { depreciationSchedule, fixedAssetLines } = require("./fixed-assets");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const iso = d => d.toISOString().slice(0, 10), dbDate = d => new Date(`${dateOnly(d)}T00:00:00Z`);
const journalInclude = { lines: { orderBy: { lineNumber: "asc" } }, reversal: { select: { id: true, status: true, postingDate: true } } };
const workflowInclude = { journalEntry: { include: journalInclude } };
function present(row) { return { ...row, state: row.reversalDate ? "reversed" : row.status }; }
async function assetPlan(tx, assetId, kind, payload, postingDate) {
  const [row] = await tx.$queryRaw`SELECT fixed_asset_plan(${assetId}::text,${kind}::text,${JSON.stringify(payload)}::jsonb,${postingDate}::date) AS plan`;
  fixedAssetLines(row.plan.components);
  if (kind === "depreciation") {
    const asset = await tx.fixedAsset.findUnique({ where: { id: assetId } });
    const schedule = depreciationSchedule({ ...canonical(asset), inServiceDate: iso(asset.inServiceDate) });
    if (schedule[payload.number - 1]?.amount !== row.plan.amount) throw fail("SQL schedule differs from integer depreciation policy", 409);
  }
  return row.plan;
}
function workflowPayload(kind, input) {
  const keys = kind === "capitalize" ? [] : kind === "depreciation" ? ["number"] : kind === "transfer" ? ["categoryId", "location", "custodianReference"] : kind === "disposal" ? ["proceeds", "proceedsAccountId"] : null;
  if (!keys) throw fail("Invalid fixed asset workflow kind");
  fields(input, ["assetId", "kind", "postingDate", "reference", ...keys]);
  const payload = {};
  for (const key of keys) if (input[key] !== undefined) payload[key] = input[key];
  if (kind === "depreciation" && (!Number.isInteger(payload.number) || payload.number < 1 || payload.number > 1200)) throw fail("Valid depreciation installment required");
  if (kind === "transfer") { assertRecordId(payload.categoryId, "Destination category"); payload.location = text(payload.location, "Location", 200); payload.custodianReference = text(payload.custodianReference, "Custodian reference", 200); }
  if (kind === "disposal") { payload.proceeds = formatUnits(moneyUnits(payload.proceeds)); if (payload.proceedsAccountId !== undefined) assertRecordId(payload.proceedsAccountId, "Proceeds clearing account"); }
  return payload;
}
async function writeFixedAssets(prisma, action, input, identity, idempotency, id) {
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, identity, "fixed-assets", action, input, idempotency, id);
      const actor = await authorize(tx, identity, ["category", "approve", "void", "reverse"].includes(action));
      let reservation;
      if (idempotency) { reservation = await reserveIdempotencyKey(tx, idempotency); if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody }; }
      let body, statusCode = 200;
      const editor = { updatedById: actor.id, updatedByName: actor.name };
      if (action === "category") {
        const accountKeys = ["costAccountId", "accumulatedAccountId", "expenseAccountId", "gainAccountId", "lossAccountId"];
        fields(input, ["code", "name", "reason", ...accountKeys]);
        const data = { code: reference(input.code), name: text(input.name, "Category name", 200), reason: text(input.reason, "Category mapping approval") };
        for (const key of accountKeys) data[key] = assertRecordId(input[key], key);
        body = { category: await tx.fixedAssetCategory.create({ data: { ...data, createdById: actor.id, createdByName: actor.name } }) }; statusCode = 201;
      } else if (action === "register") {
        fields(input, ["code", "name", "categoryId", "purchaseWorkflowId", "residualValue", "usefulLifeMonths", "method", "annualRateBps", "convention", "inServiceDate", "location", "custodianReference", "reason"]);
        assertRecordId(input.purchaseWorkflowId, "Approved purchase workflow"); assertRecordId(input.categoryId, "Asset category");
        await tx.$queryRaw`SELECT "companyId" FROM "PurchaseAccountingSettings" WHERE "companyId"='default' FOR UPDATE`;
        const [source] = await tx.$queryRaw`SELECT fixed_asset_purchase(${input.purchaseWorkflowId}::text) AS source`;
        const policy = { cost: source.source.cost, residualValue: formatUnits(moneyUnits(input.residualValue)), usefulLifeMonths: input.usefulLifeMonths, method: input.method, ...(input.annualRateBps != null ? { annualRateBps: input.annualRateBps } : {}), convention: input.convention, inServiceDate: dateOnly(input.inServiceDate) };
        const expected = depreciationSchedule(policy);
        const asset = await tx.fixedAsset.create({ data: { ...policy, inServiceDate: dbDate(input.inServiceDate), code: reference(input.code), name: text(input.name, "Asset name", 200), categoryId: input.categoryId, purchaseWorkflowId: input.purchaseWorkflowId, sourceSnapshot: source.source,
          location: text(input.location, "Location", 200), custodianReference: text(input.custodianReference, "Custodian reference", 200), reason: text(input.reason, "Acquisition and policy review"), createdById: actor.id, createdByName: actor.name } });
        const schedule = await tx.fixedAssetSchedule.findMany({ where: { assetId: asset.id }, orderBy: { number: "asc" } });
        if (JSON.stringify(schedule.map(r => ({ number: r.number, dueDate: iso(r.dueDate), amount: r.amount.toFixed(3), closingValue: r.closingValue.toFixed(3) }))) !== JSON.stringify(expected)) throw fail("SQL schedule differs from integer depreciation policy", 409);
        body = { asset, schedule }; statusCode = 201;
      } else if (action === "create") {
        const assetId = assertRecordId(input.assetId, "Asset id"), payload = workflowPayload(input.kind, input), postingDate = dateOnly(input.postingDate);
        const snapshot = await assetPlan(tx, assetId, input.kind, payload, postingDate);
        body = { workflow: present(await tx.fixedAssetWorkflow.create({ data: { id: `fa-${crypto.randomUUID()}`, assetId, kind: input.kind, reference: reference(input.reference), postingDate: dbDate(postingDate), payload, snapshot, createdById: actor.id, createdByName: actor.name, ...editor }, include: workflowInclude })) }; statusCode = 201;
      } else {
        fields(input, action === "post" ? ["expectedRevision"] : action === "reverse" ? ["expectedRevision", "postingDate", "reason"] : ["expectedRevision", "reason"]);
        assertRecordId(id, "Fixed asset workflow id");
        if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1 || input.expectedRevision > 2147483647) throw fail("expectedRevision is required");
        // Shared accounting/source boundary precedes per-asset and workflow locks.
        await tx.$queryRaw`SELECT "companyId" FROM "PurchaseAccountingSettings" WHERE "companyId"='default' FOR UPDATE`;
        const target = await tx.fixedAssetWorkflow.findUnique({ where: { id }, select: { assetId: true } });
        if (!target) throw fail("Fixed asset workflow not found", 404);
        await tx.fixedAsset.update({ where: { id: target.assetId }, data: { lockVersion: { increment: 1 } } });
        await tx.$queryRaw`SELECT id FROM "FixedAssetWorkflow" WHERE id=${id} FOR UPDATE`;
        let row = await tx.fixedAssetWorkflow.findUnique({ where: { id }, include: workflowInclude });
        if (row.revision !== input.expectedRevision) throw fail("Asset workflow changed; reload", 409);
        if (action === "approve") {
          if (row.status !== "draft" || row.createdById === actor.id) throw fail("Independent Admin approval required", 409);
          row = await tx.fixedAssetWorkflow.update({ where: { id }, data: { ...editor, status: "approved", approvedById: actor.id, approvedByName: actor.name, approvalReason: text(input.reason, "Asset approval reason") }, include: workflowInclude });
        } else if (action === "post") {
          if (row.status !== "approved") throw fail("Only approved asset workflows can post", 409);
          const computed = await assetPlan(tx, row.assetId, row.kind, row.payload, iso(row.postingDate));
          if (!require("node:util").isDeepStrictEqual(computed, row.snapshot)) throw fail("Asset evidence changed; void and review replacement", 409);
          let journal;
          const lines = fixedAssetLines(row.snapshot.components);
          if (lines.length) {
            const [hash] = await tx.$queryRaw`SELECT encode(sha256(convert_to(${JSON.stringify(row.snapshot)}::jsonb::text,'UTF8')),'hex') AS "planHash"`;
            const draft = await createJournalDraftInTransaction(tx, { postingDate: iso(row.postingDate), description: `Fixed asset ${row.kind}: ${row.reference}`, source: { type: `fixed-asset-${row.kind}`, id: row.id, snapshot: { workflowId: row.id, assetId: row.assetId, ...hash, approval: { id: row.approvedById, reason: row.approvalReason } } }, lines }, actor);
            journal = await postJournalInTransaction(tx, draft, actor);
          }
          row = await tx.fixedAssetWorkflow.update({ where: { id }, data: { ...editor, status: "posted", journalEntryId: journal?.id }, include: workflowInclude });
        } else if (action === "void") {
          if (!["draft", "approved"].includes(row.status)) throw fail("Posted asset workflows require reversal", 409);
          row = await tx.fixedAssetWorkflow.update({ where: { id }, data: { ...editor, status: "voided", voidReason: text(input.reason, "Void reason") }, include: workflowInclude });
        } else if (action === "reverse") {
          if (row.status !== "posted" || row.reversalDate) throw fail("Only unreversed posted asset events can reverse", 409);
          const postingDate = dateOnly(input.postingDate), reason = text(input.reason, "Asset reversal reason");
          let reversal;
          if (row.journalEntryId) reversal = await reverseJournalInTransaction(tx, row.journalEntry, actor, postingDate, reason);
          row = await tx.fixedAssetWorkflow.update({ where: { id }, data: { ...editor, reversalDate: dbDate(postingDate), reversalJournalId: reversal?.id, reversalReason: reason, reversedById: actor.id, reversedByName: actor.name }, include: workflowInclude });
        } else throw fail("Unknown fixed asset operation", 405);
        body = { workflow: present(row) };
      }
      const result = { statusCode, body: canonical(body) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|constraint/i.test(error.message)) throw fail("Fixed asset write conflicts with source, policy, period, approval, revision or immutable history. Reload and retry safely.", 409);
    throw error;
  }
}
module.exports = { writeFixedAssets, assetPlan, workflowInclude, present };
