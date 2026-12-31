"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { decimalUnits, formatUnits, presentBalance, accountSummary, trialTotals, validateLedgerQuery, encodeCursor } = require("../lib/accounting-reports");

test("report aggregates retain exact thousandths beyond individual journal and JS integer limits", () => {
  const value = "123456789012345678901234.567";
  assert.equal(formatUnits(decimalUnits(value)), value);
  assert.equal(formatUnits(decimalUnits("-0.001")), "-0.001");
  for (const bad of [0.1, "NaN", "Infinity", "0.0001"]) assert.throws(() => decimalUnits(bad));
});
test("actual debit/credit presentation preserves abnormal balances for every account type", () => {
  for (const type of ["asset", "expense"]) {
    const b = presentBalance(-1001n, type);
    assert.equal(b.credit, "1.001"); assert.equal(b.debit, "0.000");
    assert.equal(b.normalSide, "debit"); assert.equal(b.normalAmount, "-1.001");
  }
  for (const type of ["liability", "equity", "income"]) {
    const b = presentBalance(-1001n, type);
    assert.equal(b.credit, "1.001"); assert.equal(b.normalSide, "credit"); assert.equal(b.normalAmount, "1.001");
    assert.equal(presentBalance(1001n, type).debit, "1.001");
    assert.equal(presentBalance(1001n, type).normalAmount, "-1.001");
  }
});
test("opening plus movements produces closing and trial checks detect imbalance", () => {
  const a = accountSummary({ type: "asset", opening: "0.100", debit: "0.200", credit: "0" });
  const b = accountSummary({ type: "income", opening: "-0.100", debit: "0", credit: "0.200" });
  assert.equal(a.closingBalance.signed, "0.300");
  const totals = trialTotals([a, b]);
  assert.equal(totals.balanced, true); assert.equal(totals.closingDebit, "0.300");
  assert.equal(trialTotals([a]).balanced, false);
});
test("ledger query rejects invalid limits, unknown filters and cursors from another scope", () => {
  const query = { accountId: "acct-1", periodId: "period-1" };
  assert.equal(validateLedgerQuery(query).limit, 50);
  for (const change of [{ limit: "0" }, { limit: "101" }, { limit: "1.5" }, { from: "2026-01-01" }, { cursor: "garbage" }]) {
    assert.throws(() => validateLedgerQuery({ ...query, ...change }));
  }
  const cursor = encodeCursor(query, { date: "2026-01-01", journalId: "journal-1", lineNumber: 1, id: "line-1" });
  assert.equal(validateLedgerQuery({ ...query, cursor }).cursor.lineId, "line-1");
  assert.throws(() => validateLedgerQuery({ ...query, accountId: "acct-2", cursor }));
});

test("ledger account options use a read-only snapshot and return only default-company picker fields", async () => {
  const {readGeneralLedgerAccounts} = require("../lib/accounting-reports");
  const accounts = [{id:"account",code:"001",name:"Historical account",active:false}];
  const queries = [];
  const tx = {
    async $executeRaw(parts) {queries.push(parts.join(""));},
    ledgerAccount: {async findMany(query) {queries.push(query);return accounts;}},
  };
  const prisma = {async $transaction(work, options) {
    assert.equal(options.isolationLevel,"RepeatableRead");
    return work(tx);
  }};
  assert.deepEqual(await readGeneralLedgerAccounts(prisma),{accounts});
  assert.deepEqual(queries,["SET TRANSACTION READ ONLY",{
    where:{companyId:"default"},orderBy:{code:"asc"},select:{id:true,code:true,name:true,active:true},
  }]);
});
