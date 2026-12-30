"use strict";
const { calculatePayables, supplierStatement } = require("./payables");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const iso = date => date ? date.toISOString().slice(0, 10) : null;
const dbDate = value => new Date(`${dateOnly(value)}T00:00:00Z`);
const sourceHref = (type, id) => `/api/payables/sources/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
const increaseKinds = new Set(["invoice", "credit-adjustment"]);
function validateQuery(action, input) {
  const keys = action === "configuration" || action === "source" ? [] : action === "statement" ? ["from", "to"] : action === "reconciliation" ? ["asOf"] : ["asOf", "supplierId"];
  if (!input || typeof input !== "object" || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported payables filter");
  if (action === "statement") {
    dateOnly(input.from); dateOnly(input.to); if (input.from > input.to) throw fail("Statement start must precede end");
  } else if (!["configuration", "source"].includes(action)) dateOnly(input.asOf);
  if (input.supplierId) assertRecordId(input.supplierId, "Supplier id");
}
async function loadReferences(tx, asOf, supplierId) {
  const rows = await tx.payableDocument.findMany({ where: { date: { lte: dbDate(asOf) }, ...(supplierId ? { supplierId } : {}) },
    include: { journalEntry: { select: { status: true, sourceSnapshot: true, reversal: { select: { id: true, status: true, postingDate: true } } } } }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const documents = rows.filter(row => row.journalEntry.status === "posted").map(({ journalEntry, ...row }) => ({ ...row, amount: row.amount.toFixed(3), date: iso(row.date), dueDate: iso(row.dueDate),
    reversedOn: journalEntry.reversal?.status === "posted" ? iso(journalEntry.reversal.postingDate) : null,
    reversalJournalId: journalEntry.reversal?.status === "posted" ? journalEntry.reversal.id : null,
    journalHref: `/api/journals/${encodeURIComponent(row.journalEntryId)}`, sourceHref: sourceHref(row.sourceType, row.sourceId) }));
  const records = await tx.payableAllocationEvent.findMany({ where: { date: { lte: dbDate(asOf) }, ...(supplierId ? { payment: { supplierId } } : {}) }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const allocations = records.map(row => ({ ...row, amount: row.amount.toFixed(3), date: iso(row.date), derived: false }));
  const invoices = new Map(documents.filter(row => row.sourceType === "purchase").map(row => [row.sourceId, row]));
  for (const payment of documents.filter(row => row.sourceType === "supplier-payment")) {
    const invoice = invoices.get(payment.invoiceSourceId);
    if (invoice && invoice.supplierId === payment.supplierId) allocations.push({ id: `legacy:${payment.id}`, paymentId: payment.id, invoiceId: invoice.id,
      amount: payment.amount, date: payment.date > invoice.date ? payment.date : invoice.date, derived: true, relationship: "SupplierPayment.purchaseId" });
  }
  return { documents, allocations };
}
async function legacyCoverage(tx, asOf, documents, supplierId) {
  const [purchases, sourcePayments, voids, cashPurchases] = await Promise.all([
    tx.purchase.findMany({ where: { date: { lte: dbDate(asOf) }, ...(supplierId ? { supplierId } : {}) }, include: { supplierPayments: true }, orderBy: { id: "asc" } }),
    tx.supplierPayment.findMany({ where: { date: { lte: dbDate(asOf) }, ...(supplierId ? { supplierId } : {}) }, include: { purchase: { select: { date: true, supplierId: true } } }, orderBy: { id: "asc" } }),
    tx.financialVoid.findMany({ where: { entityType: { in: ["purchase", "supplier-payment"] }, ...(supplierId ? { snapshot: { path: ["supplierId"], equals: supplierId } } : {}) }, select: { entityType: true, entityId: true } }),
    tx.purchaseAccountingWorkflow.findMany({ where: { kind: "invoice", mode: "cash", status: "posted", recognitionDate: { lte: dbDate(asOf) }, ...(supplierId ? { supplierId } : {}) }, include: { journalEntry: { select: { reversal: { select: { status: true, postingDate: true } } } } } }),
  ]);
  // Recognized cash purchases and their payments are outside the AP subledger.
  const recognizedCash = new Map(cashPurchases.filter(row => row.journalEntry.reversal?.status !== "posted" || iso(row.journalEntry.reversal.postingDate) > asOf).map(row => [row.purchaseId, row]));
  const refs = new Map(documents.map(row => [`${row.sourceType}:${row.sourceId}`, row]));
  const issues = [];
  const invoiceKeys = new Map();
  for (const purchase of purchases) {
    const number = purchase.invoiceNumber?.trim().toUpperCase();
    if (number) {
      const key = JSON.stringify([purchase.supplierId, number]);
      invoiceKeys.set(key, (invoiceKeys.get(key) || 0) + 1);
    }
  }
  let invoiceTotal = 0n, paidTotal = 0n, unlinkedInvoiceTotal = 0n, unlinkedPaymentTotal = 0n, cashInvoiceTotal = 0n, cashPaymentTotal = 0n;
  const invoices = purchases.map(purchase => {
    const total = decimalUnits(purchase.total.toFixed(3)), cash = recognizedCash.get(purchase.id); if (cash) cashInvoiceTotal += total; else invoiceTotal += total;
    const received = purchase.supplierPayments.filter(p => iso(p.date) <= asOf && p.supplierId === purchase.supplierId).reduce((sum, p) => sum + decimalUnits(p.amount.toFixed(3)), 0n);
    const allPaid = purchase.supplierPayments.reduce((sum, p) => sum + decimalUnits(p.amount.toFixed(3)), 0n);
    const linked = refs.get(`purchase:${purchase.id}`);
    if (!linked && !cash) unlinkedInvoiceTotal += total;
    if (!purchase.invoiceNumber?.trim()) issues.push({ type: "missing-supplier-invoice-number", sourceId: purchase.id });
    else if (invoiceKeys.get(JSON.stringify([purchase.supplierId, purchase.invoiceNumber.trim().toUpperCase()])) > 1) issues.push({ type: "ambiguous-supplier-invoice-number", sourceId: purchase.id });
    if (!linked?.dueDate && !cash) issues.push({ type: "missing-reviewed-due-date", sourceId: purchase.id });
    if (cash && received + decimalUnits(cash.discountAmount.toFixed(3)) !== total) issues.push({ type: "cash-purchase-operational-payment-gap", sourceId: purchase.id });
    if (cash && (cash.supplierId !== purchase.supplierId || decimalUnits(cash.grossAmount.toFixed(3)) !== total)) issues.push({ type: "cash-purchase-source-snapshot-difference", sourceId: purchase.id });
    if (allPaid !== decimalUnits(purchase.paidAmount.toFixed(3)) || total - allPaid !== decimalUnits(purchase.remainingBalance.toFixed(3))) issues.push({ type: "cached-balance-mismatch", sourceId: purchase.id });
    if (received > total) issues.push({ type: "overpaid-invoice", sourceId: purchase.id });
    if (linked && (linked.supplierId !== purchase.supplierId || decimalUnits(linked.amount) !== total)) issues.push({ type: "invoice-snapshot-difference", sourceId: purchase.id });
    return { id: purchase.id, supplierId: purchase.supplierId, invoiceNumber: purchase.invoiceNumber, date: iso(purchase.date), dueDate: linked?.dueDate || null,
      total: formatUnits(total), paid: formatUnits(received), remaining: formatUnits(total - received), apDocumentId: linked?.id || null, ...(cash ? { cashPurchaseWorkflowId: cash.id, accountingSettlement: "direct-cash-outside-AP" } : {}), sourceHref: sourceHref("purchase", purchase.id) };
  });
  const payments = sourcePayments.map(payment => {
    const amount = decimalUnits(payment.amount.toFixed(3)), cash = recognizedCash.get(payment.purchaseId); if (cash) cashPaymentTotal += amount; else paidTotal += amount;
    const linked = refs.get(`supplier-payment:${payment.id}`);
    if (!linked && !cash) unlinkedPaymentTotal += amount;
    if (payment.supplierId !== payment.purchase.supplierId) issues.push({ type: "cross-supplier-payment", sourceId: payment.id });
    if (iso(payment.date) < iso(payment.purchase.date)) issues.push({ type: "pre-invoice-payment", sourceId: payment.id });
    if (linked && (linked.supplierId !== payment.supplierId || decimalUnits(linked.amount) !== amount)) issues.push({ type: "payment-snapshot-difference", sourceId: payment.id });
    return { id: payment.id, invoiceId: payment.purchaseId, supplierId: payment.supplierId, amount: formatUnits(amount), date: iso(payment.date), apDocumentId: linked?.id || null, ...(cash ? { cashPurchaseWorkflowId: cash.id, accountingSettlement: "included-in-direct-cash-purchase" } : {}), sourceHref: sourceHref("supplier-payment", payment.id) };
  });
  const voidKeys = new Set(voids.map(row => `${row.entityType}:${row.entityId}`));
  const liveKeys = new Set([...purchases.map(row => `purchase:${row.id}`), ...payments.map(row => `supplier-payment:${row.id}`)]);
  for (const doc of documents) {
    const key = `${doc.sourceType}:${doc.sourceId}`;
    if (["purchase", "supplier-payment"].includes(doc.sourceType) && !liveKeys.has(key) && !voidKeys.has(key)) issues.push({ type: "source-not-present-in-current-as-of-records", sourceId: doc.sourceId });
    if (voidKeys.has(key) && (!doc.reversedOn || doc.reversedOn > asOf)) issues.push({ type: "voided-source-with-unreversed-journal", sourceId: doc.sourceId });
  }
  return { basis: "current-operational-records-filtered-by-document-date", invoices, payments, issues,
    totals: { invoiced: formatUnits(invoiceTotal), paid: formatUnits(paidTotal), balance: formatUnits(invoiceTotal - paidTotal), unlinkedInvoiceAmount: formatUnits(unlinkedInvoiceTotal), unlinkedPaymentAmount: formatUnits(unlinkedPaymentTotal) },
    unlinkedInvoiceCount: invoices.filter(row => !row.apDocumentId && !row.cashPurchaseWorkflowId).length, unlinkedPaymentCount: payments.filter(row => !row.apDocumentId && !row.cashPurchaseWorkflowId).length,
    directCashPurchases: { invoiceCount: recognizedCash.size, grossAmount: formatUnits(cashInvoiceTotal), includedOperationalPayments: formatUnits(cashPaymentTotal), basis: "recognized-direct-cash-excluded-from-payables" },
    archivedSourceCount: voids.length, historicalVoidReconstruction: false, dueDateProvenance: "not-present-on-operational-purchase-reviewed-in-accounting" };
}
async function supplierInfo(tx, id, documents) {
  const supplier = await tx.supplier.findUnique({ where: { id }, select: { id: true, name: true } });
  if (supplier) return { ...supplier, archived: false };
  const snapshot = documents.find(row => row.supplierId === id);
  if (!snapshot) throw fail("Supplier not found", 404);
  return { id, name: snapshot.supplierName, archived: true };
}
async function readSource(tx, type, id) {
  if (typeof id !== "string" || !id.trim() || id.length > 160) throw fail("Invalid source id");
  if (["purchase", "supplier-payment"].includes(type)) {
    const source = type === "purchase" ? await tx.purchase.findUnique({ where: { id }, include: { medicine: true } }) : await tx.supplierPayment.findUnique({ where: { id } });
    if (source) return { type, id, basis: "current-operational-record", source };
    const archived = await tx.financialVoid.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } } });
    if (archived) return { type, id, basis: "voided-operational-snapshot", source: archived.snapshot, voidedAt: archived.voidedAt };
  }
  if (["purchase", "supplier-payment", "ap-payment", "ap-debit-note", "ap-adjustment"].includes(type)) {
    const doc = await tx.payableDocument.findUnique({ where: { sourceType_sourceId: { sourceType: type, sourceId: id } }, include: { journalEntry: { select: { sourceSnapshot: true } } } });
    if (doc) return { type, id, basis: ["purchase", "supplier-payment"].includes(type) ? "immutable-journal-snapshot-missing-operational-source" : "immutable-journal-snapshot", source: doc.journalEntry.sourceSnapshot, journalHref: `/api/journals/${encodeURIComponent(doc.journalEntryId)}` };
  }
  throw fail("Payable source not found", 404);
}
async function readPayables(prisma, action, input, id, sourceType) {
  validateQuery(action, input);
  if (action === "statement") assertRecordId(id, "Supplier id");
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [clock] = await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
    const context = { currency: "LYD", precision: 3, balanceConvention: "credit-positive", generatedAt: clock.generatedAt, basis: "approved-posted-ap-references" };
    if (action === "source") return { ...context, ...await readSource(tx, sourceType, id) };
    const control = await tx.payableControl.findUnique({ where: { companyId: "default" }, include: { account: true } });
    const configured = Boolean(control);
    if (action === "configuration") return { ...context, configured, control };
    const asOf = action === "statement" ? input.to : input.asOf;
    const supplierId = action === "statement" ? id : input.supplierId;
    const { documents, allocations } = await loadReferences(tx, asOf, supplierId);
    if (action === "statement") return { ...context, configured, supplier: await supplierInfo(tx, id, documents),
      ...supplierStatement({ documents, supplierId: id, from: input.from, to: input.to }),
      settlement: calculatePayables({ documents, allocations, asOf }), allocations,
      legacyCoverage: await legacyCoverage(tx, asOf, documents, id) };
    if (supplierId) await supplierInfo(tx, supplierId, documents);
    if (action === "legacy") return { ...context, configured, asOf, legacyCoverage: await legacyCoverage(tx, asOf, documents, supplierId) };
    const report = calculatePayables({ documents, allocations, asOf });
    if (action === "aging") {
      const legacy = await legacyCoverage(tx, asOf, documents, supplierId);
      return { ...context, configured, ...report, legacyCoverage: legacy,
        legacyCoverageComplete: legacy.unlinkedInvoiceCount === 0 && legacy.unlinkedPaymentCount === 0 && legacy.issues.length === 0 && legacy.archivedSourceCount === 0 };
    }
    if (action !== "reconciliation") throw fail("Unknown payables report", 404);
    const legacy = await legacyCoverage(tx, asOf, documents);
    const supplierTotals = new Map();
    const attributed = new Set();
    let independentMovement = 0n;
    for (const doc of documents) {
      if (!supplierTotals.has(doc.supplierId)) supplierTotals.set(doc.supplierId, 0n);
      attributed.add(doc.journalEntryId);
      if (doc.reversedOn && doc.reversedOn <= asOf) { attributed.add(doc.reversalJournalId); continue; }
      const signed = decimalUnits(doc.amount) * (increaseKinds.has(doc.kind) ? 1n : -1n);
      supplierTotals.set(doc.supplierId, (supplierTotals.get(doc.supplierId) || 0n) + signed);
      if (!["purchase", "supplier-payment"].includes(doc.sourceType)) independentMovement += signed;
    }
    const movements = configured ? await tx.$queryRaw`
      SELECT j.id, j."journalNumber", j."sourceType", j."sourceId", sum(l.debit)::text AS debit, sum(l.credit)::text AS credit
      FROM "JournalLine" l JOIN "JournalEntry" j ON j.id = l."journalEntryId"
      WHERE l."accountId" = ${control.accountId} AND j.status = 'posted' AND j."postingDate" <= ${asOf}::date
      GROUP BY j.id ORDER BY j.id` : [];
    const gl = movements.reduce((sum, row) => sum + decimalUnits(row.credit) - decimalUnits(row.debit), 0n);
    const unattributed = movements.filter(row => !attributed.has(row.id)).map(row => ({ ...row, journalHref: `/api/journals/${encodeURIComponent(row.id)}` }));
    const difference = decimalUnits(report.balance) - gl;
    const bridgeDifference = decimalUnits(report.balance) - decimalUnits(legacy.totals.balance) - independentMovement;
    const postedScopeReconciled = configured && difference === 0n && unattributed.length === 0;
    return { ...context, configured, asOf, controlAccountId: control?.accountId || null, supplierBalances: [...supplierTotals].map(([supplierId, balance]) => ({ supplierId, balance: formatUnits(balance) })),
      postedApBalance: report.balance, generalLedgerBalance: configured ? formatUnits(gl) : null, difference: configured ? formatUnits(difference) : null,
      postedScopeReconciled, fullyReconciled: postedScopeReconciled && legacy.unlinkedInvoiceCount === 0 && legacy.unlinkedPaymentCount === 0 && legacy.issues.length === 0 && legacy.archivedSourceCount === 0 && bridgeDifference === 0n,
      operationalBridge: { balance: legacy.totals.balance, independentApMovement: formatUnits(independentMovement), difference: formatUnits(bridgeDifference) },
      unattributedJournals: unattributed, legacyCoverage: legacy };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
module.exports = { readPayables, loadReferences, loadLegacyPayableCoverage: legacyCoverage };
