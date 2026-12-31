"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const { isPayrollExpense, isOperatingExpense, validateExpenseType } = require("../public/expense-policy");
const { approvedClassification, approved } = require("../lib/expense-classification");
const { calculateProfit } = require("../public/profit-calculation");

test("approved classification roster is exact and excludes voided sources", () => {
  assert.equal(approved.FIXED.length,4);assert.equal(approved.VARIABLE.length,15);
  assert.equal(approved.PAYROLL.length,4);assert.equal(approved.ASSET_PENDING.length,2);
  assert.equal(new Set(Object.values(approved).flat()).size,25);
  assert.throws(()=>approvedClassification("EXP-1022"),/Unapproved/);
  assert.deepEqual(approvedClassification("EXP-1027"),{expense_type:"VARIABLE",route:"OPERATING",category:"Sales Commissions"});
  assert.deepEqual(approvedClassification("EXP-1028"),{expense_type:"VARIABLE",route:"OPERATING",category:"Marketing Expense"});
});
test("types reject arbitrary values; vendors never determine fixed/variable classification", () => {
  for(const value of [undefined,null,"ASSET","SALARY","fixed",""])assert.throws(()=>validateExpenseType(value),/FIXED or VARIABLE/);
  assert.equal(validateExpenseType("FIXED"),"FIXED");assert.equal(validateExpenseType("VARIABLE"),"VARIABLE");
  assert.equal(isOperatingExpense({expense_type:"FIXED",vendorId:"vendor"}),true);
});
test("payroll, pending assets and voids are excluded from operating expense sections", () => {
  for(const row of [{source:"salary"},{category:"Salaries"},{expenseRoute:"PAYROLL"},{assetRoutingPending:true},{expenseRoute:"ASSET_PENDING"},{voided:true}])assert.equal(isOperatingExpense(row),false);
  assert.equal(isPayrollExpense({id:"linked"},[{expenseId:"linked"}]),true);
  assert.equal(isPayrollExpense({expenseClass:"Sales Commissions",source:"expense"}),false);
});
test("profit deducts payroll once and keeps commissions/marketing separate from assets", () => {
  const expenses=[{id:"pay",source:"salary",amount:9000},{amount:11750,expense_type:"VARIABLE",expenseClass:"Sales Commissions"},
    {amount:4460,expense_type:"VARIABLE",expenseClass:"Marketing Expense"},{amount:2540,assetRoutingPending:true},{amount:1500,voided:true}];
  const salaries=[{expenseId:"pay",netPaidAmount:9000}];
  assert.equal(calculateProfit(100000,expenses,salaries),74790);
  assert.equal(calculateProfit(100000,expenses.filter(e=>e.source!=="salary"),salaries),74790);
});
function harness() {
  const source=fs.readFileSync(require.resolve("../server"),"utf8");
  const db={expenses:[{id:"exp-1",expenseNumber:"EXP-1",date:"2026-08-01",amount:10,source:"expense",expense_type:"FIXED",accountTransactionId:"txn",paidFromAccountId:"cash"}],
    salaryPayments:[],financialVoids:[],accountTransactions:[{id:"txn",date:"2026-08-01",type:"withdrawal",sourceId:"exp-1",amount:-10,accountId:"cash"}],auditLogs:[]};
  const ctx={db,requestDatabase:()=>db,isPayrollExpense,validateExpenseType,
    throwError:(message,statusCode)=>{throw Object.assign(Error(message),{statusCode})},
    cleanText:v=>String(v).trim(),moneyNumber:v=>Number(v),requireAccount:id=>({id,name:id}),requireVendor:id=>({id}),
    normalizeDateOnly:v=>v,updateAccountBalances:()=>{},addAudit:(actor,action,detail)=>db.auditLogs.push({actor,action,detail}),
    reverseAccountTransaction:id=>{db.accountTransactions.find(t=>t.id===id).reversed=true},
    recordFinancialVoid:(entityType,row,actor,reason)=>db.financialVoids.push({entityType,entityId:row.id,snapshot:structuredClone(row),actor,reason})};
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf("function assertExpenseOperationalMutable("),source.indexOf("function createExpense("))+
    source.slice(source.indexOf("function updateExpense("),source.indexOf("function createSalaryPayment(")),ctx);
  return ctx;
}
const input={date:"2026-08-01",amount:10,description:"Checked",method:"Cash",accountId:"cash",expense_type:"VARIABLE",reason:"Evidence-based correction"};
test("edit requires a reason, validates type and preserves source linkage with before/after audit",()=>{
  const h=harness();const original=structuredClone(h.db);
  for(const patch of [{reason:""},{expense_type:"ASSET"},{amount:-1}]){
    assert.throws(()=>h.updateExpense("exp-1",{...input,...patch},{id:"owner"}));assert.deepEqual(h.db,original);
  }
  h.updateExpense("exp-1",input,{id:"owner"});
  assert.equal(h.db.expenses[0].accountTransactionId,"txn");assert.equal(h.db.expenses[0].expense_type,"VARIABLE");
  const audit=JSON.parse(h.db.auditLogs[0].detail);assert.equal(audit.reason,input.reason);assert.equal(audit.before.expense_type,"FIXED");assert.equal(audit.after.expense_type,"VARIABLE");
});
test("void retains original expense and captures history; repeated void is rejected",()=>{
  const h=harness(),original=structuredClone(h.db.expenses[0]);
  h.deleteExpense("exp-1",{id:"owner"},{reason:"Confirmed cancellation"});
  assert.deepEqual(h.db.expenses,[original]);assert.equal(h.db.accountTransactions[0].reversed,true);
  assert.deepEqual(h.db.financialVoids[0].snapshot,original);
  assert.throws(()=>h.deleteExpense("exp-1",{id:"owner"},{reason:"Again"}),/already been voided/);
  assert.equal(h.db.financialVoids.length,1);
});
test("inconsistent cash evidence blocks edit and void without mutation",()=>{
  for(const corrupt of [t=>t.amount=-9,t=>t.reversed=true,t=>t.sourceId="other",t=>t.date="2026-08-02"]){
    const h=harness();corrupt(h.db.accountTransactions[0]);const before=structuredClone(h.db);
    assert.throws(()=>h.updateExpense("exp-1",input,{id:"owner"}),/inconsistent/);
    assert.throws(()=>h.deleteExpense("exp-1",{id:"owner"},{reason:"No"}),/inconsistent/);assert.deepEqual(h.db,before);
  }
});
test("posted expenses hand off to protected accounting workflows, without modifying journals",async()=>{
  const source=fs.readFileSync(require.resolve("../server"),"utf8");
  for(const linked of ["journalSourceClaim","automaticSourceAlias","expenseRevenueDocument"]){
    const prisma=Object.fromEntries(["journalSourceClaim","automaticSourceAlias","expenseRevenueDocument"].map(name=>[name,{findFirst:async()=>name===linked?{id:"posted"}:null}]));
    const ctx=vm.createContext({activeStorage:{kind:"postgres"},getPrisma:()=>prisma,throwError:(m,s)=>{throw Object.assign(Error(m),{statusCode:s})}});
    vm.runInContext(source.slice(source.indexOf("async function assertExpenseAccountingMutable("),source.indexOf("function assertExpenseOperationalMutable(")),ctx);
    await assert.rejects(ctx.assertExpenseAccountingMutable("expense"),e=>e.statusCode===409&&/correction\/reversal/.test(e.message));
  }
});
test("expense UI renders fixed/variable sections, optional vendors and separate payroll totals",()=>{
  const source=fs.readFileSync(require.resolve("../public/app"),"utf8");
  const state={expenses:[{id:"fixed",expense_type:"FIXED",amount:11.125,vendorId:"vendor",date:"2026-08-01",description:"Fixed sample"},
    {id:"variable",expense_type:"VARIABLE",amount:20,date:"2026-08-01",description:"Variable sample"},
    {id:"salary",source:"salary",amount:5.5,date:"2026-08-01",description:"Payroll must stay separate"},
    {id:"asset",assetRoutingPending:true,amount:1000,date:"2026-08-01",description:"Asset must stay separate"}],
    salaryPayments:[{expenseId:"salary",netPaidAmount:5.5}]};
  const elements={generalExpenseTable:{},vendorExpenseTable:{}},summary={};
  const {profitUnits,presentProfitUnits}=require("../public/profit-calculation");
  const ctx=vm.createContext({state,elements,isOperatingExpense,profitUnits,presentProfitUnits,
    document:{getElementById:()=>summary,querySelectorAll:()=>[]},reportCard:row=>row.join(":"),financialValue:String,
    escapeHtml:String,formatDate:String,formatMoney:String,expenseDescription:e=>e.description,vendorName:()=>"Optional vendor",
    ui:String,expenseActions:()=>"",expenseAccountingLink:()=>""});
  vm.runInContext(source.slice(source.indexOf("function renderExpenses()"),source.indexOf("function expenseAccountingLink(")),ctx);
  ctx.renderExpenses();
  assert.match(elements.generalExpenseTable.innerHTML,/Fixed sample/);assert.doesNotMatch(elements.generalExpenseTable.innerHTML,/Variable sample|Payroll must|Asset must/);
  assert.match(elements.vendorExpenseTable.innerHTML,/Variable sample/);assert.doesNotMatch(elements.vendorExpenseTable.innerHTML,/Fixed sample|Payroll must|Asset must/);
  assert.match(summary.innerHTML,/Payroll total:5.5/);assert.match(summary.innerHTML,/Combined operating expense total:36.625/);
  const html=fs.readFileSync(require.resolve("../public/index.html"),"utf8");
  assert.match(html,/<h3>Fixed Expenses<\/h3>/);assert.match(html,/<h3>Variable Expenses<\/h3>/);
  assert.doesNotMatch(html,/id="vendorExpenseVendorSearch"[^>]*\brequired\b/);
});
test("closed periods and hard deletion reject persistence and roll back the claimed revision",async()=>{
  const {persistDatabaseChanges}=require("../lib/postgres-store");
  const {normalizeDatabase}=require("../lib/json-normalize");
  const expense={id:"expense-fixture",expenseNumber:"EXP-FIXTURE",date:"2026-08-01",amount:10,category:"Other expenses",
    description:"Fixture only",method:"Cash",source:"expense",paidFromAccountId:"acct-cashbox",createdAt:"2026-08-01T00:00:00.000Z",expense_type:"VARIABLE"};
  for(const operation of ["edit","void","hard-delete"]){
    const previous=normalizeDatabase({expenses:[expense]}),next=structuredClone(previous);
    if(operation==="edit")next.expenses[0].amount=11;
    if(operation==="void")next.financialVoids.push({id:"fixture-void",entityType:"expense",entityId:expense.id,reason:"Fixture",snapshot:expense,voidedAt:"2026-08-02T00:00:00Z"});
    if(operation==="hard-delete")next.expenses=[];
    let revision=1,committed=false;
    const tx={$queryRaw:async strings=>strings.join("").includes("AccountingPeriod")?[{status:"closed"}]:[],
      companySettings:{updateMany:async()=>{revision++;return {count:1}}}};
    const prisma={$transaction:async callback=>{try{await callback(tx);committed=true}catch(e){revision=1;throw e}}};
    await assert.rejects(persistDatabaseChanges(prisma,next,previous),operation==="hard-delete"?/without deleting/:/closed accounting period/);
    assert.equal(revision,1);assert.equal(committed,false);
  }
});
