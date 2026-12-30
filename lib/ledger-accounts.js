"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");
const { accountMutationError } = require("./ledger-account-errors");

const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
const TYPES = ["asset", "liability", "equity", "income", "expense"];
const DEFAULT_ACCOUNTS = TYPES.map((type, index) => Object.freeze({
  code: String((index + 1) * 1000), name: ["Assets", "Liabilities", "Equity", "Income", "Expenses"][index],
  type, parentId: null, active: true, isPosting: false,
}));
Object.freeze(DEFAULT_ACCOUNTS);
const fields = ["code", "name", "type", "parentId", "active", "isPosting"];
function fail(message, statusCode = 400) { return Object.assign(new Error(message), { statusCode }); }
function allowed(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) {
    throw fail("Unsupported ledger account field");
  }
}
function normalizeAccount(input, partial = false) {
  allowed(input, fields);
  const data = {};
  if (!partial || input.code !== undefined) {
    if (typeof input.code !== "string") throw fail("Account code is required");
    data.code = input.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_.-]{0,39}$/.test(data.code)) throw fail("Account code must contain 1–40 letters, digits, dots, hyphens or underscores");
  }
  if (!partial || input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 200 || [...input.name].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) throw fail("Account name must contain 1–200 characters without control characters");
    data.name = input.name.trim();
  }
  if (!partial || input.type !== undefined) {
    if (!TYPES.includes(input.type)) throw fail("Invalid ledger account type");
    data.type = input.type;
  }
  if (input.parentId !== undefined) {
    if (input.parentId !== null && (typeof input.parentId !== "string" || !input.parentId || input.parentId.length > 160)) throw fail("Parent must be an account ID or null");
    data.parentId = input.parentId;
  }
  for (const key of ["active", "isPosting"]) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== "boolean") throw fail(`${key} must be a boolean`);
      data[key] = input[key];
    }
  }
  return data;
}
function requireReason(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2000) throw fail("A reason of 1–2000 characters is required");
  return value.trim();
}
function requireRevision(value) {
  if (!Number.isInteger(value) || value < 1 || value > 2147483647) throw fail("A valid expectedRevision is required");
  return value;
}

// AC-03 must call this with its actual transaction client. No posting is made.
async function assertLedgerPostingAccount(tx, accountId) {
  await tx.$queryRaw`SELECT accounting_assert_ledger_account(${accountId}::text)::text`;
}
// Internal reference reservation only, intentionally without an HTTP endpoint.
// Future journals/mappings must insert it in the same transaction as their source.
async function reserveLedgerAccountReference(tx, input, actor) {
  return tx.ledgerAccountReference.create({ data: {
    accountId: input.accountId, kind: input.kind, sourceType: input.sourceType, sourceId: input.sourceId,
    createdById: actor.id, createdByName: actor.name,
  } });
}
async function readLedgerAccounts(prisma, id) {
  if (!id) return { accounts: await prisma.ledgerAccount.findMany({ orderBy: { code: "asc" } }) };
  return prisma.$transaction(async tx => {
    const account = await tx.ledgerAccount.findUnique({ where: { id }, include: { references: { orderBy: { id: "asc" } } } });
    if (!account) throw fail("Ledger account not found", 404);
    return { account, history: await tx.ledgerAccountHistory.findMany({ where: { accountId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] }) };
  }, { isolationLevel: "RepeatableRead" });
}
async function writeLedgerAccount(prisma, action, input, actor, idempotency, id) {
  if (!actor?.id || !actor?.name) throw fail("Accounting author is required");
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, actor, "accounts", action, input, idempotency, id);
      let reservation;
      if (idempotency) {
        reservation = await reserveIdempotencyKey(tx, idempotency);
        if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody };
      }
      const { expectedRevision, reason, ...accountInput } = input;
      const audit = { updatedById: actor.id, updatedByName: actor.name, changeReason: requireReason(reason) };
      let body, statusCode = 200;
      if (action === "create") {
        allowed(input, [...fields, "reason"]);
        body = { account: await tx.ledgerAccount.create({ data: { ...normalizeAccount(accountInput), ...audit } }) };
        statusCode = 201;
      } else if (action === "update" || action === "delete") {
        allowed(input, action === "update" ? [...fields, "reason", "expectedRevision"] : ["reason", "expectedRevision"]);
        const where = { id, revision: requireRevision(expectedRevision) };
        const existing = await tx.ledgerAccount.findUnique({ where: { id } });
        if (!existing) throw fail("Ledger account not found", 404);
        if (existing.revision !== expectedRevision) throw fail("Ledger account changed; reload before editing", 409);
        if (action === "update") {
          const data = normalizeAccount(accountInput, true);
          if (!Object.keys(data).length) throw fail("At least one account field is required");
          const result = await tx.ledgerAccount.updateMany({ where, data: { ...data, ...audit } });
          if (result.count !== 1) throw fail("Ledger account changed; reload before editing", 409);
          body = { account: await tx.ledgerAccount.findUnique({ where: { id } }) };
        } else {
          await tx.$queryRaw`SELECT set_config('alnawaa.ledger_actor_id', ${actor.id}, true),
            set_config('alnawaa.ledger_actor_name', ${actor.name}, true), set_config('alnawaa.ledger_reason', ${audit.changeReason}, true)`;
          const result = await tx.ledgerAccount.deleteMany({ where });
          if (result.count !== 1) throw fail("Ledger account changed; reload before deleting", 409);
          body = { deletedId: id };
        }
      } else if (action === "seed-defaults") {
        allowed(input, ["reason"]);
        // The same lock used by direct SQL mutations prevents concurrent seeding.
        await tx.$queryRaw`SELECT accounting_lock_chart()::text`;
        if (await tx.ledgerAccount.count()) throw fail("Default roots can only be seeded into an empty chart", 409);
        const accounts = [];
        for (const data of DEFAULT_ACCOUNTS) accounts.push(await tx.ledgerAccount.create({ data: { ...data, ...audit } }));
        body = { accounts };
        statusCode = 201;
      } else throw fail("Unsupported ledger account operation", 405);
      const result = { statusCode, body: JSON.parse(JSON.stringify(body)) };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    throw accountMutationError(controlError(error), action);
  }
}
module.exports = { normalizeAccount, DEFAULT_ACCOUNTS, assertLedgerPostingAccount, reserveLedgerAccountReference, readLedgerAccounts, writeLedgerAccount };
