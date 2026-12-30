"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls");

const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");

function invalid(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}
function dateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01"
    || !Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw invalid("Use a valid YYYY-MM-DD date");
  return value;
}
function validateRange(input) {
  const startDate = dateOnly(input.startDate), endDate = dateOnly(input.endDate);
  if (startDate > endDate) throw invalid("Start date must be on or before end date");
  return { startDate: new Date(`${startDate}T00:00:00Z`), endDate: new Date(`${endDate}T00:00:00Z`) };
}
function validateCode(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(value)) throw invalid("Use a unique code of 1–40 letters, digits, underscores or hyphens");
  return value.toUpperCase();
}
function validateSettings(input) {
  dateOnly(input.cutoverDate);
  if (input.baseCurrency !== undefined && input.baseCurrency !== "LYD") throw invalid("Base currency must remain LYD");
  if (input.precision !== undefined && input.precision !== 3) throw invalid("Monetary precision must remain 3");
}
function reason(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2000) throw invalid("A reason of 1–2000 characters is required");
  return value.trim();
}
function allowed(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw invalid("Unsupported accounting settings field");
}
function dbDate(value) { return new Date(`${dateOnly(value)}T00:00:00Z`); }

// Call only within the future posting transaction, keeping locks until commit.
// This guard validates a date; it never creates a financial transaction.
async function assertPostingDate(tx, value) {
  const date = dateOnly(value);
  const rows = await tx.$queryRaw`SELECT accounting_assert_posting_date(${date}::date) AS "periodId"`;
  return rows[0].periodId;
}

async function readAccountingSettings(prisma) {
  return prisma.$transaction(async tx => ({
    settings: await tx.accountingSettings.findUnique({ where: { companyId: "default" } }),
    fiscalYears: await tx.accountingFiscalYear.findMany({ orderBy: { startDate: "asc" } }),
    periods: await tx.accountingPeriod.findMany({ orderBy: { startDate: "asc" } }),
    policyVersions: await tx.accountingPolicyVersion.findMany({ orderBy: { effectiveDate: "asc" } }),
    changes: await tx.accountingSettingsChange.findMany({ orderBy: [{ changedAt: "asc" }, { id: "asc" }] }),
  }), { isolationLevel: "RepeatableRead" });
}

async function writeAccountingSettings(prisma, action, input, actor, idempotency) {
  if (!actor?.id || !actor?.name) throw invalid("Accounting author is required");
  try {
    return await prisma.$transaction(async tx => {
      await enforceAccountingPermission(tx, actor, "settings", action, input, idempotency, undefined);
      let reservation;
      if (idempotency) {
        reservation = await reserveIdempotencyKey(tx, idempotency);
        if (reservation.state === "completed") return { statusCode: reservation.responseCode, body: reservation.responseBody };
      }
      let record;
      if (action === "configure") {
        allowed(input, ["cutoverDate", "baseCurrency", "precision", "effectiveDate", "reason"]);
        validateSettings(input);
        const settings = { cutoverDate: dbDate(input.cutoverDate), updatedById: actor.id, updatedByName: actor.name, changeReason: reason(input.reason) };
        // Initialization requires its first policy in the same transaction.
        const existing = await tx.accountingSettings.findUnique({ where: { companyId: "default" } });
        if (existing) {
          if (input.effectiveDate !== undefined) throw invalid("Create policy changes through policy-versions");
          record = await tx.accountingSettings.update({ where: { companyId: "default" }, data: settings });
        } else {
          if (dateOnly(input.effectiveDate) > input.cutoverDate) throw invalid("Initial policy must be effective by cutover");
          record = await tx.accountingSettings.create({ data: settings });
          await tx.accountingPolicyVersion.create({ data: { effectiveDate: dbDate(input.effectiveDate), authorId: actor.id, authorName: actor.name, reason: settings.changeReason } });
        }
      } else if (action === "fiscal-years") {
        allowed(input, ["code", "startDate", "endDate"]);
        record = await tx.accountingFiscalYear.create({ data: { code: validateCode(input.code), ...validateRange(input), createdById: actor.id } });
      } else if (action === "periods") {
        allowed(input, ["fiscalYearId", "code", "startDate", "endDate"]);
        if (typeof input.fiscalYearId !== "string" || !input.fiscalYearId) throw invalid("Fiscal year is required");
        record = await tx.accountingPeriod.create({ data: { fiscalYearId: input.fiscalYearId, code: validateCode(input.code), ...validateRange(input), createdById: actor.id } });
      } else if (action === "lock") {
        allowed(input, ["id", "reason"]);
        if (typeof input.id !== "string" || !input.id) throw invalid("Period is required");
        const updated = await tx.accountingPeriod.updateMany({ where: { id: input.id, status: "open" }, data: {
          status: "locked", lockedById: actor.id, lockedByName: actor.name, lockedAt: new Date(), lockReason: reason(input.reason),
        } });
        if (updated.count !== 1) throw invalid("Period does not exist or is already locked", 409);
        record = await tx.accountingPeriod.findUnique({ where: { id: input.id } });
      } else if (action === "policy-versions") {
        allowed(input, ["effectiveDate", "reason", "baseCurrency", "precision"]);
        validateSettings({ ...input, cutoverDate: input.effectiveDate });
        record = await tx.accountingPolicyVersion.create({ data: { effectiveDate: dbDate(input.effectiveDate), authorId: actor.id, authorName: actor.name, reason: reason(input.reason) } });
      } else throw invalid("Unknown accounting settings operation", 404);
      const result = { statusCode: 200, body: { record: JSON.parse(JSON.stringify(record)) } };
      if (reservation) await completeIdempotencyKey(tx, reservation.id, result.statusCode, result.body);
      return result;
    }, { isolationLevel: "Serializable" });
  } catch (cause) {
    const error = controlError(cause);
    if (error.statusCode) throw error;
    if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code)
      || /constraint|Accounting|Period|Policy|cutover|currency/i.test(error.message)) {
      throw invalid("Accounting configuration conflicts with existing dates, codes, locks or immutable settings. Reload and verify the request.", 409);
    }
    throw error;
  }
}

module.exports = { dateOnly, validateRange, validateCode, validateSettings, assertPostingDate, readAccountingSettings, writeAccountingSettings };
