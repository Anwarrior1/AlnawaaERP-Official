const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { cloneJson, normalizeDatabase, countJsonRecords } = require("./json-normalize");
const { loadDatabaseFromPostgres } = require("./postgres-store");
const { preparePostgresHistoricalImport } = require("./historical-import");
const { isPlainObject } = require("./security");

const DATA_ARRAY_KEYS = [
  "suppliers",
  "customers",
  "medicalReps",
  "partners",
  "partnerProductLinks",
  "medicines",
  "purchases",
  "sales",
  "customerPayments",
  "deliveryReceipts",
  "supplierPayments",
  "expenseCategories",
  "vendors",
  "expenses",
  "salaryPayments",
  "withdrawals",
  "bankAccounts",
  "accountTransactions",
  "internalTransfers",
  "users",
  "auditLogs",
  "financialVoids",
];

const CONTENT_KEYS = [
  "settings",
  "modules",
  "featureVisibility",
  ...DATA_ARRAY_KEYS,
];

/** @param {import("@prisma/client").PrismaClient} prisma */
async function validatePostgresAgainstJson(prisma, jsonPath = path.join(process.cwd(), "data", "database.json")) {
  const text = fs.readFileSync(jsonPath, "utf8");
  return validatePostgresSnapshot(prisma, preparePostgresHistoricalImport(JSON.parse(text)).snapshot, sha256(text));
}

// Project only the expected import. Readback stays strict, including the retained
// detail envelope and opaque ledger source/sourceId strings.
/** @param {unknown} source */
function projectHistoricalAuditUsers(source) {
  const db = cloneJson(source);
  const userIds = new Set((db.users || []).map((/** @type {{id: unknown}} */ user) => user.id));
  for (const log of db.auditLogs || []) {
    if (!log.userId || userIds.has(log.userId)) continue;
    log.detail = JSON.stringify({
      marker: "alnawaa.initial-json-import.audit-user.v1",
      originalUserId: log.userId,
      originalUserName: log.userName,
      originalDetail: log.detail === undefined ? "" : log.detail,
    }, null, 2);
    log.userId = "";
  }
  return db;
}

/** @param {unknown} source */
function initialImportMetadata(source) {
  const db = cloneJson(source);
  return {
    marker: "alnawaa.initial-json-import.unmapped.v1",
    fields: (db.bankAccounts || []).flatMap((/** @type {Record<string, unknown>} */ account, /** @type {number} */ index) =>
      Object.hasOwn(account, "updatedAt")
        ? [{ path: `bankAccounts[${index}].updatedAt`, id: account.id, value: account.updatedAt }] : []),
  };
}

/** @param {import("@prisma/client").Prisma.TransactionClient} prisma @param {unknown} source @param {string} [sourceSha] */
async function validatePostgresSnapshot(prisma, source, sourceSha) {
  const db = normalizeDatabase(projectHistoricalAuditUsers(source));
  const metadata = initialImportMetadata(source);
  const metadataMismatches = [];
  if (sourceSha || metadata.fields.length) {
    const batch = sourceSha ? await prisma.importBatch.findUnique({ where: { sha256: sourceSha } }) : null;
    if (!batch || canonicalJson(batch.rawJson) !== canonicalJson(metadata)) {
      metadataMismatches.push({ key: "importBatch.rawJson" });
    }
  }
  // Only this explicit unsupported field is represented in ImportBatch instead.
  // Never project readback: unexpected operational values still fail content checks.
  for (const account of db.bankAccounts) delete account.updatedAt;
  const expected = expectedCounts(db);
  const actual = await postgresCounts(prisma);
  const mismatches = compareCounts(expected, actual);
  const postgresDb = await loadDatabaseFromPostgres(prisma);
  const contentMismatches = compareDatabaseContent(db, postgresDb);
  const aggregateMismatches = compareFinancialAggregates(db, postgresDb);
  const referenceErrors = [...validateReferences(db), ...validateReferences(postgresDb)];
  const duplicateIds = findDuplicateTopLevelIds(db);
  const usersMissingCredentials = db.users
    .filter((/** @type {unknown} */ user) => isPlainObject(user) && (!user.salt || !user.passwordHash))
    .map((/** @type {Record<string, unknown>} */ user) => ({ id: user.id, email: user.email, role: user.role, status: user.status }));

  return {
    ok: metadataMismatches.length === 0
      && mismatches.length === 0
      && contentMismatches.length === 0
      && aggregateMismatches.length === 0
      && referenceErrors.length === 0
      && duplicateIds.length === 0,
    metadataMismatches,
    expected,
    actual,
    mismatches,
    contentMismatches,
    aggregateMismatches,
    referenceErrors,
    duplicateIds,
    usersMissingCredentials,
  };
}

