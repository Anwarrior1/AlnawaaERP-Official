"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { assertPlainObject, assertRecordId } = require("./security");

const database = "alnawaa_historical_backfill_review";
const allowedActions = new Set(["approve", "reclassify", "exclude"]);
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const reject = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function enabled(env) {
  if (env.NODE_ENV === "production" || !["127.0.0.1", "::1", "localhost"].includes(env.HOST || "127.0.0.1")
    || !env.ALNAWAA_HISTORICAL_REVIEW_DIR) return false;
  try {
    const url = new URL(env.DATABASE_URL);
    const socket = url.searchParams.get("host");
    return ["postgresql:", "postgres:"].includes(url.protocol)
      && ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) && url.pathname === "/" + database
      && [...url.searchParams.keys()].every(key => ["host", "schema"].includes(key) && url.searchParams.getAll(key).length === 1)
      && (!socket || socket.startsWith("/")) && (!url.searchParams.has("schema") || url.searchParams.get("schema") === "public");
  } catch {
    return false;
  }
}

const money = (value) => value?.toFixed ? value.toFixed(3) : String(value);
const day = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : value;
const byId = (rows) => new Map(rows.map(row => [row.id, row]));
const keyFor = (type, id) => digest([type, id]);

function buildQueue({
  sales, purchases, receipts, payments, expenses, movements, claims = [], aliases = [], voids = [],
  transfers = [], accounts = [], cashMappings = [], expenseMappings = [],
  salesSettings, purchaseSettings, receivableControl, payableControl,
}, { includeProposals = false } = {}) {
  const cases = [];
  const salesById = byId(sales), purchasesById = byId(purchases), movementById = byId(movements);
  const ledger = byId(accounts);
  const cashByBank = new Map(cashMappings.map(row => [row.bankAccountId, row.ledgerAccountId]));
  const expenseBySource = new Map(expenseMappings.filter(row => typeof row.sourceSnapshot?.expenseId === "string"
    && row.sourceReference === "AUTOEXP:" + row.sourceSnapshot.expenseId.toUpperCase())
    .map(row => [row.sourceSnapshot.expenseId, row.classification?.recognitionAccountId]));
  const consistentAccount = (a, b) => a && b && a !== b ? null : (a || b);
  const receivable = consistentAccount(receivableControl?.accountId, salesSettings?.receivableAccountId);
  const payable = consistentAccount(payableControl?.accountId, purchaseSettings?.payableAccountId);
  function account(role, id, reference = null) {
    const configured = ledger.get(id);
    return { role, reference, account: configured?.active && configured.isPosting && configured.companyId === "default"
      ? { id: configured.id, code: configured.code, name: configured.name } : null };
  }
  const cash = (id) => account("cash-bank", cashByBank.get(id), id ?? null);
  const ar = () => account("receivables", receivable);
  const ap = () => account("payables", payable);
  const revenue = () => account("sales-revenue", salesSettings?.revenueAccountId);
  // These approvals are bound to the exact document identities in the reviewed dump.
  const reviewedRent = "exp-cf1857ca-cd0f-4e96-8306-fd355c44c672";
  const reviewedPrinting = "exp-8850bc93-6495-430c-98bb-b92ad50777fc";
  const approvedSale = salesById.get("sale-045a5013-8478-4292-acf3-be9f789690e9");
  const approvedReceipt = receipts.find(row => row.id === "pay-e2552ae2-7543-47b4-bb69-c5823f14f3b5");
  const approvedMovement = approvedReceipt && movementById.get(approvedReceipt.accountTransactionId);
  const directCashSale = Boolean(approvedSale?.invoiceNumber === "INV-1007" && approvedReceipt?.saleId === approvedSale.id
    && approvedReceipt.bankAccountId === "acct-al-nouran" && approvedReceipt.method === "Bank Transfer"
    && approvedReceipt.customerId === approvedSale.customerId && money(approvedReceipt.invoiceTotal) === money(approvedSale.total)
    && money(approvedReceipt.amount) === money(approvedSale.total) && day(approvedReceipt.date) === day(approvedSale.date)
    && approvedMovement?.source === "customer_payment" && approvedMovement.sourceId === approvedReceipt.id
    && approvedMovement.accountId === approvedReceipt.bankAccountId && approvedMovement.type === "deposit"
    && !approvedMovement.reversed && money(approvedMovement.amount) === money(approvedReceipt.amount)
    && day(approvedMovement.date) === day(approvedReceipt.date)
    && receipts.filter(row => row.saleId === approvedSale.id).length === 1);
  const checks = new Map();
  function register(source, row, documentNumber, amount, proposedAccount, reasons, evidence = [], proposal = null) {
    const match = (x) => x.sourceType === source && x.sourceId === row.id;
    const matchingClaims = claims.filter(match).map(x => x.journalEntryId).sort();
    const matchingAliases = aliases.filter(match).map(x => x.operationId).sort();
    const voided = voids.some(x => x.entityType === source && x.entityId === row.id);
    const found = reasons.filter(Boolean);
    if (matchingClaims.length || matchingAliases.length) found.push("already-linked");
    if (voided) found.push("voided-source");
    const key = keyFor(source, row.id);
    const sourceVersion = digest([row, evidence, matchingClaims, matchingAliases, voided, proposal]);
    if (found.length || includeProposals) cases.push({ key, source, sourceId: row.id, documentNumber: documentNumber || row.id,
      date: day(row.date), amount: money(amount), proposedAccount, reasons: found, sourceVersion,
      originalJournalIds: matchingClaims, proposal, paymentMethod: row.method || row.paymentMethod || null });
    return found;
  }
  for (const sale of sales) {
    const direct = directCashSale && sale.id === approvedSale.id;
    const linkedReceipts = receipts.filter(row => row.saleId === sale.id);
    checks.set(keyFor("sale", sale.id), register("sale", sale, sale.invoiceNumber, sale.total, "receivables / sales revenue", [
      !direct && !["Credit / On Account", "Cash", "Bank Transfer"].includes(sale.paymentMethod) && "verify-collection-basis",
      !direct && sale.paymentMethod !== "Credit / On Account" && linkedReceipts.some(row =>
        row.method !== sale.paymentMethod || day(row.date) === day(sale.date)) && "verify-collection-basis",
      sale.dueDate && day(sale.dueDate) < day(sale.date) && "due-before-document",
    ], direct ? [approvedReceipt, approvedMovement] : linkedReceipts, {
      debit: direct ? cash(approvedReceipt.bankAccountId) : ar(), credit: revenue(),
      note: direct ? "same-day-collection-included" : "cost-recognition-deferred",
      references: linkedReceipts.map(row => row.receiptNumber),
    }));
  }
  for (const purchase of purchases) {
    checks.set(keyFor("purchase", purchase.id), register("purchase", purchase, purchase.invoiceNumber, purchase.total,
      "approved acquisition account / payables", [!purchase.invoiceNumber?.trim() && "missing-supplier-invoice"],
      payments.filter(row => row.purchaseId === purchase.id), {
        debit: account("inventory-acquisition", purchaseSettings?.acquisitionTreatment === "inventory-clearing" ? purchaseSettings.acquisitionAccountId : null),
        credit: ap(), note: "inventory-quantity-unchanged",
        references: payments.filter(row => row.purchaseId === purchase.id).map(row => row.voucherNumber),
      }));
  }
  function verifyMovement(row, type, account, direction) {
    const transaction = movementById.get(row.accountTransactionId);
    const expected = money(row.amount);
    const signed = direction === "deposit" ? expected : "-" + expected;
    return { transaction, unclear: !transaction || transaction.reversed || transaction.source !== type
      || transaction.sourceId !== row.id || transaction.type !== direction || transaction.accountId !== account
      || day(transaction.date) !== day(row.date) || money(transaction.amount) !== signed };
  }
  for (const [items, source, parents, parentSource, parentKey, numberKey, counter] of [
    [receipts, "customer-payment", salesById, "sale", "saleId", "receiptNumber", "receivables"],
    [payments, "supplier-payment", purchasesById, "purchase", "purchaseId", "voucherNumber", "payables"],
  ]) {
    for (const payment of items) {
      const parent = parents.get(payment[parentKey]);
      const { transaction, unclear } = verifyMovement(payment, source.replace("-", "_"), payment.bankAccountId,
        source === "customer-payment" ? "deposit" : "withdrawal");
      const customer = source === "customer-payment";
      const mismatchedParent = parent && (customer
        ? parent.customerId !== payment.customerId || money(parent.total) !== money(payment.invoiceTotal)
        : parent.supplierId !== payment.supplierId);
      const included = customer && directCashSale && payment.id === approvedReceipt.id && !unclear;
      register(source, payment, payment[numberKey], payment.amount, `mapped cash or bank / ${counter}`, [
        (!parent || checks.get(keyFor(parentSource, parent.id))?.length) && "parent-needs-review",
        (mismatchedParent || (parent && day(payment.date) < day(parent.date))) && "payment-document-conflict",
        unclear && "cash-evidence-conflict",
      ], [parent, transaction], {
        debit: included ? null : customer ? cash(payment.bankAccountId) : ap(),
        credit: included ? null : customer ? ar() : cash(payment.bankAccountId),
        note: included ? "receipt-included-in-sale" : null,
        references: [parent?.invoiceNumber || parent?.id, transaction?.id].filter(Boolean),
      });
    }
  }
  for (const expense of expenses) {
    const { transaction, unclear } = verifyMovement(expense, expense.source === "salary" ? "salary" : "expense",
      expense.paidFromAccountId, "withdrawal");
    const reviewedRole = expense.id === reviewedRent ? "rent" : expense.id === reviewedPrinting ? "printing-stationery" : null;
    const expenseRole = reviewedRole || (expense.categoryName === "Office rent" || expense.categoryName === "Worker housing rent"
      ? "rent" : expense.source === "salary" ? "payroll" : "expense-class");
    register("expense", expense, expense.expenseNumber, expense.amount, "approved expense class / mapped cash or bank", [
      !reviewedRole && (!expense.categoryName || expense.categoryName === "Other expenses") && "expense-class-not-approved",
      expense.source === "salary" && "payroll-source-review",
      (expense.method === "Cash" && expense.paidFromAccountId !== "acct-cashbox"
        || expense.method === "Bank Transfer" && expense.paidFromAccountId === "acct-cashbox") && "payment-method-conflict",
      unclear && "cash-evidence-conflict",
    ], [transaction], { debit: account(expenseRole, expenseBySource.get(expense.id)),
      credit: cash(expense.paidFromAccountId), references: [transaction?.id].filter(Boolean) });
  }
  for (const transfer of transfers) {
    const from = movementById.get(transfer.outTransactionId), to = movementById.get(transfer.inTransactionId);
    const matched = (row, side, id, amount) => row && !row.reversed && row.source === "internal_transfer"
      && row.sourceId === transfer.id && row.type === side && row.accountId === id && day(row.date) === day(transfer.date)
      && money(row.amount) === amount;
    register("internal-transfer", transfer, transfer.transferNumber, transfer.amount, "mapped destination / source bank", [
      !(matched(from, "withdrawal", transfer.fromAccountId, "-" + money(transfer.amount))
        && matched(to, "deposit", transfer.toAccountId, money(transfer.amount))) && "cash-evidence-conflict",
    ], [from, to], { debit: cash(transfer.toAccountId), credit: cash(transfer.fromAccountId),
      references: [from?.id, to?.id].filter(Boolean) });
  }
  if (includeProposals) {
    const linked = new Set([...receipts, ...payments, ...expenses].map(row => row.accountTransactionId)
      .concat(transfers.flatMap(row => [row.outTransactionId, row.inTransactionId])));
    for (const movement of movements.filter(row => !linked.has(row.id))) {
      register("account-transaction", movement, movement.id, movement.amount, "supporting movement only", [
        movement.reversed ? "reversed-movement" : "cash-evidence-conflict",
      ], [], { debit: null, credit: null, note: "no-standalone-cash-entry", references: [movement.sourceId] });
    }
  }
  return cases.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

async function readCases(prisma, options) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [target] = await tx.$queryRaw`SELECT current_database() AS name,
      coalesce(host(inet_server_addr()) IN ('127.0.0.1','::1'), true) AS local`;
    if (target.name !== database || !target.local) throw reject("An isolated local historical review database is required", 503);
    const [sales, purchases, receipts, payments, expenses, movements, claims, aliases, voids] = await Promise.all([
      tx.sale.findMany(), tx.purchase.findMany(), tx.customerPayment.findMany(), tx.supplierPayment.findMany(),
      tx.expense.findMany(), tx.accountTransaction.findMany(), tx.journalSourceClaim.findMany(),
      tx.automaticSourceAlias.findMany(), tx.financialVoid.findMany({ select: { entityId: true, entityType: true } }),
    ]);
    const [transfers, accounts, cashMappings, expenseMappings, salesSettings, purchaseSettings, receivableControl, payableControl] =
      await Promise.all([
        tx.internalTransfer.findMany(), tx.ledgerAccount.findMany({ select: { id: true, code: true, name: true, active: true, isPosting: true, companyId: true } }),
        tx.cashBankMapping.findMany({ where: { companyId: "default" }, select: { bankAccountId: true, ledgerAccountId: true } }),
        tx.expenseRevenueDocument.findMany({ where: { sourceType: "operational-expense" },
          select: { sourceReference: true, sourceSnapshot: true, classification: { select: { recognitionAccountId: true } } } }),
        ...[tx.salesAccountingSettings, tx.purchaseAccountingSettings, tx.receivableControl, tx.payableControl]
          .map(model => model.findUnique({ where: { companyId: "default" } })),
      ]);
    return buildQueue({ sales, purchases, receipts, payments, expenses, movements, claims, aliases, voids,
      transfers, accounts, cashMappings, expenseMappings, salesSettings, purchaseSettings, receivableControl, payableControl }, options);
  }, { isolationLevel: "RepeatableRead" });
}

