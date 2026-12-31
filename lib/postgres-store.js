/** @typedef {import("@prisma/client").PrismaClient} PrismaClient */
/** @typedef {import("@prisma/client").Prisma.TransactionClient} TransactionClient */
/** @typedef {import("./backend-contracts").IdempotentRequest} IdempotentRequest */
/** @typedef {import("./backend-contracts").IdempotencyReservation} IdempotencyReservation */
/** @typedef {import("./backend-contracts").PersistenceOptions} PersistenceOptions */
/** @typedef {import("./backend-contracts").SessionCreation} SessionCreation */
/** @typedef {import("./backend-contracts").SessionChanges} SessionChanges */
/** @typedef {import("./backend-contracts").JsonValue} JsonValue */
const { Prisma } = require("@prisma/client");
const { syncExpenseClassifications } = require("./expense-classification");
const { formatMoney } = require("./operational-money");
const { preparePostgresHistoricalImport } = require("./historical-import");
const { persistSaleAttribution } = require("./sales-analytics-attribution");
const { createHash } = require("node:crypto");
const { accountingRequestContext } = require("./accounting-controls");
const {
  cloneJson,
  normalizeDatabase,
  countJsonRecords,
} = require("./json-normalize");

const { assertPlainObject, isPlainObject } = require("./security");

/** @typedef {Record<string, unknown>} StorageFields */
/** @typedef {StorageFields & {id: string}} StorageRow */

const MIGRATION_READY_KEY = "postgres_import_validated";

/** @param {PrismaClient} prisma */
function createPostgresStore(prisma) {
  return {
    kind: /** @type {const} */ ("postgres"),
    async isReady() {
      const state = await prisma.migrationState.findUnique({ where: { key: MIGRATION_READY_KEY } });
      return Boolean(state?.active);
    },
    async getRevision() {
      const settings = await prisma.companySettings.findUniqueOrThrow({
        where: { id: "default" }, select: { storageRevision: true },
      });
      return settings.storageRevision;
    },
    async loadDatabase() {
      return prisma.$transaction(loadDatabaseFromPostgres, { isolationLevel: "RepeatableRead", timeout: 30_000 });
    },
    /** @param {unknown} nextDb @param {unknown} previousDb @param {PersistenceOptions} [options] */
    async saveDatabase(nextDb, previousDb, options) {
      return persistDatabaseChanges(prisma, nextDb, previousDb, options);
    },
    /** @param {IdempotentRequest & {legacyEmptyBodyHash?: string}} input */
    async findIdempotency({ userId, method, path, key, requestHash, legacyEmptyBodyHash }) {
      const existing = await prisma.idempotencyKey.findUnique({
        where: { userId_method_path_key: { userId, method, path, key } },
      });
      if (!existing) return null;
      // Older parsers hashed an actually empty body as canonical {}. Only a
      // verified zero-byte request may replay that historical identity. New
      // records distinguish it from an explicit JSON object.
      if (existing.requestHash !== requestHash && existing.requestHash !== legacyEmptyBodyHash) {
        throw Object.assign(new Error("This request key cannot be reused for a different operation."), { statusCode: 409 });
      }
      if (existing.status !== "completed") throw idempotencyUncertainError();
      return existing;
    },
    /** @param {IdempotentRequest} input */
    async reserveIdempotency(input) {
      return reserveIdempotencyKey(prisma, input);
    },
    /** @param {string} id @param {number} responseCode @param {JsonValue} [responseBody] */
    async completeIdempotency(id, responseCode, responseBody) {
      return completeIdempotencyKey(prisma, id, responseCode, responseBody);
    },
    /** @param {string} id */
    async releaseIdempotency(id) {
      return releaseIdempotencyKey(prisma, id);
    },
    /** @param {SessionCreation} input */
    async createSession(input) {
      return createPersistentSession(prisma, input);
    },
    /** @param {string} tokenHash */
    async getSession(tokenHash) {
      return prisma.session.findUnique({ where: { tokenHash } });
    },
    /** @param {string} tokenHash */
    async revokeSession(tokenHash) {
      return prisma.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
    },
    /** @param {string} userId */
    async revokeUserSessions(userId) {
      return prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    },
    /** @param {string} tokenHash */
    async revokeAllSessionsExcept(tokenHash) {
      return prisma.session.updateMany({ where: { tokenHash: { not: tokenHash }, revokedAt: null }, data: { revokedAt: new Date() } });
    },
  };
}

