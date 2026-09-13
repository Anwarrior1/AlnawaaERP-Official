const {
  cloneJson,
  normalizeDatabase,
  countJsonRecords,
} = require("./json-normalize");

const MIGRATION_READY_KEY = "postgres_import_validated";

function createPostgresStore(prisma) {
  return {
    kind: "postgres",
    async isReady() {
      const state = await prisma.migrationState.findUnique({ where: { key: MIGRATION_READY_KEY } });
      return Boolean(state?.active);
    },
    async loadDatabase() {
      return loadDatabaseFromPostgres(prisma);
    },
    async saveDatabase(nextDb, previousDb, options) {
      return persistDatabaseChanges(prisma, nextDb, previousDb, options);
    },
    async findIdempotency({ userId, method, path, key, requestHash, legacyEmptyBodyHash }) {
      const existing = await prisma.idempotencyKey.findUnique({
        where: { userId_method_path_key: { userId, method, path, key } },
      });
      if (!existing) return null;
      // Older parsers hashed an actually empty body as canonical {}. Only a
      // verified zero-byte request may replay that historical identity. New
      // records distinguish it from an explicit JSON object.
      if (existing.requestHash !== requestHash && existing.requestHash !== legacyEmptyBodyHash) {
        const error = new Error("This request key cannot be reused for a different operation.");
        error.statusCode = 409;
        throw error;
      }
      if (existing.status !== "completed") throw idempotencyUncertainError();
      return existing;
    },
    async reserveIdempotency(input) {
      return reserveIdempotencyKey(prisma, input);
    },
    async completeIdempotency(id, responseCode, responseBody) {
      return completeIdempotencyKey(prisma, id, responseCode, responseBody);
    },
    async releaseIdempotency(id) {
      return releaseIdempotencyKey(prisma, id);
    },
    async createSession(input) {
      return createPersistentSession(prisma, input);
    },
    async getSession(tokenHash) {
      return prisma.session.findUnique({ where: { tokenHash } });
    },
    async revokeSession(tokenHash) {
      return prisma.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
    },
    async revokeUserSessions(userId) {
      return prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    },
    async revokeAllSessionsExcept(tokenHash) {
      return prisma.session.updateMany({ where: { tokenHash: { not: tokenHash }, revokedAt: null }, data: { revokedAt: new Date() } });
    },
  };
}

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
  ]);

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