// Count parity cannot prove a migration is correct: a payment amount, account
// movement, or source ID can be changed without changing any row count. This
// comparison uses deterministic per-record value hashes keyed by record ID,
// along with canonical object hashes for settings/maps and primitive lists.
function compareDatabaseContent(expectedSource, actualSource) {
  const expected = comparableDatabase(expectedSource);
  const actual = comparableDatabase(actualSource);
  const mismatches = [];
  for (const key of CONTENT_KEYS) {
    const expectedFingerprint = collectionFingerprint(expected[key]);
    const actualFingerprint = collectionFingerprint(actual[key]);
    if (expectedFingerprint.digest !== actualFingerprint.digest) {
      mismatches.push({
        key,
        expectedDigest: expectedFingerprint.digest,
        actualDigest: actualFingerprint.digest,
        expectedIds: expectedFingerprint.ids,
        actualIds: actualFingerprint.ids,
      });
    }
  }
  return mismatches;
}

function comparableDatabase(source) {
  const db = normalizeDatabase(cloneJson(source));
  // This revision advances as part of a successful PostgreSQL write and is not
  // imported business content. Every other settings value is compared.
  delete db.settings.storageRevision;
  return db;
}

function collectionFingerprint(value) {
  if (!Array.isArray(value)) return { digest: sha256(canonicalJson(value || {})), ids: [] };
  const rows = value.map((item, index) => ({
    id: item && typeof item === "object" && item.id ? String(item.id) : `@${index}:${canonicalJson(item)}`,
    digest: sha256(canonicalJson(item)),
  })).sort((left, right) => left.id.localeCompare(right.id) || left.digest.localeCompare(right.digest));
  return {
    digest: sha256(canonicalJson(rows)),
    ids: rows.map((row) => row.id),
  };
}

function compareFinancialAggregates(expectedSource, actualSource) {
  const expected = financialAggregates(comparableDatabase(expectedSource));
  const actual = financialAggregates(comparableDatabase(actualSource));
  return Object.keys(expected)
    .filter((key) => expected[key] !== actual[key])
    .map((key) => ({ key, expected: expected[key], actual: actual[key] }));
}