/** @param {import("@prisma/client").Prisma.TransactionClient} prisma */
async function loadDatabaseFromPostgres(prisma) {
  const [
    settingsRow,
    sequenceRows,
    moduleRows,
    hiddenFeatureRows,
    categoryRows,
    vendorRows,
    userRows,
    supplierRows,
    customerRows,
    medicalRepRows,
    partnerRows,
    accountRows,
    medicineRows,
    partnerProductLinkRows,
    purchaseRows,
    saleRows,
    saleItemRows,
    transactionRows,
    customerPaymentRows,
    supplierPaymentRows,
    deliveryReceiptRows,
    deliveryReceiptItemRows,
    expenseRows,
    salaryRows,
    withdrawalRows,
    transferRows,
    auditRows,
    financialVoidRows,
    expenseClassificationRows,
    expensePostingRows,
  ] = await Promise.all([
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    prisma.numberSequence.findMany(),
    prisma.moduleSetting.findMany({ orderBy: { key: "asc" } }),
    prisma.hiddenFeature.findMany({ orderBy: [{ role: "asc" }, { featureKey: "asc" }] }),
    prisma.expenseCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.vendor.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.user.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.supplier.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.customer.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.medicalRep.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.partner.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.bankAccount.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.medicine.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.partnerProductLink.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.purchase.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.sale.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.saleItem.findMany({ orderBy: [{ saleId: "asc" }, { kind: "asc" }, { lineNo: "asc" }] }),
    prisma.accountTransaction.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.customerPayment.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.supplierPayment.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.deliveryReceipt.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.deliveryReceiptItem.findMany({ orderBy: [{ deliveryReceiptId: "asc" }, { kind: "asc" }, { lineNo: "asc" }] }),
    prisma.expense.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.salaryPayment.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.withdrawal.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.internalTransfer.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.auditLog.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.financialVoid.findMany({ orderBy: [{ voidedAt: "asc" }, { id: "asc" }] }),
    prisma.$queryRaw`SELECT * FROM "ExpenseClassification"`,
    prisma.$queryRaw`SELECT DISTINCT e.id FROM "Expense" e WHERE
      EXISTS(SELECT 1 FROM "JournalSourceClaim" c WHERE c."sourceType"='expense' AND c."sourceId"=e.id)
      OR EXISTS(SELECT 1 FROM "AutomaticSourceAlias" a WHERE a."sourceType"='expense' AND a."sourceId"=e.id)
      OR EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" d WHERE d."sourceSnapshot"->>'expenseId'=e.id)`,
  ]);

  const expenseClassifications = new Map(expenseClassificationRows.map(c => [c.expenseId,
    { expense_type: c.expense_type, expenseRoute: c.route, expenseClass: c.category, assetRoutingPending: c.route === "ASSET_PENDING" }]));
  const expensePostings = new Set(expensePostingRows.map(row => row.id));
  const sequences = Object.fromEntries(sequenceRows.map((row) => [row.key, row.nextValue]));
  const settings = {
    schemaVersion: settingsRow?.schemaVersion || 9,
    storageRevision: settingsRow?.storageRevision || 1,
    bootstrapAdminConfiguredAt: toIso(settingsRow?.bootstrapAdminConfiguredAt),
    companyName: settingsRow?.companyName || "alnawaa",
    companySubtitle: settingsRow?.companySubtitle || "مجموعة النوى الطبية",
    companyDetails: settingsRow?.companyDetails || "Tripoli - Ben Ashour Street",
    companyPhone: settingsRow?.companyPhone || "+218 091 069 3900",
    companyPhoneAlt: settingsRow?.companyPhoneAlt || "+218 092 069 3900",
    companyEmail: settingsRow?.companyEmail || "INFO@ALNAWAA.COM",
    companyAddress: settingsRow?.companyAddress || "Tripoli - Ben Ashour Street",
    companyAddressArabic: settingsRow?.companyAddressArabic || "طرابلس - شارع بن عاشور",
    currency: settingsRow?.currency || "LYD",
    nextInvoice: sequences.invoice || 1001,
    nextDeliveryReceipt: sequences.deliveryReceipt || 1001,
    nextPaymentReceipt: sequences.paymentReceipt || 1001,
    nextSupplierPayment: sequences.supplierPayment || 1001,
    nextExpense: sequences.expense || 1001,
    nextTransfer: sequences.transfer || 1001,
  };

  const modules = Object.fromEntries(moduleRows.map((row) => [row.key, row.enabled]));
  const featureVisibility = defaultFeatureVisibility();
  for (const row of hiddenFeatureRows) {
    if (!featureVisibility[row.role]) featureVisibility[row.role] = [];
    featureVisibility[row.role].push(row.featureKey);
  }
  featureVisibility.Admin = [];

  const customerPaymentsBySale = groupBy(customerPaymentRows, "saleId");
  const deliveryReceiptsBySale = groupBy(deliveryReceiptRows, "saleId");
  const saleItemsBySale = groupBy(saleItemRows, "saleId");
  const deliveryItemsByReceipt = groupBy(deliveryReceiptItemRows, "deliveryReceiptId");

  const db = {
    settings,
    modules,
    featureVisibility,
    suppliers: supplierRows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      phone: row.phone,
      email: row.email || "",
      address: row.address || "",
      createdAt: toIso(row.createdAt),
    })),
    customers: customerRows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      phone: row.phone,
      email: row.email || "",
      address: row.address || "",
      creditLimit: decimalNumber(row.creditLimit),
      medicalRepId: row.medicalRepId || "",
      createdAt: toIso(row.createdAt),
    })),
    medicalReps: medicalRepRows.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone || "",
      territory: row.territory || "",
      createdAt: toIso(row.createdAt),
    })),
    partners: partnerRows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: toIso(row.createdAt),
    })),
    partnerProductLinks: partnerProductLinkRows.map((row) => ({
      id: row.id,
      partnerId: row.partnerId,
      medicineId: row.medicineId,
      percentage: decimalNumber(row.percentage),
      createdAt: toIso(row.createdAt),
    })),
    vendors: vendorRows.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone || "",
      type: row.type || "",
      notes: row.notes || "",
      active: row.active !== false,
      createdAt: toIso(row.createdAt),
    })),
    medicines: medicineRows.map((row) => ({
      id: row.id,
      name: row.name,
      sku: row.sku,
      category: row.category,
      batch: row.batch,
      productionDate: toDateOnly(row.productionDate),
      supplierId: row.supplierId,
      location: row.location || "",
      stock: row.stock,
      reorderLevel: row.reorderLevel,
      cost: decimalNumber(row.cost),
      price: decimalNumber(row.price),
      expiry: toDateOnly(row.expiry),
      createdAt: toIso(row.createdAt),
    })),
    purchases: purchaseRows.map((row) => ({
      id: row.id,
      invoiceNumber: row.invoiceNumber || "",
      date: toDateOnly(row.date),
      supplierId: row.supplierId,
      medicineId: row.medicineId,
      quantity: row.quantity,
      unitCost: decimalNumber(row.unitCost),
      total: decimalNumber(row.total),
      paidAmount: decimalNumber(row.paidAmount),
      remainingBalance: decimalNumber(row.remainingBalance),
      paymentStatus: fromPaymentStatus(row.paymentStatus),
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
    })),
    sales: saleRows.map((row) => {
      const relatedItems = saleItemsBySale.get(row.id) || [];
      return cleanUndefined({
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        date: toDateOnly(row.date),
        dueDate: toDateOnly(row.dueDate),
        customerId: row.customerId,
        items: relatedItems.filter((item) => item.kind === "NORMAL").map(saleItemToJson),
        bonusItems: relatedItems.filter((item) => item.kind === "BONUS").map(saleItemToJson),
        total: decimalNumber(row.total),
        totalPaid: decimalNumber(row.totalPaid),
        remainingBalance: decimalNumber(row.remainingBalance),
        paymentStatus: fromPaymentStatus(row.paymentStatus),
        paymentMethod: row.paymentMethod || "",
        deliveryStatus: row.deliveryStatus,
        notes: row.notes || "",
        paymentReceiptIds: (customerPaymentsBySale.get(row.id) || []).map((payment) => payment.id),
        deliveryReceiptIds: (deliveryReceiptsBySale.get(row.id) || []).map((receipt) => receipt.id),
        createdBy: row.createdById || "",
        createdAt: toIso(row.createdAt),
        updatedBy: row.updatedById || undefined,
        updatedAt: toIso(row.updatedAt),
      });
    }),
    users: userRows.map((row) => cleanUndefined({
      id: row.id,
      name: row.name,
      role: row.role,
      email: row.email,
      status: row.status,
      salt: row.salt || undefined,
      passwordHash: row.passwordHash || undefined,
      createdAt: toIso(row.createdAt),
    })),
    customerPayments: customerPaymentRows.map((row) => cleanUndefined({
      id: row.id,
      receiptNumber: row.receiptNumber,
      date: toDateOnly(row.date),
      saleId: row.saleId,
      customerId: row.customerId,
      invoiceNumber: row.invoiceNumber,
      invoiceTotal: decimalNumber(row.invoiceTotal),
      amount: decimalNumber(row.amount),
      method: row.method,
      bankAccountId: row.bankAccountId,
      bankAccountName: row.bankAccountName,
      notes: row.notes || "",
      receivedBy: row.receivedBy || "",
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      totalPaidSoFar: decimalNumberOrUndefined(row.totalPaidSoFar),
      remainingBalance: decimalNumberOrUndefined(row.remainingBalance),
      accountTransactionId: row.accountTransactionId || undefined,
    })),
    deliveryReceipts: deliveryReceiptRows.map((row) => {
      const relatedItems = deliveryItemsByReceipt.get(row.id) || [];
      return {
        id: row.id,
        receiptNumber: row.receiptNumber,
        saleId: row.saleId,
        invoiceNumber: row.invoiceNumber,
        date: toDateOnly(row.date),
        customerId: row.customerId,
        customerName: row.customerName,
        customerType: row.customerType || "",
        receiverName: row.receiverName || "",
        receiverPhone: row.receiverPhone || "",
        deliveryPerson: row.deliveryPerson || "",
        notes: row.notes || "",
        total: decimalNumber(row.total),
        items: relatedItems.filter((item) => item.kind === "NORMAL").map(deliveryItemToJson),
        bonusItems: relatedItems.filter((item) => item.kind === "BONUS").map(deliveryItemToJson),
        createdBy: row.createdById || "",
        createdAt: toIso(row.createdAt),
      };
    }),
    supplierPayments: supplierPaymentRows.map((row) => cleanUndefined({
      id: row.id,
      voucherNumber: row.voucherNumber,
      date: toDateOnly(row.date),
      purchaseId: row.purchaseId,
      supplierId: row.supplierId,
      supplierName: row.supplierName,
      amount: decimalNumber(row.amount),
      method: row.method,
      bankAccountId: row.bankAccountId,
      bankAccountName: row.bankAccountName,
      notes: row.notes || "",
      paidBy: row.paidBy || "",
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      accountTransactionId: row.accountTransactionId || undefined,
      totalPaidSoFar: decimalNumberOrUndefined(row.totalPaidSoFar),
      remainingBalance: decimalNumberOrUndefined(row.remainingBalance),
    })),
    expenseCategories: categoryRows.map((row) => row.name),
    expenses: expenseRows.map((row) => cleanUndefined({
      id: row.id,
      expenseNumber: row.expenseNumber,
      accountingLocked: expensePostings.has(row.id) ? true : undefined,
      ...expenseClassifications.get(row.id),
      date: toDateOnly(row.date),
      category: row.categoryName,
      description: row.description || row.categoryName || "Expense",
      vendorId: row.vendorId || "",
      amount: decimalNumber(row.amount),
      method: row.method,
      paidFromAccountId: row.paidFromAccountId,
      paidFromAccountName: row.paidFromAccountName,
      notes: row.notes || "",
      attachmentName: row.attachmentName || "",
      source: row.source,
      createdBy: row.createdById || "",
      createdByName: row.createdByName || "",
      createdAt: toIso(row.createdAt),
      accountTransactionId: row.accountTransactionId || undefined,
    })),
    salaryPayments: salaryRows.map((row) => cleanUndefined({
      id: row.id,
      date: toDateOnly(row.date),
      employeeName: row.employeeName,
      month: row.month,
      baseSalary: decimalNumber(row.baseSalary),
      deductions: decimalNumber(row.deductions),
      bonuses: decimalNumber(row.bonuses),
      advances: decimalNumber(row.advances),
      netPaidAmount: decimalNumber(row.netPaidAmount),
      method: row.method,
      paidFromAccountId: row.paidFromAccountId,
      paidFromAccountName: row.paidFromAccountName,
      notes: row.notes || "",
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      expenseId: row.expenseId || undefined,
    })),
    withdrawals: withdrawalRows.map((row) => cleanUndefined({
      id: row.id,
      date: toDateOnly(row.date),
      type: row.type,
      amount: decimalNumber(row.amount),
      withdrawnBy: row.withdrawnBy,
      accountId: row.accountId,
      accountName: row.accountName,
      reason: row.reason || "",
      notes: row.notes || "",
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      accountTransactionId: row.accountTransactionId || undefined,
    })),
    bankAccounts: accountRows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      openingBalance: decimalNumber(row.openingBalance),
      currentBalance: decimalNumber(row.currentBalance),
      totalDeposits: decimalNumber(row.totalDeposits),
      totalWithdrawals: decimalNumber(row.totalWithdrawals),
      depositAdjustment: decimalNumber(row.depositAdjustment),
      withdrawalAdjustment: decimalNumber(row.withdrawalAdjustment),
      balanceAdjustment: decimalNumber(row.balanceAdjustment),
      active: row.active,
      createdAt: toIso(row.createdAt),
    })),
    accountTransactions: transactionRows.map((row) => cleanUndefined({
      id: row.id,
      accountId: row.accountId,
      accountName: row.accountName,
      date: toDateOnly(row.date),
      type: row.type,
      source: row.source,
      sourceId: row.sourceId,
      description: row.description,
      amount: decimalNumber(row.amount),
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      reversed: row.reversed || undefined,
    })),
    internalTransfers: transferRows.map((row) => cleanUndefined({
      id: row.id,
      transferNumber: row.transferNumber,
      date: toDateOnly(row.date),
      fromAccountId: row.fromAccountId,
      fromAccountName: row.fromAccountName,
      toAccountId: row.toAccountId,
      toAccountName: row.toAccountName,
      amount: decimalNumber(row.amount),
      notes: row.notes || "",
      createdBy: row.createdById || "",
      createdAt: toIso(row.createdAt),
      outTransactionId: row.outTransactionId || undefined,
      inTransactionId: row.inTransactionId || undefined,
    })),
    auditLogs: auditRows.map((row) => ({
      id: row.id,
      at: toIso(row.at),
      userId: row.userId || "",
      userName: row.userName || "",
      action: row.action,
      detail: row.detail || "",
    })),
    financialVoids: financialVoidRows.map((row) => ({
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      documentNumber: row.documentNumber || "",
      reason: row.reason,
      snapshot: row.snapshot,
      voidedById: row.voidedById || "",
      voidedByName: row.voidedByName || "",
      voidedAt: toIso(row.voidedAt),
    })),
  };

  return normalizeDatabase(db);
}

