"use strict";
// Reuse the exact settlement arithmetic from AC-05. AP liability increases are
// positive here; only supplier statements and GL presentation invert debit/credit.
const { calculateReceivables, customerStatement } = require("./receivables");
const assert = require("node:assert/strict");
/** @typedef {import("./backend-contracts").SettlementDocument & {supplierId: string}} PayableDocument */
/** @typedef {import("./backend-contracts").PayableAllocation} PayableAllocation */
/** @type {Partial<Record<string, string>>} */
const toSettlementKind = { invoice: "invoice", payment: "payment", "debit-note": "credit-note", "credit-adjustment": "debit-adjustment", "debit-adjustment": "credit-adjustment" };
/** @template {PayableDocument} T @param {readonly T[]} documents */
function adapt(documents = []) {
  return documents.map(row => {
    const kind = Object.hasOwn(toSettlementKind, row.kind) ? toSettlementKind[row.kind] : undefined;
    if (!kind) throw Object.assign(new Error("Invalid AP document kind"), { statusCode: 409 });
    return { ...row, customerId: row.supplierId, kind };
  });
}
/** @template {{id: string, customerId: string}} T @param {T} row @param {ReadonlyMap<string, PayableDocument>} originals */
function supplierRow(row, originals) {
  const original = originals.get(row.id);
  assert(original);
  const { customerId, ...value } = row;
  return { ...value, supplierId: customerId, kind: original.kind };
}
/** @template {PayableDocument} T @param {{documents?: readonly T[], allocations?: readonly PayableAllocation[], asOf: string}} input */
function calculatePayables({ documents = [], allocations = [], asOf }) {
  const originals = new Map(documents.map(row => [row.id, row]));
  const { credits, unappliedCredit, ...report } = calculateReceivables({ documents: adapt(documents), asOf,
    allocations: allocations.map(row => ({ ...row, creditId: row.paymentId, debitId: row.invoiceId })) });
  return { ...report, openItems: report.openItems.map(row => supplierRow(row, originals)), payments: credits.map(row => supplierRow(row, originals)), unappliedDebit: unappliedCredit };
}
/** @template {PayableDocument} T @param {{documents?: readonly T[], supplierId: string, from: string, to: string}} input */
function supplierStatement({ documents = [], supplierId, from, to }) {
  const originals = new Map(documents.map(row => [row.id, row]));
  const { customerId, ...statement } = customerStatement({ documents: adapt(documents), customerId: supplierId, from, to });
  return { ...statement, supplierId: customerId, totals: { debit: statement.totals.credit, credit: statement.totals.debit },
    transactions: statement.transactions.map(row => ({ ...supplierRow(row, originals), debit: row.credit, credit: row.debit })) };
}
module.exports = { calculatePayables, supplierStatement };
