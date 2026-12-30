"use strict";
const { calculateReceivables, customerStatement } = require("./receivables");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const iso = date => date ? date.toISOString().slice(0, 10) : null;
const dbDate = value => new Date(`${dateOnly(value)}T00:00:00Z`);
const sourceHref = (type, id) => `/api/receivables/sources/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
const debitKinds = new Set(["invoice", "debit-adjustment"]);
function validateQuery(action, input) {
  const keys = action === "configuration" || action === "source" ? [] : action === "statement" ? ["from", "to"] : action === "reconciliation" ? ["asOf"] : ["asOf", "customerId"];
  if (!input || typeof input !== "object" || Object.keys(input).some(key => !keys.includes(key))) throw fail("Unsupported receivables filter");
  if (action === "statement") {
    dateOnly(input.from); dateOnly(input.to); if (input.from > input.to) throw fail("Statement start must precede end");
  } else if (!["configuration", "source"].includes(action)) dateOnly(input.asOf);
  if (input.customerId) assertRecordId(input.customerId, "Customer id");
}
async function loadReferences(tx, asOf, customerId) {
  const rows = await tx.receivableDocument.findMany({ where: { date: { lte: dbDate(asOf) }, ...(customerId ? { customerId } : {}) },
    include: { journalEntry: { select: { status: true, sourceSnapshot: true, reversal: { select: { id: true, status: true, postingDate: true } } } } }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const documents = rows.filter(row => row.journalEntry.status === "posted").map(({ journalEntry, ...row }) => ({ ...row, amount: row.amount.toFixed(3), date: iso(row.date), dueDate: iso(row.dueDate),
    reversedOn: journalEntry.reversal?.status === "posted" ? iso(journalEntry.reversal.postingDate) : null,
    reversalJournalId: journalEntry.reversal?.status === "posted" ? journalEntry.reversal.id : null,
    journalHref: `/api/journals/${encodeURIComponent(row.journalEntryId)}`, sourceHref: sourceHref(row.sourceType, row.sourceId) }));
  const records = await tx.receivableAllocation.findMany({ where: { date: { lte: dbDate(asOf) }, ...(customerId ? { credit: { customerId } } : {}) }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const additional = await tx.receivableAllocationEvent.findMany({ where: { date: { lte: dbDate(asOf) }, ...(customerId ? { credit: { customerId } } : {}) }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const allocations = [...records, ...additional].map(row => ({ ...row, amount: row.amount.toFixed(3), date: iso(row.date), derived: false }));
  const invoices = new Map(documents.filter(row => row.sourceType === "sale").map(row => [row.sourceId, row]));
  for (const receipt of documents.filter(row => row.sourceType === "customer-payment")) {
    const invoice = invoices.get(receipt.invoiceSourceId);
    if (invoice && invoice.customerId === receipt.customerId) allocations.push({ id: `legacy:${receipt.id}`, creditId: receipt.id, debitId: invoice.id,
      amount: receipt.amount, date: receipt.date > invoice.date ? receipt.date : invoice.date, derived: true, relationship: "CustomerPayment.saleId" });
  }
  return { documents, allocations };
}
async function legacyCoverage(tx, asOf, documents, customerId) {
  const [sales, payments, voids, cashSales] = await Promise.all([
    tx.sale.findMany({ where: { date: { lte: dbDate(asOf) }, ...(customerId ? { customerId } : {}) }, include: { payments: true }, orderBy: { id: "asc" } }),
    tx.customerPayment.findMany({ where: { date: { lte: dbDate(asOf) }, ...(customerId ? { customerId } : {}) }, include: { sale: { select: { date: true, customerId: true } } }, orderBy: { id: "asc" } }),
    tx.financialVoid.findMany({ where: { entityType: { in: ["sale", "customer-payment"] }, ...(customerId ? { snapshot: { path: ["customerId"], equals: customerId } } : {}) }, select: { entityType: true, entityId: true } }),
    tx.salesAccountingWorkflow.findMany({ where: { kind: "invoice", mode: "cash", status: "posted", recognitionDate: { lte: dbDate(asOf) }, ...(customerId ? { customerId } : {}) }, include: { journalEntry: { select: { reversal: { select: { status: true, postingDate: true } } } } } }),
  ]);
  // Direct cash sales have no AR journal. Classify their operational documents
  // explicitly so neither the invoice nor its receipt is counted as receivable.
  const recognizedCash = new Map(cashSales.filter(row => row.journalEntry.reversal?.status !== "posted" || iso(row.journalEntry.reversal.postingDate) > asOf).map(row => [row.saleId, row]));
  const refs = new Map(documents.map(row => [`${row.sourceType}:${row.sourceId}`, row]));
  const issues = [];
  let invoiceTotal = 0n, paidTotal = 0n, unlinkedInvoiceTotal = 0n, unlinkedPaymentTotal = 0n, cashInvoiceTotal = 0n, cashPaymentTotal = 0n;
  const invoices = sales.map(sale => {
    const total = decimalUnits(sale.total.toFixed(3)), cash = recognizedCash.get(sale.id);
    if (cash) cashInvoiceTotal += total; else invoiceTotal += total;
    const received = sale.payments.filter(p => iso(p.date) <= asOf && p.customerId === sale.customerId).reduce((sum, p) => sum + decimalUnits(p.amount.toFixed(3)), 0n);
    const allPaid = sale.payments.reduce((sum, p) => sum + decimalUnits(p.amount.toFixed(3)), 0n);
    const linked = refs.get(`sale:${sale.id}`);
    if (!linked && !cash) unlinkedInvoiceTotal += total;
    if (!sale.dueDate && !cash) issues.push({ type: "missing-due-date", sourceId: sale.id });
    if (cash && received + decimalUnits(cash.discountAmount.toFixed(3)) !== total) issues.push({ type: "cash-sale-operational-payment-gap", sourceId: sale.id });
    if (cash && (cash.customerId !== sale.customerId || decimalUnits(cash.grossAmount.toFixed(3)) !== total)) issues.push({ type: "cash-sale-source-snapshot-difference", sourceId: sale.id });
    if (allPaid !== decimalUnits(sale.totalPaid.toFixed(3)) || total - allPaid !== decimalUnits(sale.remainingBalance.toFixed(3))) issues.push({ type: "cached-balance-mismatch", sourceId: sale.id });
    if (received > total) issues.push({ type: "overpaid-invoice", sourceId: sale.id });
    if (linked && (linked.customerId !== sale.customerId || decimalUnits(linked.amount) !== total)) issues.push({ type: "invoice-snapshot-difference", sourceId: sale.id });
    if (linked && linked.dueDate !== iso(sale.dueDate)) issues.push({ type: "due-date-snapshot-difference", sourceId: sale.id });
    return { id: sale.id, customerId: sale.customerId, invoiceNumber: sale.invoiceNumber, date: iso(sale.date), dueDate: iso(sale.dueDate),
      total: formatUnits(total), paid: formatUnits(received), remaining: formatUnits(total - received), arDocumentId: linked?.id || null, ...(cash ? { cashSaleWorkflowId: cash.id, accountingSettlement: "direct-cash-outside-AR" } : {}), sourceHref: sourceHref("sale", sale.id) };
  });
  const receipts = payments.map(payment => {
    const amount = decimalUnits(payment.amount.toFixed(3)), cash = recognizedCash.get(payment.saleId);
    if (cash) cashPaymentTotal += amount; else paidTotal += amount;
    const linked = refs.get(`customer-payment:${payment.id}`);
    if (!linked && !cash) unlinkedPaymentTotal += amount;
    if (payment.customerId !== payment.sale.customerId) issues.push({ type: "cross-customer-payment", sourceId: payment.id });
    if (iso(payment.date) < iso(payment.sale.date)) issues.push({ type: "pre-invoice-payment", sourceId: payment.id });
    if (linked && (linked.customerId !== payment.customerId || decimalUnits(linked.amount) !== amount)) issues.push({ type: "payment-snapshot-difference", sourceId: payment.id });
    return { id: payment.id, invoiceId: payment.saleId, customerId: payment.customerId, amount: formatUnits(amount), date: iso(payment.date), arDocumentId: linked?.id || null, ...(cash ? { cashSaleWorkflowId: cash.id, accountingSettlement: "included-in-direct-cash-sale" } : {}), sourceHref: sourceHref("customer-payment", payment.id) };
  });
  const voidKeys = new Set(voids.map(row => `${row.entityType}:${row.entityId}`));
  const liveKeys = new Set([...sales.map(row => `sale:${row.id}`), ...payments.map(row => `customer-payment:${row.id}`)]);
  for (const doc of documents) {
    const key = `${doc.sourceType}:${doc.sourceId}`;
    if (["sale", "customer-payment"].includes(doc.sourceType) && !liveKeys.has(key) && !voidKeys.has(key)) issues.push({ type: "source-not-present-in-current-as-of-records", sourceId: doc.sourceId });
    if (voidKeys.has(key) && (!doc.reversedOn || doc.reversedOn > asOf)) issues.push({ type: "voided-source-with-unreversed-journal", sourceId: doc.sourceId });
  }
  return { basis: "current-operational-records-filtered-by-document-date", invoices, receipts, issues,
    totals: { invoiced: formatUnits(invoiceTotal), paid: formatUnits(paidTotal), balance: formatUnits(invoiceTotal - paidTotal), unlinkedInvoiceAmount: formatUnits(unlinkedInvoiceTotal), unlinkedPaymentAmount: formatUnits(unlinkedPaymentTotal) },
    unlinkedInvoiceCount: invoices.filter(row => !row.arDocumentId && !row.cashSaleWorkflowId).length, unlinkedPaymentCount: receipts.filter(row => !row.arDocumentId && !row.cashSaleWorkflowId).length,
    directCashSales: { invoiceCount: recognizedCash.size, grossAmount: formatUnits(cashInvoiceTotal), includedOperationalPayments: formatUnits(cashPaymentTotal), basis: "recognized-direct-cash-excluded-from-receivables" },
    archivedSourceCount: voids.length, historicalVoidReconstruction: false, dueDateProvenance: "legacy-normalization-may-have-inferred-dates" };
}
async function customerInfo(tx, id, documents) {
  const customer = await tx.customer.findUnique({ where: { id }, select: { id: true, name: true } });
  if (customer) return { ...customer, archived: false };
  const snapshot = documents.find(row => row.customerId === id);
  if (!snapshot) throw fail("Customer not found", 404);
  return { id, name: snapshot.customerName, archived: true };
}
async function readSource(tx, type, id) {
  if (typeof id !== "string" || !id.trim() || id.length > 160) throw fail("Invalid source id");
  if (["sale", "customer-payment"].includes(type)) {
    const source = type === "sale" ? await tx.sale.findUnique({ where: { id }, include: { items: true } }) : await tx.customerPayment.findUnique({ where: { id } });
    if (source) return { type, id, basis: "current-operational-record", source };
    const archived = await tx.financialVoid.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } } });
    if (archived) return { type, id, basis: "voided-operational-snapshot", source: archived.snapshot, voidedAt: archived.voidedAt };
  }
  if (["sale", "customer-payment", "ar-receipt", "ar-credit-note", "ar-adjustment"].includes(type)) {
    const doc = await tx.receivableDocument.findUnique({ where: { sourceType_sourceId: { sourceType: type, sourceId: id } }, include: { journalEntry: { select: { sourceSnapshot: true } } } });
    if (doc) return { type, id, basis: ["sale", "customer-payment"].includes(type) ? "immutable-journal-snapshot-missing-operational-source" : "immutable-journal-snapshot", source: doc.journalEntry.sourceSnapshot, journalHref: `/api/journals/${encodeURIComponent(doc.journalEntryId)}` };
  }
  throw fail("Receivable source not found", 404);
}
async function readReceivables(prisma, action, input, id, sourceType) {
  validateQuery(action, input);
  if (action === "statement") assertRecordId(id, "Customer id");
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [clock] = await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
    const context = { currency: "LYD", precision: 3, generatedAt: clock.generatedAt, basis: "approved-posted-ar-references" };
    if (action === "source") return { ...context, ...await readSource(tx, sourceType, id) };
    const control = await tx.receivableControl.findUnique({ where: { companyId: "default" }, include: { account: true } });
    const configured = Boolean(control);
    if (action === "configuration") return { ...context, configured, control };
    const asOf = action === "statement" ? input.to : input.asOf;
    const customerId = action === "statement" ? id : input.customerId;
    const { documents, allocations } = await loadReferences(tx, asOf, customerId);
    if (action === "statement") return { ...context, configured, customer: await customerInfo(tx, id, documents),
      ...customerStatement({ documents, customerId: id, from: input.from, to: input.to }),
      settlement: calculateReceivables({ documents, allocations, asOf }), allocations,
      legacyCoverage: await legacyCoverage(tx, asOf, documents, id) };
    if (customerId) await customerInfo(tx, customerId, documents);
    if (action === "legacy") return { ...context, configured, asOf, legacyCoverage: await legacyCoverage(tx, asOf, documents, customerId) };
    const report = calculateReceivables({ documents, allocations, asOf });
    if (action === "aging") {
      const legacy = await legacyCoverage(tx, asOf, documents, customerId);
      return { ...context, configured, ...report, legacyCoverage: legacy,
        legacyCoverageComplete: legacy.unlinkedInvoiceCount === 0 && legacy.unlinkedPaymentCount === 0 && legacy.issues.length === 0 && legacy.archivedSourceCount === 0 };
    }
    if (action !== "reconciliation") throw fail("Unknown receivables report", 404);
    const legacy = await legacyCoverage(tx, asOf, documents);
    const customerTotals = new Map();
    const attributed = new Set();
    let independentMovement = 0n;
    for (const doc of documents) {
      if (!customerTotals.has(doc.customerId)) customerTotals.set(doc.customerId, 0n);
      attributed.add(doc.journalEntryId);
      if (doc.reversedOn && doc.reversedOn <= asOf) { attributed.add(doc.reversalJournalId); continue; }
      const signed = decimalUnits(doc.amount) * (debitKinds.has(doc.kind) ? 1n : -1n);
      customerTotals.set(doc.customerId, (customerTotals.get(doc.customerId) || 0n) + signed);
      if (!["sale", "customer-payment"].includes(doc.sourceType)) independentMovement += signed;
    }
    const movements = configured ? await tx.$queryRaw`
      SELECT j.id, j."journalNumber", j."sourceType", j."sourceId", sum(l.debit)::text AS debit, sum(l.credit)::text AS credit
      FROM "JournalLine" l JOIN "JournalEntry" j ON j.id = l."journalEntryId"
      WHERE l."accountId" = ${control.accountId} AND j.status = 'posted' AND j."postingDate" <= ${asOf}::date
      GROUP BY j.id ORDER BY j.id` : [];
    const gl = movements.reduce((sum, row) => sum + decimalUnits(row.debit) - decimalUnits(row.credit), 0n);
    const unattributed = movements.filter(row => !attributed.has(row.id)).map(row => ({ ...row, journalHref: `/api/journals/${encodeURIComponent(row.id)}` }));
    const difference = decimalUnits(report.balance) - gl;
    const bridgeDifference = decimalUnits(report.balance) - decimalUnits(legacy.totals.balance) - independentMovement;
    const postedScopeReconciled = configured && difference === 0n && unattributed.length === 0;
    return { ...context, configured, asOf, controlAccountId: control?.accountId || null, customerBalances: [...customerTotals].map(([customerId, balance]) => ({ customerId, balance: formatUnits(balance) })),
      postedArBalance: report.balance, generalLedgerBalance: configured ? formatUnits(gl) : null, difference: configured ? formatUnits(difference) : null,
      postedScopeReconciled, fullyReconciled: postedScopeReconciled && legacy.unlinkedInvoiceCount === 0 && legacy.unlinkedPaymentCount === 0 && legacy.issues.length === 0 && legacy.archivedSourceCount === 0 && bridgeDifference === 0n,
      operationalBridge: { balance: legacy.totals.balance, independentArMovement: formatUnits(independentMovement), difference: formatUnits(bridgeDifference) },
      unattributedJournals: unattributed, legacyCoverage: legacy };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
module.exports = { readReceivables, loadReferences, loadLegacyReceivableCoverage: legacyCoverage };
