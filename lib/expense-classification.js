"use strict";
const { validateExpenseType, isPayrollExpense } = require("../public/expense-policy");

const approved = {
  FIXED: ["EXP-1010", "EXP-1016", "EXP-1020", "EXP-1024"],
  VARIABLE: ["EXP-1002", "EXP-1003", "EXP-1006", "EXP-1007", "EXP-1009", "EXP-1011", "EXP-1012", "EXP-1013", "EXP-1015", "EXP-1017", "EXP-1019", "EXP-1021", "EXP-1025", "EXP-1027", "EXP-1028"],
  PAYROLL: ["EXP-1014", "EXP-1018", "EXP-1023", "EXP-1026"],
  ASSET_PENDING: ["EXP-1004", "EXP-1005"],
};
function approvedClassification(number) {
  const group = Object.keys(approved).find(key => approved[key].includes(number));
  if (!group) throw new Error("Unapproved historical expense: " + number);
  return { expense_type: ["FIXED", "VARIABLE"].includes(group) ? group : null,
    route: ["FIXED", "VARIABLE"].includes(group) ? "OPERATING" : group,
    category: number === "EXP-1027" ? "Sales Commissions" : number === "EXP-1028" ? "Marketing Expense" : null };
}
async function syncExpenseClassifications(tx, expenses, previous) {
  const old = new Map(previous.map(row => [row.id, row]));
  for (const row of expenses) {
    const before = old.get(row.id);
    if (before && row.expense_type === before.expense_type) continue;
    if (isPayrollExpense(row)) continue;
    validateExpenseType(row.expense_type);
    const [guard] = await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"='expense' AND "sourceId"=${row.id})
      OR EXISTS(SELECT 1 FROM "AutomaticSourceAlias" WHERE "sourceType"='expense' AND "sourceId"=${row.id})
      OR EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE "sourceSnapshot"->>'expenseId'=${row.id}) AS locked`;
    if (guard.locked) throw Object.assign(new Error("Posted expense classification requires the protected accounting correction workflow"), { statusCode: 409 });
    const [source] = await tx.$queryRaw`SELECT encode(sha256(convert_to(to_jsonb(e)::text,'UTF8')),'hex') AS hash FROM "Expense" e WHERE id=${row.id}`;
    await tx.$executeRaw`INSERT INTO "ExpenseClassification" ("expenseId",expense_type,route,"sourceHash",reason)
      VALUES (${row.id},${row.expense_type},'OPERATING',${source.hash},'Validated expense creation or reasoned edit; see AuditLog')
      ON CONFLICT ("expenseId") DO UPDATE SET expense_type=EXCLUDED.expense_type,"sourceHash"=EXCLUDED."sourceHash",reason=EXCLUDED.reason`;
  }
}
module.exports = { approved, approvedClassification, syncExpenseClassifications };
