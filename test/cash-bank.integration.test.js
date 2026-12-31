"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { writeAccountingSettings: settings } = require("../lib/accounting-settings");
const { writeLedgerAccount: accounts } = require("../lib/ledger-accounts");
const { writeJournalEntry: journals } = require("../lib/journal-entries");
const { writeReceivable: arWrite } = require("../lib/receivables-write");
const { writePayable: apWrite } = require("../lib/payables-write");
const { readReceivables } = require("../lib/receivables-reports");
const { readPayables } = require("../lib/payables-reports");
const { readCashBank: read } = require("../lib/cash-bank-reports");
const { writeCashBank: write, writeCashSettlement: settlement } = require("../lib/cash-bank-write");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const admin = { id: "cb-admin", name: "Cash reviewer" }, maker = { id: "cb-maker", name: "Cash maker" }, sales = { id: "cb-sales", name: "Cash sales" };
const date = value => new Date(`${value}T00:00:00Z`);
const pgTest = (name, fn) => test(name, { skip: !databaseUrl && "Requires dedicated local ALNAWAA_TEST_DATABASE_URL" }, fn);
let prisma, schema, cash, bank, overdraft, equity, expense, advance, ar, ap, income, customer, supplier, receipt, payment;
function idem(action, body, key = crypto.randomBytes(20).toString("hex"), actor = maker) { return { userId: actor.id, method: "POST", path: `/cash-test/${action}`, key, requestHash: crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex") }; }
async function ledger(code, type = "asset") { return (await accounts(prisma, "create", { code, name: code, type, reason: "Synthetic cash account" }, admin)).body.account; }
async function newBank(id, allowNegative = false, type = "Bank") {
  const row = await prisma.bankAccount.create({ data: { id, name: id, type, openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0", createdAt: new Date() } });
  const account = await ledger(id);
  return (await write(prisma, "mapping", { bankAccountId: row.id, ledgerAccountId: account.id, allowNegative, reason: "Explicit synthetic cash/bank policy" }, admin)).body.mapping;
}
async function create(kind, reference, amount = "10", extra = {}, actor = maker, idempotency) {
  const input = { kind, mappingId: cash.id, postingDate: "2026-01-10", description: `Synthetic ${kind}`, ...(extra.source ? {} : { reference, amount }),
    ...(kind === "transfer" ? { destinationMappingId: bank.id } : { counterAccountId: kind === "expense-payment" || kind === "payroll-payment" ? expense.id : kind === "employee-advance" ? advance.id : equity.id }), ...extra };
  return (await write(prisma, "create", input, actor, idempotency)).body.movement;
}
const approve = async row => (await write(prisma, "approve", { expectedRevision: row.revision, reason: "Independent synthetic approval" }, admin, undefined, row.id)).body.movement;
const post = async (row, idempotency) => (await write(prisma, "post", { expectedRevision: row.revision }, maker, idempotency, row.id)).body.movement;
const complete = async (...args) => post(await approve(await create(...args)));
const balance = async mapping => { const rows = await prisma.journalLine.aggregate({ where: { accountId: mapping.ledgerAccountId, journalEntry: { status: "posted" } }, _sum: { debit: true, credit: true } }); return (rows._sum.debit || new (require("@prisma/client").Prisma.Decimal)(0)).minus(rows._sum.credit || 0).toFixed(3); };
const footprint = async () => JSON.stringify({ journals: await prisma.journalEntry.count(), claims: await prisma.journalSourceClaim.count(), movements: await prisma.cashMovement.count(), journalEvents: await prisma.journalEvent.count(), events: await prisma.cashMovementEvent.count(), mappings: await prisma.cashBankMapping.findMany({orderBy:{id:"asc"}}), reconciliations: await prisma.bankReconciliation.count(), matches: await prisma.bankReconciliationMatch.count(), statements: await prisma.bankStatementLine.count(), counters: await prisma.journalNumberCounter.findMany() });
async function statement(mapping, code, startDate, endDate, openingBalance, closingBalance, lines = []) { return (await write(prisma, "create-reconciliation", { mappingId: mapping.id, code, statementReference: `STMT-${code}`, startDate, endDate, openingBalance, closingBalance, lines, reason: "Synthetic statement" }, maker)).body.reconciliation; }
const match = (rec, statementLineId, journalLineId, key) => write(prisma, "match", { statementLineId, journalLineId, reason: "Reviewed explicit bank match" }, maker, key, rec.id);
const finishRec = (rec, extra = {}, actor = admin) => write(prisma, "complete-reconciliation", { expectedRevision: rec.revision, reason: "Independent statement completion", ...extra }, actor, undefined, rec.id);
const cashLine = (row, mapping = cash) => row.journalEntry.lines.find(line => line.accountId === mapping.ledgerAccountId);

before(async () => {
 if (!databaseUrl) return;
 const url = new URL(databaseUrl); assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)); assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/);
 schema = `cash_${crypto.randomBytes(10).toString("hex")}`; url.searchParams.set("schema", schema);
 execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
 prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
 await prisma.companySettings.create({ data: { companyName: "Cash bank test" } });
 for (const [actor, role] of [[admin,"Admin"],[maker,"Accountant"],[sales,"Sales"]]) await prisma.user.create({ data: { ...actor, role, email: `${actor.id}@example.org`, status: "Active" } });
 customer = await prisma.customer.create({ data: { id: "cb-customer", name: "Customer", phone: "test", createdAt: new Date() } });
 supplier = await prisma.supplier.create({ data: { id: "cb-supplier", name: "Supplier", phone: "test", createdAt: new Date() } });
 await prisma.medicine.create({ data: { id: "cb-medicine", name: "Test", sku: "test", category: "test", batch: "test", supplierId: supplier.id, cost: "1", price: "1", createdAt: new Date() } });
 await settings(prisma,"configure",{cutoverDate:"2026-01-01",effectiveDate:"2026-01-01",reason:"Synthetic setup"},admin);
 const fy=(await settings(prisma,"fiscal-years",{code:"FY2026",startDate:"2026-01-01",endDate:"2026-12-31"},admin)).body.record;
 await settings(prisma,"periods",{fiscalYearId:fy.id,code:"CB2026",startDate:"2026-01-01",endDate:"2026-12-31"},admin);
 equity=await ledger("CB-EQUITY","equity");expense=await ledger("CB-EXPENSE","expense");advance=await ledger("CB-ADVANCE");ar=await ledger("CB-AR");ap=await ledger("CB-AP","liability");income=await ledger("CB-INCOME","income");
 await arWrite(prisma,"configure",{accountId:ar.id,reason:"Synthetic AR mapping"},admin);
 await apWrite(prisma,"configure",{accountId:ap.id,reason:"Synthetic AP mapping"},admin);
 cash=await newBank("cb-cash",false,"Cashbox");bank=await newBank("cb-bank");overdraft=await newBank("cb-overdraft",true);
});
after(async()=>{if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});

pgTest("AC07 mappings freeze policy, prohibit cashbox overdrafts and do not seed operational summaries",async()=>{
 assert.equal(await balance(cash),"0.000");
 await assert.rejects(prisma.cashBankMapping.update({where:{id:cash.id},data:{allowNegative:true}}),/immutable/);
 await assert.rejects(write(prisma,"mapping",{bankAccountId:cash.bankAccountId,ledgerAccountId:income.id,allowNegative:true,reason:"Wrong policy"},admin),{statusCode:409});
 await complete("deposit","CASH-CAPITAL","1000",{postingDate:"2026-01-01"});
 await complete("deposit","BANK-CAPITAL","1000",{mappingId:bank.id,postingDate:"2026-01-01"});
 assert.equal(await balance(cash),"1000.000");assert.equal((await prisma.bankAccount.findUnique({where:{id:cash.bankAccountId}})).currentBalance.toFixed(3),"0.000");
});
pgTest("AC07 expense, owner withdrawal, advance, deposit and withdrawal entries use approved classifications",async()=>{
 const operational=await prisma.bankAccount.findMany();
 for(const [kind,debit,credit] of [["expense-payment",expense.id,cash.ledgerAccountId],["owner-withdrawal",equity.id,cash.ledgerAccountId],["employee-advance",advance.id,cash.ledgerAccountId],["withdrawal",equity.id,cash.ledgerAccountId],["deposit",cash.ledgerAccountId,equity.id]]){
  const extra=kind==="employee-advance"?{employeeReference:"EMP-1",employeeName:"Test employee"}:{};
  const row=await complete(kind,`ENTRY-${kind}`,"10.125",extra);
  assert.equal(row.journalEntry.lines[0].accountId,debit);assert.equal(row.journalEntry.lines[1].accountId,credit);assert.equal(row.journalEntry.lines[0].debit,"10.125");
 }
 await assert.rejects(create("owner-withdrawal","BAD-OWNER","1",{counterAccountId:expense.id}),{statusCode:400});
 await assert.rejects(create("employee-advance","BAD-EMPLOYEE","1"),{statusCode:400});
 await assert.rejects(create("deposit","BAD-CONTROL","1",{counterAccountId:ar.id}),{statusCode:409});
 assert.deepEqual(await prisma.bankAccount.findMany(),operational);
});
pgTest("AC07 internal transfer moves only mapped cash assets and preserves total cash without revenue or expense",async()=>{
 const before=(await balance(cash));const bankBefore=await balance(bank);
 const row=await complete("transfer","TRANSFER-ONE","100.001");
 assert.equal(row.journalEntry.lines[0].accountId,bank.ledgerAccountId);assert.equal(row.journalEntry.lines[0].debit,"100.001");
 assert.equal(row.journalEntry.lines[1].accountId,cash.ledgerAccountId);
 const Decimal=require("@prisma/client").Prisma.Decimal;
 assert.equal(new Decimal(await balance(cash)).plus(await balance(bank)).toFixed(3),new Decimal(before).plus(bankBefore).toFixed(3));
 await assert.rejects(create("transfer","SELF-TRANSFER","1",{destinationMappingId:cash.id}),{statusCode:400});
});
pgTest("AC07 customer receipt and supplier payment reuse AR/AP journals and preserve subledger reconciliation",async()=>{
 await prisma.sale.create({data:{id:"cb-sale",invoiceNumber:"CB-SALE",date:date("2026-01-01"),dueDate:date("2026-01-31"),customerId:customer.id,total:"100",totalPaid:"0",remainingBalance:"100",paymentStatus:"Unpaid",deliveryStatus:"Ready",createdAt:new Date()}});
 await prisma.purchase.create({data:{id:"cb-purchase",invoiceNumber:"CB-PURCHASE",date:date("2026-01-01"),supplierId:supplier.id,medicineId:"cb-medicine",quantity:1,unitCost:"100",total:"100",paidAmount:"0",remainingBalance:"100",paymentStatus:"Unpaid",createdAt:new Date()}});
 async function recognize(service, input){let row=(await service(prisma,"create",{...input,postingDate:"2026-01-01",description:"Synthetic invoice"},maker,undefined,undefined,"invoice")).body.workflow;row=(await service(prisma,"approve",{expectedRevision:row.revision,reason:"Independent invoice approval"},admin,undefined,row.id)).body.workflow;return(await service(prisma,"post",{expectedRevision:row.revision},maker,undefined,row.id)).body.workflow;}
 const invoice=await recognize(arWrite,{saleId:"cb-sale",counterAccountId:income.id}),purchase=await recognize(apWrite,{purchaseId:"cb-purchase",dueDate:"2026-01-31",counterAccountId:expense.id});
 const beforeCashCount=await prisma.cashMovement.count();
 for(const [side,party,target] of [["customer",{customerId:customer.id},invoice],["supplier",{supplierId:supplier.id},purchase]]){
  const body={...party,mappingId:cash.id,reference:`CB-${side}`,amount:"40",postingDate:"2026-01-10",description:"Mapped settlement",allocations:[{invoiceId:target.postedDocumentId,amount:"40"}]};
  const key=idem(side,body);const first=await settlement(prisma,side,"create",body,maker,key);
  assert.deepEqual(await settlement(prisma,side,"create",body,maker,key),first);
  let row=first.body.workflow;row=(await settlement(prisma,side,"approve",{expectedRevision:row.revision,reason:"Independent cash approval"},admin,undefined,row.id)).body.workflow;
  row=(await settlement(prisma,side,"post",{expectedRevision:row.revision},maker,undefined,row.id)).body.workflow;
  assert.equal(row.postedDocument.journalEntry.lines[side==="customer"?0:1].accountId,cash.ledgerAccountId);
  if(side==="customer")receipt=row;else payment=row;
 }
 assert.equal(await prisma.cashMovement.count(),beforeCashCount);
 assert.equal((await readReceivables(prisma,"reconciliation",{asOf:"2026-01-31"})).postedScopeReconciled,true);
 assert.equal((await readPayables(prisma,"reconciliation",{asOf:"2026-01-31"})).postedScopeReconciled,true);
});
pgTest("AC07 negative balance policy covers concurrent, backdated and generic journal postings",async()=>{
 const account=await newBank("cb-race");await complete("deposit","RACE-FUND","100",{mappingId:account.id,postingDate:"2026-01-10"});
 const early=await approve(await create("withdrawal","EARLY-CASH","1",{mappingId:account.id,postingDate:"2026-01-01"}));
 await assert.rejects(post(early),{statusCode:409});assert.equal(await balance(account),"100.000");
 const a=await approve(await create("withdrawal","RACE-A","80",{mappingId:account.id})),b=await approve(await create("withdrawal","RACE-B","80",{mappingId:account.id}));
 const results=await Promise.allSettled([post(a),post(b)]);assert.equal(results.filter(row=>row.status==="fulfilled").length,1);assert.equal(await balance(account),"20.000");
 const draft=(await journals(prisma,"create",{postingDate:"2026-01-11",description:"Cannot bypass cash policy",lines:[{accountId:equity.id,debit:"21"},{accountId:account.ledgerAccountId,credit:"21"}]},admin)).body.journal;
 await assert.rejects(journals(prisma,"post",{expectedRevision:draft.revision},admin,undefined,draft.id),{statusCode:409});
 await complete("withdrawal","EXPLICIT-BANK-OVERDRAFT","20",{mappingId:overdraft.id});assert.equal(await balance(overdraft),"-20.000");
});
pgTest("AC07 duplicate and concurrent movement requests are idempotent",async()=>{
 const body={kind:"deposit",mappingId:cash.id,reference:"CASH-RETRY",amount:"1",counterAccountId:equity.id,postingDate:"2026-01-10",description:"Cash retry"};
 const key=idem("create",body);const first=await write(prisma,"create",body,maker,key);assert.deepEqual(await write(prisma,"create",body,maker,key),first);
 await assert.rejects(write(prisma,"create",body,maker,idem("create",body)),{statusCode:409});
 const approved=await approve(first.body.movement),postKey=idem("post",{expectedRevision:approved.revision});
 const result=await Promise.allSettled([post(approved,postKey),post(approved,postKey)]);assert.ok(result.some(row=>row.status==="fulfilled"));
 assert.equal((await post(approved,postKey)).journalEntryId,result.find(row=>row.status==="fulfilled").value.journalEntryId);
 assert.equal(await prisma.journalSourceClaim.count({where:{sourceType:"cash-deposit",sourceId:"CASH-RETRY"}}),1);
 const concurrent={...body,reference:"CASH-CREATE-RACE"};const creations=await Promise.allSettled([write(prisma,"create",concurrent,maker,idem("create",concurrent)),write(prisma,"create",concurrent,maker,idem("create",concurrent))]);assert.equal(creations.filter(row=>row.status==="fulfilled").length,1);
});
pgTest("AC07 expense and payroll source references preserve history and reject the second payroll representation",async()=>{
 await prisma.expenseCategory.create({data:{name:"Cash test expense"}});await prisma.expenseCategory.create({data:{name:"Salaries"}});
 const expenseSource=await prisma.expense.create({data:{id:"cb-expense",expenseNumber:"CB-EXP",date:date("2026-01-10"),categoryName:"Cash test expense",description:"Operational expense",amount:"12.125",method:"Cash",paidFromAccountId:cash.bankAccountId,paidFromAccountName:cash.accountName,createdAt:new Date()}});
 const posted=await complete("expense-payment","unused",undefined,{source:{type:"expense",id:expenseSource.id}});
 assert.equal(posted.amount,"12.125");assert.deepEqual(await prisma.expense.findUnique({where:{id:expenseSource.id}}),expenseSource);
 await assert.rejects(create("expense-payment",expenseSource.expenseNumber,"12.125"),{statusCode:409});
 const payrollExpense=await prisma.expense.create({data:{...expenseSource,id:"cb-payroll-expense",expenseNumber:"CB-SAL",categoryName:"Salaries",source:"salary",description:"Salary payment for Test worker 2026-01",amount:"30"}});
 const salary=await prisma.salaryPayment.create({data:{id:"cb-salary",date:date("2026-01-10"),employeeName:"Test worker",month:"2026-01",baseSalary:"30",deductions:"0",bonuses:"0",advances:"0",netPaidAmount:"30",method:"Cash",paidFromAccountId:cash.bankAccountId,paidFromAccountName:cash.accountName,expenseId:payrollExpense.id,createdAt:new Date()}});
 await assert.rejects(create("expense-payment","unused",undefined,{source:{type:"expense",id:payrollExpense.id}}),{statusCode:409});
 const payroll=await complete("payroll-payment","unused",undefined,{source:{type:"salary-payment",id:salary.id}});assert.equal(payroll.journalEntry.lines[0].debit,"30.000");
 await assert.rejects(create("payroll-payment","unused",undefined,{source:{type:"salary-payment",id:salary.id}}),{statusCode:409});
 const generic=(await journals(prisma,"create",{postingDate:"2026-01-11",description:"Duplicate payroll representation",source:{type:"expense",id:payrollExpense.id,snapshot:{amount:"30"}},lines:[{accountId:expense.id,debit:"30"},{accountId:cash.ledgerAccountId,credit:"30"}]},admin)).body.journal;
 await assert.rejects(journals(prisma,"post",{expectedRevision:generic.revision},admin,undefined,generic.id),{statusCode:409});
 assert.deepEqual(await prisma.salaryPayment.findUnique({where:{id:salary.id}}),salary);assert.deepEqual(await prisma.expense.findUnique({where:{id:payrollExpense.id}}),payrollExpense);
 const stale=await create("expense-payment","unused",undefined,{source:{type:"expense",id:(await prisma.expense.create({data:{...expenseSource,id:"cb-stale",expenseNumber:"CB-STALE"}})).id}});
 await prisma.expense.update({where:{id:"cb-stale"},data:{amount:"13"}});await assert.rejects(approve(stale),{statusCode:409});
});
pgTest("AC07 authorization separates creation, approval, posting, reconciliation and reversal",async()=>{
 await assert.rejects(create("deposit","FORGED-ROLE","1",{}, {...sales,role:"Admin"}),{statusCode:403});
 const draft=await create("deposit","ROLE-DRAFT","1");
 await assert.rejects(write(prisma,"approve",{expectedRevision:draft.revision,reason:"Not approver"},maker,undefined,draft.id),{statusCode:403});
 await assert.rejects(post(draft),{statusCode:409});
 await assert.rejects(write(prisma,"void",{expectedRevision:draft.revision,reason:"Not authorized"},maker,undefined,draft.id),{statusCode:403});
 const own=await create("deposit","OWN-APPROVAL","1",{},admin);await assert.rejects(approve(own),{statusCode:409});
 await assert.rejects(write(prisma,"mapping",{bankAccountId:cash.bankAccountId,ledgerAccountId:cash.ledgerAccountId,reason:"Not authorized"},maker),{statusCode:403});
});
pgTest("AC07 controlled void and reversal retain history and obey negative balance policy",async()=>{
 const pending=await create("deposit","VOID-CASH-DRAFT","1");
 assert.equal((await write(prisma,"void",{expectedRevision:pending.revision,reason:"Cancel request"},admin,undefined,pending.id)).body.movement.state,"voided");
 assert.notEqual((await create("deposit","VOID-CASH-DRAFT","1")).id,pending.id);
 const account=await newBank("cb-reversal");const deposit=await complete("deposit","REVERSE-FUND","100",{mappingId:account.id,postingDate:"2026-01-01"});const paid=await complete("expense-payment","REVERSE-EXPENSE","20",{mappingId:account.id});
 const original=await prisma.journalEntry.findUnique({where:{id:paid.journalEntryId},include:{lines:true}});
 await assert.rejects(write(prisma,"reverse",{postingDate:"2026-02-01",reason:"Cannot overdraw by reversal"},admin,undefined,deposit.journalEntryId),{statusCode:409});
 await assert.rejects(write(prisma,"reverse",{postingDate:"2026-02-01",reason:"Not authorized"},maker,undefined,paid.journalEntryId),{statusCode:403});
 const reversed=await write(prisma,"void",{expectedRevision:paid.revision,postingDate:"2026-02-01",reason:"Correct expense"},admin,undefined,paid.id);assert.equal(reversed.body.movement.state,"reversed");
 assert.deepEqual(await prisma.journalEntry.findUnique({where:{id:paid.journalEntryId},include:{lines:true}}),original);assert.equal(await balance(account),"100.000");
 await assert.rejects(write(prisma,"reverse",{postingDate:"2026-02-01",reason:"Duplicate reversal"},admin,undefined,paid.journalEntryId),{statusCode:409});
});
pgTest("AC07 failures after journal posting roll back all accounting effects and allow safe retry",async()=>{
 const row=await approve(await create("deposit","CASH-ROLLBACK","3"));const before=await footprint();const key=idem("post",{expectedRevision:row.revision});
 await prisma.$executeRawUnsafe(`CREATE FUNCTION test_cash_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='posted' AND NEW."sourceId"='CASH-ROLLBACK' THEN RAISE EXCEPTION 'Synthetic cash linkage failure' USING ERRCODE='23514'; END IF; RETURN NEW; END $$`);
 await prisma.$executeRawUnsafe('CREATE TRIGGER test_cash_fail BEFORE UPDATE ON "CashMovement" FOR EACH ROW EXECUTE FUNCTION test_cash_fail()');
 try{await assert.rejects(post(row,key),{statusCode:409});assert.equal(await footprint(),before);}finally{await prisma.$executeRawUnsafe('DROP TRIGGER test_cash_fail ON "CashMovement"');await prisma.$executeRawUnsafe('DROP FUNCTION test_cash_fail()');}
 assert.equal((await post(row,key)).state,"posted");
});
pgTest("AC07 reconciliation matches statements, carries outstanding movements forward and seals completed periods",async()=>{
 const account=await newBank("cb-reconcile");
 const deposit=await complete("deposit","REC-DEPOSIT","100",{mappingId:account.id,postingDate:"2026-01-01"});
 const paid=await complete("expense-payment","REC-PAYMENT","20",{mappingId:account.id,postingDate:"2026-01-05"});
 const transit=await complete("deposit","REC-TRANSIT","50",{mappingId:account.id,postingDate:"2026-01-10"});
 const rec=await statement(account,"JAN","2026-01-01","2026-01-31","0","80",[{externalId:"JAN-DEP",date:"2026-01-02",amount:"100",reference:"Deposit"},{externalId:"JAN-PAY",date:"2026-01-06",amount:"-20",reference:"Expense payment"}]);
 await assert.rejects(finishRec(rec),{statusCode:409});
 await assert.rejects(match(rec,rec.lines[0].id,cashLine(paid,account).id),{statusCode:409});
 const matchBody={statementLineId:rec.lines[0].id,journalLineId:cashLine(deposit,account).id,reason:"Reviewed explicit bank match"};const key=idem("match",matchBody);
 const matched=await match(rec,matchBody.statementLineId,matchBody.journalLineId,key);assert.deepEqual(await match(rec,matchBody.statementLineId,matchBody.journalLineId,key),matched);
 await match(rec,rec.lines[1].id,cashLine(paid,account).id);
 await assert.rejects(finishRec(rec,{},maker),{statusCode:403});
 assert.equal((await finishRec(rec)).body.reconciliation.status,"completed");
 const january=await read(prisma,"reconciliation",{},rec.id);assert.equal(january.state.bookClosing,"130.000");assert.equal(january.state.outstandingTotal,"50.000");assert.equal(january.state.bookDifference,"0.000");
 assert.deepEqual(january.outstanding.map(row=>row.id),[cashLine(transit,account).id]);
 assert.equal((await read(prisma,"unreconciled",{asOf:"2026-01-31"},account.id)).total,"50.000");
 const backdate=await approve(await create("deposit","SEALED-BACKDATE","1",{mappingId:account.id,postingDate:"2026-01-20"}));await assert.rejects(post(backdate),{statusCode:409});
 await assert.rejects(write(prisma,"reverse",{postingDate:"2026-01-25",reason:"Cannot rewrite cleared statement"},admin,undefined,paid.journalEntryId),{statusCode:409});
 const reversal=(await write(prisma,"reverse",{postingDate:"2026-02-01",reason:"Later period correction"},admin,undefined,paid.journalEntryId)).body.reversalJournal;
 const feb=await statement(account,"FEB","2026-02-01","2026-02-28","80","150",[{externalId:"FEB-TRANSIT",date:"2026-02-01",amount:"50",reference:"Transit cleared"},{externalId:"FEB-REVERSAL",date:"2026-02-02",amount:"20",reference:"Expense reversal"}]);
 await match(feb,feb.lines[0].id,cashLine(transit,account).id);await match(feb,feb.lines[1].id,reversal.lines.find(line=>line.accountId===account.ledgerAccountId).id);await finishRec(feb);
 const february=await read(prisma,"reconciliation",{},feb.id);assert.equal(february.state.outstandingTotal,"0.000");assert.equal(february.state.bookClosing,"150.000");
 assert.equal((await read(prisma,"reconciliation",{},rec.id)).state.outstandingTotal,"50.000");
 assert.equal((await read(prisma,"unreconciled",{asOf:"2026-02-28"},account.id)).unreconciled.length,0);
 await assert.rejects(write(prisma,"void-reconciliation",{expectedRevision:2,reason:"Must void later period first"},admin,undefined,rec.id),{statusCode:409});
 const journalBefore=await prisma.journalEntry.count();const matchBefore=await prisma.bankReconciliationMatch.count();
 assert.equal((await write(prisma,"void-reconciliation",{expectedRevision:2,reason:"Reviewed statement correction"},admin,undefined,feb.id)).body.reconciliation.status,"voided");
 assert.equal(await prisma.journalEntry.count(),journalBefore);assert.equal(await prisma.bankReconciliationMatch.count(),matchBefore);
 const replacement=await statement(account,"FEB-REPLACEMENT","2026-02-01","2026-02-28","80","150",[{externalId:"FEB-TRANSIT",date:"2026-02-01",amount:"50",reference:"Transit cleared"},{externalId:"FEB-REVERSAL",date:"2026-02-02",amount:"20",reference:"Expense reversal"}]);
 await match(replacement,replacement.lines[0].id,cashLine(transit,account).id);await match(replacement,replacement.lines[1].id,reversal.lines.find(line=>line.accountId===account.ledgerAccountId).id);await finishRec(replacement);
});
pgTest("AC07 reconciliation detects duplicate bank movements and concurrent duplicate matches",async()=>{
 const account=await newBank("cb-duplicate-statement");const a=await complete("deposit","DUP-BANK-A","10",{mappingId:account.id}),b=await complete("deposit","DUP-BANK-B","10",{mappingId:account.id});
 const lines=[{externalId:"DUP-EXT-A",date:"2026-01-10",amount:"10",reference:"Identical bank reference"},{externalId:"DUP-EXT-B",date:"2026-01-10",amount:"10",reference:"Identical bank reference"}];
 await assert.rejects(statement(account,"BAD-DUP-EXT","2026-01-01","2026-01-31","0","20",[lines[0],lines[0]]),{statusCode:400});
 const rec=await statement(account,"DUP-JAN","2026-01-01","2026-01-31","0","20",lines);
 const race=await Promise.allSettled([match(rec,rec.lines[0].id,cashLine(a,account).id),match(rec,rec.lines[0].id,cashLine(b,account).id)]);assert.equal(race.filter(row=>row.status==="fulfilled").length,1);
 const first=await prisma.bankReconciliationMatch.findUnique({where:{statementLineId:rec.lines[0].id}});const remaining=first.journalLineId===cashLine(a,account).id?cashLine(b,account).id:cashLine(a,account).id;
 await match(rec,rec.lines[1].id,remaining);
 const report=await read(prisma,"reconciliation",{},rec.id);assert.equal(report.duplicateCandidates.length,1);
 await assert.rejects(finishRec(rec),{statusCode:409});await finishRec(rec,{duplicateReviewReason:"Bank confirms these are two distinct payments with separate external IDs"});
 await assert.rejects(statement(account,"DUP-FEB","2026-02-01","2026-02-28","20","30",[{...lines[0],date:"2026-02-02"}]),{statusCode:409});
});
pgTest("AC07 rejects invalid reconciliation opening, overlap, statement totals and immutable evidence edits",async()=>{
 const account=await newBank("cb-bad-statement");const before=await footprint();
 await assert.rejects(statement(account,"BAD-OPEN","2026-01-01","2026-01-31","1","1"),{statusCode:409});
 await assert.rejects(statement(account,"BAD-TOTAL","2026-01-01","2026-01-31","0","1"),{statusCode:409});assert.equal(await footprint(),before);
 const rec=await statement(account,"VALID-EMPTY","2026-01-01","2026-01-31","0","0");
 await assert.rejects(statement(account,"OVERLAP","2026-01-15","2026-02-01","0","0"),{statusCode:409});
 await assert.rejects(prisma.bankStatementLine.create({data:{reconciliationId:rec.id,lineNumber:1,externalId:"APPEND-LATE",date:date("2026-01-10"),amount:"1",reference:"Cannot change sealed statement payload"}}),/line count and total/);
 await assert.rejects(prisma.bankReconciliation.update({where:{id:rec.id},data:{closingBalance:"1",updatedById:admin.id,updatedByName:admin.name}}),/immutable/);
 await assert.rejects(prisma.bankReconciliation.delete({where:{id:rec.id}}),/cannot be changed/);
 await finishRec(rec);
 await assert.rejects(prisma.bankReconciliationEvent.deleteMany(),/cannot be changed/);
});
pgTest("AC07 cashbook pagination preserves aggregates and source drill-down reaches invoices, expenses and payroll",async()=>{
 const query={from:"2026-01-01",to:"2026-02-28"};const whole=await read(prisma,"ledger",{...query,limit:"100"},cash.id);let cursor;const visited=[];
 do{const page=await read(prisma,"ledger",{...query,limit:"2",...(cursor?{cursor}:{})},cash.id);for(const key of["openingBalance","periodDebit","periodCredit","closingBalance"])assert.equal(page[key],whole[key]);visited.push(...page.entries.map(row=>row.id));cursor=page.nextCursor;}while(cursor);
 assert.deepEqual(visited,whole.entries.map(row=>row.id));assert.equal(whole.entries.at(-1).runningBalance,whole.closingBalance);
 const receiptSource=await read(prisma,"source",{},receipt.sourceId,"ar-receipt");assert.ok(receiptSource.invoiceLinks.some(row=>row.type==="sale"&&row.id==="cb-sale"));
 const supplierSource=await read(prisma,"source",{},payment.sourceId,"ap-payment");assert.ok(supplierSource.invoiceLinks.some(row=>row.type==="purchase"&&row.id==="cb-purchase"));
 assert.equal((await read(prisma,"source",{},"cb-expense","expense")).source.amount,"12.125");assert.equal((await read(prisma,"source",{},"cb-salary","salary-payment")).source.month,"2026-01");
 assert.equal((await read(prisma,"source",{},"TRANSFER-ONE","cash-transfer")).source.kind,"transfer");
 const cashbooks=await read(prisma,"mappings",{asOf:"2026-02-28"});assert.equal(cashbooks.mappings.find(row=>row.id===cash.id).balance,await balance(cash));
});
pgTest("AC07 posted payroll expense with a missing legacy salary link cannot be paid again",async()=>{
 const bankAccount=await prisma.bankAccount.create({data:{id:"cb-legacy-bank",name:"Legacy bank",type:"Bank",openingBalance:"0",currentBalance:"0",totalDeposits:"0",totalWithdrawals:"0",createdAt:new Date()}});const ledgerAccount=await ledger("CB-LEGACY-CASH");
 const oldExpense=await prisma.expense.create({data:{id:"cb-legacy-expense",expenseNumber:"CB-LEGACY-SAL",date:date("2026-01-10"),categoryName:"Salaries",source:"salary",description:"Salary payment for Legacy worker 2026-01",amount:"30",method:"Cash",paidFromAccountId:bankAccount.id,paidFromAccountName:bankAccount.name,createdAt:new Date()}});
 const salary=await prisma.salaryPayment.create({data:{id:"cb-legacy-salary",date:date("2026-01-10"),employeeName:"Legacy worker",month:"2026-01",baseSalary:"30",deductions:"0",bonuses:"0",advances:"0",netPaidAmount:"30",method:"Cash",paidFromAccountId:bankAccount.id,paidFromAccountName:bankAccount.name,createdAt:new Date()}});
 for(const [ref,postingDate,lines,source]of[["FUND","2026-01-01",[{accountId:ledgerAccount.id,debit:"100"},{accountId:equity.id,credit:"100"}],undefined],["OLD-SALARY","2026-01-10",[{accountId:expense.id,debit:"30"},{accountId:ledgerAccount.id,credit:"30"}],{type:"expense",id:oldExpense.id,snapshot:{amount:"30"}}]]){const draft=(await journals(prisma,"create",{postingDate,description:`Existing ${ref}`,lines,...(source?{source}:{})},admin)).body.journal;await journals(prisma,"post",{expectedRevision:draft.revision},admin,undefined,draft.id);}
 const selected=(await write(prisma,"mapping",{bankAccountId:bankAccount.id,ledgerAccountId:ledgerAccount.id,reason:"Map historical committed balances without backfill"},admin)).body.mapping;
 await assert.rejects(create("payroll-payment","unused",undefined,{mappingId:selected.id,source:{type:"salary-payment",id:salary.id}}),{statusCode:409});
 assert.equal(await balance(selected),"70.000");assert.equal((await prisma.salaryPayment.findUnique({where:{id:salary.id}})).expenseId,null);assert.deepEqual(await prisma.expense.findUnique({where:{id:oldExpense.id}}),oldExpense);
});
pgTest("AC07 mapped legacy settlement retries survive source changes without another cash event",async()=>{
 const source=await prisma.customerPayment.create({data:{id:"cb-legacy-retry",receiptNumber:"CB-LEGACY-RETRY",date:date("2026-01-10"),saleId:"cb-sale",customerId:customer.id,invoiceNumber:"CB-SALE",invoiceTotal:"100",amount:"1",method:"Cash",bankAccountId:cash.bankAccountId,bankAccountName:cash.accountName,createdAt:new Date()}});
 const body={legacyPaymentId:source.id,mappingId:cash.id,postingDate:"2026-01-10",description:"Legacy cash retry"},key=idem("legacy-settlement",body);
 const first=await settlement(prisma,"customer","create",body,maker,key);
 await prisma.customerPayment.update({where:{id:source.id},data:{bankAccountId:bank.bankAccountId,bankAccountName:bank.accountName}});
 assert.deepEqual(await settlement(prisma,"customer","create",body,maker,key),first);
 await assert.rejects(settlement(prisma,"customer","create",body,maker,idem("legacy-settlement",body)),{statusCode:409});
 await assert.rejects(settlement(prisma,"customer","approve",{expectedRevision:first.body.workflow.revision,reason:"Source changed"},admin,undefined,first.body.workflow.id),{statusCode:409});
});
pgTest("AC07 explicit legacy transfer and owner withdrawal recognition do not mutate operational history",async()=>{
 const legacy=await prisma.internalTransfer.create({data:{id:"cb-legacy-transfer",transferNumber:"CB-TRANSFER-LEGACY",date:date("2026-01-10"),fromAccountId:cash.bankAccountId,fromAccountName:cash.accountName,toAccountId:bank.bankAccountId,toAccountName:bank.accountName,amount:"2.125",createdAt:new Date()}});
 const transfer=await complete("transfer","unused",undefined,{source:{type:"internal-transfer",id:legacy.id}});assert.equal(transfer.amount,"2.125");assert.equal(transfer.journalEntry.lines[0].accountId,bank.ledgerAccountId);
 assert.deepEqual(await prisma.internalTransfer.findUnique({where:{id:legacy.id}}),legacy);
 await assert.rejects(create("transfer",legacy.transferNumber,"2.125"),{statusCode:409});
 const withdrawal=await prisma.withdrawal.create({data:{id:"cb-legacy-owner",date:date("2026-01-10"),type:"Owner withdrawal",amount:"1.125",withdrawnBy:"Test owner",accountId:cash.bankAccountId,accountName:cash.accountName,createdAt:new Date()}});
 const owner=await complete("owner-withdrawal","unused",undefined,{source:{type:"withdrawal",id:withdrawal.id}});assert.equal(owner.journalEntry.lines[0].accountId,equity.id);assert.deepEqual(await prisma.withdrawal.findUnique({where:{id:withdrawal.id}}),withdrawal);
 assert.equal((await read(prisma,"source",{},legacy.id,"internal-transfer")).source.id,legacy.id);
});
pgTest("AC07 report snapshots stay consistent while a cash movement posts concurrently",async()=>{
 const draft=await approve(await create("deposit","REPORT-SNAPSHOT","1"));const query={from:"2026-01-01",to:"2026-01-31"},before=await read(prisma,"ledger",query,cash.id);
 const proxy={$transaction:(work,options)=>prisma.$transaction(tx=>work(new Proxy(tx,{get(target,key){if(key!=="cashBankMapping")return target[key];return new Proxy(target.cashBankMapping,{get(model,field){if(field!=="findUnique")return model[field];return async args=>{const result=await model.findUnique(args);const[mode]=await tx.$queryRaw`SELECT current_setting('transaction_read_only') AS readonly,current_setting('transaction_isolation') AS isolation`;assert.equal(mode.readonly,"on");assert.equal(mode.isolation,"repeatable read");await post(draft);return result;};}});}})),options)};
 const during=await read(proxy,"ledger",query,cash.id);assert.equal(during.closingBalance,before.closingBalance);assert.equal(during.periodDebit,before.periodDebit);
 const after=await read(prisma,"ledger",query,cash.id);assert.notEqual(after.closingBalance,before.closingBalance);
 await assert.rejects(read(prisma,"ledger",{...query,cursor:"not-a-valid-cursor"},cash.id),{statusCode:400});
});
pgTest("AC07 database requires nonempty approval, completion and void reasons",async()=>{
 const draft=await create("deposit","REQUIRED-REASON","1");
 await assert.rejects(prisma.cashMovement.update({where:{id:draft.id},data:{status:"approved",updatedById:admin.id,updatedByName:admin.name,approvedById:admin.id,approvedByName:admin.name,approvalReason:null}}),/constraint/i);
 await assert.rejects(prisma.cashMovement.update({where:{id:draft.id},data:{status:"voided",updatedById:admin.id,updatedByName:admin.name,voidedById:admin.id,voidedByName:admin.name,voidReason:null}}),/constraint/i);
 const account=await newBank("cb-required-reasons"),rec=await statement(account,"REASON-JAN","2026-01-01","2026-01-31","0","0");
 await assert.rejects(prisma.bankReconciliation.update({where:{id:rec.id},data:{status:"completed",updatedById:admin.id,updatedByName:admin.name,completedById:admin.id,completedByName:admin.name,completionReason:null}}),/constraint/i);
 await assert.rejects(prisma.bankReconciliation.update({where:{id:rec.id},data:{status:"voided",updatedById:admin.id,updatedByName:admin.name,voidedById:admin.id,voidedByName:admin.name,voidReason:null}}),/constraint/i);
});