async function persistDatabaseChanges(prisma, sourceDb, previousDb, options = {}) {
  const db = normalizeDatabase(cloneJson(sourceDb));
  const previous = normalizeDatabase(cloneJson(previousDb));
  const expectedRevision = Number(previous.settings.storageRevision || 1);
  const userIds = new Set(db.users.map((user) => user.id));
  const counts = countJsonRecords(db);
  let idempotencyOutcome = null;

  await prisma.$transaction(async (tx) => {
    let idempotency = null;
    if (options.idempotency) {
      idempotency = await reserveIdempotencyKey(tx, options.idempotency, { markUncertain: true });
      if (idempotency.state === "completed" || idempotency.state === "uncertain") {
        idempotencyOutcome = idempotency;
        return;
      }
    }
    const claimed = await tx.companySettings.updateMany({
      where: { id: "default", storageRevision: expectedRevision },
      data: { storageRevision: { increment: 1 } },
    });
    if (claimed.count !== 1) throw storageConflictError();

    await deleteRemovedRecords(tx, "deliveryReceiptItem", deliveryItemRows(db), deliveryItemRows(previous));
    await deleteRemovedRecords(tx, "saleItem", saleItemRowsForDatabase(db), saleItemRowsForDatabase(previous));
    await deleteRemovedRecords(tx, "partnerProductLink", db.partnerProductLinks, previous.partnerProductLinks);
    await deleteRemovedRecords(tx, "customerPayment", db.customerPayments, previous.customerPayments);
    await deleteRemovedRecords(tx, "supplierPayment", db.supplierPayments, previous.supplierPayments);
    await deleteRemovedRecords(tx, "salaryPayment", db.salaryPayments, previous.salaryPayments);
    await deleteRemovedRecords(tx, "internalTransfer", db.internalTransfers, previous.internalTransfers);
    await deleteRemovedRecords(tx, "expense", db.expenses, previous.expenses);
    await deleteRemovedRecords(tx, "withdrawal", db.withdrawals, previous.withdrawals);
    await deleteRemovedRecords(tx, "deliveryReceipt", db.deliveryReceipts, previous.deliveryReceipts);
    await deleteRemovedRecords(tx, "purchase", db.purchases, previous.purchases);
    await deleteRemovedRecords(tx, "sale", db.sales, previous.sales);
    // Account movements are immutable in normal operation. The two explicitly
    // authorized maintenance operations (signed restore/reset) may replace
    // them only inside this same serializable transaction and only after every
    // source record that references them has been removed.
    if (options.allowDestructiveFinancialHistoryReplace === true) {
      await deleteRemovedRecords(tx, "accountTransaction", db.accountTransactions, previous.accountTransactions);
    }
    await deleteRemovedRecords(tx, "medicine", db.medicines, previous.medicines);
    await deleteRemovedRecords(tx, "partner", db.partners, previous.partners);
    await deleteRemovedRecords(tx, "supplier", db.suppliers, previous.suppliers);
    await deleteRemovedRecords(tx, "customer", db.customers, previous.customers);
    await deleteRemovedRecords(tx, "medicalRep", db.medicalReps, previous.medicalReps);
    await deleteRemovedRecords(tx, "vendor", db.vendors, previous.vendors);
    await deleteRemovedRecords(tx, "bankAccount", db.bankAccounts, previous.bankAccounts);

    await tx.companySettings.update({ where: { id: "default" }, data: settingsData(db.settings) });
    await syncKeyedSettings(tx, db);
    await syncIdRecords(tx, "user", db.users, previous.users, (row, sortOrder) => userData(row, sortOrder));
    await syncIdRecords(tx, "supplier", db.suppliers, previous.suppliers, (row, sortOrder) => supplierData(row, sortOrder));
    await syncIdRecords(tx, "medicalRep", db.medicalReps, previous.medicalReps, (row, sortOrder) => medicalRepData(row, sortOrder));
    await syncIdRecords(tx, "customer", db.customers, previous.customers, (row, sortOrder) => customerData(row, sortOrder));
    await syncIdRecords(tx, "partner", db.partners, previous.partners, (row, sortOrder) => partnerData(row, sortOrder));
    await syncIdRecords(tx, "vendor", db.vendors, previous.vendors, (row, sortOrder) => vendorData(row, sortOrder));
    await syncIdRecords(tx, "bankAccount", db.bankAccounts, previous.bankAccounts, (row, sortOrder) => bankAccountData(row, sortOrder));
    await syncIdRecords(tx, "medicine", db.medicines, previous.medicines, (row, sortOrder) => medicineData(row, sortOrder));
    await syncIdRecords(tx, "partnerProductLink", db.partnerProductLinks, previous.partnerProductLinks, (row, sortOrder) => partnerProductLinkData(row, sortOrder));
    await syncIdRecords(tx, "purchase", db.purchases, previous.purchases, (row, sortOrder) => purchaseData(row, sortOrder, userIds));
    await syncIdRecords(tx, "sale", db.sales, previous.sales, (row, sortOrder) => saleData(row, sortOrder, userIds));
    await syncIdRecords(tx, "saleItem", saleItemRowsForDatabase(db), saleItemRowsForDatabase(previous), (row) => row, { trackSortOrder: false });
    await syncIdRecords(tx, "accountTransaction", db.accountTransactions, previous.accountTransactions, (row, sortOrder) => accountTransactionData(row, sortOrder, userIds));
    await syncIdRecords(tx, "customerPayment", db.customerPayments, previous.customerPayments, (row, sortOrder) => customerPaymentData(row, sortOrder, userIds));
    await syncIdRecords(tx, "supplierPayment", db.supplierPayments, previous.supplierPayments, (row, sortOrder) => supplierPaymentData(row, sortOrder, userIds));
    await syncIdRecords(tx, "deliveryReceipt", db.deliveryReceipts, previous.deliveryReceipts, (row, sortOrder) => deliveryReceiptData(row, sortOrder, userIds));
    await syncIdRecords(tx, "deliveryReceiptItem", deliveryItemRows(db), deliveryItemRows(previous), (row) => row, { trackSortOrder: false });
    await syncIdRecords(tx, "expense", db.expenses, previous.expenses, (row, sortOrder) => expenseData(row, sortOrder, userIds));
    await syncIdRecords(tx, "salaryPayment", db.salaryPayments, previous.salaryPayments, (row, sortOrder) => salaryData(row, sortOrder, userIds));
    await syncIdRecords(tx, "withdrawal", db.withdrawals, previous.withdrawals, (row, sortOrder) => withdrawalData(row, sortOrder, userIds));
    await syncIdRecords(tx, "internalTransfer", db.internalTransfers, previous.internalTransfers, (row, sortOrder) => transferData(row, sortOrder, userIds));
    await appendOnlyRecords(tx, "auditLog", db.auditLogs, previous.auditLogs, (row, sortOrder) => auditLogData(row, sortOrder, userIds));
    await appendOnlyRecords(tx, "financialVoid", db.financialVoids || [], previous.financialVoids || [], financialVoidData);
    // Remove users only after their dependent writes. Existing SetNull foreign
    // keys retain financial/audit records; sessions are revoked atomically below.
    await deleteRemovedRecords(tx, "user", db.users, previous.users);
    await applySessionChanges(tx, options.sessionChanges);
    if (idempotency) {
      await completeIdempotencyKey(tx, idempotency.id, options.idempotency.responseCode, options.idempotency.responseBody);
    }
  }, { timeout: 30_000, maxWait: 10_000, isolationLevel: "Serializable" }).catch((error) => {
    // A competing worker may commit after our read-only replay lookup. A
    // serialization failure rolls back all work, so reload and return a retryable
    // conflict; the original key will then find the winner's completed response.
    if (error?.code === "P2034") throw storageConflictError();
    throw error;
  });

  if (idempotencyOutcome?.state === "completed") throw idempotencyReplayError(idempotencyOutcome);
  if (idempotencyOutcome?.state === "uncertain") throw idempotencyUncertainError();

  return { counts, storageRevision: expectedRevision + 1 };
}

