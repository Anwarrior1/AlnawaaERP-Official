"use strict";
const { Prisma } = require("@prisma/client");
const { dateOnly } = require("./accounting-settings");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { assertRecordId } = require("./security");

const MAX_INVOICES = 1000;
const MAX_DAYS = 366;
const DAY_MS = 86400000;
const BASE_CURRENCY = "LYD";
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const utcDate = date => new Date(`${date}T00:00:00Z`);

function validateFilters(input) {
  if (!input || typeof input !== "object" ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
      Reflect.ownKeys(input).some(key => !["from", "to", "clientId"].includes(key))) {
    throw fail("Unsupported sales analytics filter", 400);
  }
  const from = dateOnly(input.from), to = dateOnly(input.to);
  if (from > to || utcDate(to).getTime() - utcDate(from).getTime() >= MAX_DAYS * DAY_MS) {
    throw fail("Supply an ordered posting date range of at most 366 days", 400);
  }
  const filters = { from, to };
  if (Object.hasOwn(input, "clientId")) filters.clientId = assertRecordId(input.clientId, "Client id");
  return Object.freeze(filters);
}

function invoiceQuery({ from, to, clientId }) {
  const client = clientId === undefined ? {} : { customerId: clientId };
  return {
    where: {
      companyId: "default",
      sourceType: "sale",
      status: "posted",
      originalJournalId: null,
      // Journal commit constraints require any linked reversal to be posted.
      reversal: { is: null },
      sourceClaim: { is: { sourceType: "sale" } },
      postingDate: { gte: utcDate(from), lte: utcDate(to) },
      OR: [
        { salesPrimary: { is: { kind: "invoice", status: "posted", ...client } } },
        { salesPrimary: { is: null }, receivableDocument: { is: { kind: "invoice", sourceType: "sale", ...client } } },
      ],
    },
    orderBy: [{ postingDate: "asc" }, { id: "asc" }],
    take: MAX_INVOICES + 1,
    select: {
      sourceClaim: { select: { sourceId: true } },
      salesPrimary: { select: { kind: true, status: true, saleId: true, customerId: true, grossAmount: true } },
      receivableDocument: { select: { kind: true, sourceType: true, sourceId: true, customerId: true, amount: true } },
    },
  };
}

function faceUnits(amount) {
  if (!Prisma.Decimal.isDecimal(amount)) throw fail("Invoice face value lacks exact decimal evidence", 500);
  const units = decimalUnits(amount.toString());
  if (units <= 0n) throw fail("Invoice face value must be positive", 500);
  return units;
}

function invoiceEvidence({ sourceClaim, salesPrimary: sales, receivableDocument: ar }, clientFilter) {
  const sourceId = sourceClaim?.sourceId;
  const clientId = (sales ?? ar)?.customerId;
  if (!sourceId || typeof clientId !== "string" || !clientId ||
      (clientFilter !== undefined && clientFilter !== clientId) ||
      (sales && (sales.kind !== "invoice" || sales.status !== "posted" || sales.saleId !== sourceId)) ||
      (ar && (ar.kind !== "invoice" || ar.sourceType !== "sale" || ar.sourceId !== sourceId || ar.customerId !== clientId))) {
    throw fail("Conflicting posted invoice source evidence", 500);
  }
  // A linked receivable records the same face value as the Sales primary.
  const units = faceUnits(sales ? sales.grossAmount : ar.amount);
  if (sales && ar && units !== faceUnits(ar.amount)) throw fail("Conflicting posted invoice face values", 500);
  return { sourceId, clientId, units };
}

function summarize(rows, filters) {
  const context = {
    basis: "currently-unreversed-posted-ac05-ac08-invoice-face-value",
    dateBasis: "posting-date",
    filters,
    currency: BASE_CURRENCY,
    precision: 3,
    netSales: { status: "unavailable", amount: null, reason: "returns-and-adjustments-not-reconciled" },
  };
  if (rows.length > MAX_INVOICES) {
    return { ...context, rows: null, invoiceFaceValue: { status: "unavailable", amount: null, reason: "invoice-limit-exceeded" } };
  }
  const claims = new Set(), clients = new Map();
  let total = 0n;
  for (const row of rows) {
    const { sourceId, clientId, units } = invoiceEvidence(row, filters.clientId);
    if (claims.has(sourceId)) throw fail("Duplicate posted invoice source claim", 500);
    claims.add(sourceId);
    const client = clients.get(clientId) ?? { invoiceCount: 0, units: 0n };
    client.invoiceCount++;
    client.units += units;
    clients.set(clientId, client);
    total += units;
  }
  return { ...context,
    rows: [...clients.keys()].sort().map(clientId => {
      const { invoiceCount, units } = clients.get(clientId);
      return { clientId, invoiceCount, invoiceFaceValue: formatUnits(units) };
    }),
    invoiceFaceValue: { status: "available", amount: formatUnits(total) },
  };
}

// Internal only. The trusted caller must authorize this report and every client in
// its requested scope. An unfiltered request requires access to all clients.
async function readClientInvoiceFaceValues(prisma, input, authorize) {
  const filters = validateFilters(input);
  if (typeof authorize !== "function") throw fail("Sales analytics access denied", 403);
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (await authorize(tx, filters) !== true) throw fail("Sales analytics access denied", 403);
    const rows = await tx.journalEntry.findMany(invoiceQuery(filters));
    return summarize(rows, filters);
  }, { isolationLevel: "RepeatableRead", timeout: 5000 });
}

module.exports = { readClientInvoiceFaceValues };
