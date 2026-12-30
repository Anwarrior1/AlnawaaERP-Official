"use strict";
const { moneyUnits } = require("./journal-entries"), { formatUnits } = require("./accounting-reports");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
function sourceKey(source) {
 if (!source || typeof source.type !== "string" || !source.type || source.type.length > 80 || typeof source.id !== "string" || !source.id || source.id.length > 200) throw fail("Stable source type and ID required");
 return JSON.stringify([source.type, source.id]);
}
function sourceOwner(source, links = []) {
 const seen = new Set(); let current = { type: source.type, id: source.id };
 for (let depth = 0; depth < 64; depth++) {
  const key = sourceKey(current); if (seen.has(key)) throw fail("Cycle in source ownership", 409); seen.add(key);
  const owners = new Map(links.filter(link => sourceKey(link.alias) === key).map(link => [sourceKey(link.owner), link.owner]));
  if (owners.size > 1) throw fail("Ambiguous source ownership requires review", 409);
  if (!owners.size) return current; current = { ...owners.values().next().value };
 }
 throw fail("Source ownership depth requires review", 409);
}
function semanticLines(lines) {
 if (!Array.isArray(lines) || lines.length > 500) throw fail("Invalid approved role lines");
 const sums = new Map(); let debit = 0n, credit = 0n;
 for (const line of lines) {
  if (typeof line.accountId !== "string" || !line.accountId) throw fail("Role account required");
  const d = moneyUnits(line.debit ?? "0"), c = moneyUnits(line.credit ?? "0");
  if (d && c) throw fail("Role line cannot contain both debit and credit");
  if (!d && !c) throw fail("Role lines must be non-zero");
  const current = sums.get(line.accountId) ?? { debit: 0n, credit: 0n }; current.debit += d; current.credit += c; sums.set(line.accountId, current); debit += d; credit += c;
 }
 if (lines.length < 2 || !debit) throw fail("Financial role requires at least two non-zero lines");
 if (debit !== credit) throw fail("Financial role must be balanced");
 return [...sums].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([accountId, amount]) => ({ accountId, debit: formatUnits(amount.debit), credit: formatUnits(amount.credit) }));
}
function payrollPlan(source, accounts, outstandingAdvance) {
 const base = moneyUnits(source.baseSalary), bonus = moneyUnits(source.bonuses), deductions = moneyUnits(source.deductions), advances = moneyUnits(source.advances), net = moneyUnits(source.netPaidAmount), gross = base + bonus;
 if (!net || net !== gross - deductions - advances) throw fail("Payroll net does not equal approved components", 409);
 if (advances > moneyUnits(outstandingAdvance)) throw fail("Payroll advance recovery exceeds supported outstanding advance", 409);
 if (new Set(Object.values(accounts)).size !== 5 || ["expense", "payable", "deductions", "advance", "cash"].some(key => typeof accounts[key] !== "string" || !accounts[key])) throw fail("Five explicit distinct payroll account mappings required");
 const recognition = [{ accountId: accounts.expense, debit: formatUnits(gross) }, { accountId: accounts.payable, credit: formatUnits(net) }];
 if (deductions) recognition.push({ accountId: accounts.deductions, credit: formatUnits(deductions) });
 if (advances) recognition.push({ accountId: accounts.advance, credit: formatUnits(advances) });
 return { gross: formatUnits(gross), net: formatUnits(net), recognition: semanticLines(recognition), settlement: semanticLines([{ accountId: accounts.payable, debit: formatUnits(net) }, { accountId: accounts.cash, credit: formatUnits(net) }]) };
}
module.exports = { sourceKey, sourceOwner, semanticLines, payrollPlan, fail };