async function initializeEmptyPostgresDatabase(prisma, sourceDb) {
  const db = normalizeDatabase(cloneJson(sourceDb));
  const userIds = new Set(db.users.map((user) => user.id));
  const counts = countJsonRecords(db);

  await prisma.$transaction(async (tx) => {
    const existing = await Promise.all([
      tx.companySettings.count(), tx.user.count(), tx.sale.count(), tx.purchase.count(), tx.accountTransaction.count(),
    ]);
    if (existing.some(Boolean)) throw new Error("PostgreSQL is not empty; JSON import refuses to overwrite existing production data.");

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

    // Verify the value-level round trip before this import transaction commits.
    // A count-only check would accept a same-count payment, stock, or ledger
    // corruption. Requiring the module lazily avoids a load-time circular
    // dependency while keeping the comparison implementation shared with the
    // read-only post-import validation command.
    const imported = await loadDatabaseFromPostgres(tx);
    const { compareDatabaseContent, compareFinancialAggregates } = require("./import-validation");
    const contentMismatches = compareDatabaseContent(db, imported);
    const aggregateMismatches = compareFinancialAggregates(db, imported);
    if (contentMismatches.length || aggregateMismatches.length) {
      throw new Error(`JSON import value validation failed (${contentMismatches.length} record mismatch groups, ${aggregateMismatches.length} aggregate mismatches).`);
    }
  }, { timeout: 60_000, maxWait: 10_000, isolationLevel: "Serializable" });

  return { counts, storageRevision: Number(db.settings.storageRevision || 1) };
}

