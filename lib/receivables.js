"use strict";
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { dateOnly } = require("./accounting-settings");
/** @typedef {import("./backend-contracts").SettlementDocument & {customerId: string}} ReceivableDocument */
/** @typedef {import("./backend-contracts").ReceivableAllocation} ReceivableAllocation */
/** @param {string} message */
const fail = message => Object.assign(new Error(message), { statusCode: 409 });
const debitKinds = new Set(["invoice", "debit-adjustment"]);
const creditKinds = new Set(["payment", "credit-note", "credit-adjustment"]);
/** @param {ReceivableDocument} doc */
const isDebit = doc => debitKinds.has(doc.kind);
/** @param {ReceivableDocument} doc @param {string} asOf */
const activeOn = (doc, asOf) => doc.date <= asOf && (!doc.reversedOn || doc.reversedOn > asOf);
/** @param {readonly ReceivableDocument[]} documents */
function documentsById(documents) {
  /** @type {Map<string, ReceivableDocument>} */
  const map = new Map();
  for (const doc of documents) {
    if (map.has(doc.id) || !doc.id || !doc.customerId || (!isDebit(doc) && !creditKinds.has(doc.kind))) throw fail("Invalid or duplicate AR document");
    dateOnly(doc.date); if (doc.dueDate) dateOnly(doc.dueDate); if (doc.reversedOn) dateOnly(doc.reversedOn);
    if (decimalUnits(doc.amount) <= 0n) throw fail("AR document amount must be positive");
    map.set(doc.id, doc);
  }
  return map;
}
/**
 * @template {ReceivableDocument} T
 * @param {{documents?: readonly T[], allocations?: readonly ReceivableAllocation[], asOf: string}} input
 */
function calculateReceivables({ documents = [], allocations = [], asOf }) {
  dateOnly(asOf);
  const docs = documentsById(documents), seen = new Set();
  /** @type {Map<string, bigint>} */
  const used = new Map();
  for (const allocation of allocations.filter(row => row.date <= asOf)) {
    dateOnly(allocation.date);
    if (!allocation.id || seen.has(allocation.id)) throw fail("Duplicate AR allocation");
    seen.add(allocation.id);
    const credit = docs.get(allocation.creditId), debit = docs.get(allocation.debitId), amount = decimalUnits(allocation.amount);
    if (!credit || !debit || !creditKinds.has(credit.kind) || !isDebit(debit) || credit.customerId !== debit.customerId
      || amount <= 0n || allocation.date < credit.date || allocation.date < debit.date) throw fail("Invalid AR allocation relationship");
    // A posted journal reversal releases its historical allocations for aging.
    if (!activeOn(credit, asOf) || !activeOn(debit, asOf)) continue;
    for (const doc of [credit, debit]) {
      const total = (used.get(doc.id) || 0n) + amount;
      if (total > decimalUnits(doc.amount)) throw fail("AR allocation exceeds document amount");
      used.set(doc.id, total);
    }
  }
  const aging = { current: 0n, days1to30: 0n, days31to60: 0n, days61to90: 0n, days91plus: 0n, unknownDueDate: 0n };
  let balance = 0n, unapplied = 0n;
  const openItems = [], credits = [];
  for (const doc of documents.filter(row => activeOn(row, asOf))) {
    const amount = decimalUnits(doc.amount), allocated = used.get(doc.id) || 0n, outstanding = amount - allocated;
    balance += isDebit(doc) ? amount : -amount;
    const row = { ...doc, amount: formatUnits(amount), allocated: formatUnits(allocated), outstanding: formatUnits(outstanding) };
    if (isDebit(doc)) {
      const days = doc.dueDate ? Math.floor((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${doc.dueDate}T00:00:00Z`)) / 86400000) : null;
      const bucket = days === null ? "unknownDueDate" : days <= 0 ? "current" : days <= 30 ? "days1to30" : days <= 60 ? "days31to60" : days <= 90 ? "days61to90" : "days91plus";
      aging[bucket] += outstanding; openItems.push({ ...row, settlement: outstanding === 0n ? "settled" : allocated === 0n ? "unpaid" : "partial", daysOverdue: days === null ? null : Math.max(0, days), bucket });
    } else { unapplied += outstanding; credits.push({ ...row, allocationStatus: outstanding === 0n ? "allocated" : allocated === 0n ? "unapplied" : "partial" }); }
  }
  return { asOf, balance: formatUnits(balance), unappliedCredit: formatUnits(unapplied),
    aging: Object.fromEntries(Object.entries(aging).map(([key, value]) => [key, formatUnits(value)])), openItems, credits };
}
/**
 * @template {ReceivableDocument} T
 * @param {{documents?: readonly T[], customerId: string, from: string, to: string}} input
 */
function customerStatement({ documents = [], customerId, from, to }) {
  dateOnly(from); dateOnly(to); if (from > to) throw fail("Statement start must precede end");
  documentsById(documents);
  const events = [];
  for (const doc of documents.filter(row => row.customerId === customerId && row.date <= to)) {
    const amount = decimalUnits(doc.amount) * (isDebit(doc) ? 1n : -1n);
    events.push({ ...doc, eventId: doc.id, eventDate: doc.date, signed: amount });
    if (doc.reversedOn && doc.reversedOn <= to) events.push({ ...doc, eventId: `${doc.id}:reversal`, eventDate: doc.reversedOn, signed: -amount, isReversal: true,
      originalJournalHref: doc.journalHref, originalJournalEntryId: doc.journalEntryId,
      journalEntryId: doc.reversalJournalId || doc.journalEntryId,
      journalHref: doc.reversalJournalId ? `/api/journals/${encodeURIComponent(doc.reversalJournalId)}` : doc.journalHref });
  }
  events.sort((a, b) => a.eventDate < b.eventDate ? -1 : a.eventDate > b.eventDate ? 1 : a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0);
  const opening = events.filter(row => row.eventDate < from).reduce((sum, row) => sum + row.signed, 0n);
  let balance = opening, debit = 0n, credit = 0n;
  const transactions = events.filter(row => row.eventDate >= from).map(({ signed, ...row }) => {
    balance += signed; if (signed > 0n) debit += signed; else credit -= signed;
    return { ...row, debit: formatUnits(signed > 0n ? signed : 0n), credit: formatUnits(signed < 0n ? -signed : 0n), runningBalance: formatUnits(balance) };
  });
  return { customerId, from, to, openingBalance: formatUnits(opening), transactions,
    totals: { debit: formatUnits(debit), credit: formatUnits(credit) }, closingBalance: formatUnits(balance) };
}
module.exports = { calculateReceivables, customerStatement };
