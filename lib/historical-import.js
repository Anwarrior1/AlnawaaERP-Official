"use strict";

const { validateLegacySnapshot } = require("./operational-snapshot");
const { assertPlainObject, assertSafeJson, assertRecordId } = require("./security");
const { moneyNumber } = require("./operational-money");

/** @typedef {import("./backend-contracts").JsonValue} JsonValue */
/** @typedef {Record<string, unknown>} RawRow */
/** @typedef {{type: "sale"|"sale-item"|"customer-payment"|"account-transaction", id: string|null, path: string}} Source */
/** @typedef {"recorded"|"unclassified"|"verified-recorded"|"derived-verified"|"missing"|"invalid"|"unverified-legacy-fallback"} Provenance */
/** @typedef {{kind:"absent"}|{kind:"null"|"empty"|"literal", value: JsonValue}} Original */
/** @typedef {{source: Source, fieldPath: string, inputPath: string, original: Original, status: Provenance, issue?: string, dependency?: string}} Fact */
/** @typedef {{state: "eligible", facts: Fact[], snapshot: RawRow}|{state: "unresolved", facts: Fact[], issues: Fact[], snapshot?: RawRow}} Preflight */

/** @param {unknown} value @returns {RawRow[]} */
function records(value) {
  return Array.isArray(value) ? value.map(row => assertPlainObject(row)) : [];
}

/** @param {unknown} value */
function sourceId(value) {
  if (typeof value !== "string") return null;
  try { return assertRecordId(value); } catch { return null; }
}

/** @param {unknown} value */
function businessDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** @param {unknown} value */
function nonnegativeMoney(value) { return moneyNumber(value) !== null; }

/** @param {unknown} value */
function positiveMoney(value) { return (moneyNumber(value) ?? 0) > 0; }

/** @param {RawRow} row @param {string} key @returns {Original} */
function original(row, key) {
  if (!Object.hasOwn(row, key)) return { kind: "absent" };
  const value = row[key];
  assertSafeJson(value);
  return { kind: value === null ? "null" : value === "" ? "empty" : "literal", value: structuredClone(value) };
}

/**
 * 'persisted' is for inspecting values with no reconstructable input history.
 * Neither input origin admits verified, derived or fallback attestations from the payload.
 * @param {unknown} input
 * @param {"submission"|"persisted"} [origin]
 * @param {boolean} [keepRejectedSnapshot]
 * @returns {Preflight}
 */