async function createManyIfAny(model, data) {
  if (!data.length) return;
  await model.createMany({ data });
}

async function deleteRemovedRecords(tx, modelName, currentRows, previousRows) {
  const currentIds = new Set((currentRows || []).map((row) => row.id));
  const removedIds = (previousRows || []).filter((row) => !currentIds.has(row.id)).map((row) => row.id);
  if (removedIds.length) await tx[modelName].deleteMany({ where: { id: { in: removedIds } } });
}

async function syncIdRecords(tx, modelName, currentRows, previousRows, dataForRow, options = {}) {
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
    await tx[modelName].upsert({ where: { id }, create: data, update });
  }
}

async function appendOnlyRecords(tx, modelName, currentRows, previousRows, dataForRow) {
  const before = new Set((previousRows || []).map((row) => row.id));
  const appended = currentRows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !before.has(row.id))
    .map(({ row, index }) => dataForRow(row, index));
  await createManyIfAny(tx[modelName], appended);
}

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

function hiddenFeatureRows(db) {
  return Object.entries(db.featureVisibility || {}).flatMap(([role, features]) =>
    (Array.isArray(features) ? features : []).map((featureKey) => ({ role, featureKey }))
  );
}

function saleItemRowsForDatabase(db) {
  return db.sales.flatMap((sale) => saleItemRows(sale));
}

