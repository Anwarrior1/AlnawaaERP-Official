"use strict";
const { enforceAccountingPermission, requireAccountingPermissions, controlError } = require("./accounting-controls");
const crypto = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { Prisma } = require("@prisma/client");
function canonicalJson(value) {
  return JSON.parse(JSON.stringify(value, function (key, item) { return Prisma.Decimal.isDecimal(this[key]) ? this[key].toFixed(3) : item; }));
}
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { moneyUnits, createJournalDraftInTransaction, postJournalInTransaction, reverseJournalInTransaction } = require("./journal-entries");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { calculatePayables } = require("./payables");
const { loadReferences } = require("./payables-reports");
const { assertLedgerPostingAccount } = require("./ledger-accounts");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const iso = value => value ? value.toISOString().slice(0, 10) : null;
const dbDate = value => new Date(`${dateOnly(value)}T00:00:00Z`);
const positiveKinds = new Set(["invoice", "credit-adjustment"]);
function allowed(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported AP write field");
}
function text(value, label, max = 2000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw fail(`${label} is required (maximum ${max} characters)`);
  return value.trim();
}
function normalizeReference(value) {
  const reference = text(value, "Business reference", 120).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_.:/-]{0,119}$/.test(reference)) throw fail("Invalid business reference");
  return reference;
}
function amount(value) {
  const units = moneyUnits(value);
  if (units <= 0n) throw fail("Amount must be positive");
  return formatUnits(units);
}
function normalizeAllocationPlan(input = [], paymentAmount) {
  if (!Array.isArray(input) || input.length > 100) throw fail("Use at most 100 invoice allocations");
  const seen = new Set(); let total = 0n;
  const plan = input.map(row => {
    allowed(row, ["invoiceId", "amount"]);
    const invoiceId = assertRecordId(row.invoiceId, "AP invoice document id");
    if (seen.has(invoiceId)) throw fail("An invoice can appear only once in an allocation batch");
    seen.add(invoiceId);
    const value = amount(row.amount); total += decimalUnits(value);
    return { invoiceId, amount: value };
  });
  if (total > moneyUnits(paymentAmount)) throw fail("Allocation total exceeds payment amount");
  return plan;
}
async function authorize(tx, actor, action) {
  const user = actor?.id ? await tx.user.findUnique({ where: { id: actor.id } }) : null;
  const adminOnly = ["configure", "approve", "void", "reverse", "adopt"].includes(action);
  if (!user || user.status !== "Active" || !(adminOnly ? (user.role === "Admin" || (action === "reverse" && await require("./accounting-controls").scopedAutomaticReversal(tx, user))) : ["Admin", "Accountant"].includes(user.role))) throw fail("AP operation is not authorized", 403);
  return { id: user.id, name: user.name, role: user.role };
}
async function controlAccount(tx) {
  const control = await tx.payableControl.findUnique({ where: { companyId: "default" } });
  if (!control) throw fail("Configure the AP control account first", 409);
  return control;
}
async function counterAccount(tx, id, kind, control) {
  assertRecordId(id, "Counter account id");
  if (id === control.accountId) throw fail("The counter account must differ from AP control");
  await assertLedgerPostingAccount(tx, id);
  const row = await tx.ledgerAccount.findUnique({ where: { id } });
  if ((kind === "invoice" && row.type !== "expense") || (kind === "payment" && row.type !== "asset") || (kind === "debit-note" && row.type !== "expense")) throw fail("Invalid counter-account classification");
  return row;
}
async function sourceData(tx, kind, input) {
  if (kind === "invoice") {
    const purchase = await tx.purchase.findUnique({ where: { id: assertRecordId(input.purchaseId, "Invoice id") } });
    if (!purchase) throw fail("Invoice not found", 404);
    await tx.$queryRaw`SELECT accounting_ap_assert_purchase_identity(${purchase.id}::text, ${purchase.supplierId}::text, ${purchase.invoiceNumber}::text)::text`;
    return { sourceType: "purchase", sourceId: purchase.id, supplierId: purchase.supplierId, amount: amount(purchase.total.toFixed(3)), dueDate: input.dueDate ? dateOnly(input.dueDate) : null,
      fingerprint: { supplierId: purchase.supplierId, amount: purchase.total.toFixed(3), date: iso(purchase.date), reference: purchase.invoiceNumber } };
  }
  if (kind === "payment" && input.legacyPaymentId) {
    const payment = await tx.supplierPayment.findUnique({ where: { id: assertRecordId(input.legacyPaymentId, "Legacy payment id") } });
    if (!payment) throw fail("Legacy payment not found", 404);
    return { sourceType: "supplier-payment", sourceId: payment.id, supplierId: payment.supplierId, amount: amount(payment.amount.toFixed(3)), dueDate: null,
      fingerprint: { supplierId: payment.supplierId, amount: payment.amount.toFixed(3), date: iso(payment.date), purchaseId: payment.purchaseId, reference: payment.voucherNumber, bankAccountId: payment.bankAccountId } };
  }
  return { sourceType: kind === "payment" ? "ap-payment" : kind === "debit-note" ? "ap-debit-note" : "ap-adjustment", sourceId: normalizeReference(input.reference),
    supplierId: assertRecordId(input.supplierId, "Supplier id"), amount: amount(input.amount), dueDate: kind === "credit-adjustment" && input.dueDate ? dateOnly(input.dueDate) : null, fingerprint: null };
}
async function checkSource(tx, workflow) {
  const fingerprint = workflow.snapshot.operationalFingerprint;
  if (!fingerprint) return;
  const data = await sourceData(tx, workflow.kind, workflow.sourceType === "purchase" ? { purchaseId: workflow.sourceId } : { legacyPaymentId: workflow.sourceId });
  if (!isDeepStrictEqual(data.fingerprint, fingerprint)) throw fail("Operational source changed; void this unposted request and create a reviewed replacement", 409);
}
async function checkPlan(tx, supplierId, postingDate, plan, credit) {
  const data = await loadReferences(tx, postingDate, supplierId);
  const report = calculatePayables({ ...data, asOf: postingDate });
  if (credit) {
    const row = report.payments.find(item => item.id === credit.id);
    if (!row || row.sourceType === "supplier-payment") throw fail("Settlement document is reversed, unavailable or already invoice-bound", 409);
    const total = plan.reduce((sum, item) => sum + decimalUnits(item.amount), 0n);
    if (total > decimalUnits(row.outstanding)) throw fail("Allocation exceeds payment's unallocated amount", 409);
  }
  for (const item of plan) {
    const invoice = report.openItems.find(row => row.id === item.invoiceId);
    if (!invoice || invoice.supplierId !== supplierId) throw fail("Allocation invoice is missing, reversed, future-dated or belongs to another supplier", 409);
    if (decimalUnits(item.amount) > decimalUnits(invoice.outstanding)) throw fail("Allocation exceeds invoice remaining balance", 409);
  }
}
async function allocate(tx, credit, plan, postingDate, reference, reason, actor) {
  if (!plan.length) throw fail("At least one allocation is required");
  await tx.$executeRaw`UPDATE "PayableControl" SET revision=revision+1 WHERE "companyId"='default'`;
  await checkPlan(tx, credit.supplierId, postingDate, plan, credit);
  const total = formatUnits(plan.reduce((sum, item) => sum + decimalUnits(item.amount), 0n));
  const batch = await tx.payableAllocationBatch.create({ data: { reference, paymentId: credit.id, date: dbDate(postingDate), amount: total, allocatedById: actor.id, allocatedByName: actor.name, reason } });
  for (const item of plan) await tx.payableAllocationEvent.create({ data: { batchId: batch.id, paymentId: credit.id, invoiceId: item.invoiceId, date: dbDate(postingDate), amount: item.amount,
    allocatedById: actor.id, allocatedByName: actor.name, reason } });
  return tx.payableAllocationBatch.findUnique({ where: { id: batch.id }, include: { events: true } });
}
const journalInclude = { lines: { orderBy: { lineNumber: "asc" } }, reversal: { select: { id: true, status: true, journalNumber: true } } };
const workflowInclude = { postedDocument: { include: { journalEntry: { include: journalInclude } } } };
function present(row) {
  return { ...row, amount: row.amount.toFixed(3), state: row.postedDocument?.journalEntry.reversal?.status === "posted" ? "reversed" : row.status };
}
async function event(tx, actor, action, document, reason, snapshot, workflowId) {
  return tx.payableWorkflowEvent.create({ data: { workflowId, documentId: document?.id, action, actorId: actor.id, actorName: actor.name, reason, snapshot: JSON.parse(JSON.stringify(snapshot)) } });
}
async function adopt(tx, journal, actor, reason) {
  const source = journal.sourceSnapshot;
  const kind = journal.sourceType === "purchase" ? "invoice" : ["ap-payment", "supplier-payment"].includes(journal.sourceType) ? "payment" : journal.sourceType === "ap-debit-note" ? "debit-note" : journal.sourceType === "ap-adjustment" ? source?.kind : null;
  if (!kind || !source || journal.status !== "posted" || journal.originalJournalId) throw fail("Journal is not an eligible AP original", 409);
  return tx.payableDocument.create({ data: { kind, supplierId: assertRecordId(source.supplierId, "Source supplier id"), supplierName: text(source.supplierName, "Source supplier name"), sourceType: journal.sourceType, sourceId: journal.sourceId,
    journalEntryId: journal.id, date: journal.postingDate, amount: amount(typeof source.amount === "number" ? String(source.amount) : source.amount), approvedById: actor.id, approvedByName: actor.name, approvalReason: reason } });
}
async function writePayable(prisma, action, input, identity, idempotency, id, kind, requiredPermissions = []) {
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, identity, "payables", action, input, idempotency, id);
      await requireAccountingPermissions(tx, identity, requiredPermissions);
      const actor = await authorize(tx, identity, action);
      let reservation;
      if (idempotency) {
        reservation = await reserveIdempotencyKey(tx, idempotency);
        if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody };
      }
      let body, statusCode = 200;
      if (action === "configure") {
        allowed(input, ["accountId", "reason"]); assertRecordId(input.accountId, "AP control account id");
        const reason = text(input.reason, "Configuration reason");
        let row = await tx.payableControl.findUnique({ where: { companyId: "default" } });
        if (row && row.accountId !== input.accountId) throw fail("The configured AP control account is immutable", 409);
        if (!row) row = await tx.payableControl.create({ data: { accountId: input.accountId, configuredById: actor.id, configuredByName: actor.name, reason } });
        body = { control: row };
      } else if (action === "create") {
        const common = ["postingDate", "counterAccountId", "description", "allocations"];
        const sourceKeys = kind === "invoice" ? ["purchaseId", "dueDate"] : kind === "payment" && input.legacyPaymentId ? ["legacyPaymentId"] : ["supplierId", "reference", "amount", ...(kind === "credit-adjustment" ? ["dueDate"] : [])];
        allowed(input, [...common, ...sourceKeys]);
        const control = await controlAccount(tx), data = await sourceData(tx, kind, input), postingDate = dateOnly(input.postingDate);
        const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
        if (!supplier) throw fail("Supplier not found", 404);
        if (data.fingerprint && postingDate < data.fingerprint.date) throw fail("Posting date cannot precede its source document");
        await counterAccount(tx, input.counterAccountId, kind, control);
        const plan = normalizeAllocationPlan(input.allocations, data.amount);
        if (plan.length && (positiveKinds.has(kind) || data.sourceType === "supplier-payment")) throw fail("Liability-increasing documents and legacy invoice-bound payments cannot carry explicit allocation plans");
        await checkPlan(tx, data.supplierId, postingDate, plan);
        const workflowId = `apw-${crypto.randomUUID()}`;
        const snapshot = { supplierId: supplier.id, supplierName: supplier.name, amount: data.amount, dueDate: data.dueDate, kind,
          reference: data.fingerprint?.reference || data.sourceId, operationalFingerprint: data.fingerprint };
        const workflow = await tx.payableWorkflow.create({ data: { id: workflowId, kind, sourceType: data.sourceType, sourceId: data.sourceId, supplierId: supplier.id, supplierName: supplier.name,
          postingDate: dbDate(postingDate), dueDate: data.dueDate ? dbDate(data.dueDate) : null, amount: data.amount, counterAccountId: input.counterAccountId,
          description: text(input.description, "Description"), snapshot, allocations: plan, createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name } });
        body = { workflow: present(workflow) }; statusCode = 201;
      } else if (action === "allocate") {
        allowed(input, ["paymentDocumentId", "reference", "date", "allocations", "reason"]);
        const reference = normalizeReference(input.reference);
        if (reference.startsWith("POST:")) throw fail("POST: allocation references are reserved for approved posting");
        const credit = await tx.payableDocument.findUnique({ where: { id: assertRecordId(input.paymentDocumentId, "Credit document id") } });
        if (!credit) throw fail("Settlement document not found", 404);
        const plan = normalizeAllocationPlan(input.allocations, credit.amount.toFixed(3));
        body = { batch: await allocate(tx, credit, plan, dateOnly(input.date), reference, text(input.reason, "Allocation reason"), actor) }; statusCode = 201;
      } else if (action === "adopt") {
        allowed(input, ["journalId", "reason"]);
        const journal = await tx.journalEntry.findUnique({ where: { id: assertRecordId(input.journalId, "Journal id") } });
        if (!journal) throw fail("Journal not found", 404);
        if (journal.createdById === actor.id) throw fail("An independent Admin must approve a historical journal reference", 409);
        const reason = text(input.reason, "Reference approval reason"), document = await adopt(tx, journal, actor, reason);
        await event(tx, actor, "adopt", document, reason, { journalId: journal.id });
        body = { document }; statusCode = 201;
      } else if (action === "reverse") {
        allowed(input, ["postingDate", "reason"]);
        const document = await tx.payableDocument.findUnique({ where: { id }, include: { journalEntry: { include: journalInclude } } });
        if (!document) throw fail("AP document not found", 404);
        await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${document.journalEntryId} FOR UPDATE`;
        const current = await tx.journalEntry.findUnique({ where: { id: document.journalEntryId }, include: journalInclude });
        const reason = text(input.reason, "Reversal reason");
        const journal = await reverseJournalInTransaction(tx, current, actor, dateOnly(input.postingDate), reason);
        await event(tx, actor, "reverse", document, reason, { reversalJournalId: journal.id });
        body = { documentId: id, reversalJournal: journal }; statusCode = 201;
      } else {
        allowed(input, action === "approve" ? ["expectedRevision", "reason"] : action === "void" ? ["expectedRevision", "reason", "postingDate"] : ["expectedRevision"]);
        if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) throw fail("expectedRevision is required");
        await tx.$queryRaw`SELECT id FROM "PayableWorkflow" WHERE id=${id} FOR UPDATE`;
        let workflow = await tx.payableWorkflow.findUnique({ where: { id }, include: workflowInclude });
        if (!workflow) throw fail("AP workflow not found", 404);
        if (workflow.revision !== input.expectedRevision) throw fail("AP workflow changed; reload", 409);
        const editor = { updatedById: actor.id, updatedByName: actor.name };
        if (action === "approve") {
          if (workflow.status !== "draft" || workflow.createdById === actor.id) throw fail("An independent Admin must approve a draft", 409);
          await checkSource(tx, workflow);
          workflow = await tx.payableWorkflow.update({ where: { id }, data: { ...editor, status: "approved", approvedById: actor.id, approvedByName: actor.name, approvalReason: text(input.reason, "Approval reason") }, include: workflowInclude });
        } else if (action === "post") {
          if (workflow.status !== "approved") throw fail("Only an approved AP request can post", 409);
          await checkSource(tx, workflow);
          const approver = await tx.user.findUnique({ where: { id: workflow.approvedById } });
          if (!approver || approver.role !== "Admin" || approver.status !== "Active") throw fail("An active Admin approval is required", 409);
          const control = await controlAccount(tx);
          await counterAccount(tx, workflow.counterAccountId, workflow.kind, control);
          await checkPlan(tx, workflow.supplierId, iso(workflow.postingDate), workflow.allocations);
          const positive = positiveKinds.has(workflow.kind), value = workflow.amount.toFixed(3);
          const journalDraft = await createJournalDraftInTransaction(tx, { postingDate: iso(workflow.postingDate), description: workflow.description,
            source: { type: workflow.sourceType, id: workflow.sourceId, snapshot: { ...workflow.snapshot, apWorkflowId: workflow.id, counterAccountId: workflow.counterAccountId,
              approval: { id: workflow.approvedById, name: workflow.approvedByName, at: workflow.approvedAt.toISOString(), reason: workflow.approvalReason } } },
            lines: positive ? [{ accountId: workflow.counterAccountId, debit: value }, { accountId: control.accountId, credit: value }]
              : [{ accountId: control.accountId, debit: value }, { accountId: workflow.counterAccountId, credit: value }] }, actor);
          const journal = await postJournalInTransaction(tx, journalDraft, actor);
          const document = await adopt(tx, journal, approver, workflow.approvalReason);
          if (workflow.allocations.length) await allocate(tx, document, workflow.allocations, iso(workflow.postingDate), normalizeReference(`POST:${workflow.id}`), "Approved posting allocations", actor);
          workflow = await tx.payableWorkflow.update({ where: { id }, data: { ...editor, status: "posted", postedDocumentId: document.id }, include: workflowInclude });
        } else if (action === "void") {
          const reason = text(input.reason, "Void reason");
          if (workflow.status === "posted") {
            const document = workflow.postedDocument;
            await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${document.journalEntryId} FOR UPDATE`;
            const current = await tx.journalEntry.findUnique({ where: { id: document.journalEntryId }, include: journalInclude });
            const journal = await reverseJournalInTransaction(tx, current, actor, dateOnly(input.postingDate), reason);
            await event(tx, actor, "reverse", document, reason, { reversalJournalId: journal.id }, workflow.id);
            workflow = await tx.payableWorkflow.findUnique({ where: { id }, include: workflowInclude });
          } else {
            if (!["draft", "approved"].includes(workflow.status)) throw fail("AP request is already voided", 409);
            workflow = await tx.payableWorkflow.update({ where: { id }, data: { ...editor, status: "voided", voidedById: actor.id, voidedByName: actor.name, voidReason: reason }, include: workflowInclude });
          }
        } else throw fail("Unsupported AP write operation", 405);
        body = { workflow: present(workflow) };
      }
      const result = { statusCode, body: canonicalJson(body) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|constraint/i.test(error.message)) throw fail("AP write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.", 409);
    throw error;
  }
}
async function readPayableWorkflows(prisma, id, cursor) {
  if (cursor) assertRecordId(cursor, "AP workflow cursor");
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (id) {
      const workflow = await tx.payableWorkflow.findUnique({ where: { id }, include: workflowInclude });
      if (!workflow) throw fail("AP workflow not found", 404);
      return { workflow: present(workflow), events: await tx.payableWorkflowEvent.findMany({ where: { workflowId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] }) };
    }
    const rows = await tx.payableWorkflow.findMany({ take: 101, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { id: "asc" }, include: workflowInclude });
    return { workflows: rows.slice(0, 100).map(present), nextCursor: rows.length > 100 ? rows[99].id : null };
  }, { isolationLevel: "RepeatableRead" }).then(canonicalJson);
}
module.exports = { normalizeReference, normalizeAllocationPlan, writePayable, readPayableWorkflows, createPayableReferenceInTransaction: adopt, allocatePayableInTransaction: allocate };
