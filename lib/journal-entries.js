"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");
const { dateOnly } = require("./accounting-settings");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
function allowed(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported journal field");
}
function text(value, label, max = 2000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw fail(`${label} is required (maximum ${max} characters)`);
  return value.trim();
}
function moneyUnits(value) {
  if (typeof value !== "string" || !/^\d{1,11}(\.\d{1,3})?$/.test(value)) throw fail("Journal amounts must be nonnegative decimal strings with at most three decimal places");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
}
function moneyString(value) {
  const units = moneyUnits(value);
  return `${units / 1000n}.${String(units % 1000n).padStart(3, "0")}`;
}
function normalizeLines(lines) {
  if (!Array.isArray(lines) || lines.length > 500) throw fail("Journal requires an array of at most 500 lines");
  return lines.map((line, index) => {
    allowed(line, ["accountId", "debit", "credit", "narration"]);
    const debit = moneyString(line.debit ?? "0"), credit = moneyString(line.credit ?? "0");
    if (moneyUnits(debit) > 0n && moneyUnits(credit) > 0n) throw fail("A line cannot contain both a debit and a credit");
    if (line.narration !== undefined && (typeof line.narration !== "string" || line.narration.length > 2000)) throw fail("Invalid line narration");
    return { lineNumber: index + 1, accountId: text(line.accountId, "Account ID", 160), debit, credit, narration: line.narration || "" };
  });
}
function validatePostingLines(lines) {
  const normalized = normalizeLines(lines.map(({ accountId, debit, credit, narration }) => ({ accountId, debit, credit, narration })));
  let debit = 0n, credit = 0n;
  for (const line of normalized) {
    const d = moneyUnits(line.debit), c = moneyUnits(line.credit);
    if (d === 0n && c === 0n) throw fail("Posted lines must be non-zero");
    debit += d; credit += c;
  }
  if (normalized.length < 2 || debit === 0n || debit !== credit) throw fail("Journal requires at least two non-zero balanced debit and credit lines");
}
function normalizeDraft(input) {
  allowed(input, ["postingDate", "description", "source", "lines"]);
  let sourceType = null, sourceId = null, sourceSnapshot;
  if (input.source !== undefined && input.source !== null) {
    allowed(input.source, ["type", "id", "snapshot"]);
    sourceType = text(input.source.type, "Source type", 40).toLowerCase();
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(sourceType) || sourceType === "journal-reversal") throw fail("Invalid or reserved source type");
    sourceId = text(input.source.id, "Source ID", 160);
    if (!input.source.snapshot || typeof input.source.snapshot !== "object" || Array.isArray(input.source.snapshot)) throw fail("Source snapshot must be a JSON object");
    let encoded;
    try { encoded = JSON.stringify(input.source.snapshot); } catch { throw fail("Invalid source snapshot"); }
    if (encoded.length > 64000) throw fail("Source snapshot exceeds 64000 characters");
    sourceSnapshot = JSON.parse(encoded);
  }
  return { postingDate: new Date(`${dateOnly(input.postingDate)}T00:00:00Z`), description: text(input.description, "Description"),
    sourceType, sourceId, sourceSnapshot, lines: normalizeLines(input.lines ?? []) };
}
const include = { lines: { orderBy: { lineNumber: "asc" } }, reversal: { select: { id: true, status: true, journalNumber: true } } };
function present(row) {
  return { ...row, ...(row.lines ? { lines: row.lines.map(line => ({ ...line, debit: line.debit.toFixed(3), credit: line.credit.toFixed(3) })) } : {}),
    state: row.reversal?.status === "posted" ? "reversed" : row.status };
}
// Read-side sums are PostgreSQL NUMERIC aggregates, scoped to the displayed
// page. No line loading or Number conversion is needed for list totals.
async function journalReadTotals(tx, ids) {
  if (!ids.length) return new Map();
  const groups = await tx.journalLine.groupBy({ by: ["journalEntryId"], where: { journalEntryId: { in: ids } }, _sum: { debit: true, credit: true } });
  return new Map(groups.map(row => {
    const debit = row._sum.debit?.toFixed(3) || "0.000", credit = row._sum.credit?.toFixed(3) || "0.000";
    return [row.journalEntryId, { debit, credit, balanced: debit === credit }];
  }));
}
async function readJournalEntries(prisma, id, cursor) {
  return prisma.$transaction(async tx => {
    if (!id) {
      const rows = await tx.journalEntry.findMany({ take: 101, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { id: "asc" }, include: { reversal: include.reversal } });
      const page = rows.slice(0, 100), totals = await journalReadTotals(tx, page.map(row => row.id));
      return { journals: page.map(row => ({ ...present(row), totals: totals.get(row.id) || { debit: "0.000", credit: "0.000", balanced: true } })), nextCursor: rows.length > 100 ? rows[99].id : null };
    }
    const row = await tx.journalEntry.findUnique({ where: { id }, include: { ...include, lines: { ...include.lines, include: { account: { select: { id: true, code: true, name: true } } } } } });
    if (!row) throw fail("Journal not found", 404);
    const totals = await journalReadTotals(tx, [id]);
    return { journal: { ...present(row), totals: totals.get(id) || { debit: "0.000", credit: "0.000", balanced: true } }, events: await tx.journalEvent.findMany({ where: { journalEntryId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] }) };
  }, { isolationLevel: "RepeatableRead" });
}
function revision(value) {
  if (!Number.isInteger(value) || value < 1 || value > 2147483647) throw fail("A valid expectedRevision is required");
  return value;
}
async function draft(tx, input, actor, extra = {}) {
  const { lines, sourceSnapshot, ...header } = normalizeDraft(input);
  const row = await tx.journalEntry.create({ data: { ...header, ...(sourceSnapshot !== undefined ? { sourceSnapshot } : {}),
    createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name, ...extra } });
  for (const line of lines) await tx.journalLine.create({ data: { ...line, journalEntryId: row.id, accountSnapshot: {} } });
  return tx.journalEntry.findUnique({ where: { id: row.id }, include });
}
async function post(tx, row, actor) {
  validatePostingLines(row.lines.map(line => ({ ...line, debit: line.debit.toFixed(3), credit: line.credit.toFixed(3) })));
  await tx.$queryRaw`SELECT accounting_post_journal(${row.id}::text, ${row.revision}::integer, ${actor.id}::text, ${actor.name}::text)`;
  return tx.journalEntry.findUnique({ where: { id: row.id }, include });
}
// Transaction-scoped operations shared by approved AR writes. The caller owns
// the transaction and idempotency; all AC-03 validation remains on this path.
async function reverseJournalInTransaction(tx, row, actor, postingDate, reason) {
  if (row.status !== "posted" || row.originalJournalId || row.reversal) throw fail("Only an unreversed posted original can be reversed", 409);
  const reversed = await draft(tx, { postingDate, description: `Reversal of ${row.journalNumber}`,
    lines: row.lines.map(line => ({ accountId: line.accountId, debit: line.credit.toFixed(3), credit: line.debit.toFixed(3), narration: line.narration })) }, actor,
  { originalJournalId: row.id, reversalReason: text(reason, "Reversal reason") });
  return post(tx, reversed, actor);
}
async function writeJournalEntry(prisma, action, input, actor, idempotency, id) {
  if (!actor?.id || !actor?.name) throw fail("Journal author is required");
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, actor, "journals", action, input, idempotency, id);
      let reservation;
      if (idempotency) {
        reservation = await reserveIdempotencyKey(tx, idempotency);
        if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody };
      }
      let row, body, statusCode = 200;
      if (action === "create") {
        row = await draft(tx, input, actor); statusCode = 201;
      } else {
        allowed(input, action === "update" ? ["postingDate", "description", "source", "lines", "expectedRevision"]
          : action === "reverse" ? ["postingDate", "reason", "expectedRevision"] : ["expectedRevision"]);
        revision(input.expectedRevision);
        await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id = ${id} FOR UPDATE`;
        row = await tx.journalEntry.findUnique({ where: { id }, include });
        if (!row) throw fail("Journal not found", 404);
        if (row.revision !== input.expectedRevision) throw fail("Journal changed; reload before continuing", 409);
        if (action === "reverse") {
          row = await reverseJournalInTransaction(tx, row, actor, input.postingDate, input.reason); statusCode = 201;
        } else {
          if (row.status !== "draft" || row.originalJournalId) throw fail("Posted and reversal journals cannot be edited or deleted", 409);
          if (action === "post") row = await post(tx, row, actor);
          else if (action === "update") {
            const { expectedRevision, ...payload } = input;
            const { lines, sourceSnapshot, ...header } = normalizeDraft(payload);
            const { Prisma } = require("@prisma/client");
            await tx.journalEntry.update({ where: { id }, data: { ...header, sourceSnapshot: sourceSnapshot ?? Prisma.DbNull, updatedById: actor.id, updatedByName: actor.name } });
            await tx.journalLine.deleteMany({ where: { journalEntryId: id } });
            for (const line of lines) await tx.journalLine.create({ data: { ...line, journalEntryId: id, accountSnapshot: {} } });
            row = await tx.journalEntry.findUnique({ where: { id }, include });
          } else if (action === "delete") {
            await tx.journalEntry.update({ where: { id }, data: { updatedById: actor.id, updatedByName: actor.name } });
            await tx.journalLine.deleteMany({ where: { journalEntryId: id } });
            await tx.journalEntry.delete({ where: { id } });
            body = { deletedId: id };
          } else throw fail("Unsupported journal operation", 405);
        }
      }
      const result = { statusCode, body: JSON.parse(JSON.stringify(body || { journal: present(row) })) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|constraint/i.test(error.message)) {
      throw fail("Journal conflicts with balancing, period, account, source, revision or immutable-state rules. Reload and verify the request.", 409);
    }
    throw error;
  }
}
module.exports = { moneyUnits, normalizeDraft, validatePostingLines, readJournalEntries, writeJournalEntry, createJournalDraftInTransaction: draft, postJournalInTransaction: post, reverseJournalInTransaction };