/** @param {unknown} input */
function persistenceSnapshot(input) {
  const normalized = assertPlainObject(normalizeDatabase(cloneJson(input)), "Invalid normalized snapshot");
  return {
    ...normalized,
    settings: assertPlainObject(normalized.settings),
    modules: assertPlainObject(normalized.modules),
    featureVisibility: assertPlainObject(normalized.featureVisibility),
    expenseCategories: storageRows(normalized.expenseCategories).map(value => storageText(value)),
    users: storageRecords(normalized.users),
    suppliers: storageRecords(normalized.suppliers),
    medicalReps: storageRecords(normalized.medicalReps),
    customers: storageRecords(normalized.customers),
    partners: storageRecords(normalized.partners),
    vendors: storageRecords(normalized.vendors),
    bankAccounts: storageRecords(normalized.bankAccounts),
    medicines: storageRecords(normalized.medicines),
    partnerProductLinks: storageRecords(normalized.partnerProductLinks),
    purchases: storageRecords(normalized.purchases),
    sales: storageRecords(normalized.sales),
    accountTransactions: storageRecords(normalized.accountTransactions),
    customerPayments: storageRecords(normalized.customerPayments),
    supplierPayments: storageRecords(normalized.supplierPayments),
    deliveryReceipts: storageRecords(normalized.deliveryReceipts),
    expenses: storageRecords(normalized.expenses),
    salaryPayments: storageRecords(normalized.salaryPayments),
    withdrawals: storageRecords(normalized.withdrawals),
    internalTransfers: storageRecords(normalized.internalTransfers),
    auditLogs: storageRecords(normalized.auditLogs),
    financialVoids: storageRecords(normalized.financialVoids),
  };
}

/** @param {unknown} value @returns {unknown[]} */
function storageRows(value) {
  if (!Array.isArray(value)) throw new TypeError("Invalid normalized collection");
  return value;
}

/** @param {unknown} value @returns {StorageRow[]} */
function storageRecords(value) {
  const rows = storageRows(value);
  if (!rows.every(isStorageRecord)) throw new TypeError("Invalid normalized operational record");
  return rows;
}

/** @param {unknown} value @returns {value is StorageRow} */
function isStorageRecord(value) {
  return isPlainObject(value) && typeof value.id === "string";
}

/** @param {unknown} value */
function storageText(value) {
  if (typeof value !== "string") throw new TypeError("Invalid operational text field");
  return value;
}

/** @param {unknown} value @returns {value is JsonValue} */
function isStorageJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isStorageJson);
  return typeof value === "object" && Object.values(value).every(isStorageJson);
}

/** @param {PrismaClient} prisma @param {unknown} sourceDb @param {unknown} previousDb @param {PersistenceOptions} [options] */
async function persistDatabaseChanges(prisma, sourceDb, previousDb, options = {}) {
  const db = persistenceSnapshot(sourceDb);
  const previous = persistenceSnapshot(previousDb);
  const expectedRevision = Number(previous.settings.storageRevision || 1);
  const userIds = new Set(db.users.map((user) => user.id));
  const counts = countJsonRecords(db);

  const idempotencyOutcome = await prisma.$transaction(async (tx) => {
    const request = options.idempotency;
    const idempotency = request ? await reserveIdempotencyKey(tx, request, { markUncertain: true }) : null;
    if (idempotency?.state === "completed" || idempotency?.state === "uncertain") return idempotency;
    const inventoryContext = JSON.stringify({ origin: "operational-persistence", ...(options.idempotency ? { actorId: options.idempotency.userId, method: options.idempotency.method, path: options.idempotency.path, requestKey: options.idempotency.key } : {}) });
    await tx.$queryRaw`SELECT set_config('alnawaa.inventory_context', ${inventoryContext}, true)`;
    const claimed = await tx.companySettings.updateMany({
      where: { id: "default", storageRevision: expectedRevision },
      data: { storageRevision: { increment: 1 } },
    });
    if (claimed.count !== 1) throw storageConflictError();
    if (options.invoiceCreationSources?.length) {
      if (idempotency?.state !== "new") throw storageConflictError();
      /** @type {import("./backend-contracts").InvoiceCreationIntent} */
      const creation = { revision: expectedRevision + 1, requestId: idempotency.id, sources: options.invoiceCreationSources };
      const intent = JSON.stringify(creation);
      await tx.$queryRaw`SELECT set_config('alnawaa.invoice_creation', ${intent}, true)`;
    }

    if (!options.allowDestructiveFinancialHistoryReplace) {
      const expenseIds = new Set(db.expenses.map(row => row.id));
      if (previous.expenses.some(row => !expenseIds.has(row.id))) {
        throw Object.assign(new Error("Expenses must be voided without deleting their source records"), { statusCode: 409 });
      }
      const oldExpenses = new Map(previous.expenses.map(row => [row.id, row]));
      const expenseDates = new Set();
      for (const row of db.expenses) {
        const old = oldExpenses.get(row.id);
        if (!old || JSON.stringify(old) !== JSON.stringify(row)) {
          expenseDates.add(row.date);
          if (old) expenseDates.add(old.date);
        }
      }
      const oldVoids = new Set(previous.financialVoids.map(row => row.id));
      for (const row of db.financialVoids) if (!oldVoids.has(row.id) && row.entityType === "expense") {
        expenseDates.add(oldExpenses.get(row.entityId)?.date);
      }
      for (const date of [...expenseDates].filter(Boolean).sort()) {
        const periods = await tx.$queryRaw`SELECT status FROM "AccountingPeriod"
          WHERE ${date}::date BETWEEN "startDate" AND "endDate" FOR SHARE`;
        if (Array.isArray(periods) && periods.some(period => period.status !== "open")) {
          throw Object.assign(new Error("Expense date belongs to a closed accounting period; use the protected correction workflow"), { statusCode: 409 });
        }
      }
      const previousPayments = new Set([...previous.customerPayments, ...previous.supplierPayments].map(payment => payment.id));
      const paymentDates = new Set([...db.customerPayments, ...db.supplierPayments]
        .filter(payment => !previousPayments.has(payment.id)).map(payment => payment.date));
      for (const date of [...paymentDates].sort()) {
        /** @type {{status: string}[]} */
        const periods = await tx.$queryRaw`SELECT status FROM "AccountingPeriod"
          WHERE ${date}::date BETWEEN "startDate" AND "endDate" FOR SHARE`;
        if (Array.isArray(periods) && periods.some(period => period.status !== "open")) {
          throw Object.assign(new Error("Payment date belongs to a closed accounting period"), { statusCode: 409 });
        }
      }
    }

    await deleteRemovedRecords(ids => tx.deliveryReceiptItem.deleteMany({ where: { id: { in: ids } } }), deliveryItemRows(db), deliveryItemRows(previous));
    await deleteRemovedRecords(ids => tx.saleItem.deleteMany({ where: { id: { in: ids } } }), saleItemRowsForDatabase(db), saleItemRowsForDatabase(previous));
    await deleteRemovedRecords(ids => tx.partnerProductLink.deleteMany({ where: { id: { in: ids } } }), db.partnerProductLinks, previous.partnerProductLinks);
    await deleteRemovedRecords(ids => tx.customerPayment.deleteMany({ where: { id: { in: ids } } }), db.customerPayments, previous.customerPayments);
    await deleteRemovedRecords(ids => tx.supplierPayment.deleteMany({ where: { id: { in: ids } } }), db.supplierPayments, previous.supplierPayments);
    await deleteRemovedRecords(ids => tx.salaryPayment.deleteMany({ where: { id: { in: ids } } }), db.salaryPayments, previous.salaryPayments);
    await deleteRemovedRecords(ids => tx.internalTransfer.deleteMany({ where: { id: { in: ids } } }), db.internalTransfers, previous.internalTransfers);
    await deleteRemovedRecords(ids => tx.expense.deleteMany({ where: { id: { in: ids } } }), db.expenses, previous.expenses);
    await deleteRemovedRecords(ids => tx.withdrawal.deleteMany({ where: { id: { in: ids } } }), db.withdrawals, previous.withdrawals);
    await deleteRemovedRecords(ids => tx.deliveryReceipt.deleteMany({ where: { id: { in: ids } } }), db.deliveryReceipts, previous.deliveryReceipts);
    await deleteRemovedRecords(ids => tx.purchase.deleteMany({ where: { id: { in: ids } } }), db.purchases, previous.purchases);
    await deleteRemovedRecords(ids => tx.sale.deleteMany({ where: { id: { in: ids } } }), db.sales, previous.sales);
    // Account movements are immutable in normal operation. The two explicitly
    // authorized maintenance operations (signed restore/reset) may replace
    // them only inside this same serializable transaction and only after every
    // source record that references them has been removed.
    if (options.allowDestructiveFinancialHistoryReplace === true) {
      await deleteRemovedRecords(ids => tx.accountTransaction.deleteMany({ where: { id: { in: ids } } }), db.accountTransactions, previous.accountTransactions);
    }
    await deleteRemovedRecords(ids => tx.medicine.deleteMany({ where: { id: { in: ids } } }), db.medicines, previous.medicines);
    await deleteRemovedRecords(ids => tx.partner.deleteMany({ where: { id: { in: ids } } }), db.partners, previous.partners);
    await deleteRemovedRecords(ids => tx.supplier.deleteMany({ where: { id: { in: ids } } }), db.suppliers, previous.suppliers);
    await deleteRemovedRecords(ids => tx.customer.deleteMany({ where: { id: { in: ids } } }), db.customers, previous.customers);
    await deleteRemovedRecords(ids => tx.medicalRep.deleteMany({ where: { id: { in: ids } } }), db.medicalReps, previous.medicalReps);
    await deleteRemovedRecords(ids => tx.vendor.deleteMany({ where: { id: { in: ids } } }), db.vendors, previous.vendors);
    await deleteRemovedRecords(ids => tx.bankAccount.deleteMany({ where: { id: { in: ids } } }), db.bankAccounts, previous.bankAccounts);

    await tx.companySettings.update({ where: { id: "default" }, data: settingsData(db.settings) });
    await syncKeyedSettings(tx, db);
    await syncIdRecords(db.users, previous.users, (row, sortOrder) => userData(row, sortOrder), args => tx.user.upsert(args));
    await syncIdRecords(db.suppliers, previous.suppliers, (row, sortOrder) => supplierData(row, sortOrder), args => tx.supplier.upsert(args));
    await syncIdRecords(db.medicalReps, previous.medicalReps, (row, sortOrder) => medicalRepData(row, sortOrder), args => tx.medicalRep.upsert(args));
    await syncIdRecords(db.customers, previous.customers, (row, sortOrder) => customerData(row, sortOrder), args => tx.customer.upsert(args));
    await syncIdRecords(db.partners, previous.partners, (row, sortOrder) => partnerData(row, sortOrder), args => tx.partner.upsert(args));
    await syncIdRecords(db.vendors, previous.vendors, (row, sortOrder) => vendorData(row, sortOrder), args => tx.vendor.upsert(args));
    await syncIdRecords(db.bankAccounts, previous.bankAccounts, (row, sortOrder) => bankAccountData(row, sortOrder), args => tx.bankAccount.upsert(args));
    await syncIdRecords(db.medicines, previous.medicines, (row, sortOrder) => medicineData(row, sortOrder), args => tx.medicine.upsert(args));
    await syncIdRecords(db.partnerProductLinks, previous.partnerProductLinks, (row, sortOrder) => partnerProductLinkData(row, sortOrder), args => tx.partnerProductLink.upsert(args));
    await syncIdRecords(db.purchases, previous.purchases, (row, sortOrder) => purchaseData(row, sortOrder, userIds), args => tx.purchase.upsert(args));
    await syncIdRecords(db.sales, previous.sales, (row, sortOrder) => saleData(row, sortOrder, userIds),
      ({ where, create, update }, existed) => existed ? tx.sale.update({ where, data: update }) : tx.sale.create({ data: create }));
    await syncIdRecords(saleItemRowsForDatabase(db), saleItemRowsForDatabase(previous), (row) => row, args => tx.saleItem.upsert(args), { trackSortOrder: false });
    if (options.allowDestructiveFinancialHistoryReplace) await tx.$executeRaw`DELETE FROM "SalesAnalyticsCaptureHead"`;
    if (options.salesAnalyticsAttribution) {
      await persistSaleAttribution(tx, options.salesAnalyticsAttribution, expectedRevision + 1);
    }
    await syncIdRecords(db.accountTransactions, previous.accountTransactions, (row, sortOrder) => accountTransactionData(row, sortOrder, userIds), args => tx.accountTransaction.upsert(args));
    await syncIdRecords(db.customerPayments, previous.customerPayments, (row, sortOrder) => customerPaymentData(row, sortOrder, userIds), args => tx.customerPayment.upsert(args));
    await syncIdRecords(db.supplierPayments, previous.supplierPayments, (row, sortOrder) => supplierPaymentData(row, sortOrder, userIds), args => tx.supplierPayment.upsert(args));
    await syncIdRecords(db.deliveryReceipts, previous.deliveryReceipts, (row, sortOrder) => deliveryReceiptData(row, sortOrder, userIds), args => tx.deliveryReceipt.upsert(args));
    await syncIdRecords(deliveryItemRows(db), deliveryItemRows(previous), (row) => row, args => tx.deliveryReceiptItem.upsert(args), { trackSortOrder: false });
    await syncIdRecords(db.expenses, previous.expenses, (row, sortOrder) => expenseData(row, sortOrder, userIds), args => tx.expense.upsert(args));
    await syncExpenseClassifications(tx, db.expenses, previous.expenses);
    await syncIdRecords(db.salaryPayments, previous.salaryPayments, (row, sortOrder) => salaryData(row, sortOrder, userIds), args => tx.salaryPayment.upsert(args));
    await syncIdRecords(db.withdrawals, previous.withdrawals, (row, sortOrder) => withdrawalData(row, sortOrder, userIds), args => tx.withdrawal.upsert(args));
    await syncIdRecords(db.internalTransfers, previous.internalTransfers, (row, sortOrder) => transferData(row, sortOrder, userIds), args => tx.internalTransfer.upsert(args));
    await appendOnlyRecords(db.auditLogs, previous.auditLogs, (row, sortOrder) => auditLogData(row, sortOrder, userIds), data => tx.auditLog.createMany({ data }));
    await appendOnlyRecords(db.financialVoids, previous.financialVoids, financialVoidData, data => tx.financialVoid.createMany({ data }));
    // Remove users only after their dependent writes. Existing SetNull foreign
    // keys retain financial/audit records; sessions are revoked atomically below.
    await deleteRemovedRecords(ids => tx.user.deleteMany({ where: { id: { in: ids } } }), db.users, previous.users);
    await applySessionChanges(tx, options.sessionChanges);
    if (idempotency && request) {
      await completeIdempotencyKey(tx, idempotency.id, request.responseCode, request.responseBody);
    }
  }, { timeout: 30_000, maxWait: 10_000, isolationLevel: "Serializable" }).catch((error) => {
    // A competing worker may commit after our read-only replay lookup. A
    // serialization failure rolls back all work, so reload and return a retryable
    // conflict; the original key will then find the winner's completed response.
    if (error?.code === "P2034") throw storageConflictError();
    if (error instanceof Error && error.message.includes("Invoice creation provenance conflict")) throw storageConflictError();
    if (error instanceof Error && /Historical invoice evidence requires review: payment (balance|source) mismatch/.test(error.message)) {
      throw Object.assign(new Error("Historical invoice evidence requires review"), { statusCode: 409, reloadDatabase: true });
    }
    if (error instanceof Error && error.message.includes("Historical invoice evidence requires review")) {
      throw Object.assign(new Error("Historical invoice evidence requires review"), { statusCode: 409 });
    }
    if (/Inventory constraint:/.test(error?.message || "")) throw Object.assign(new Error("Inventory movement conflicts with approved quantity, source or immutable-history rules. Reload and use the inventory workflow."), { statusCode: 409, reloadDatabase: true });
    throw error;
  });

  if (idempotencyOutcome?.state === "completed") throw idempotencyReplayError(idempotencyOutcome);
  if (idempotencyOutcome?.state === "uncertain") throw idempotencyUncertainError();

  return { counts, storageRevision: expectedRevision + 1 };
}

