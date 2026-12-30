"use strict";
const { writeCashBank } = require("./cash-bank-write"), { fail } = require("./automatic-posting");
const { postAutomaticReturnAttribution } = require("./sales-analytics-attribution");
// Existing writers retain all validation; the canonical owner supplies the single
// serializable transaction. Child operations do not reserve an HTTP request key.
function transactionScope(tx) { return { $transaction: async fn => fn(tx) }; }
async function executeAutomaticPlan(tx, plan, actor, returnIntent) {
 const roles = [];
 let expenseDocument;
 if (!plan.originalPlanId && plan.semantics.steps[0]?.expenseDocument) {
  await require("./accounting-controls").enforceAccountingPermission(tx, actor, "expenses-revenue", "register", { reason: plan.reason });
  const registration = plan.semantics.steps[0].expenseDocument;
  expenseDocument = await tx.expenseRevenueDocument.create({ data: { ...registration, sourceDate: new Date(`${registration.sourceDate}T00:00:00Z`), createdById: actor.id, createdByName: actor.name } });
 }
 for (const step of plan.semantics.steps) {
  await tx.$queryRaw`SELECT set_config('alnawaa.automatic_step',${step.key},true)`;
  if (step.module === "payroll") {
   await executePayroll(tx, plan, step, actor, roles); continue;
  }
  const adapters = {
   "cash-bank": { write: writeCashBank, model: tx.cashMovement, key: "movement" },
   sales: { write: require("./sales-accounting-write").writeSalesAccounting, model: tx.salesAccountingWorkflow, key: "workflow" },
   purchases: { write: require("./purchase-accounting-write").writePurchaseAccounting, model: tx.purchaseAccountingWorkflow, key: "workflow" },
   receivables: { write: require("./receivables-write").writeReceivable, model: tx.receivableWorkflow, key: "workflow" },
   payables: { write: require("./payables-write").writePayable, model: tx.payableWorkflow, key: "workflow" },
   "fixed-assets": { write: require("./fixed-assets-write").writeFixedAssets, model: tx.fixedAssetWorkflow, key: "workflow" },
   "expenses-revenue": { write: require("./expenses-revenue-write").writeExpensesRevenue, model: tx.expenseRevenueWorkflow, key: "workflow" },
   "tax-currencies": { write: require("./tax-currencies-write").writeTaxCurrencies, model: tx.taxCurrencyWorkflow, key: "workflow" },
   inventory: { write: require("./inventory-accounting-write").writeInventoryAccounting, model: tx.inventoryAccountingWorkflow, key: "workflow" },
  };
  const adapter = adapters[step.module]; if (!adapter) throw fail("Unsupported reviewed automatic adapter", 409);
  if (plan.originalPlanId) {
   let original = await adapter.model.findUnique({ where: { id: step.existingWorkflowId } });
   const input = ["cash-bank", "receivables", "payables"].includes(step.module) ? { postingDate: step.input.postingDate, reason: plan.reason } : { expectedRevision: original.revision, [step.module === "sales" || step.module === "purchases" ? "recognitionDate" : "postingDate"]: step.input.postingDate, reason: plan.reason };
   await adapter.write(transactionScope(tx), "reverse", input, actor, undefined, step.reverseTarget);
   for (const role of step.roles) {
    const j = role.originalJournalId ? await tx.journalEntry.findUnique({ where: { originalJournalId: role.originalJournalId } }) : null;
    await insertRole(tx, plan, step, role, step.existingWorkflowId, j?.id ?? null); roles.push({ role: role.key, workflowId: step.existingWorkflowId, journalEntryId: j?.id ?? null });
   }
   continue;
  }
  let row = step.existingWorkflowId ? await adapter.model.findUnique({ where: { id: step.existingWorkflowId } }) : (await adapter.write(transactionScope(tx), "create", step.expenseDocument ? { ...step.input, documentId: expenseDocument.id } : step.input, actor, undefined, undefined, step.kind)).body[adapter.key];
  await tx.$queryRaw`SELECT auto_approve_child(${plan.id},${step.key},${step.workflowType},${row.id})::text`;
  row = await adapter.model.findUnique({ where: { id: row.id } });
  row = (await adapter.write(transactionScope(tx), "post", { expectedRevision: row.revision }, actor, undefined, row.id)).body[adapter.key];
  if (returnIntent && step.key === "stock-return" && step.module === "inventory") await postAutomaticReturnAttribution(tx, plan, row, returnIntent);
  for (const role of step.roles) {
  const journalEntryId = role.journalField === "postedDocumentId"
   ? (await (step.module === "receivables" ? tx.receivableDocument : tx.payableDocument).findUnique({ where: { id: row.postedDocumentId } })).journalEntryId
   : row[role.journalField ?? "journalEntryId"];
  await insertRole(tx, plan, step, role, row.id, journalEntryId ?? null);
  roles.push({ role: role.key, workflowId: row.id, journalEntryId });
  }
 }
 return roles;
}
async function executePayroll(tx, plan, step, actor, roles) {
 const { createJournalDraftInTransaction, postJournalInTransaction, reverseJournalInTransaction } = require("./journal-entries");
 const { enforceAccountingPermission } = require("./accounting-controls");
 let row, journal;
 if (plan.originalPlanId) {
  row = await tx.automaticPayrollPosting.findUnique({ where: { id: step.existingWorkflowId } });
  await enforceAccountingPermission(tx, actor, "payroll", "reverse", { reason: plan.reason }, undefined, row.id);
  const original = await tx.journalEntry.findUnique({ where: { id: row.journalEntryId }, include: { lines: { orderBy: { lineNumber: "asc" } }, reversal: true } });
  journal = await reverseJournalInTransaction(tx, original, actor, step.input.postingDate, plan.reason);
 } else {
  await enforceAccountingPermission(tx, actor, "payroll", "post", { reason: plan.reason });
  const operation = await tx.automaticOperation.findUnique({ where: { id: plan.operationId } });
  const fact = await tx.automaticSourceFact.findUnique({ where: { id: plan.factId } });
  const snapshot = { sourceFactId: plan.factId, planFingerprint: plan.fingerprint, policyId: plan.policyId, humanApproverId: plan.approvedById };
  const draft = await createJournalDraftInTransaction(tx, { postingDate: step.input.postingDate, description: `Approved salary accrual ${operation.sourceId}`, source: { type: "payroll-recognition", id: operation.sourceId, snapshot: { ...snapshot, source: fact.snapshot } }, lines: step.roles[0].lines }, actor);
  journal = await postJournalInTransaction(tx, draft, actor);
  row = await tx.automaticPayrollPosting.create({ data: { id: "payroll-" + require("node:crypto").randomUUID(), planId: plan.id, ...step.expected, postingDate: new Date(`${step.input.postingDate}T00:00:00Z`), journalEntryId: journal.id, snapshot, actorId: actor.id, actorName: actor.name } });
 }
 for (const role of step.roles) { await insertRole(tx, plan, step, role, row.id, journal.id); roles.push({ role: role.key, workflowId: row.id, journalEntryId: journal.id }); }
}
async function insertRole(tx, plan, step, role, workflowId, journalEntryId) {
 await tx.$executeRaw`INSERT INTO "AutomaticPostingRole"(id,"planId",role,module,"workflowType","workflowId","journalEntryId","semanticHash","references") SELECT ${"role-" + require("node:crypto").randomUUID()},${plan.id},${role.key},${step.module},${step.workflowType},${workflowId},${journalEntryId},encode(sha256(convert_to(${JSON.stringify(role)}::jsonb::text,'UTF8')),'hex'),'{}'::jsonb`;
}
module.exports = { executeAutomaticPlan, transactionScope };
