const { assertPlainObject, isPlainObject, securityError } = require("./security");

/** Collections represented by object rows in both storage engines. */
const OPERATIONAL_COLLECTIONS = /** @type {const} */ ([
  "suppliers", "customers", "medicalReps", "partners", "partnerProductLinks",
  "medicines", "purchases", "sales", "users", "auditLogs", "financialVoids",
  "customerPayments", "deliveryReceipts", "supplierPayments", "vendors", "expenses",
  "salaryPayments", "withdrawals", "bankAccounts", "accountTransactions", "internalTransfers",
]);

/** @typedef {typeof OPERATIONAL_COLLECTIONS[number]} CollectionName */
/** @typedef {Record<string, unknown>} LegacyRow */
/** @typedef {Record<string, unknown> & Partial<Record<CollectionName, LegacyRow[] | null>>} LegacySnapshot */

/**
 * Validate container structure before normalization can replace missing arrays.
 * Missing and null collections retain their historical empty-array meaning.
 * Fields in the rows remain untrusted until their individual normalizer runs.
 * @param {unknown} input
 * @returns {asserts input is LegacySnapshot}
 */
function assertLegacySnapshot(input) {
  const snapshot = assertPlainObject(input, "Database file is invalid");
  for (const key of OPERATIONAL_COLLECTIONS) {
    const rows = snapshot[key];
    if (rows == null) continue;
    if (!Array.isArray(rows) || !rows.every(isPlainObject)) {
      throw securityError(`Invalid operational collection: ${key}`);
    }
    if (key === "sales" || key === "deliveryReceipts" || key === "partners") {
      for (const row of rows) {
        for (const field of key === "partners" ? ["productLinks"] : ["items", "bonusItems"]) {
          const items = row[field];
          if (items != null && (!Array.isArray(items) || !items.every(isPlainObject))) {
            throw securityError(`Invalid operational collection: ${key}.${field}`);
          }
        }
      }
    }
  }
  const categories = snapshot.expenseCategories;
  if (categories != null && (!Array.isArray(categories) || !categories.every(value => typeof value === "string"))) {
    throw securityError("Invalid operational expense categories");
  }
}

/**
 * @param {unknown} input
 * @returns {LegacySnapshot}
 */
function validateLegacySnapshot(input) {
  assertLegacySnapshot(input);
  return input;
}

module.exports = { OPERATIONAL_COLLECTIONS, validateLegacySnapshot };