function classifyHistoricalImport(input, origin = "submission", keepRejectedSnapshot = false) {
  assertSafeJson(input);
  const source = validateLegacySnapshot(input);
  const prepared = structuredClone(source);
  /** @type {Fact[]} */
  const facts = [];

  /**
   * @param {Source} identity @param {RawRow} row @param {string} field
   * @param {(value: unknown) => boolean} valid @param {string} [key] @param {string} [dependency]
   */
  function fieldFact(identity, row, field, valid, key = field, dependency) {
    const captured = original(row, key);
    const status = captured.kind !== "literal" ? "missing" : !valid(captured.value) ? "invalid"
      : origin === "persisted" ? "unclassified" : "recorded";
    facts.push({ source: identity, fieldPath: field, inputPath: key, original: captured, status,
      ...(status === "missing" || status === "invalid" ? { issue: status === "missing" ? "required-field" : "invalid-value" } : {}),
      ...(dependency ? { dependency } : {}) });
  }

  const sales = records(source.sales);
  const bySale = new Map(sales.map(row => [row.id, row]));
  const customers = new Set(records(source.customers).map(row => row.id));
  const movements = records(source.accountTransactions);
  const byMovement = new Map(movements.map(row => [row.id, row]));
  const depositParents = new Set(movements.filter(row => row.source === "customer_payment").map(row => row.sourceId));
  const preparedSales = records(prepared.sales);

  sales.forEach((sale, index) => {
    /** @type {Source} */
    const identity = { type: "sale", id: sourceId(sale.id), path: `sales[${index}]` };
    fieldFact(identity, sale, "id", value => sourceId(value) !== null);
    fieldFact(identity, sale, "date", businessDate);
    fieldFact(identity, sale, "total", nonnegativeMoney);
    fieldFact(identity, sale, "customerId", value => sourceId(value) !== null && customers.has(value), "customerId", "customers");
    const lines = records(sale.items);
    // A persisted amount-only AR invoice can explicitly have no lines.
    // A flat legacy sale still has line input and must be checked as one.
    const flatKeys = ["medicineId", "productId", "itemId", "quantity", "qty", "units",
      "unitPrice", "price", "sellingPrice", "unitCost", "cost", "lineTotal"];
    const flat = !lines.length && (!Array.isArray(sale.items) || flatKeys.some(key => Object.hasOwn(sale, key)));
    for (const [group, rows] of /** @type {const} */ ([["items", flat ? [sale] : lines], ["bonusItems", records(sale.bonusItems)]])) {
      rows.forEach((line, lineIndex) => {
        const legacy = flat && group === "items";
        const kind = group === "items" ? "normal" : "bonus";
        /** @type {Source} */
        const lineIdentity = { type: "sale-item", id: identity.id && `${identity.id}:${kind}:${lineIndex + 1}`,
          path: legacy ? identity.path : `${identity.path}.${group}[${lineIndex}]` };
        const priceKey = legacy ? firstKey(line, ["unitPrice", "price", "sellingPrice"]) : "unitPrice";
        const costKey = legacy ? firstKey(line, ["unitCost", "cost"]) : "unitCost";
        fieldFact(lineIdentity, line, "unitPrice", kind === "bonus" ? value => moneyNumber(value) === 0 : nonnegativeMoney, priceKey, identity.path);
        fieldFact(lineIdentity, line, "unitCost", nonnegativeMoney, costKey, identity.path);
        fieldFact(lineIdentity, line, "lineTotal", nonnegativeMoney, "lineTotal", identity.path);
        if (legacy) {
          // Give existing normalizers the recorded line, so the flat converter
          // cannot replace its recorded total with a recomputed value.
          const preparedLine = { medicineId: line[firstKey(line, ["medicineId", "productId", "itemId"])],
            name: line.name || line.medicineName || line.productName, sku: line.sku, batch: line.batch,
            productionDate: line.productionDate, expiry: line.expiry,
            quantity: Number(line[firstKey(line, ["quantity", "qty", "units"])]), unitPrice: line[priceKey],
            unitCost: line[costKey], lineTotal: line.lineTotal };
          preparedSales[index].items = [Object.fromEntries(Object.entries(preparedLine).filter(([, value]) => value !== undefined))];
          fieldFact(lineIdentity, line, "medicineId", value => sourceId(value) !== null, firstKey(line, ["medicineId", "productId", "itemId"]), identity.path);
          fieldFact(lineIdentity, line, "quantity", value => Number.isSafeInteger(Number(value)) && Number(value) > 0
            && (typeof value === "string" || typeof value === "number"), firstKey(line, ["quantity", "qty", "units"]), identity.path);
        }
      });
    }
  });

  records(source.customerPayments).forEach((payment, index) => {
    /** @type {Source} */
    const identity = { type: "customer-payment", id: sourceId(payment.id), path: `customerPayments[${index}]` };
    const sale = bySale.get(payment.saleId);
    fieldFact(identity, payment, "id", value => sourceId(value) !== null);
    fieldFact(identity, payment, "date", businessDate);
    fieldFact(identity, payment, "amount", positiveMoney);
    fieldFact(identity, payment, "invoiceTotal", value => nonnegativeMoney(value) && !!sale && moneyNumber(value) === moneyNumber(sale.total), "invoiceTotal", "sales");
    fieldFact(identity, payment, "saleId", value => sourceId(value) !== null && bySale.has(value), "saleId", "sales");
    fieldFact(identity, payment, "customerId", value => sourceId(value) !== null && customers.has(value) && sale?.customerId === value, "customerId", "sales/customer");
    if (payment.accountTransactionId == null && !depositParents.has(payment.id)) return;
    const movement = byMovement.get(payment.accountTransactionId);
    fieldFact(identity, payment, "accountTransactionId", value => sourceId(value) !== null && !!movement && movement.sourceId === payment.id
      && movement.source === "customer_payment" && movement.type === "deposit" && movement.accountId === payment.bankAccountId && movement.reversed !== true,
    "accountTransactionId", "accountTransactions");
    if (!movement) return;
    /** @type {Source} */
    const deposit = { type: "account-transaction", id: sourceId(movement.id), path: "accountTransactions" };
    fieldFact(deposit, movement, "date", value => businessDate(value) && value === payment.date, "date", identity.path);
    fieldFact(deposit, movement, "amount", value => positiveMoney(value) && moneyNumber(value) === moneyNumber(payment.amount), "amount", identity.path);
  });

  const issues = facts.filter(fact => fact.issue);
  return issues.length ? { state: "unresolved", facts, issues, ...(keepRejectedSnapshot ? { snapshot: prepared } : {}) } : { state: "eligible", facts, snapshot: prepared };
}

/** @param {RawRow} row @param {string[]} keys */
function firstKey(row, keys) {
  return keys.find(key => Object.hasOwn(row, key)) ?? keys[0];
}

/** @param {Extract<Preflight, {state:"unresolved"}>} result */
function summarizeHistoricalImport(result) {
  return { issueCount: result.issues.length, issues: result.issues.slice(0, 100).map(({ source, fieldPath, inputPath, original, status, issue, dependency }) =>
    ({ source, fieldPath, inputPath, originalKind: original.kind, status, issue, dependency })) };
}

/** @param {unknown} input */
function prepareHistoricalImport(input) {
  const result = classifyHistoricalImport(input);
  if (result.state === "unresolved") {
    throw Object.assign(new Error("Historical import requires complete invoice and payment evidence"), {
      statusCode: 422, integrity: summarizeHistoricalImport(result),
    });
  }
  return result.snapshot;
}

/** @param {unknown} input */
function preparePostgresHistoricalImport(input) {
  const result = classifyHistoricalImport(input, "submission", true);
  const evidence = result.state === "unresolved" ? result.issues : [];
  if (result.state === "unresolved" && evidence.some(fact =>
    fact.source.type !== "sale-item" || fact.source.id === null || fact.fieldPath !== "unitCost")) {
    throw Object.assign(new Error("Historical import requires complete invoice and payment evidence"), {
      statusCode: 422, integrity: summarizeHistoricalImport(result),
    });
  }
  if (!result.snapshot) throw new Error("Missing prepared historical snapshot");
  return { snapshot: result.snapshot, evidence };
}

module.exports = { classifyHistoricalImport, prepareHistoricalImport, summarizeHistoricalImport, preparePostgresHistoricalImport };
