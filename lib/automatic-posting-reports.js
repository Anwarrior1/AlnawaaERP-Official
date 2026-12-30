"use strict";
const { Prisma } = require("@prisma/client");
const { assertRecordId } = require("./security");
const { fields, fail } = require("./cash-bank");
const { transactionScope } = require("./automatic-posting-adapters");
const { controlError } = require("./accounting-controls");
function present(value) { return JSON.parse(JSON.stringify(value, function (key, item) { const raw = this[key]; return typeof raw === "bigint" ? raw.toString() : Prisma.Decimal.isDecimal(raw) ? raw.toFixed(3) : item; })); }
async function requireSourceRead(tx, actor, sourceType) { await tx.$queryRaw`SELECT ac_require(${actor.id},auto_source_module(${sourceType})||'.read')::text`; }
async function readAutomaticPosting(prisma, identity, query = {}) {
 fields(query, ["kind", "operationId", "sourceType", "cursor", "limit", "periodId"]);
 const kind = query.kind ?? "status", limit = Number(query.limit ?? 50);
 if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw fail("limit must be 1–100");
 if (query.cursor) assertRecordId(query.cursor, "Source cursor");
 try { return await prisma.$transaction(async tx => {
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;
  await tx.$queryRaw`SELECT ac_require(${identity.id},'automatic-posting.read')::text`;
  const policy = await tx.automaticPostingPolicy.findFirst({ where: { status: "active" }, orderBy: { sequence: "desc" } });
  if (kind === "status") return present({ state: policy ? "enabled" : "disabled", policy: policy ? { id: policy.id, sequence: policy.sequence, cutoverDate: policy.cutoverDate, serviceActorId: policy.serviceActorId } : null, workflow: "capture-pending-independent-approval-service-posting", historicalBackfill: false, currency: "LYD", precision: 3 });
  if (kind === "policies") {
   await tx.$queryRaw`SELECT ac_require(${identity.id},'automatic-posting.configure')::text`;
   const policies = await tx.automaticPostingPolicy.findMany({ take: limit, orderBy: { id: "asc" }, ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}) });
   for (const p of policies) { for (const scope of p.configuration.scopes) await requireSourceRead(tx, identity, scope); for (const [key, module] of Object.entries({ payroll: "payroll", expenses: "expenses-revenue", withdrawals: "cash-bank", bankMovements: "cash-bank", inventory: "inventory", assets: "fixed-assets", taxCurrencies: "tax-currencies" })) if (p.configuration[key]) await requireSourceRead(tx,identity,module); }
   return present({ policies });
  }
  if (kind === "operation") {
   const id = assertRecordId(query.operationId, "Canonical operation id"), operation = await tx.automaticOperation.findUnique({ where: { id } });
   if (!operation) throw fail("Canonical operation not found", 404); await requireSourceRead(tx, identity, operation.sourceType);
   const plans = await tx.automaticPostingPlan.findMany({ where: { operationId: id }, include: { roles: true }, orderBy: { version: "asc" } });
   for (const p of plans) for (const step of p.semantics.steps) await requireSourceRead(tx, identity, step.module);
   const facts = await tx.automaticSourceFact.findMany({ where: { operationId: id }, take: limit + 1, orderBy: { id: "asc" }, ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}) });
   return present({ operation, facts: facts.slice(0, limit), nextCursor: facts.length > limit ? facts[limit-1].id : null, aliases: await tx.automaticSourceAlias.findMany({ where: { operationId: id } }), plans: plans.map(p => ({ ...p, roles: p.roles.map(r => ({ ...r, journalHref: r.journalEntryId ? `/api/journals/${encodeURIComponent(r.journalEntryId)}` : null })) })), events: await tx.automaticPostingEvent.findMany({ where: { operationId: id }, take: 100, orderBy: { sequence: "desc" } }) });
  }
  if (kind === "operations") {
   if (query.sourceType) await requireSourceRead(tx, identity, query.sourceType);
   const rows = await tx.$queryRaw`SELECT o.* FROM "AutomaticOperation" o WHERE ac_permitted(${identity.id},auto_source_module(o."sourceType")||'.read') AND (${query.sourceType ?? null}::text IS NULL OR o."sourceType"=${query.sourceType ?? null}::text) AND (${query.cursor ?? null}::text IS NULL OR o.id>${query.cursor ?? null}::text) ORDER BY o.id LIMIT ${limit+1}`;
   const operations = [];
   for (const o of rows.slice(0,limit)) { const latestFact = await tx.automaticSourceFact.findFirst({ where: { operationId: o.id }, orderBy: { version: "desc" } }); const plans = await tx.automaticPostingPlan.findMany({ where: { operationId: o.id }, select: { id: true, version: true, status: true, originalPlanId: true, postingDate: true }, orderBy: { version: "desc" } }); const review = await tx.automaticPostingEvent.findFirst({ where: { operationId: o.id, action: "attempt-failed" }, orderBy: { sequence: "desc" } }); operations.push({ ...o, latestFact, plans, review, href: `/api/automatic-posting/operations/${encodeURIComponent(o.id)}` }); }
   return present({ operations, nextCursor: rows.length>limit ? rows[limit-1].id : null });
  }
  if (kind === "legacy-review") {
   const tables = { sale: "Sale", purchase: "Purchase", "customer-payment": "CustomerPayment", "supplier-payment": "SupplierPayment", expense: "Expense", "salary-payment": "SalaryPayment", withdrawal: "Withdrawal", "internal-transfer": "InternalTransfer", "account-transaction": "AccountTransaction" };
   if (!Object.hasOwn(tables,query.sourceType)) throw fail("Select a supported legacy source type"); await requireSourceRead(tx,identity,query.sourceType);
   const rows=await tx.$queryRaw(Prisma.sql`SELECT r.id,r.date::text FROM ${Prisma.raw('"'+tables[query.sourceType]+'"')} r WHERE NOT EXISTS(SELECT 1 FROM "AutomaticSourceAlias" a WHERE a."sourceType"=${query.sourceType} AND a."sourceId"=r.id) AND NOT EXISTS(SELECT 1 FROM "JournalSourceClaim" c WHERE c."sourceType"=${query.sourceType} AND c."sourceId"=r.id) AND (${query.cursor??null}::text IS NULL OR r.id>${query.cursor??null}::text) ORDER BY r.id LIMIT ${limit+1}`);
   return { records:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].id:null,status:"registration-unverified",meaning:"References require review; absence here does not prove an unposted financial event or independent expense",backfillPerformed:false };
  }
  if (kind === "reconciliation") {
   assertRecordId(query.periodId,"Accounting period id");
   for (const module of ["financial-statements","sales","purchases","receivables","payables","inventory","fixed-assets","expenses-revenue","tax-currencies","cash-bank","payroll"]) await requireSourceRead(tx,identity,module);
   const statements = await require("./financial-statements-reports").readFinancialStatements(transactionScope(tx),"reconciliation",{periodId:query.periodId},undefined,identity);
   const [canonical] = await tx.$queryRaw`SELECT count(*)::int AS "postedPlans",coalesce(sum(expected),0)::text AS "expectedRoles",coalesce(sum(actual),0)::text AS "actualRoles" FROM (SELECT p.id,(SELECT sum(jsonb_array_length(s->'roles')) FROM jsonb_array_elements(p.semantics->'steps') s) expected,(SELECT count(*) FROM "AutomaticPostingRole" r WHERE r."planId"=p.id) actual FROM "AutomaticPostingPlan" p JOIN "AccountingPeriod" a ON a.id=${query.periodId} WHERE p.status='posted' AND p."postingDate" BETWEEN a."startDate" AND a."endDate") q`;
   const payroll = await tx.$queryRaw`WITH payroll_accounts AS (
    SELECT DISTINCT account_id FROM "AutomaticPostingPolicy" p CROSS JOIN LATERAL unnest(ARRAY[p.configuration->'payroll'->>'expenseAccountId',p.configuration->'payroll'->>'payableAccountId',p.configuration->'payroll'->>'deductionAccountId',p.configuration->'payroll'->>'advanceAccountId']) account_id JOIN "AccountingPeriod" a ON a.id=${query.periodId} WHERE p.status='active' AND p."cutoverDate"<=a."endDate" AND account_id IS NOT NULL
    UNION SELECT account_id FROM "AutomaticPayrollPosting" p CROSS JOIN LATERAL unnest(ARRAY[p."expenseAccountId",p."payableAccountId",p."deductionAccountId",p."advanceAccountId"]) account_id JOIN "AccountingPeriod" a ON a.id=${query.periodId} WHERE p."postingDate"<=a."endDate"
   ),expected_lines AS (
    SELECT l."accountId",l.debit-l.credit amount,j."postingDate" FROM "AutomaticPayrollPosting" p JOIN "AutomaticPostingPlan" q ON q.id=p."planId" JOIN "AutomaticPostingRole" r ON (r."planId"=q.id OR r."planId" IN(SELECT id FROM "AutomaticPostingPlan" WHERE "originalPlanId"=q.id AND status='posted')) JOIN "JournalLine" l ON l."journalEntryId"=r."journalEntryId" JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted' AND l."accountId" IN(p."expenseAccountId",p."payableAccountId",p."deductionAccountId",p."advanceAccountId")
    UNION ALL SELECT l."accountId",l.debit-l.credit,j."postingDate" FROM "CashMovement" m JOIN "JournalEntry" j ON (j.id=m."journalEntryId" OR j."originalJournalId"=m."journalEntryId") JOIN "JournalLine" l ON l."journalEntryId"=j.id AND l."accountId"=m."counterAccountId" WHERE m.status='posted' AND m.kind='employee-advance' AND j.status='posted' AND (EXISTS(SELECT 1 FROM "AutomaticPayrollPosting" p WHERE p."employeeReference"=m.snapshot->>'employeeReference' AND p."advanceAccountId"=m."counterAccountId") OR EXISTS(SELECT 1 FROM "AutomaticPostingPolicy" p CROSS JOIN LATERAL jsonb_each_text(p.configuration->'payroll'->'employees') employee WHERE p.status='active' AND p.configuration->'payroll'->>'advanceAccountId'=m."counterAccountId" AND employee.value=m.snapshot->>'employeeReference'))
   ),expected AS (SELECT e."accountId",sum(e.amount) amount FROM expected_lines e JOIN "AccountingPeriod" a ON a.id=${query.periodId} WHERE e."postingDate"<=a."endDate" GROUP BY e."accountId") SELECT payroll_account.account_id AS "accountId",coalesce(e.amount,0)::numeric(40,3)::text AS "registeredPayrollBalance",(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "AccountingPeriod" a ON a.id=${query.periodId} WHERE l."accountId"=payroll_account.account_id AND j.status='posted' AND j."postingDate"<=a."endDate") AS "generalLedgerBalance" FROM payroll_accounts payroll_account LEFT JOIN expected e ON e."accountId"=payroll_account.account_id ORDER BY payroll_account.account_id`;

   const [backlog] = await tx.$queryRaw`SELECT count(*)::int AS pending FROM "AutomaticOperation" o JOIN "AccountingPeriod" a ON a.id=${query.periodId} CROSS JOIN LATERAL (SELECT snapshot FROM "AutomaticSourceFact" WHERE "operationId"=o.id ORDER BY version DESC LIMIT 1) f WHERE o.eligible AND coalesce(f.snapshot->>'deleted','false')<>'true' AND coalesce(f.snapshot->>'terminal','false')<>'true' AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "operationId"=o.id AND status='posted' AND "originalPlanId" IS NULL) AND (EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "operationId"=o.id AND status IN('draft','approved') AND "originalPlanId" IS NULL AND "postingDate" BETWEEN a."startDate" AND a."endDate") OR (NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "operationId"=o.id AND status IN('draft','approved') AND "originalPlanId" IS NULL) AND (f.snapshot->>'date')::date BETWEEN a."startDate" AND a."endDate"))`;
   const pending=backlog.pending;
   return present({ ...statements, canonical: { ...canonical, complete:canonical.expectedRoles===canonical.actualRoles, pendingEligibleOperations:pending }, payroll:{accounts:payroll,reconciled:payroll.every(r=>require("./accounting-reports").decimalUnits(r.registeredPayrollBalance)===require("./accounting-reports").decimalUnits(r.generalLedgerBalance)),basis:"Dedicated payroll accounts; unrelated manual postings are reported as differences"},fullyReconciled:statements.fullyReconciled&&canonical.expectedRoles===canonical.actualRoles&&pending===0&&payroll.every(r=>require("./accounting-reports").decimalUnits(r.registeredPayrollBalance)===require("./accounting-reports").decimalUnits(r.generalLedgerBalance)) });
  }
  throw fail("Unknown automatic posting report",404);
 },{isolationLevel:"RepeatableRead",timeout:30000}); } catch(error) { throw controlError(error); }
}
module.exports={readAutomaticPosting,present};