function deliveryItemRows(db) {
  return db.deliveryReceipts.flatMap((receipt) => deliveryReceiptItemRows(receipt));
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function storageConflictError() {
  const error = new Error("The data changed on another ERP instance. Reload and retry the operation.");
  error.statusCode = 409;
  error.code = "STORAGE_CONFLICT";
  error.reloadDatabase = true;
  return error;
}

async function reserveIdempotencyKey(prisma, { userId, method, path, key, requestHash }, options = {}) {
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
    const conflict = new Error("This request key cannot be reused for a different operation.");
    conflict.statusCode = 409;
    throw conflict;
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
  const duplicate = new Error("This request is already being processed. Please wait before retrying.");
  duplicate.statusCode = 409;
  throw duplicate;
}

async function completeIdempotencyKey(prisma, id, responseCode, responseBody) {
  await prisma.idempotencyKey.updateMany({
    where: { id, status: "processing" },
    data: {
      status: "completed",
      responseCode: Number(responseCode || 200),
      responseBody: responseBody === undefined ? null : responseBody,
      completedAt: new Date(),
    },
  });
}

async function releaseIdempotencyKey(prisma, id) {
  // Retained for backward-compatible callers. It intentionally does not
  // delete a reservation: deleting unresolved work could permit duplicate
  // financial execution after a process/network failure.
  await prisma.idempotencyKey.updateMany({
    where: { id, status: "processing" },
    data: { status: "uncertain", uncertainAt: new Date() },
  });
}

async function createPersistentSession(prisma, { tokenHash, userId, expiresAt, maxPerUser = 5 }) {
  await prisma.$transaction(async (tx) => {
    await createPersistentSessionInTransaction(tx, { tokenHash, userId, expiresAt, maxPerUser });
  }, { timeout: 10_000, maxWait: 5_000, isolationLevel: "Serializable" });
}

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

function idempotencyReplayError(record) {
  const error = new Error("An identical completed request is being replayed.");
  error.code = "IDEMPOTENCY_REPLAY";
  error.reloadDatabase = true;
  error.responseCode = record.responseCode || 200;
  error.responseBody = record.responseBody || { ok: true };
  return error;
}

function idempotencyUncertainError() {
  const error = new Error("This request has an unresolved processing record and must be reconciled before it can be retried.");
  error.code = "IDEMPOTENCY_UNCERTAIN";
  error.statusCode = 409;
  return error;
}

function settingsData(settings) {
  return {
    id: "default",
    schemaVersion: Number(settings.schemaVersion || 9),
    companyName: settings.companyName || "alnawaa",
    companySubtitle: settings.companySubtitle || "",
    companyDetails: settings.companyDetails || "",
    companyPhone: settings.companyPhone || "",
    companyPhoneAlt: settings.companyPhoneAlt || "",
    companyEmail: settings.companyEmail || "",
    companyAddress: settings.companyAddress || "",
    companyAddressArabic: settings.companyAddressArabic || "",
    currency: settings.currency || "LYD",
    bootstrapAdminConfiguredAt: parseDateTime(settings.bootstrapAdminConfiguredAt),
  };
}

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

function userData(user, sortOrder) {
  return {
    id: user.id,
    sortOrder,
    name: user.name || "",
    role: user.role || "Sales",
    email: String(user.email || "").toLowerCase(),
    status: user.status === "Suspended" ? "Suspended" : "Active",
    salt: user.salt || null,
    passwordHash: user.passwordHash || null,
    createdAt: parseDateTime(user.createdAt),
  };
}

function supplierData(supplier, sortOrder) {
  return {
    id: supplier.id,
    sortOrder,
    name: supplier.name || "",
    type: supplier.type || "Supplier",
    phone: supplier.phone || "",
    email: supplier.email || "",
    address: supplier.address || "",
    createdAt: parseDateTime(supplier.createdAt) || new Date(),
  };
}

function customerData(customer, sortOrder) {
  return {
    id: customer.id,
    sortOrder,
    name: customer.name || "",
    type: customer.type || "Customer",
    phone: customer.phone || "",
    email: customer.email || "",
    address: customer.address || "",
    creditLimit: decimalString(customer.creditLimit),
    medicalRepId: customer.medicalRepId || null,
    createdAt: parseDateTime(customer.createdAt) || new Date(),
  };
}

function medicalRepData(medicalRep, sortOrder) {
  return {
    id: medicalRep.id,
    sortOrder,
    name: medicalRep.name || "",
    phone: medicalRep.phone || "",
    territory: medicalRep.territory || "",
    createdAt: parseDateTime(medicalRep.createdAt) || new Date(),
  };
}

function partnerData(partner, sortOrder) {
  return {
    id: partner.id,
    sortOrder,
    name: partner.name || "",
    createdAt: parseDateTime(partner.createdAt) || new Date(),
  };
}

function partnerProductLinkData(link, sortOrder) {
  return {
    id: link.id,
    sortOrder,
    partnerId: link.partnerId,
    medicineId: link.medicineId,
    percentage: percentageString(link.percentage),
    createdAt: parseDateTime(link.createdAt) || new Date(),
  };
}

function vendorData(vendor, sortOrder) {
  return {
    id: vendor.id,
    sortOrder,
    name: vendor.name || "",
    phone: vendor.phone || "",
    type: vendor.type || "",
    notes: vendor.notes || "",
    active: vendor.active !== false,
    createdAt: parseDateTime(vendor.createdAt) || new Date(),
  };
}

function medicineData(medicine, sortOrder) {
  return {
    id: medicine.id,
    sortOrder,
    name: medicine.name || "",
    sku: medicine.sku || "",
    category: medicine.category || "",
    batch: medicine.batch || "",
    productionDate: parseDateOnly(medicine.productionDate),
    supplierId: medicine.supplierId,
    location: medicine.location || "",
    stock: Number(medicine.stock || 0),
    reorderLevel: Number(medicine.reorderLevel || 0),
    cost: decimalString(medicine.cost),
    price: decimalString(medicine.price),
    expiry: parseDateOnly(medicine.expiry),
    createdAt: parseDateTime(medicine.createdAt) || new Date(),
  };
}

function purchaseData(purchase, sortOrder, userIds) {
  return {
    id: purchase.id,
    sortOrder,
    invoiceNumber: purchase.invoiceNumber || "",
    date: parseDateOnly(purchase.date) || new Date(),
    supplierId: purchase.supplierId,
    medicineId: purchase.medicineId,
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

function saleData(sale, sortOrder, userIds) {
  return {
    id: sale.id,
    sortOrder,
    invoiceNumber: sale.invoiceNumber,
    date: parseDateOnly(sale.date) || new Date(),
    dueDate: parseDateOnly(sale.dueDate),
    customerId: sale.customerId,
    paymentMethod: sale.paymentMethod || "",
    total: decimalString(sale.total),
    totalPaid: decimalString(sale.totalPaid),
    remainingBalance: decimalString(sale.remainingBalance),
    paymentStatus: toPaymentStatus(sale.paymentStatus),
    deliveryStatus: sale.deliveryStatus || "Ready",
    notes: sale.notes || "",
    createdById: existingId(sale.createdBy, userIds),
    createdAt: parseDateTime(sale.createdAt) || new Date(),
    updatedById: existingId(sale.updatedBy, userIds),
    updatedAt: parseDateTime(sale.updatedAt),
  };
}

function saleItemRows(sale) {
  return [
    ...(sale.items || []).map((item, index) => saleItemData(sale.id, item, index, "NORMAL")),
    ...(sale.bonusItems || []).map((item, index) => saleItemData(sale.id, item, index, "BONUS")),
  ];
}

function saleItemData(saleId, item, index, kind) {
  const lineNo = index + 1;
  return {
    id: `${saleId}:${kind.toLowerCase()}:${lineNo}`,
    saleId,
    lineNo,
    kind,
    medicineId: item.medicineId,
    name: item.name || "",
    sku: item.sku || "",
    batch: item.batch || "",
    productionDate: parseDateOnly(item.productionDate),
    expiry: parseDateOnly(item.expiry),
    quantity: Number(item.quantity || 0),
    unitPrice: decimalString(item.unitPrice),
    unitCost: decimalString(item.unitCost),
    lineTotal: decimalString(item.lineTotal),
  };
}

function accountTransactionData(transaction, sortOrder, userIds) {
  return {
    id: transaction.id,
    sortOrder,
    accountId: transaction.accountId,
    accountName: transaction.accountName || "",
    date: parseDateOnly(transaction.date) || new Date(),
    type: transaction.type === "deposit" ? "deposit" : "withdrawal",
    source: transaction.source || "",
    sourceId: transaction.sourceId || "",
    description: transaction.description || "",
    amount: decimalString(transaction.amount),
    reversed: Boolean(transaction.reversed),
    createdById: existingId(transaction.createdBy, userIds),
    createdAt: parseDateTime(transaction.createdAt) || new Date(),
  };
}

function customerPaymentData(payment, sortOrder, userIds) {
  return {
    id: payment.id,
    sortOrder,
    receiptNumber: payment.receiptNumber,
    date: parseDateOnly(payment.date) || new Date(),
    saleId: payment.saleId,
    customerId: payment.customerId,
    invoiceNumber: payment.invoiceNumber || "",
    invoiceTotal: decimalString(payment.invoiceTotal),
    amount: decimalString(payment.amount),
    method: payment.method || "Cash",
    bankAccountId: payment.bankAccountId,
    bankAccountName: payment.bankAccountName || "",
    notes: payment.notes || "",
    receivedBy: payment.receivedBy || "",
    createdById: existingId(payment.createdBy, userIds),
    createdAt: parseDateTime(payment.createdAt) || new Date(),
    totalPaidSoFar: decimalStringOrNull(payment.totalPaidSoFar),
    remainingBalance: decimalStringOrNull(payment.remainingBalance),
    accountTransactionId: payment.accountTransactionId || null,
  };
}

function supplierPaymentData(payment, sortOrder, userIds) {
  return {
    id: payment.id,
    sortOrder,
    voucherNumber: payment.voucherNumber,
    date: parseDateOnly(payment.date) || new Date(),
    purchaseId: payment.purchaseId,
    supplierId: payment.supplierId,
    supplierName: payment.supplierName || "",
    amount: decimalString(payment.amount),
    method: payment.method || "Cash",
    bankAccountId: payment.bankAccountId,
    bankAccountName: payment.bankAccountName || "",
    notes: payment.notes || "",
    paidBy: payment.paidBy || "",
    createdById: existingId(payment.createdBy, userIds),
    createdAt: parseDateTime(payment.createdAt) || new Date(),
    totalPaidSoFar: decimalStringOrNull(payment.totalPaidSoFar),
    remainingBalance: decimalStringOrNull(payment.remainingBalance),
    accountTransactionId: payment.accountTransactionId || null,
  };
}

function deliveryReceiptData(receipt, sortOrder, userIds) {
  return {
    id: receipt.id,
    sortOrder,
    receiptNumber: receipt.receiptNumber,
    saleId: receipt.saleId,
    invoiceNumber: receipt.invoiceNumber || "",
    date: parseDateOnly(receipt.date) || new Date(),
    customerId: receipt.customerId,
    customerName: receipt.customerName || "",
    customerType: receipt.customerType || "",
    receiverName: receipt.receiverName || "",
    receiverPhone: receipt.receiverPhone || "",
    deliveryPerson: receipt.deliveryPerson || "",
    notes: receipt.notes || "",
    total: decimalString(receipt.total),
    createdById: existingId(receipt.createdBy, userIds),
    createdAt: parseDateTime(receipt.createdAt) || new Date(),
  };
}

function deliveryReceiptItemRows(receipt) {
  return [
    ...(receipt.items || []).map((item, index) => deliveryReceiptItemData(receipt.id, item, index, "NORMAL")),
    ...(receipt.bonusItems || []).map((item, index) => deliveryReceiptItemData(receipt.id, item, index, "BONUS")),
  ];
}

function deliveryReceiptItemData(deliveryReceiptId, item, index, kind) {
  const lineNo = index + 1;
  return {
    id: `${deliveryReceiptId}:${kind.toLowerCase()}:${lineNo}`,
    deliveryReceiptId,
    lineNo,
    kind,
    medicineId: item.medicineId || null,
    name: item.name || "",
    batch: item.batch || "",
    expiry: parseDateOnly(item.expiry),
    quantity: Number(item.quantity || 0),
  };
}

function expenseData(expense, sortOrder, userIds) {
  return {
    id: expense.id,
    sortOrder,
    expenseNumber: expense.expenseNumber,
    date: parseDateOnly(expense.date) || new Date(),
    categoryName: expense.category || "Other expenses",
    description: expense.description || expense.category || "Expense",
    vendorId: expense.vendorId || null,
    amount: decimalString(expense.amount),
    method: expense.method || "Cash",
    paidFromAccountId: expense.paidFromAccountId,
    paidFromAccountName: expense.paidFromAccountName || "",
    notes: expense.notes || "",
    attachmentName: expense.attachmentName || "",
    source: expense.source || "expense",
    createdById: existingId(expense.createdBy, userIds),
    createdByName: expense.createdByName || "",
    createdAt: parseDateTime(expense.createdAt) || new Date(),
    accountTransactionId: expense.accountTransactionId || null,
  };
}

function salaryData(salary, sortOrder, userIds) {
  return {
    id: salary.id,
    sortOrder,
    date: parseDateOnly(salary.date) || new Date(),
    employeeName: salary.employeeName || "",
    month: salary.month || "",
    baseSalary: decimalString(salary.baseSalary),
    deductions: decimalString(salary.deductions),
    bonuses: decimalString(salary.bonuses),
    advances: decimalString(salary.advances),
    netPaidAmount: decimalString(salary.netPaidAmount),
    method: salary.method || "Cash",
    paidFromAccountId: salary.paidFromAccountId,
    paidFromAccountName: salary.paidFromAccountName || "",
    notes: salary.notes || "",
    createdById: existingId(salary.createdBy, userIds),
    createdAt: parseDateTime(salary.createdAt) || new Date(),
    expenseId: salary.expenseId || null,
  };
}

function withdrawalData(withdrawal, sortOrder, userIds) {
  return {
    id: withdrawal.id,
    sortOrder,
    date: parseDateOnly(withdrawal.date) || new Date(),
    type: withdrawal.type || "",
    amount: decimalString(withdrawal.amount),
    withdrawnBy: withdrawal.withdrawnBy || "",
    accountId: withdrawal.accountId,
    accountName: withdrawal.accountName || "",
    reason: withdrawal.reason || "",
    notes: withdrawal.notes || "",
    createdById: existingId(withdrawal.createdBy, userIds),
    createdAt: parseDateTime(withdrawal.createdAt) || new Date(),
    accountTransactionId: withdrawal.accountTransactionId || null,
  };
}

function bankAccountData(account, sortOrder) {
  return {
    id: account.id,
    sortOrder,
    name: account.name || "",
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

function transferData(transfer, sortOrder, userIds) {
  return {
    id: transfer.id,
    sortOrder,
    transferNumber: transfer.transferNumber,
    date: parseDateOnly(transfer.date) || new Date(),
    fromAccountId: transfer.fromAccountId,
    fromAccountName: transfer.fromAccountName || "",
    toAccountId: transfer.toAccountId,
    toAccountName: transfer.toAccountName || "",
    amount: decimalString(transfer.amount),
    notes: transfer.notes || "",
    createdById: existingId(transfer.createdBy, userIds),
    createdAt: parseDateTime(transfer.createdAt) || new Date(),
    outTransactionId: transfer.outTransactionId || null,
    inTransactionId: transfer.inTransactionId || null,
  };
}

function auditLogData(log, sortOrder, userIds) {
  return {
    id: log.id,
    sortOrder,
    at: parseDateTime(log.at) || new Date(),
    userId: existingId(log.userId, userIds),
    userName: log.userName || "",
    action: log.action || "",
    detail: log.detail || "",
  };
}

function financialVoidData(voidRecord) {
  return {
    id: voidRecord.id,
    entityType: voidRecord.entityType,
    entityId: voidRecord.entityId,
    documentNumber: voidRecord.documentNumber || null,
    reason: voidRecord.reason,
    snapshot: voidRecord.snapshot,
    voidedById: voidRecord.voidedById || null,
    voidedByName: voidRecord.voidedByName || null,
    voidedAt: parseDateTime(voidRecord.voidedAt) || new Date(),
  };
}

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
    unitCost: decimalNumber(row.unitCost),
    lineTotal: decimalNumber(row.lineTotal),
    ...(row.kind === "BONUS" ? { isBonus: true } : {}),
  };
}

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

function defaultFeatureVisibility() {
  return {
    Admin: [],
    Manager: [],
    Pharmacist: [],
    Sales: [],
    Accountant: [],
  };
}

function groupBy(rows, key) {
  const grouped = new Map();
  for (const row of rows) {
    const value = row[key];
    if (!grouped.has(value)) grouped.set(value, []);
    grouped.get(value).push(row);
  }
  return grouped;
}

function existingId(id, ids) {
  return id && ids.has(id) ? id : null;
}

function toPaymentStatus(value) {
  if (value === "Paid") return "Paid";
  if (value === "Partially Paid" || value === "PartiallyPaid") return "PartiallyPaid";
  return "Unpaid";
}

function fromPaymentStatus(value) {
  return value === "PartiallyPaid" ? "Partially Paid" : value || "Unpaid";
}

function parseDateTime(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseDateOnly(value) {
  if (!value) return null;
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toIso(value) {
  return value ? new Date(value).toISOString() : undefined;
}

function toDateOnly(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function decimalString(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toFixed(3) : "0.000";
}

function percentageString(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toFixed(2) : "0.00";
}

function decimalStringOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  return decimalString(value);
}

function decimalNumber(value) {
  return Number(value || 0);
}

function decimalNumberOrUndefined(value) {
  if (value === null || value === undefined) return undefined;
  return decimalNumber(value);
}

function cleanUndefined(source) {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined));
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
