"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cashLines, normalizeStatement, reconciliationMath } = require("../lib/cash-bank");
const cash = { ledgerAccountId: "cash" }, bank = { ledgerAccountId: "bank" };
test("cash/bank required entries preserve classification and exact money", () => {
  for (const [kind, type, debit, credit] of [["expense-payment", "expense", "counter", "cash"], ["payroll-payment", "liability", "counter", "cash"],
    ["owner-withdrawal", "equity", "counter", "cash"], ["employee-advance", "asset", "counter", "cash"], ["deposit", "equity", "cash", "counter"], ["withdrawal", "liability", "counter", "cash"]]) {
    assert.deepEqual(cashLines(kind, "0.125", cash, null, { id: "counter", type }), [{ accountId: debit, debit: "0.125" }, { accountId: credit, credit: "0.125" }]);
  }
  assert.deepEqual(cashLines("transfer", "100.001", cash, bank), [{ accountId: "bank", debit: "100.001" }, { accountId: "cash", credit: "100.001" }]);
});
test("cash/bank rejects revenue transfers, expense owner withdrawals, invalid advances and zero values", () => {
  for (const [kind, type] of [["owner-withdrawal", "expense"], ["employee-advance", "expense"], ["deposit", "income"], ["withdrawal", "expense"]]) {
    assert.throws(() => cashLines(kind, "1", cash, null, { id: "counter", type }));
  }
  assert.throws(() => cashLines("transfer", "1", cash, cash));
  assert.throws(() => cashLines("transfer", "0", cash, bank));
  assert.throws(() => cashLines("expense-payment", 10, cash, null, { id: "counter", type: "expense" }));
});
test("bank statement normalization rejects duplicate external identities, invalid dates and fractional precision", () => {
  const row = { externalId: " tx-1 ", date: "2026-02-01", amount: "-10.125", reference: "Withdrawal" };
  assert.equal(normalizeStatement([row], "2026-02-01", "2026-02-28")[0].externalId, "TX-1");
  for (const lines of [[row, { ...row, externalId: "TX-1" }], [{ ...row, amount: "0" }], [{ ...row, amount: "1.0001" }], [{ ...row, date: "2026-02-30" }], [{ ...row, date: "2026-01-31" }]]) {
    assert.throws(() => normalizeStatement(lines, "2026-02-01", "2026-02-28"));
  }
});
test("bank reconciliation shows outstanding movements and exact closing differences", () => {
  const result = reconciliationMath({ opening: "100.000", closing: "110.125", statementAmounts: ["20.250", "-10.125"], bookClosing: "130.125", outstandingAmounts: ["20.000"] });
  assert.equal(result.statementDifference, "0.000"); assert.equal(result.adjustedStatementClosing, "130.125"); assert.equal(result.bookDifference, "0.000");
  assert.equal(result.outstandingTotal, "20.000");
  assert.equal(reconciliationMath({ opening: "0", closing: "1", statementAmounts: [], bookClosing: "0", outstandingAmounts: [] }).statementDifference, "-1.000");
});