function financialAggregates(db) {
  const sum = (rows, key) => roundFinancial(rows.reduce((total, row) => total + Number(row?.[key] || 0), 0));
  const customerDebt = roundFinancial(db.sales.reduce((total, sale) => total + Number(sale.remainingBalance || 0), 0));
  const supplierBalance = roundFinancial(db.purchases.reduce((total, purchase) => total + Number(purchase.remainingBalance || 0), 0));
  const accountMovementNet = roundFinancial(db.accountTransactions.reduce((total, movement) => total + Number(movement.amount || 0), 0));
  const stockUnits = db.medicines.reduce((total, medicine) => total + Number(medicine.stock || 0), 0);
  return {
    salesTotal: sum(db.sales, "total"),
    purchaseTotal: sum(db.purchases, "total"),
    customerPaymentsTotal: sum(db.customerPayments, "amount"),
    supplierPaymentsTotal: sum(db.supplierPayments, "amount"),
    expensesTotal: sum(db.expenses, "amount"),
    salariesTotal: sum(db.salaryPayments, "netPaidAmount"),
    customerDebtTotal: customerDebt,
    supplierBalanceTotal: supplierBalance,
    accountBalanceTotal: sum(db.bankAccounts, "currentBalance"),
    accountDepositsTotal: sum(db.bankAccounts, "totalDeposits"),
    accountWithdrawalsTotal: sum(db.bankAccounts, "totalWithdrawals"),
    accountMovementNet,
    inventoryUnits: stockUnits,
    voidRecordDigest: collectionFingerprint(db.financialVoids).digest,
  };
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function roundFinancial(value) {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

async function validateJsonSnapshots(prisma, dataDir = path.join(process.cwd(), "data")) {
  const jsonFiles = fs.readdirSync(dataDir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => path.join(dataDir, file));
  const snapshots = await prisma.jsonBackupSnapshot.findMany();
  const byPath = new Map(snapshots.map((snapshot) => [snapshot.sourcePath, snapshot]));
  const results = [];

  for (const filePath of jsonFiles) {
    const relativePath = path.relative(process.cwd(), filePath);
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const expected = countJsonRecords(raw);
    const snapshot = byPath.get(relativePath);
    if (!snapshot) {
      results.push({ sourcePath: relativePath, ok: false, error: "Missing JsonBackupSnapshot row" });
      continue;
    }
    const mismatches = compareCounts(expected, snapshot.recordCounts || {});
    results.push({ sourcePath: relativePath, ok: mismatches.length === 0, mismatches });
  }

  return {
    ok: results.every((item) => item.ok) && snapshots.length >= jsonFiles.length,
    expectedSnapshotCount: jsonFiles.length,
    actualSnapshotCount: snapshots.length,
    results,
  };
}

function expectedCounts(db) {
  const counts = countJsonRecords(db);
  return {
    companySettings: 1,
    numberSequences: 6,
    moduleSettings: counts.moduleSettings,
    hiddenFeatures: counts.hiddenFeatures,
    expenseCategories: counts.expenseCategories,
    vendors: counts.vendors,
    users: counts.users,
    suppliers: counts.suppliers,
    customers: counts.customers,
    medicalReps: counts.medicalReps,
    partners: counts.partners,
    partnerProductLinks: counts.partnerProductLinks,
    bankAccounts: counts.bankAccounts,
    medicines: counts.medicines,
    purchases: counts.purchases,
    sales: counts.sales,
    saleItems: counts.saleItems + counts.saleBonusItems,
    accountTransactions: counts.accountTransactions,
    customerPayments: counts.customerPayments,
    supplierPayments: counts.supplierPayments,
    deliveryReceipts: counts.deliveryReceipts,
    deliveryReceiptItems: counts.deliveryReceiptItems + counts.deliveryReceiptBonusItems,
    expenses: counts.expenses,
    salaryPayments: counts.salaryPayments,
    withdrawals: counts.withdrawals,
    internalTransfers: counts.internalTransfers,
    auditLogs: counts.auditLogs,
    financialVoids: counts.financialVoids,
  };
}

async function postgresCounts(prisma) {
  const [
    companySettings,
    numberSequences,
    moduleSettings,
    hiddenFeatures,
    expenseCategories,
    vendors,
    users,
    suppliers,
    customers,
    medicalReps,
    partners,
    partnerProductLinks,
    bankAccounts,
    medicines,
    purchases,
    sales,
    saleItems,
    accountTransactions,
    customerPayments,
    supplierPayments,
    deliveryReceipts,
    deliveryReceiptItems,
    expenses,
    salaryPayments,
    withdrawals,
    internalTransfers,
    auditLogs,
    financialVoids,
  ] = await Promise.all([
    prisma.companySettings.count(),
    prisma.numberSequence.count(),
    prisma.moduleSetting.count(),
    prisma.hiddenFeature.count(),
    prisma.expenseCategory.count(),
    prisma.vendor.count(),
    prisma.user.count(),
    prisma.supplier.count(),
    prisma.customer.count(),
    prisma.medicalRep.count(),
    prisma.partner.count(),
    prisma.partnerProductLink.count(),
    prisma.bankAccount.count(),
    prisma.medicine.count(),
    prisma.purchase.count(),
    prisma.sale.count(),
    prisma.saleItem.count(),
    prisma.accountTransaction.count(),
    prisma.customerPayment.count(),
    prisma.supplierPayment.count(),
    prisma.deliveryReceipt.count(),
    prisma.deliveryReceiptItem.count(),
    prisma.expense.count(),
    prisma.salaryPayment.count(),
    prisma.withdrawal.count(),
    prisma.internalTransfer.count(),
    prisma.auditLog.count(),
    prisma.financialVoid.count(),
  ]);

  return {
    companySettings,
    numberSequences,
    moduleSettings,
    hiddenFeatures,
    expenseCategories,
    vendors,
    users,
    suppliers,
    customers,
    medicalReps,
    partners,
    partnerProductLinks,
    bankAccounts,
    medicines,
    purchases,
    sales,
    saleItems,
    accountTransactions,
    customerPayments,
    supplierPayments,
    deliveryReceipts,
    deliveryReceiptItems,
    expenses,
    salaryPayments,
    withdrawals,
    internalTransfers,
    auditLogs,
    financialVoids,
  };
}

function compareCounts(expected, actual) {
  return Object.keys(expected)
    .filter((key) => Number(expected[key] || 0) !== Number(actual[key] || 0))
    .map((key) => ({ key, expected: Number(expected[key] || 0), actual: Number(actual[key] || 0) }));
}

function validateReferences(db) {
  const errors = [];
  const has = (key, id) => !id || (db[key] || []).some((item) => item.id === id);
  const assertRef = (label, ownerId, targetKey, targetId) => {
    if (!has(targetKey, targetId)) errors.push({ label, ownerId, targetKey, targetId });
  };
  const assertRequiredRef = (label, ownerId, targetKey, targetId) => {
    if (!targetId || !has(targetKey, targetId)) errors.push({ label, ownerId, targetKey, targetId });
  };

  for (const medicine of db.medicines) assertRef("medicine.supplierId", medicine.id, "suppliers", medicine.supplierId);
  for (const customer of db.customers) assertRef("customer.medicalRepId", customer.id, "medicalReps", customer.medicalRepId);
  for (const link of db.partnerProductLinks) {
    assertRequiredRef("partnerProductLink.partnerId", link.id, "partners", link.partnerId);
    assertRequiredRef("partnerProductLink.medicineId", link.id, "medicines", link.medicineId);
  }
  for (const purchase of db.purchases) {
    assertRef("purchase.supplierId", purchase.id, "suppliers", purchase.supplierId);
    assertRef("purchase.medicineId", purchase.id, "medicines", purchase.medicineId);
    assertRef("purchase.createdBy", purchase.id, "users", purchase.createdBy);
  }
  for (const sale of db.sales) {
    assertRef("sale.customerId", sale.id, "customers", sale.customerId);
    assertRef("sale.createdBy", sale.id, "users", sale.createdBy);
    for (const item of [...(sale.items || []), ...(sale.bonusItems || [])]) {
      assertRef("sale.item.medicineId", sale.id, "medicines", item.medicineId);
    }
  }
  for (const payment of db.customerPayments) {
    assertRef("customerPayment.saleId", payment.id, "sales", payment.saleId);
    assertRef("customerPayment.customerId", payment.id, "customers", payment.customerId);
    assertRef("customerPayment.bankAccountId", payment.id, "bankAccounts", payment.bankAccountId);
    assertRef("customerPayment.accountTransactionId", payment.id, "accountTransactions", payment.accountTransactionId);
  }
  for (const receipt of db.deliveryReceipts) {
    assertRef("deliveryReceipt.saleId", receipt.id, "sales", receipt.saleId);
    assertRef("deliveryReceipt.customerId", receipt.id, "customers", receipt.customerId);
  }
  for (const payment of db.supplierPayments) {
    assertRef("supplierPayment.purchaseId", payment.id, "purchases", payment.purchaseId);
    assertRef("supplierPayment.supplierId", payment.id, "suppliers", payment.supplierId);
    assertRef("supplierPayment.bankAccountId", payment.id, "bankAccounts", payment.bankAccountId);
    assertRef("supplierPayment.accountTransactionId", payment.id, "accountTransactions", payment.accountTransactionId);
  }
  for (const expense of db.expenses) {
    assertRef("expense.vendorId", expense.id, "vendors", expense.vendorId);
    assertRef("expense.paidFromAccountId", expense.id, "bankAccounts", expense.paidFromAccountId);
    assertRef("expense.accountTransactionId", expense.id, "accountTransactions", expense.accountTransactionId);
    assertRef("expense.createdBy", expense.id, "users", expense.createdBy);
  }
  for (const salary of db.salaryPayments) {
    assertRef("salary.expenseId", salary.id, "expenses", salary.expenseId);
    assertRef("salary.paidFromAccountId", salary.id, "bankAccounts", salary.paidFromAccountId);
    assertRef("salary.createdBy", salary.id, "users", salary.createdBy);
  }
  for (const withdrawal of db.withdrawals) {
    assertRef("withdrawal.accountId", withdrawal.id, "bankAccounts", withdrawal.accountId);
    assertRef("withdrawal.accountTransactionId", withdrawal.id, "accountTransactions", withdrawal.accountTransactionId);
  }
  for (const transfer of db.internalTransfers) {
    assertRef("transfer.fromAccountId", transfer.id, "bankAccounts", transfer.fromAccountId);
    assertRef("transfer.toAccountId", transfer.id, "bankAccounts", transfer.toAccountId);
    assertRef("transfer.outTransactionId", transfer.id, "accountTransactions", transfer.outTransactionId);
    assertRef("transfer.inTransactionId", transfer.id, "accountTransactions", transfer.inTransactionId);
  }
  for (const transaction of db.accountTransactions) {
    assertRef("accountTransaction.accountId", transaction.id, "bankAccounts", transaction.accountId);
    assertRef("accountTransaction.createdBy", transaction.id, "users", transaction.createdBy);
  }

  return errors;
}

function findDuplicateTopLevelIds(db) {
  const seen = new Map();
  for (const key of DATA_ARRAY_KEYS) {
    for (const item of db[key] || []) {
      if (!item || !item.id) continue;
      if (!seen.has(item.id)) seen.set(item.id, []);
      seen.get(item.id).push(key);
    }
  }
  return [...seen.entries()]
    .filter(([, owners]) => owners.length > 1)
    .map(([id, owners]) => ({ id, owners }));
}

function summarizeValidation(validation) {
  return {
    ok: Boolean(validation?.ok),
    expected: validation?.expected || {},
    actual: validation?.actual || {},
    mismatchCount: validation?.mismatches?.length || 0,
    metadataMismatchCount: validation?.metadataMismatches?.length || 0,
    contentMismatchCount: validation?.contentMismatches?.length || 0,
    aggregateMismatchCount: validation?.aggregateMismatches?.length || 0,
    referenceErrorCount: validation?.referenceErrors?.length || 0,
    duplicateIdCount: validation?.duplicateIds?.length || 0,
    usersMissingCredentialsCount: validation?.usersMissingCredentials?.length || 0,
  };
}

module.exports = {
  validatePostgresAgainstJson,
  validatePostgresSnapshot,
  initialImportMetadata,
  projectHistoricalAuditUsers,
  validateJsonSnapshots,
  expectedCounts,
  postgresCounts,
  compareCounts,
  compareDatabaseContent,
  compareFinancialAggregates,
  financialAggregates,
  validateReferences,
  findDuplicateTopLevelIds,
  summarizeValidation,
};