function reviewDirectory(directory, projectRoot) {
  if (!path.isAbsolute(directory)) throw reject("A private absolute review directory is required", 503);
  const real = fs.realpathSync(directory);
  const relative = path.relative(fs.realpathSync(projectRoot), real);
  const stat = fs.statSync(real);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)
    || (!relative.startsWith(".." + path.sep) && relative !== "..")) {
    throw reject("Use an owner-only review directory outside the project", 503);
  }
  return real;
}
function readDecision(directory, key) {
  try {
    return JSON.parse(fs.readFileSync(path.join(directory, key + ".json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
function recordDecision(directory, item, input, actor) {
  assertPlainObject(input);
  if (!allowedActions.has(input.action) || item.sourceVersion !== input.sourceVersion) {
    throw reject("Invalid decision or the source changed; reload the queue", 409);
  }
  if (input.action !== "exclude" && item.reasons.some(reason => ["reversed-movement", "voided-source"].includes(reason))) {
    throw reject("Reversed or voided sources can only be excluded", 409);
  }
  function field(value, max) {
    if (typeof value !== "string" || !value.trim() || value.length > max || /\p{Cc}/u.test(value)) {
      throw reject("Supply a valid review reason, classification or evidence reference");
    }
    return value.trim();
  }
  const reason = field(input.reason, 500);
  const classification = input.action === "reclassify" ? field(input.classification, 160) : null;
  const evidenceReference = input.action === "exclude" ? null : field(input.evidenceReference, 200);
  const payload = { source: item.source, sourceId: item.sourceId, documentNumber: item.documentNumber,
    originalJournalIds: item.originalJournalIds, sourceVersion: item.sourceVersion, action: input.action,
    proposal: item.proposal, reason, classification, evidenceReference, actorId: assertRecordId(actor.id), actorName: actor.name };
  const decision = { ...payload, at: new Date().toISOString() };
  const finalPath = path.join(directory, item.key + ".json");
  const temporary = path.join(directory, "." + randomUUID());
  const fd = fs.openSync(temporary, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, JSON.stringify(decision, null, 2) + "\n");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    try {
      // A hard link publishes the complete audit event once, even across concurrent reviewers.
      fs.linkSync(temporary, finalPath);
      return decision;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const existing = readDecision(directory, item.key);
      if (Object.entries(payload).every(([key, value]) => digest(existing[key]) === digest(value))) return existing;
      throw reject("A decision is already recorded for this source", 409);
    }
  } finally {
    fs.unlinkSync(temporary);
  }
}
module.exports = { enabled, buildQueue, readCases, reviewDirectory, readDecision, recordDecision };
