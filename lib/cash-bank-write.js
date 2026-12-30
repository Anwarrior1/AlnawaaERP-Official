"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");
const { Prisma } = require("@prisma/client");
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { fields, text, reference, signedAmount, cashLines, normalizeStatement, fail } = require("./cash-bank");
const { createJournalDraftInTransaction, postJournalInTransaction, reverseJournalInTransaction } = require("./journal-entries");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const { writeReceivable } = require("./receivables-write");
const { writePayable } = require("./payables-write");
const dbDate = value => new Date(`${dateOnly(value)}T00:00:00Z`);
const iso = value => value.toISOString().slice(0, 10);
function canonical(value) {
  return JSON.parse(JSON.stringify(value, function (key, item) { return Prisma.Decimal.isDecimal(this[key]) ? this[key].toFixed(3) : item; }));
}
async function authorize(tx, identity, adminOnly = false) {
  const user = identity?.id ? await tx.user.findUnique({ where: { id: identity.id } }) : null;
  if (!user || user.status !== "Active" || !(user.role === "Admin" || (user.role === "Accountant" && (!adminOnly || await require("./accounting-controls").scopedAutomaticReversal(tx, user))))) throw fail("Cash/bank operation is not authorized", 403);
  return { id: user.id, name: user.name, role: user.role };
}
const journalInclude = { lines: { orderBy: { lineNumber: "asc" } }, reversal: { select: { id: true, status: true, postingDate: true } } };
const movementInclude = { journalEntry: { include: journalInclude }, mapping: true, destinationMapping: true, counterAccount: true };
function present(row) { return { ...row, state: row.journalEntry?.reversal?.status === "posted" ? "reversed" : row.status }; }
async function mapping(tx, id) {
  const row = await tx.cashBankMapping.findUnique({ where: { id: assertRecordId(id, "Cash/bank mapping id") } });
  if (!row) throw fail("Cash/bank mapping not found", 404);
  return row;
}
async function reverse(tx, journalId, input, actor) {
  await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${journalId} FOR UPDATE`;
  const journal = await tx.journalEntry.findUnique({ where: { id: journalId }, include: journalInclude });
  if (!journal || !await tx.cashBankMapping.count({ where: { ledgerAccountId: { in: journal.lines.map(line => line.accountId) } } })) throw fail("Mapped cash/bank journal not found", 404);
  const reason = text(input.reason, "Reversal reason");
  const reversal = await reverseJournalInTransaction(tx, journal, actor, dateOnly(input.postingDate), reason);
  const movement = await tx.cashMovement.findUnique({ where: { journalEntryId: journalId } });
  if (movement) await tx.cashMovementEvent.create({ data: { movementId: movement.id, action: "reverse", actorId: actor.id, actorName: actor.name, reason, snapshot: { reversalJournalId: reversal.id } } });
  return reversal;
}
async function writeCashBank(prisma, action, input, identity, idempotency, id) {
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, identity, "cash-bank", action, input, idempotency, id);
      const actor = await authorize(tx, identity, ["mapping", "approve", "void", "reverse", "complete-reconciliation", "void-reconciliation"].includes(action));
      let reservation;
      if (idempotency) {
        reservation = await reserveIdempotencyKey(tx, idempotency);
        if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody };
      }
      let body, statusCode = 200;
      const editor = { updatedById: actor.id, updatedByName: actor.name };
      if (action === "mapping") {
        fields(input, ["bankAccountId", "ledgerAccountId", "allowNegative", "reason"]);
        if (input.allowNegative !== undefined && typeof input.allowNegative !== "boolean") throw fail("allowNegative must be boolean");
        const bank = await tx.bankAccount.findUnique({ where: { id: assertRecordId(input.bankAccountId, "Operational bank account id") } });
        if (!bank) throw fail("Operational cash/bank account not found", 404);
        body = { mapping: await tx.cashBankMapping.create({ data: { bankAccountId: bank.id, accountName: bank.name, accountType: bank.type, ledgerAccountId: assertRecordId(input.ledgerAccountId, "Cash/bank ledger account id"),
          allowNegative: input.allowNegative ?? false, createdById: actor.id, createdByName: actor.name, reason: text(input.reason, "Mapping and balance-policy reason") } }) }; statusCode = 201;
      } else if (action === "create") {
        const kind = input.kind;
        fields(input, ["kind", "mappingId", "destinationMappingId", "counterAccountId", "postingDate", "description", ...(input.source ? ["source"] : ["reference", "amount"]), ...(kind === "employee-advance" ? ["employeeReference", "employeeName"] : [])]);
        const sourceMapping = await mapping(tx, input.mappingId), destination = input.destinationMappingId ? await mapping(tx, input.destinationMappingId) : null;
        const counter = input.counterAccountId ? await tx.ledgerAccount.findUnique({ where: { id: assertRecordId(input.counterAccountId, "Counter account id") } }) : null;
        let sourceType = `cash-${kind}`, sourceId, amount, operational;
        if (input.source) {
          fields(input.source, ["type", "id"]);
          if (!["expense", "salary-payment", "internal-transfer", "withdrawal"].includes(input.source.type)) throw fail("Unsupported cash source type");
          sourceType = input.source.type; sourceId = assertRecordId(input.source.id, "Source document id");
          const [row] = await tx.$queryRaw`SELECT accounting_cash_source(${sourceType}::text,${sourceId}::text) AS source`;
          if (!row.source) throw fail("Operational cash source not found", 404);
          operational = row.source; amount = operational.amount;
        } else { sourceId = reference(input.reference); amount = input.amount; }
        cashLines(kind, amount, sourceMapping, destination, counter);
        const snapshot = { ...(operational ? { operational } : {}), ...(kind === "employee-advance" ? { employeeReference: text(input.employeeReference, "Employee reference", 160), employeeName: text(input.employeeName, "Employee name", 200) } : {}) };
        body = { movement: present(await tx.cashMovement.create({ data: { kind, mappingId: sourceMapping.id, destinationMappingId: destination?.id, counterAccountId: counter?.id,
          postingDate: dbDate(input.postingDate), amount, description: text(input.description, "Movement description"), sourceType, sourceId, snapshot,
          createdById: actor.id, createdByName: actor.name, ...editor }, include: movementInclude })) }; statusCode = 201;
      } else if (["approve", "post", "void"].includes(action)) {
        fields(input, action === "post" ? ["expectedRevision"] : action === "approve" ? ["expectedRevision", "reason"] : ["expectedRevision", "reason", "postingDate"]);
        if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) throw fail("expectedRevision is required");
        await tx.$queryRaw`SELECT id FROM "CashMovement" WHERE id=${id} FOR UPDATE`;
        let row = await tx.cashMovement.findUnique({ where: { id }, include: movementInclude });
        if (!row) throw fail("Cash movement not found", 404);
        if (row.revision !== input.expectedRevision) throw fail("Cash movement changed; reload", 409);
        if (action === "approve") {
          if (row.status !== "draft" || row.createdById === actor.id) throw fail("An independent Admin must approve the cash draft", 409);
          row = await tx.cashMovement.update({ where: { id }, data: { ...editor, status: "approved", approvedById: actor.id, approvedByName: actor.name, approvalReason: text(input.reason, "Approval reason") }, include: movementInclude });
        } else if (action === "post") {
          if (row.status !== "approved") throw fail("Only approved cash movements can post", 409);
          const journalDraft = await createJournalDraftInTransaction(tx, { postingDate: iso(row.postingDate), description: row.description,
            source: { type: row.sourceType, id: row.sourceId, snapshot: { ...row.snapshot, cashMovementId: row.id, kind: row.kind, amount: row.amount.toFixed(3), mappingId: row.mappingId,
              destinationMappingId: row.destinationMappingId, counterAccountId: row.counterAccountId, approval: { id: row.approvedById, name: row.approvedByName, at: row.approvedAt.toISOString(), reason: row.approvalReason } } },
            lines: cashLines(row.kind, row.amount.toFixed(3), row.mapping, row.destinationMapping, row.counterAccount) }, actor);
          const journal = await postJournalInTransaction(tx, journalDraft, actor);
          row = await tx.cashMovement.update({ where: { id }, data: { ...editor, status: "posted", journalEntryId: journal.id }, include: movementInclude });
        } else if (row.status === "posted") {
          await reverse(tx, row.journalEntryId, input, actor);
          row = await tx.cashMovement.findUnique({ where: { id }, include: movementInclude });
        } else {
          if (!["draft", "approved"].includes(row.status)) throw fail("Cash request is already voided", 409);
          row = await tx.cashMovement.update({ where: { id }, data: { ...editor, status: "voided", voidedById: actor.id, voidedByName: actor.name, voidReason: text(input.reason, "Void reason") }, include: movementInclude });
        }
        body = { movement: present(row) };
      } else if (action === "reverse") {
        fields(input, ["postingDate", "reason"]);
        body = { reversalJournal: await reverse(tx, assertRecordId(id, "Journal id"), input, actor) }; statusCode = 201;
      } else if (action === "create-reconciliation") {
        fields(input, ["mappingId", "code", "statementReference", "startDate", "endDate", "openingBalance", "closingBalance", "lines", "reason"]);
        const lines = normalizeStatement(input.lines, input.startDate, input.endDate);
        const reconciliation = await tx.bankReconciliation.create({ data: { mappingId: assertRecordId(input.mappingId, "Mapping id"), code: reference(input.code), statementReference: text(input.statementReference, "Bank statement reference", 200),
          startDate: dbDate(input.startDate), endDate: dbDate(input.endDate), openingBalance: signedAmount(input.openingBalance), closingBalance: signedAmount(input.closingBalance), statementLineCount: lines.length,
          createdById: actor.id, createdByName: actor.name, ...editor, reason: text(input.reason, "Reconciliation reason") } });
        for (const line of lines) await tx.bankStatementLine.create({ data: { ...line, date: dbDate(line.date), reconciliationId: reconciliation.id } });
        body = { reconciliation: await tx.bankReconciliation.findUnique({ where: { id: reconciliation.id }, include: { lines: { orderBy: { lineNumber: "asc" } } } }) }; statusCode = 201;
      } else if (action === "match") {
        fields(input, ["statementLineId", "journalLineId", "reason"]);
        body = { match: await tx.bankReconciliationMatch.create({ data: { reconciliationId: assertRecordId(id, "Reconciliation id"), statementLineId: assertRecordId(input.statementLineId, "Statement line id"), journalLineId: assertRecordId(input.journalLineId, "Journal line id"),
          matchedById: actor.id, matchedByName: actor.name, reason: text(input.reason, "Match reason") } }) }; statusCode = 201;
      } else if (["complete-reconciliation", "void-reconciliation"].includes(action)) {
        fields(input, action === "complete-reconciliation" ? ["expectedRevision", "reason", "duplicateReviewReason"] : ["expectedRevision", "reason"]);
        if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) throw fail("expectedRevision is required");
        await tx.$queryRaw`SELECT id FROM "BankReconciliation" WHERE id=${id} FOR UPDATE`;
        const current = await tx.bankReconciliation.findUnique({ where: { id } });
        if (!current) throw fail("Bank reconciliation not found", 404);
        if (current.revision !== input.expectedRevision) throw fail("Bank reconciliation changed; reload", 409);
        const complete = action === "complete-reconciliation";
        const data = complete ? { status: "completed", completedById: actor.id, completedByName: actor.name, completionReason: text(input.reason, "Completion reason"), ...(input.duplicateReviewReason !== undefined ? { duplicateReviewReason: text(input.duplicateReviewReason, "Duplicate review reason") } : {}) }
          : { status: "voided", voidedById: actor.id, voidedByName: actor.name, voidReason: text(input.reason, "Reconciliation void reason") };
        body = { reconciliation: await tx.bankReconciliation.update({ where: { id }, data: { ...editor, ...data } }) };
      } else throw fail("Unsupported cash/bank operation", 405);
      const result = { statusCode, body: canonical(body) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|constraint|immutable bank statement|cash\/(?:bank)|cash (?:movement|source|journal)|bank (?:statement|reconciliation)/i.test(error.message)) throw fail("Cash/bank write conflicts with approval, balance, reconciliation, source or immutable-state rules. Reload and retry safely.", 409);
    throw error;
  }
}
// These entry points retain the existing AR/AP workflow and source claim. They
// create no second cash movement, journal, allocation or operational bank event.
async function writeCashSettlement(prisma, side, action, input, identity, idempotency, id, requiredPermissions = []) {
  if (!["customer", "supplier"].includes(side) || !["create", "approve", "post", "void"].includes(action)) throw fail("Unsupported cash settlement");
  const payload = { ...input };
  await prisma.$transaction(async tx => {
    await enforceAccountingPermission(tx, identity, "cash-bank", action, input, idempotency, id);
    await authorize(tx, identity, ["approve", "void"].includes(action));
    if (idempotency) {
      const { userId, method, path, key } = idempotency;
      const prior = await tx.idempotencyKey.findUnique({ where: { userId_method_path_key: { userId, method, path, key } } });
      // The original AR/AP service revalidates the request hash and authority.
      // A completed retry must survive later operational source edits/voids.
      if (prior?.status === "completed") return;
    }
    if (action === "create") {
      const selected = await mapping(tx, input.mappingId);
      if (input.counterAccountId !== undefined) throw fail("Use mappingId for the cash settlement account");
      payload.counterAccountId = selected.ledgerAccountId; delete payload.mappingId;
      if (input.legacyPaymentId) {
        const source = await (side === "customer" ? tx.customerPayment : tx.supplierPayment).findUnique({ where: { id: assertRecordId(input.legacyPaymentId, "Legacy payment id") } });
        if (!source || source.bankAccountId !== selected.bankAccountId) throw fail("Legacy payment must use its mapped operational account", 409);
      }
    } else {
      const row = await (side === "customer" ? tx.receivableWorkflow : tx.payableWorkflow).findUnique({ where: { id: assertRecordId(id, "Settlement workflow id") } });
      if (!row || row.kind !== "payment" || !await tx.cashBankMapping.count({ where: { ledgerAccountId: row.counterAccountId } })) throw fail("Mapped cash settlement workflow not found", 404);
    }
  }, { isolationLevel: "RepeatableRead" });
  return side === "customer" ? writeReceivable(prisma, action, payload, identity, idempotency, id, "payment", [...requiredPermissions, require("./accounting-control-permissions").permissionFor("cash-bank", action)]) : writePayable(prisma, action, payload, identity, idempotency, id, "payment", [...requiredPermissions, require("./accounting-control-permissions").permissionFor("cash-bank", action)]);
}
module.exports = { writeCashBank, writeCashSettlement, authorize, canonical, present, movementInclude };
