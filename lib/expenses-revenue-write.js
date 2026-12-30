"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");
const crypto = require("node:crypto");
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { fields, text, reference, fail } = require("./cash-bank");
const { authorize, canonical } = require("./cash-bank-write");
const { allocationPolicy, positive, expenseRevenueLines } = require("./expenses-revenue");
const { createJournalDraftInTransaction, postJournalInTransaction, reverseJournalInTransaction } = require("./journal-entries");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const iso = d => d.toISOString().slice(0, 10), dbDate = d => new Date(`${dateOnly(d)}T00:00:00Z`);
const journalInclude = { lines: { orderBy: { lineNumber: "asc" } }, reversal: { select: { id: true, postingDate: true, status: true } } };
const workflowInclude = { journalEntry: { include: journalInclude }, reversalJournal: { include: journalInclude } };
const present = row => ({ ...row, state: row.reversalDate ? "reversed" : row.status });
async function plan(tx, id, kind, payload, postingDate) {
  const [row] = await tx.$queryRaw`SELECT er_plan(${id}::text,${kind}::text,${JSON.stringify(payload)}::jsonb,${postingDate}::date) AS plan`;
  expenseRevenueLines(row.plan.components);
  return row.plan;
}
function workflowPayload(input) {
  const keys = ["fund", "settle"].includes(input.kind) ? ["amount", "mappingId", "paymentReference"] : ["allocate", "recognize"].includes(input.kind) ? ["number"] : input.kind === "adopt" ? [] : null;
  if (!keys) throw fail("Invalid expense/revenue workflow kind");
  fields(input, ["documentId", "kind", "reference", "postingDate", ...keys]);
  const result = {};
  for (const key of keys) if (input[key] !== undefined) result[key] = input[key];
  if (result.number !== undefined && (!Number.isInteger(result.number) || result.number < 1 || result.number > 1200)) throw fail("Valid allocation number required");
  if (["fund", "settle"].includes(input.kind)) { result.amount = positive(input.amount); result.mappingId = assertRecordId(input.mappingId, "Cash/bank mapping"); result.paymentReference = reference(input.paymentReference); }
  return result;
}
async function writeExpensesRevenue(prisma, action, input, identity, idempotency, id) {
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, identity, "expenses-revenue", action, input, idempotency, id);
      const actor = await authorize(tx, identity, ["classify", "approve", "void", "reverse"].includes(action));
      let reservation;
      if (idempotency) { reservation = await reserveIdempotencyKey(tx, idempotency); if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody }; }
      await tx.$queryRaw`SELECT er_lock()::text AS boundary`;
      let body, statusCode = 200;
      const editor = { updatedById: actor.id, updatedByName: actor.name };
      if (action === "classify") {
        fields(input, ["code", "name", "kind", "recognitionAccountId", "accruedAccountId", "deferralAccountId", "reason"]);
        if (!["expense", "revenue"].includes(input.kind)) throw fail("Expense or revenue classification required");
        body = { classification: await tx.expenseRevenueClass.create({ data: { code: reference(input.code), name: text(input.name, "Classification name", 200), kind: input.kind, recognitionAccountId: assertRecordId(input.recognitionAccountId), accruedAccountId: assertRecordId(input.accruedAccountId), deferralAccountId: assertRecordId(input.deferralAccountId), reason: text(input.reason, "Mapping reason"), createdById: actor.id, createdByName: actor.name } }) }; statusCode = 201;
      } else if (action === "register") {
        fields(input, ["classificationId", "mode", "evidence", ...(input.mode === "paid-expense" ? ["expenseId"] : ["source", ...(input.mode === "recurring" ? ["periodIds", "periodAmount"] : ["amount", ...(["prepaid", "deferred"].includes(input.mode) ? ["allocations"] : [])])])]);
        const classificationId = assertRecordId(input.classificationId, "Classification id"), evidence = text(input.evidence, "Source and allocation evidence");
        const classification = await tx.expenseRevenueClass.findUnique({ where: { id: classificationId } });
        if (!classification) throw fail("Classification not found", 404);
        // Source ownership is serialized with all AC-12 and reciprocal journal writes.
        await tx.expenseRevenueClass.updateMany({ data: { lockVersion: { increment: 1 } } });
        let policy, source, sourceType, sourceReference, sourceDate, partyReference, description, adoptedJournalId;
        if (input.mode === "paid-expense") {
          const expenseId = assertRecordId(input.expenseId, "Existing expense id");
          const [row] = await tx.$queryRaw`SELECT er_paid_expense(${expenseId}::text) AS source`;
          source = row.source; policy = { amount: source.amount, rows: [] }; sourceType = "expense"; sourceReference = source.reference; sourceDate = source.date; partyReference = source.partyReference; description = source.description; adoptedJournalId = source.journalId;
        } else {
          fields(input.source, ["type", "reference", "date", "partyReference", "description"]);
          sourceType = input.source.type;
          if (sourceType !== `external-${classification.kind}`) throw fail("Use the canonical external source kind; operational, payroll and payments cannot be relabeled");
          sourceReference = reference(input.source.reference); sourceDate = dateOnly(input.source.date); partyReference = text(input.source.partyReference, "Party reference", 200); description = text(input.source.description, "Source description");
          source = { type: sourceType, reference: sourceReference, date: sourceDate, partyReference, description, evidence };
          policy = allocationPolicy(input.mode, input);
        }
        const document = await tx.expenseRevenueDocument.create({ data: { classificationId, mode: input.mode, sourceType, sourceReference, sourceDate: dbDate(sourceDate), partyReference, description, evidence, sourceSnapshot: source, amount: policy.amount, policy, adoptedJournalId, createdById: actor.id, createdByName: actor.name } });
        const schedule = await tx.expenseRevenueSchedule.findMany({ where: { documentId: document.id }, orderBy: { number: "asc" } });
        if (JSON.stringify(schedule.map(r => ({ periodId: r.periodId, amount: r.amount.toFixed(3) }))) !== JSON.stringify(policy.rows)) throw fail("Database allocation policy differs from integer monetary policy", 409);
        body = { document, schedule }; statusCode = 201;
      } else if (action === "create") {
        const documentId = assertRecordId(input.documentId, "Document id"), payload = workflowPayload(input), postingDate = dateOnly(input.postingDate), snapshot = await plan(tx, documentId, input.kind, payload, postingDate);
        body = { workflow: present(await tx.expenseRevenueWorkflow.create({ data: { id: `er-${crypto.randomUUID()}`, documentId, kind: input.kind, reference: reference(input.reference), postingDate: dbDate(postingDate), payload, snapshot, createdById: actor.id, createdByName: actor.name, ...editor }, include: workflowInclude })) }; statusCode = 201;
      } else {
        fields(input, action === "post" ? ["expectedRevision"] : action === "reverse" ? ["expectedRevision", "postingDate", "reason"] : ["expectedRevision", "reason"]);
        assertRecordId(id, "Workflow id");
        if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1 || input.expectedRevision > 2147483647) throw fail("expectedRevision is required");
        await tx.expenseRevenueClass.updateMany({ data: { lockVersion: { increment: 1 } } });
        const target = await tx.expenseRevenueWorkflow.findUnique({ where: { id }, select: { documentId: true } });
        if (!target) throw fail("Expense/revenue workflow not found", 404);
        await tx.expenseRevenueDocument.update({ where: { id: target.documentId }, data: { lockVersion: { increment: 1 } } });
        await tx.$queryRaw`SELECT id FROM "ExpenseRevenueWorkflow" WHERE id=${id} FOR UPDATE`;
        let row = await tx.expenseRevenueWorkflow.findUnique({ where: { id }, include: workflowInclude });
        if (row.revision !== input.expectedRevision) throw fail("Expense/revenue request changed; reload", 409);
        if (action === "approve") {
          if (row.status !== "draft" || row.createdById === actor.id) throw fail("Independent Admin approval required", 409);
          row = await tx.expenseRevenueWorkflow.update({ where: { id }, data: { ...editor, status: "approved", approvedById: actor.id, approvedByName: actor.name, approvalReason: text(input.reason, "Approval reason") }, include: workflowInclude });
        } else if (action === "post") {
          if (row.status !== "approved") throw fail("Only approved expense/revenue workflows can post", 409);
          const computed = await plan(tx, row.documentId, row.kind, row.payload, iso(row.postingDate));
          if (!require("node:util").isDeepStrictEqual(computed, row.snapshot)) throw fail("Expense/revenue source or balance changed; replace draft", 409);
          let journal;
          if (row.kind === "adopt") {
            const document = await tx.expenseRevenueDocument.findUnique({ where: { id: row.documentId } });
            journal = await tx.journalEntry.findUnique({ where: { id: document.adoptedJournalId } });
          } else {
            const [hash] = await tx.$queryRaw`SELECT encode(sha256(convert_to(${JSON.stringify(row.snapshot)}::jsonb::text,'UTF8')),'hex') AS "planHash"`;
            const draft = await createJournalDraftInTransaction(tx, { postingDate: iso(row.postingDate), description: `Expense/revenue ${row.kind}: ${row.reference}`, source: { type: `er-${row.kind}`, id: row.id, snapshot: { workflowId: row.id, documentId: row.documentId, ...hash, approval: { id: row.approvedById, reason: row.approvalReason } } }, lines: expenseRevenueLines(row.snapshot.components) }, actor);
            journal = await postJournalInTransaction(tx, draft, actor);
          }
          row = await tx.expenseRevenueWorkflow.update({ where: { id }, data: { ...editor, status: "posted", journalEntryId: journal.id }, include: workflowInclude });
        } else if (action === "void") {
          if (!["draft", "approved"].includes(row.status)) throw fail("Posted actions require reversal", 409);
          row = await tx.expenseRevenueWorkflow.update({ where: { id }, data: { ...editor, status: "voided", voidReason: text(input.reason, "Void reason") }, include: workflowInclude });
        } else if (action === "reverse") {
          if (row.status !== "posted" || row.reversalDate) throw fail("Only unreversed posted actions may reverse", 409);
          const postingDate = dateOnly(input.postingDate), reason = text(input.reason, "Reversal reason");
          const reversal = row.kind === "adopt" ? null : await reverseJournalInTransaction(tx, row.journalEntry, actor, postingDate, reason);
          row = await tx.expenseRevenueWorkflow.update({ where: { id }, data: { ...editor, reversalDate: dbDate(postingDate), reversalJournalId: reversal?.id, reversalReason: reason, reversedById: actor.id, reversedByName: actor.name }, include: workflowInclude });
        } else throw fail("Unsupported expense/revenue operation", 405);
        body = { workflow: present(row) };
      }
      const result = { statusCode, body: canonical(body) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|constraint/i.test(error.message)) throw fail("Expense/revenue write conflicts with source, allocation, cash, period, approval or immutable history. Reload and retry safely.", 409);
    throw error;
  }
}
module.exports = { writeExpensesRevenue, plan, workflowInclude, present };