/**
 * @param {PrismaClient} prisma
 * @param {unknown} sourceDb
 * @param {(tx: TransactionClient) => Promise<void>} [finalize]
 */
async function initializeEmptyPostgresDatabase(prisma, sourceDb, finalize) {
  const { projectHistoricalAuditUsers, validatePostgresSnapshot, summarizeValidation } = require("./import-validation");
  const { snapshot, evidence } = preparePostgresHistoricalImport(sourceDb);
  const db = persistenceSnapshot(projectHistoricalAuditUsers(snapshot));
  const userIds = new Set(db.users.map((user) => user.id));
  const counts = countJsonRecords(db);

  await prisma.$transaction(async (tx) => {
    /** @type {{count: () => Promise<number>}[]} */
    const emptyModels = [
      tx.companySettings, tx.numberSequence, tx.moduleSetting, tx.hiddenFeature,
      tx.expenseCategory, tx.vendor, tx.user, tx.supplier, tx.customer,
      tx.medicalRep, tx.partner, tx.partnerProductLink, tx.bankAccount, tx.medicine,
      tx.purchase, tx.sale, tx.saleItem, tx.accountTransaction, tx.customerPayment,
      tx.supplierPayment, tx.deliveryReceipt, tx.deliveryReceiptItem, tx.expense,
      tx.salaryPayment, tx.withdrawal, tx.internalTransfer, tx.auditLog, tx.financialVoid,
      tx.session, tx.idempotencyKey, tx.importBatch,
    ];
    const existing = await Promise.all(emptyModels.map(model => model.count()));
    const ready = await tx.migrationState.findUnique({ where: { key: MIGRATION_READY_KEY } });
    if (existing.some(Boolean) || ready?.active) throw new Error("PostgreSQL is not empty; JSON import refuses to overwrite existing production data.");

    await tx.companySettings.create({ data: settingsData(db.settings) });
    await createManyIfAny(tx.numberSequence, sequenceRows(db.settings));
    await createManyIfAny(tx.moduleSetting, Object.entries(db.modules || {}).map(([key, enabled]) => ({ key, enabled: Boolean(enabled) })));
    await createManyIfAny(tx.hiddenFeature, hiddenFeatureRows(db));
    await createManyIfAny(tx.expenseCategory, db.expenseCategories.map((name, sortOrder) => ({ name, sortOrder })));
    await createManyIfAny(tx.user, db.users.map((row, sortOrder) => userData(row, sortOrder)));
    await createManyIfAny(tx.supplier, db.suppliers.map((row, sortOrder) => supplierData(row, sortOrder)));
    await createManyIfAny(tx.medicalRep, db.medicalReps.map((row, sortOrder) => medicalRepData(row, sortOrder)));
    await createManyIfAny(tx.customer, db.customers.map((row, sortOrder) => customerData(row, sortOrder)));
    await createManyIfAny(tx.partner, db.partners.map((row, sortOrder) => partnerData(row, sortOrder)));
    await createManyIfAny(tx.vendor, db.vendors.map((row, sortOrder) => vendorData(row, sortOrder)));
    await createManyIfAny(tx.bankAccount, db.bankAccounts.map((row, sortOrder) => bankAccountData(row, sortOrder)));
    await createManyIfAny(tx.medicine, db.medicines.map((row, sortOrder) => medicineData(row, sortOrder)));
    await createManyIfAny(tx.partnerProductLink, db.partnerProductLinks.map((row, sortOrder) => partnerProductLinkData(row, sortOrder)));
    await createManyIfAny(tx.purchase, db.purchases.map((row, sortOrder) => purchaseData(row, sortOrder, userIds)));
    await createManyIfAny(tx.sale, db.sales.map((row, sortOrder) => saleData(row, sortOrder, userIds)));
    await createManyIfAny(tx.saleItem, saleItemRowsForDatabase(db));
    for (const fact of evidence) {
      const original = fact.original.kind === "absent" ? null : JSON.stringify(fact.original.value);
      const hash = createHash("sha256").update(JSON.stringify(fact.original)).digest("hex");
      await tx.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
        ("sourceType","sourceId","fieldPath","revision","status","originalPresent","originalValue","effectiveValue","evidenceReference","evidenceHash","observerId")
        VALUES ('sale-item', ${fact.source.id}, 'unitCost', 1, ${fact.status}, ${original !== null}, ${original}::jsonb,
          NULL, ${fact.source.path + "." + fact.inputPath}, ${hash}, 'initial-json-import')`;
    }
    await createManyIfAny(tx.accountTransaction, db.accountTransactions.map((row, sortOrder) => accountTransactionData(row, sortOrder, userIds)));
    await createManyIfAny(tx.customerPayment, db.customerPayments.map((row, sortOrder) => customerPaymentData(row, sortOrder, userIds)));
    await createManyIfAny(tx.supplierPayment, db.supplierPayments.map((row, sortOrder) => supplierPaymentData(row, sortOrder, userIds)));
    await createManyIfAny(tx.deliveryReceipt, db.deliveryReceipts.map((row, sortOrder) => deliveryReceiptData(row, sortOrder, userIds)));
    await createManyIfAny(tx.deliveryReceiptItem, deliveryItemRows(db));
    await createManyIfAny(tx.expense, db.expenses.map((row, sortOrder) => expenseData(row, sortOrder, userIds)));
    await createManyIfAny(tx.salaryPayment, db.salaryPayments.map((row, sortOrder) => salaryData(row, sortOrder, userIds)));
    await createManyIfAny(tx.withdrawal, db.withdrawals.map((row, sortOrder) => withdrawalData(row, sortOrder, userIds)));
    await createManyIfAny(tx.internalTransfer, db.internalTransfers.map((row, sortOrder) => transferData(row, sortOrder, userIds)));
    await createManyIfAny(tx.auditLog, db.auditLogs.map((row, sortOrder) => auditLogData(row, sortOrder, userIds)));
    await createManyIfAny(tx.financialVoid, (db.financialVoids || []).map(financialVoidData));

    if (finalize) {
      // The CLI creates ImportBatch, reconciles the original source/hash, then
      // activates the marker as the last write, all on this transaction client.
      await finalize(tx);
    } else {
      const validation = await validatePostgresSnapshot(tx, snapshot);
      if (!validation.ok) {
        throw new Error(`JSON import validation failed: ${JSON.stringify(summarizeValidation(validation))}`);
      }
    }
  }, { timeout: 60_000, maxWait: 10_000, isolationLevel: "Serializable" });

  return { counts, storageRevision: Number(db.settings.storageRevision || 1) };
}

/**
 * @template Data
 * @param {{createMany: (args: {data: Data[]}) => Promise<unknown>}} model
 * @param {Data[]} data
 */
async function createManyIfAny(model, data) {
  if (!data.length) return;
  await model.createMany({ data });
}

/**
 * @param {(ids: string[]) => Promise<import("@prisma/client").Prisma.BatchPayload>} remove
 * @param {readonly {id: string}[]} currentRows
 * @param {readonly {id: string}[]} previousRows
 */
async function deleteRemovedRecords(remove, currentRows, previousRows) {
  const currentIds = new Set((currentRows || []).map((row) => row.id));
  const removedIds = (previousRows || []).filter((row) => !currentIds.has(row.id)).map((row) => row.id);
  if (removedIds.length) await remove(removedIds);
}

/**
 * @template {{id: string}} Row
 * @template {{id: string}} Data
 * @param {readonly Row[]} currentRows
 * @param {readonly Row[]} previousRows
 * @param {(row: Row, index: number) => Data} dataForRow
 * @param {(args: {where: {id: string}, create: Data, update: Omit<Data, "id">}, existed: boolean) => Promise<unknown>} write
 * @param {{trackSortOrder?: boolean}} [options]
 */
async function syncIdRecords(currentRows, previousRows, dataForRow, write, options = {}) {
  const before = new Map((previousRows || []).map((row, index) => [row.id, { row, index }]));
  for (let index = 0; index < currentRows.length; index += 1) {
    const row = currentRows[index];
    const prior = before.get(row.id);
    const changed = !prior
      || !sameJson(row, prior.row)
      || (options.trackSortOrder !== false && prior.index !== index);
    if (!changed) continue;

    const data = dataForRow(row, index);
    const { id, ...update } = data;
    await write({ where: { id }, create: data, update }, Boolean(prior));
  }
}

/**
 * @template {{id: string}} Row
 * @template Data
 * @param {readonly Row[]} currentRows
 * @param {readonly Row[]} previousRows
 * @param {(row: Row, index: number) => Data} dataForRow
 * @param {(data: Data[]) => Promise<unknown>} append
 */
async function appendOnlyRecords(currentRows, previousRows, dataForRow, append) {
  const before = new Set((previousRows || []).map((row) => row.id));
  const appended = currentRows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !before.has(row.id))
    .map(({ row, index }) => dataForRow(row, index));
  if (appended.length) await append(appended);
}

/** @param {TransactionClient} tx @param {ReturnType<typeof persistenceSnapshot>} db */
async function syncKeyedSettings(tx, db) {
  for (const row of sequenceRows(db.settings)) {
    await tx.numberSequence.upsert({ where: { key: row.key }, create: row, update: { nextValue: row.nextValue } });
  }
  for (const [key, enabled] of Object.entries(db.modules || {})) {
    await tx.moduleSetting.upsert({ where: { key }, create: { key, enabled: Boolean(enabled) }, update: { enabled: Boolean(enabled) } });
  }
  await tx.hiddenFeature.deleteMany();
  await createManyIfAny(tx.hiddenFeature, hiddenFeatureRows(db));
  for (const [sortOrder, name] of db.expenseCategories.entries()) {
    await tx.expenseCategory.upsert({ where: { name }, create: { name, sortOrder }, update: { sortOrder } });
  }
}

/** @param {ReturnType<typeof persistenceSnapshot>} db */
function hiddenFeatureRows(db) {
  return Object.entries(db.featureVisibility || {}).flatMap(([role, features]) =>
    (Array.isArray(features) ? features : []).map((featureKey) => ({ role: storageRole(role), featureKey: storageText(featureKey) }))
  );
}

/** @param {ReturnType<typeof persistenceSnapshot>} db */
function saleItemRowsForDatabase(db) {
  return db.sales.flatMap((sale) => saleItemRows(sale));
}

/** @param {ReturnType<typeof persistenceSnapshot>} db */
function deliveryItemRows(db) {
  return db.deliveryReceipts.flatMap((receipt) => deliveryReceiptItemRows(receipt));
}

/** @param {unknown} left @param {unknown} right */
function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function storageConflictError() {
  return Object.assign(new Error("The data changed on another ERP instance. Reload and retry the operation."), {
    statusCode: 409,
    code: "STORAGE_CONFLICT",
    reloadDatabase: true,
  });
}

/** @param {TransactionClient} prisma @param {IdempotentRequest} input @param {{markUncertain?: boolean}} [options] @returns {Promise<IdempotencyReservation>} */
async function reserveIdempotencyKey(prisma, { userId, method, path, key, requestHash }, options = {}) {
  await accountingRequestContext(prisma, { userId, method, path, key, requestHash });
  // Do not expire or delete processing records. A completed atomic PostgreSQL
  // transaction can always be replayed; an interrupted legacy record must
  // instead fail closed and be reconciled against the financial ledger.
  // ON CONFLICT DO NOTHING keeps a duplicate insert from aborting the
  // PostgreSQL transaction before we can inspect its durable result.
  const inserted = await prisma.idempotencyKey.createMany({
    data: [{ userId, method, path, key, requestHash }],
    skipDuplicates: true,
  });
  const existing = await prisma.idempotencyKey.findUnique({
    where: { userId_method_path_key: { userId, method, path, key } },
  });
  if (inserted.count === 1 && existing) return { id: existing.id, state: "new" };
  if (!existing || existing.requestHash !== requestHash) {
    throw Object.assign(new Error("This request key cannot be reused for a different operation."), { statusCode: 409 });
  }
  if (existing.status === "completed") {
    return {
      id: existing.id,
      state: "completed",
      responseCode: existing.responseCode || 200,
      responseBody: existing.responseBody || { ok: true },
    };
  }
  if (options.markUncertain) {
    await prisma.idempotencyKey.updateMany({
      where: { id: existing.id, status: "processing" },
      data: { status: "uncertain", uncertainAt: new Date() },
    });
    return { id: existing.id, state: "uncertain" };
  }
  throw Object.assign(new Error("This request is already being processed. Please wait before retrying."), { statusCode: 409 });
}

/** @param {TransactionClient} prisma @param {string} id @param {number} responseCode @param {JsonValue} [responseBody] */
async function completeIdempotencyKey(prisma, id, responseCode, responseBody) {
  await prisma.idempotencyKey.updateMany({
    where: { id, status: "processing" },
    data: {
      status: "completed",
      responseCode: Number(responseCode || 200),
      responseBody: responseBody == null ? Prisma.DbNull : responseBody,
      completedAt: new Date(),
    },
  });
}

/** @param {TransactionClient} prisma @param {string} id */
async function releaseIdempotencyKey(prisma, id) {
  // Retained for backward-compatible callers. It intentionally does not
  // delete a reservation: deleting unresolved work could permit duplicate
  // financial execution after a process/network failure.
  await prisma.idempotencyKey.updateMany({
    where: { id, status: "processing" },
    data: { status: "uncertain", uncertainAt: new Date() },
  });
}

/** @param {PrismaClient} prisma @param {SessionCreation} input */
async function createPersistentSession(prisma, { tokenHash, userId, expiresAt, maxPerUser = 5 }) {
  await prisma.$transaction(async (tx) => {
    await createPersistentSessionInTransaction(tx, { tokenHash, userId, expiresAt, maxPerUser });
  }, { timeout: 10_000, maxWait: 5_000, isolationLevel: "Serializable" });
}

/** @param {TransactionClient} tx @param {SessionChanges} [changes] */
async function applySessionChanges(tx, changes = {}) {
  if (!changes) return;
  const now = new Date();
  if (changes.revokeUserId) {
    await tx.session.updateMany({ where: { userId: changes.revokeUserId, revokedAt: null }, data: { revokedAt: now } });
  }
  if (changes.revokeAllExceptTokenHash !== undefined) {
    await tx.session.updateMany({
      where: { tokenHash: { not: changes.revokeAllExceptTokenHash }, revokedAt: null },
      data: { revokedAt: now },
    });
  }
  if (changes.createSession) await createPersistentSessionInTransaction(tx, changes.createSession, now);
}

/** @param {TransactionClient} tx @param {SessionCreation} input */
async function createPersistentSessionInTransaction(tx, { tokenHash, userId, expiresAt, maxPerUser = 5 }, now = new Date()) {
  // Expired rows are not authoritative sessions. Revoked rows are retained as
  // evidence of revocation and are never silently removed by this workflow.
  await tx.session.deleteMany({ where: { expiresAt: { lte: now } } });
  const existing = await tx.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  const excess = Math.max(0, existing.length - maxPerUser + 1);
  if (excess) {
    await tx.session.updateMany({
      where: { id: { in: existing.slice(0, excess).map((session) => session.id) } },
      data: { revokedAt: now },
    });
  }
  await tx.session.create({ data: { tokenHash, userId, expiresAt } });
}

/** @param {Extract<IdempotencyReservation, {state: "completed"}>} record */
function idempotencyReplayError(record) {
  return Object.assign(new Error("An identical completed request is being replayed."), {
    code: "IDEMPOTENCY_REPLAY",
    reloadDatabase: true,
    responseCode: record.responseCode || 200,
    responseBody: record.responseBody || { ok: true },
  });
}

function idempotencyUncertainError() {
  return Object.assign(new Error("This request has an unresolved processing record and must be reconciled before it can be retried."), {
    code: "IDEMPOTENCY_UNCERTAIN",
    statusCode: 409,
  });
}

/** @param {StorageFields} settings */
function settingsData(settings) {
  return {
    id: "default",
    schemaVersion: Number(settings.schemaVersion || 9),
    companyName: storageText(settings.companyName || "alnawaa"),
    companySubtitle: storageText(settings.companySubtitle || ""),
    companyDetails: storageText(settings.companyDetails || ""),
    companyPhone: storageText(settings.companyPhone || ""),
    companyPhoneAlt: storageText(settings.companyPhoneAlt || ""),
    companyEmail: storageText(settings.companyEmail || ""),
    companyAddress: storageText(settings.companyAddress || ""),
    companyAddressArabic: storageText(settings.companyAddressArabic || ""),
    currency: storageText(settings.currency || "LYD"),
    bootstrapAdminConfiguredAt: parseDateTime(settings.bootstrapAdminConfiguredAt),
  };
}

/** @param {StorageFields} settings */
function sequenceRows(settings) {
  const computed = {
    invoice: settings.nextInvoice,
    deliveryReceipt: settings.nextDeliveryReceipt,
    paymentReceipt: settings.nextPaymentReceipt,
    supplierPayment: settings.nextSupplierPayment,
    expense: settings.nextExpense,
    transfer: settings.nextTransfer,
  };
  return Object.entries(computed).map(([key, value]) => ({ key, nextValue: Number(value || 1001) }));
}

/** @param {unknown} role @returns {import("@prisma/client").UserRole} */
function storageRole(role) {
  if (role === "Admin" || role === "Manager" || role === "Pharmacist" || role === "Sales" || role === "Accountant") return role;
  throw new TypeError("Invalid user role");
}

/** @param {StorageRow} user @param {number} sortOrder @returns {import("@prisma/client").Prisma.UserUncheckedCreateInput & {id: string}} */
function userData(user, sortOrder) {
  return {
    id: user.id,
    sortOrder,
    name: storageText(user.name || ""),
    role: storageRole(user.role || "Sales"),
    email: String(user.email || "").toLowerCase(),
    status: user.status === "Suspended" ? "Suspended" : "Active",
    salt: (user.salt || null) == null ? null : storageText(user.salt || null),
    passwordHash: (user.passwordHash || null) == null ? null : storageText(user.passwordHash || null),
    createdAt: parseDateTime(user.createdAt),
  };
}

/** @param {StorageRow} supplier @param {number} sortOrder @returns {import("@prisma/client").Prisma.SupplierUncheckedCreateInput & {id: string}} */
function supplierData(supplier, sortOrder) {
  return {
    id: supplier.id,
    sortOrder,
    name: storageText(supplier.name || ""),
    type: storageText(supplier.type || "Supplier"),
    phone: storageText(supplier.phone || ""),
    email: storageText(supplier.email || ""),
    address: storageText(supplier.address || ""),
    createdAt: parseDateTime(supplier.createdAt) || new Date(),
  };
}

/** @param {StorageRow} customer @param {number} sortOrder @returns {import("@prisma/client").Prisma.CustomerUncheckedCreateInput & {id: string}} */
function customerData(customer, sortOrder) {
  return {
    id: customer.id,
    sortOrder,
    name: storageText(customer.name || ""),
    type: storageText(customer.type || "Customer"),
    phone: storageText(customer.phone || ""),
    email: storageText(customer.email || ""),
    address: storageText(customer.address || ""),
    creditLimit: decimalString(customer.creditLimit),
    medicalRepId: (customer.medicalRepId || null) == null ? null : storageText(customer.medicalRepId || null),
    createdAt: parseDateTime(customer.createdAt) || new Date(),
  };
}

/** @param {StorageRow} medicalRep @param {number} sortOrder @returns {import("@prisma/client").Prisma.MedicalRepUncheckedCreateInput & {id: string}} */
function medicalRepData(medicalRep, sortOrder) {
  return {
    id: medicalRep.id,
    sortOrder,
    name: storageText(medicalRep.name || ""),
    phone: storageText(medicalRep.phone || ""),
    territory: storageText(medicalRep.territory || ""),
    createdAt: parseDateTime(medicalRep.createdAt) || new Date(),
  };
}

/** @param {StorageRow} partner @param {number} sortOrder @returns {import("@prisma/client").Prisma.PartnerUncheckedCreateInput & {id: string}} */
function partnerData(partner, sortOrder) {
  return {
    id: partner.id,
    sortOrder,
    name: storageText(partner.name || ""),
    createdAt: parseDateTime(partner.createdAt) || new Date(),
  };
}

/** @param {StorageRow} link @param {number} sortOrder @returns {import("@prisma/client").Prisma.PartnerProductLinkUncheckedCreateInput & {id: string}} */
function partnerProductLinkData(link, sortOrder) {
  return {
    id: link.id,
    sortOrder,
    partnerId: storageText(link.partnerId),
    medicineId: storageText(link.medicineId),
    percentage: percentageString(link.percentage),
    createdAt: parseDateTime(link.createdAt) || new Date(),
  };
}

/** @param {StorageRow} vendor @param {number} sortOrder @returns {import("@prisma/client").Prisma.VendorUncheckedCreateInput & {id: string}} */
function vendorData(vendor, sortOrder) {
  return {
    id: vendor.id,
    sortOrder,
    name: storageText(vendor.name || ""),
    phone: storageText(vendor.phone || ""),
    type: storageText(vendor.type || ""),
    notes: storageText(vendor.notes || ""),
    active: vendor.active !== false,
    createdAt: parseDateTime(vendor.createdAt) || new Date(),
  };
}

/** @param {StorageRow} medicine @param {number} sortOrder @returns {import("@prisma/client").Prisma.MedicineUncheckedCreateInput & {id: string}} */
function medicineData(medicine, sortOrder) {
  return {
    id: medicine.id,
    sortOrder,
    name: storageText(medicine.name || ""),
    sku: storageText(medicine.sku || ""),
    category: storageText(medicine.category || ""),
    batch: storageText(medicine.batch || ""),
    productionDate: parseDateOnly(medicine.productionDate),
    supplierId: storageText(medicine.supplierId),
    location: storageText(medicine.location || ""),
    stock: Number(medicine.stock || 0),
    reorderLevel: Number(medicine.reorderLevel || 0),
    cost: decimalString(medicine.cost),
    price: decimalString(medicine.price),
    expiry: parseDateOnly(medicine.expiry),
    createdAt: parseDateTime(medicine.createdAt) || new Date(),
  };
}

/** @param {StorageRow} purchase @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.PurchaseUncheckedCreateInput & {id: string}} */
function purchaseData(purchase, sortOrder, userIds) {
  return {
    id: purchase.id,
    sortOrder,
    invoiceNumber: storageText(purchase.invoiceNumber || ""),
    date: parseDateOnly(purchase.date) || new Date(),
    supplierId: storageText(purchase.supplierId),
    medicineId: storageText(purchase.medicineId),
    quantity: Number(purchase.quantity || 0),
    unitCost: decimalString(purchase.unitCost),
    total: decimalString(purchase.total),
    paidAmount: decimalString(purchase.paidAmount),
    remainingBalance: decimalString(purchase.remainingBalance),
    paymentStatus: toPaymentStatus(purchase.paymentStatus),
    createdById: existingId(purchase.createdBy, userIds),
    createdAt: parseDateTime(purchase.createdAt) || new Date(),
  };
}

/** @param {StorageRow} sale @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.SaleUncheckedCreateInput & {id: string}} */
function saleData(sale, sortOrder, userIds) {
  const deliveryStatus = sale.deliveryStatus || "Ready";
  if (deliveryStatus !== "Ready" && deliveryStatus !== "Scheduled" && deliveryStatus !== "Delivered") throw new TypeError("Invalid delivery status");
  return {
    id: sale.id,
    sortOrder,
    invoiceNumber: storageText(sale.invoiceNumber),
    date: parseDateOnly(sale.date) || new Date(),
    dueDate: parseDateOnly(sale.dueDate),
    customerId: storageText(sale.customerId),
    paymentMethod: storageText(sale.paymentMethod || ""),
    total: decimalString(sale.total),
    totalPaid: decimalString(sale.totalPaid),
    remainingBalance: decimalString(sale.remainingBalance),
    paymentStatus: toPaymentStatus(sale.paymentStatus),
    deliveryStatus,
    notes: storageText(sale.notes || ""),
    createdById: existingId(sale.createdBy, userIds),
    createdAt: parseDateTime(sale.createdAt) || new Date(),
    updatedById: existingId(sale.updatedBy, userIds),
    updatedAt: parseDateTime(sale.updatedAt),
  };
}

/** @param {StorageRow} sale */
function saleItemRows(sale) {
  return [
    ...storageRows(sale.items || []).map((item, index) => saleItemData(sale.id, assertPlainObject(item), index, "NORMAL")),
    ...storageRows(sale.bonusItems || []).map((item, index) => saleItemData(sale.id, assertPlainObject(item), index, "BONUS")),
  ];
}

/** @param {string} saleId @param {StorageFields} item @param {number} index @param {import("@prisma/client").SaleItemKind} kind @returns {import("@prisma/client").Prisma.SaleItemUncheckedCreateInput & {id: string}} */
function saleItemData(saleId, item, index, kind) {
  const lineNo = index + 1;
  return {
    id: `${saleId}:${kind.toLowerCase()}:${lineNo}`,
    saleId,
    lineNo,
    kind,
    medicineId: storageText(item.medicineId),
    name: storageText(item.name || ""),
    sku: storageText(item.sku || ""),
    batch: storageText(item.batch || ""),
    productionDate: parseDateOnly(item.productionDate),
    expiry: parseDateOnly(item.expiry),
    quantity: Number(item.quantity || 0),
    unitPrice: decimalString(item.unitPrice),
    unitCost: decimalStringOrNull(item.unitCost),
    lineTotal: decimalString(item.lineTotal),
  };
}

/** @param {StorageRow} transaction @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.AccountTransactionUncheckedCreateInput & {id: string}} */
function accountTransactionData(transaction, sortOrder, userIds) {
  return {
    id: transaction.id,
    sortOrder,
    accountId: storageText(transaction.accountId),
    accountName: storageText(transaction.accountName || ""),
    date: parseDateOnly(transaction.date) || new Date(),
    type: transaction.type === "deposit" ? "deposit" : "withdrawal",
    source: storageText(transaction.source || ""),
    sourceId: storageText(transaction.sourceId || ""),
    description: storageText(transaction.description || ""),
    amount: decimalString(transaction.amount),
    reversed: Boolean(transaction.reversed),
    createdById: existingId(transaction.createdBy, userIds),
    createdAt: parseDateTime(transaction.createdAt) || new Date(),
  };
}

/** @param {unknown} value */
function requiredPaymentDate(value) {
  const parsed = parseDateOnly(value);
  if (!parsed) throw Object.assign(new Error("Payment has no valid recorded date"), { statusCode: 400 });
  return parsed;
}

/** @param {StorageRow} payment @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.CustomerPaymentUncheckedCreateInput & {id: string}} */
function customerPaymentData(payment, sortOrder, userIds) {
  return {
    id: payment.id,
    sortOrder,
    receiptNumber: storageText(payment.receiptNumber),
    date: requiredPaymentDate(payment.date),
    saleId: storageText(payment.saleId),
    customerId: storageText(payment.customerId),
    invoiceNumber: storageText(payment.invoiceNumber || ""),
    invoiceTotal: decimalString(payment.invoiceTotal),
    amount: decimalString(payment.amount),
    method: storageText(payment.method || "Cash"),
    bankAccountId: storageText(payment.bankAccountId),
    bankAccountName: storageText(payment.bankAccountName || ""),
    notes: storageText(payment.notes || ""),
    receivedBy: storageText(payment.receivedBy || ""),
    createdById: existingId(payment.createdBy, userIds),
    createdAt: parseDateTime(payment.createdAt) || new Date(),
    totalPaidSoFar: decimalStringOrNull(payment.totalPaidSoFar),
    remainingBalance: decimalStringOrNull(payment.remainingBalance),
    accountTransactionId: (payment.accountTransactionId || null) == null ? null : storageText(payment.accountTransactionId || null),
  };
}

/** @param {StorageRow} payment @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.SupplierPaymentUncheckedCreateInput & {id: string}} */
function supplierPaymentData(payment, sortOrder, userIds) {
  return {
    id: payment.id,
    sortOrder,
    voucherNumber: storageText(payment.voucherNumber),
    date: requiredPaymentDate(payment.date),
    purchaseId: storageText(payment.purchaseId),
    supplierId: storageText(payment.supplierId),
    supplierName: storageText(payment.supplierName || ""),
    amount: decimalString(payment.amount),
    method: storageText(payment.method || "Cash"),
    bankAccountId: storageText(payment.bankAccountId),
    bankAccountName: storageText(payment.bankAccountName || ""),
    notes: storageText(payment.notes || ""),
    paidBy: storageText(payment.paidBy || ""),
    createdById: existingId(payment.createdBy, userIds),
    createdAt: parseDateTime(payment.createdAt) || new Date(),
    totalPaidSoFar: decimalStringOrNull(payment.totalPaidSoFar),
    remainingBalance: decimalStringOrNull(payment.remainingBalance),
    accountTransactionId: (payment.accountTransactionId || null) == null ? null : storageText(payment.accountTransactionId || null),
  };
}

/** @param {StorageRow} receipt @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.DeliveryReceiptUncheckedCreateInput & {id: string}} */
function deliveryReceiptData(receipt, sortOrder, userIds) {
  return {
    id: receipt.id,
    sortOrder,
    receiptNumber: storageText(receipt.receiptNumber),
    saleId: storageText(receipt.saleId),
    invoiceNumber: storageText(receipt.invoiceNumber || ""),
    date: parseDateOnly(receipt.date) || new Date(),
    customerId: storageText(receipt.customerId),
    customerName: storageText(receipt.customerName || ""),
    customerType: storageText(receipt.customerType || ""),
    receiverName: storageText(receipt.receiverName || ""),
    receiverPhone: storageText(receipt.receiverPhone || ""),
    deliveryPerson: storageText(receipt.deliveryPerson || ""),
    notes: storageText(receipt.notes || ""),
    total: decimalString(receipt.total),
    createdById: existingId(receipt.createdBy, userIds),
    createdAt: parseDateTime(receipt.createdAt) || new Date(),
  };
}

/** @param {StorageRow} receipt */
function deliveryReceiptItemRows(receipt) {
  return [
    ...storageRows(receipt.items || []).map((item, index) => deliveryReceiptItemData(receipt.id, assertPlainObject(item), index, "NORMAL")),
    ...storageRows(receipt.bonusItems || []).map((item, index) => deliveryReceiptItemData(receipt.id, assertPlainObject(item), index, "BONUS")),
  ];
}

/** @param {string} deliveryReceiptId @param {StorageFields} item @param {number} index @param {import("@prisma/client").SaleItemKind} kind @returns {import("@prisma/client").Prisma.DeliveryReceiptItemUncheckedCreateInput & {id: string}} */
function deliveryReceiptItemData(deliveryReceiptId, item, index, kind) {
  const lineNo = index + 1;
  return {
    id: `${deliveryReceiptId}:${kind.toLowerCase()}:${lineNo}`,
    deliveryReceiptId,
    lineNo,
    kind,
    medicineId: (item.medicineId || null) == null ? null : storageText(item.medicineId || null),
    name: storageText(item.name || ""),
    batch: storageText(item.batch || ""),
    expiry: parseDateOnly(item.expiry),
    quantity: Number(item.quantity || 0),
  };
}

/** @param {StorageRow} expense @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.ExpenseUncheckedCreateInput & {id: string}} */
function expenseData(expense, sortOrder, userIds) {
  return {
    id: expense.id,
    sortOrder,
    expenseNumber: storageText(expense.expenseNumber),
    date: parseDateOnly(expense.date) || new Date(),
    categoryName: storageText(expense.category || "Other expenses"),
    description: storageText(expense.description || expense.category || "Expense"),
    vendorId: (expense.vendorId || null) == null ? null : storageText(expense.vendorId || null),
    amount: decimalString(expense.amount),
    method: storageText(expense.method || "Cash"),
    paidFromAccountId: storageText(expense.paidFromAccountId),
    paidFromAccountName: storageText(expense.paidFromAccountName || ""),
    notes: storageText(expense.notes || ""),
    attachmentName: storageText(expense.attachmentName || ""),
    source: storageText(expense.source || "expense"),
    createdById: existingId(expense.createdBy, userIds),
    createdByName: storageText(expense.createdByName || ""),
    createdAt: parseDateTime(expense.createdAt) || new Date(),
    accountTransactionId: (expense.accountTransactionId || null) == null ? null : storageText(expense.accountTransactionId || null),
  };
}

/** @param {StorageRow} salary @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.SalaryPaymentUncheckedCreateInput & {id: string}} */
function salaryData(salary, sortOrder, userIds) {
  return {
    id: salary.id,
    sortOrder,
    date: parseDateOnly(salary.date) || new Date(),
    employeeName: storageText(salary.employeeName || ""),
    month: storageText(salary.month || ""),
    baseSalary: decimalString(salary.baseSalary),
    deductions: decimalString(salary.deductions),
    bonuses: decimalString(salary.bonuses),
    advances: decimalString(salary.advances),
    netPaidAmount: decimalString(salary.netPaidAmount),
    method: storageText(salary.method || "Cash"),
    paidFromAccountId: storageText(salary.paidFromAccountId),
    paidFromAccountName: storageText(salary.paidFromAccountName || ""),
    notes: storageText(salary.notes || ""),
    createdById: existingId(salary.createdBy, userIds),
    createdAt: parseDateTime(salary.createdAt) || new Date(),
    expenseId: (salary.expenseId || null) == null ? null : storageText(salary.expenseId || null),
  };
}

/** @param {StorageRow} withdrawal @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.WithdrawalUncheckedCreateInput & {id: string}} */
function withdrawalData(withdrawal, sortOrder, userIds) {
  return {
    id: withdrawal.id,
    sortOrder,
    date: parseDateOnly(withdrawal.date) || new Date(),
    type: storageText(withdrawal.type || ""),
    amount: decimalString(withdrawal.amount),
    withdrawnBy: storageText(withdrawal.withdrawnBy || ""),
    accountId: storageText(withdrawal.accountId),
    accountName: storageText(withdrawal.accountName || ""),
    reason: storageText(withdrawal.reason || ""),
    notes: storageText(withdrawal.notes || ""),
    createdById: existingId(withdrawal.createdBy, userIds),
    createdAt: parseDateTime(withdrawal.createdAt) || new Date(),
    accountTransactionId: (withdrawal.accountTransactionId || null) == null ? null : storageText(withdrawal.accountTransactionId || null),
  };
}

/** @param {StorageRow} account @param {number} sortOrder @returns {import("@prisma/client").Prisma.BankAccountUncheckedCreateInput & {id: string}} */
function bankAccountData(account, sortOrder) {
  return {
    id: account.id,
    sortOrder,
    name: storageText(account.name || ""),
    type: account.type === "Cashbox" ? "Cashbox" : "Bank",
    openingBalance: decimalString(account.openingBalance),
    currentBalance: decimalString(account.currentBalance),
    totalDeposits: decimalString(account.totalDeposits),
    totalWithdrawals: decimalString(account.totalWithdrawals),
    depositAdjustment: decimalString(account.depositAdjustment),
    withdrawalAdjustment: decimalString(account.withdrawalAdjustment),
    balanceAdjustment: decimalString(account.balanceAdjustment),
    active: account.active !== false,
    createdAt: parseDateTime(account.createdAt) || new Date(),
  };
}

/** @param {StorageRow} transfer @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.InternalTransferUncheckedCreateInput & {id: string}} */
function transferData(transfer, sortOrder, userIds) {
  return {
    id: transfer.id,
    sortOrder,
    transferNumber: storageText(transfer.transferNumber),
    date: parseDateOnly(transfer.date) || new Date(),
    fromAccountId: storageText(transfer.fromAccountId),
    fromAccountName: storageText(transfer.fromAccountName || ""),
    toAccountId: storageText(transfer.toAccountId),
    toAccountName: storageText(transfer.toAccountName || ""),
    amount: decimalString(transfer.amount),
    notes: storageText(transfer.notes || ""),
    createdById: existingId(transfer.createdBy, userIds),
    createdAt: parseDateTime(transfer.createdAt) || new Date(),
    outTransactionId: (transfer.outTransactionId || null) == null ? null : storageText(transfer.outTransactionId || null),
    inTransactionId: (transfer.inTransactionId || null) == null ? null : storageText(transfer.inTransactionId || null),
  };
}

/** @param {StorageRow} log @param {number} sortOrder @param {Set<string>} userIds @returns {import("@prisma/client").Prisma.AuditLogUncheckedCreateInput & {id: string}} */
function auditLogData(log, sortOrder, userIds) {
  return {
    id: log.id,
    sortOrder,
    at: parseDateTime(log.at) || new Date(),
    userId: existingId(log.userId, userIds),
    userName: storageText(log.userName || ""),
    action: storageText(log.action || ""),
    detail: storageText(log.detail || ""),
  };
}

/** @param {StorageRow} voidRecord @returns {import("@prisma/client").Prisma.FinancialVoidUncheckedCreateInput & {id: string}} */
function financialVoidData(voidRecord) {
  if (!isStorageJson(voidRecord.snapshot) || voidRecord.snapshot === null) throw new TypeError("Invalid void snapshot");
  return {
    id: voidRecord.id,
    entityType: storageText(voidRecord.entityType),
    entityId: storageText(voidRecord.entityId),
    documentNumber: (voidRecord.documentNumber || null) == null ? null : storageText(voidRecord.documentNumber || null),
    reason: storageText(voidRecord.reason),
    snapshot: voidRecord.snapshot,
    voidedById: (voidRecord.voidedById || null) == null ? null : storageText(voidRecord.voidedById || null),
    voidedByName: (voidRecord.voidedByName || null) == null ? null : storageText(voidRecord.voidedByName || null),
    voidedAt: parseDateTime(voidRecord.voidedAt) || new Date(),
  };
}

/** @param {import("@prisma/client").SaleItem} row */
function saleItemToJson(row) {
  return {
    medicineId: row.medicineId,
    name: row.name,
    sku: row.sku || "",
    batch: row.batch || "",
    productionDate: toDateOnly(row.productionDate),
    expiry: toDateOnly(row.expiry),
    quantity: row.quantity,
    unitPrice: decimalNumber(row.unitPrice),
    unitCost: row.unitCost === null ? null : decimalNumber(row.unitCost),
    lineTotal: decimalNumber(row.lineTotal),
    ...(row.kind === "BONUS" ? { isBonus: true } : {}),
  };
}

/** @param {import("@prisma/client").DeliveryReceiptItem} row */
function deliveryItemToJson(row) {
  return {
    medicineId: row.medicineId || "",
    name: row.name,
    batch: row.batch || "",
    expiry: toDateOnly(row.expiry),
    quantity: row.quantity,
    ...(row.kind === "BONUS" ? { isBonus: true } : {}),
  };
}

async function markPostgresImportValidated(prisma, details) {
  await prisma.migrationState.upsert({
    where: { key: MIGRATION_READY_KEY },
    create: { key: MIGRATION_READY_KEY, active: true, value: details || {} },
    update: { active: true, value: details || {} },
  });
}

async function markPostgresImportInvalid(prisma, details) {
  await prisma.migrationState.upsert({
    where: { key: MIGRATION_READY_KEY },
    create: { key: MIGRATION_READY_KEY, active: false, value: details || {} },
    update: { active: false, value: details || {} },
  });
}

/** @returns {Record<import("@prisma/client").UserRole, string[]>} */
function defaultFeatureVisibility() {
  return {
    Admin: [],
    Manager: [],
    Pharmacist: [],
    Sales: [],
    Accountant: [],
  };
}

/** @template T @template {keyof T} K @param {T[]} rows @param {K} key @returns {Map<T[K], T[]>} */
function groupBy(rows, key) {
  const grouped = new Map();
  for (const row of rows) {
    const value = row[key];
    const group = grouped.get(value);
    if (group) group.push(row);
    else grouped.set(value, [row]);
  }
  return grouped;
}

/** @param {unknown} id @param {Set<string>} ids */
function existingId(id, ids) {
  return typeof id === "string" && ids.has(id) ? id : null;
}

/** @param {unknown} value @returns {import("@prisma/client").PaymentStatus} */
function toPaymentStatus(value) {
  if (value === "Paid") return "Paid";
  if (value === "Partially Paid" || value === "PartiallyPaid") return "PartiallyPaid";
  return "Unpaid";
}

/** @param {import("@prisma/client").PaymentStatus} value */
function fromPaymentStatus(value) {
  return value === "PartiallyPaid" ? "Partially Paid" : value || "Unpaid";
}

/** @param {unknown} value */
function parseDateTime(value) {
  if (!value || (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date))) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** @param {unknown} value */
function parseDateOnly(value) {
  if (!value) return null;
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** @param {string | Date | null | undefined} value */
function toIso(value) {
  return value ? new Date(value).toISOString() : undefined;
}

/** @param {string | Date | null | undefined} value */
function toDateOnly(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

/** @param {unknown} value */
function decimalString(value) {
  return formatMoney(value);
}

/** @param {unknown} value */
function percentageString(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toFixed(2) : "0.00";
}

/** @param {unknown} value */
function decimalStringOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  return decimalString(value);
}

/** @param {import("@prisma/client").Prisma.Decimal | number | string | null | undefined} value */
function decimalNumber(value) {
  return Number(value || 0);
}

/** @param {import("@prisma/client").Prisma.Decimal | number | string | null | undefined} value */
function decimalNumberOrUndefined(value) {
  if (value === null || value === undefined) return undefined;
  return decimalNumber(value);
}

/** @template {object} T @param {T} source @returns {T} */
function cleanUndefined(source) {
  const result = { ...source };
  for (const key in result) {
    if (result[key] === undefined) delete result[key];
  }
  return result;
}

module.exports = {
  MIGRATION_READY_KEY,
  createPostgresStore,
  loadDatabaseFromPostgres,
  persistDatabaseChanges,
  initializeEmptyPostgresDatabase,
  reserveIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey,
  markPostgresImportValidated,
  markPostgresImportInvalid,
};
