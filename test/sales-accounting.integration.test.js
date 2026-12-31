"use strict";
const{test,before,after}=require("node:test");const assert=require("node:assert/strict");const crypto=require("node:crypto");const{execFileSync}=require("node:child_process");const{PrismaClient}=require("@prisma/client");
const{writeAccountingSettings:settings}=require("../lib/accounting-settings");const{writeLedgerAccount:accounts}=require("../lib/ledger-accounts");const{writeReceivable:arWrite}=require("../lib/receivables-write");const{readReceivables:arRead}=require("../lib/receivables-reports");const{writeCashBank:cashWrite}=require("../lib/cash-bank-write");const{readCashBank:cashRead}=require("../lib/cash-bank-reports");const{writeJournalEntry:journals}=require("../lib/journal-entries");const{readSalesAccounting:read}=require("../lib/sales-accounting-reports");const{writeSalesAccounting:write,writeSalesPayment:pay}=require("../lib/sales-accounting-write");
const databaseUrl=process.env.ALNAWAA_TEST_DATABASE_URL;const admin={id:"sa-admin",name:"Sales reviewer"},maker={id:"sa-maker",name:"Sales maker"},sales={id:"sa-sales",name:"Sales operator"};const date=value=>new Date(`${value}T00:00:00Z`);const pgTest=(name,fn)=>test(name,{skip:!databaseUrl&&"Requires dedicated local ALNAWAA_TEST_DATABASE_URL"},fn);
let prisma,schema,customer,supplier,medicine,revenue,discount,returns,ar,bank,bank2,credit,cash,discounted,period;
function idem(action,body,key=crypto.randomBytes(20).toString("hex"),actor=maker){return{userId:actor.id,method:"POST",path:`/sales-test/${action}`,key,requestHash:crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex")};}
async function account(code,type){return(await accounts(prisma,"create",{code,name:code,type,reason:"Synthetic sales chart"},admin)).body.account;}
async function source(id,amount="100",extra={},items=true){const row=await prisma.sale.create({data:{id,invoiceNumber:`INV-${id}`,customerId:customer.id,date:date("2026-01-01"),dueDate:date("2026-01-31"),total:amount,totalPaid:"0",remainingBalance:amount,paymentStatus:"Unpaid",deliveryStatus:"Ready",createdAt:new Date(),...extra}});if(items)await prisma.saleItem.create({data:{id:`item-${id}`,saleId:id,lineNo:0,kind:"NORMAL",medicineId:medicine.id,name:"Recorded product",quantity:1,unitPrice:amount,unitCost:"40.125",lineTotal:amount}});return row;}
async function create(kind,saleId,extra={},actor=maker,key){const input={saleId,mode:"credit",recognitionDate:kind==="invoice"?"2026-01-10":"2026-02-10",description:`Synthetic ${kind}`,...(kind!=="invoice"?{reference:`${kind}-${saleId}`,amount:"10"}:{}),...extra};return(await write(prisma,"create",input,actor,key,undefined,kind)).body.workflow;}
const approve=async row=>(await write(prisma,"approve",{expectedRevision:row.revision,reason:"Independent sales review"},admin,undefined,row.id)).body.workflow;
const post=async(row,key)=>(await write(prisma,"post",{expectedRevision:row.revision},maker,key,row.id)).body.workflow;
const complete=async(...args)=>post(await approve(await create(...args)));
const reverse=async(row,recognitionDate="2026-02-20",key)=>(await write(prisma,"reverse",{expectedRevision:row.revision,recognitionDate,reason:"Reviewed sales reversal"},admin,key,row.id)).body.workflow;
const footprint=async()=>JSON.stringify({journals:await prisma.journalEntry.count(),claims:await prisma.journalSourceClaim.count(),ar:await prisma.receivableDocument.count(),allocations:await prisma.receivableAllocationEvent.count(),batches:await prisma.receivableAllocationBatch.count(),events:await prisma.salesAccountingEvent.count(),journalEvents:await prisma.journalEvent.count(),counters:await prisma.journalNumberCounter.findMany(),salesRevision:await prisma.salesAccountingSettings.findMany(),cashRevision:await prisma.cashBankMapping.findMany({orderBy:{id:"asc"}})});
const item=async id=>(await arRead(prisma,"aging",{asOf:"2026-02-28"})).openItems.find(row=>row.id===id);
async function paid(invoice,amount,reference){let row=(await pay(prisma,"create",{mappingId:bank.id,amount,reference,postingDate:"2026-02-01",description:"Invoice collection"},maker,undefined,invoice.saleId)).body.workflow;row=(await pay(prisma,"approve",{expectedRevision:row.revision,reason:"Independent receipt approval"},admin,undefined,row.id)).body.workflow;return(await pay(prisma,"post",{expectedRevision:row.revision},maker,undefined,row.id)).body.workflow;}
before(async()=>{
 if(!databaseUrl)return;const url=new URL(databaseUrl);assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname));assert.match(url.pathname,/^\/alnawaa_regression_[a-z0-9_]+$/);schema=`sales_${crypto.randomBytes(10).toString("hex")}`;url.searchParams.set("schema",schema);
 execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{env:{...process.env,DATABASE_URL:url.toString()},stdio:"pipe"});prisma=new PrismaClient({datasources:{db:{url:url.toString()}}});
 await prisma.companySettings.create({data:{companyName:"Sales accounting test"}});for(const[actor,role]of[[admin,"Admin"],[maker,"Accountant"],[sales,"Sales"]])await prisma.user.create({data:{...actor,role,email:`${actor.id}@example.org`,status:"Active"}});
 customer=await prisma.customer.create({data:{id:"sa-customer",name:"Sales customer",phone:"test",createdAt:new Date()}});supplier=await prisma.supplier.create({data:{id:"sa-supplier",name:"Supplier",phone:"test",createdAt:new Date()}});medicine=await prisma.medicine.create({data:{id:"sa-medicine",name:"Product",sku:"SA",batch:"SA",category:"SA",supplierId:supplier.id,cost:"40.125",price:"100",stock:100,createdAt:new Date()}});
 await settings(prisma,"configure",{cutoverDate:"2026-01-01",effectiveDate:"2026-01-01",reason:"Synthetic sales foundation"},admin);const fy=(await settings(prisma,"fiscal-years",{code:"FY2026",startDate:"2026-01-01",endDate:"2026-12-31"},admin)).body.record;period=(await settings(prisma,"periods",{fiscalYearId:fy.id,code:"SA2026",startDate:"2026-01-01",endDate:"2026-12-31"},admin)).body.record;
 revenue=await account("SA-REVENUE","income");discount=await account("SA-DISCOUNT","income");returns=await account("SA-RETURNS","income");ar=await account("SA-AR","asset");await arWrite(prisma,"configure",{accountId:ar.id,reason:"Existing AR mapping"},admin);
 for(const id of["sa-bank","sa-bank2"]){const op=await prisma.bankAccount.create({data:{id,name:id,type:"Bank",openingBalance:"0",currentBalance:"0",totalDeposits:"0",totalWithdrawals:"0",createdAt:new Date()}});const ledger=await account(id,"asset");const map=(await cashWrite(prisma,"mapping",{bankAccountId:op.id,ledgerAccountId:ledger.id,reason:"Existing cash mapping"},admin)).body.mapping;if(id==="sa-bank")bank=map;else bank2=map;}
 await write(prisma,"configure",{revenueAccountId:revenue.id,discountAccountId:discount.id,returnsAccountId:returns.id,receivableAccountId:ar.id,reason:"Reviewed sales policy"},admin);
});
after(async()=>{if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});
pgTest("AC08 credit recognition posts revenue and AR without inventory or operational mutations",async()=>{
 const sale=await source("sa-credit");const before=await prisma.medicine.findMany();credit=await complete("invoice",sale.id);
 assert.equal(credit.journalEntry.lines[0].accountId,ar.id);assert.equal(credit.journalEntry.lines[1].accountId,revenue.id);assert.equal(credit.journalEntry.lines[0].debit,"100.000");assert.equal((await item(credit.arDocumentId)).outstanding,"100.000");
 assert.equal(credit.snapshot.costReference.recordedCost,"40.125");assert.equal(credit.snapshot.costReference.marginReference,"59.875");assert.deepEqual(await prisma.medicine.findMany(),before);assert.deepEqual(await prisma.sale.findUnique({where:{id:sale.id}}),sale);
});
pgTest("AC08 cash sales debit mapped cash directly and have no AR invoice or second receipt",async()=>{
 const sale=await source("sa-cash");const count=await prisma.receivableDocument.count();cash=await complete("invoice",sale.id,{mode:"cash",mappingId:bank.id,cashReceiptReference:"CASH-SA-1"});
 assert.equal(cash.journalEntry.lines[0].accountId,bank.ledgerAccountId);assert.equal(cash.journalEntry.lines[1].accountId,revenue.id);assert.equal(cash.arDocumentId,null);assert.equal(await prisma.receivableDocument.count(),count);
 await assert.rejects(pay(prisma,"create",{mappingId:bank.id,amount:"100",reference:"DOUBLE-CASH",postingDate:"2026-02-01",description:"Cannot collect again"},maker,undefined,sale.id),{statusCode:409});
 await assert.rejects(arWrite(prisma,"create",{customerId:customer.id,reference:"CASH-SA-1",amount:"100",postingDate:"2026-02-01",counterAccountId:bank.ledgerAccountId,description:"Duplicate cash identity"},maker,undefined,undefined,"payment"),{statusCode:409});
});
pgTest("AC08 credit discounts are atomic AR credit notes; cash discounts debit contra-revenue once",async()=>{
 await source("sa-discount");discounted=await complete("invoice","sa-discount",{discountAmount:"10.125"});
 assert.equal(discounted.amount,"89.875");assert.equal(discounted.discountJournalEntry.lines[0].accountId,discount.id);assert.equal(discounted.discountDocument.amount,"10.125");assert.equal((await item(discounted.arDocumentId)).outstanding,"89.875");
 await source("sa-cash-discount");const row=await complete("invoice","sa-cash-discount",{mode:"cash",mappingId:bank.id,cashReceiptReference:"CASH-SA-DISCOUNT",discountAmount:"10.125"});
 assert.equal(row.journalEntry.lines.length,3);assert.equal(row.journalEntry.lines[0].debit,"89.875");assert.equal(row.journalEntry.lines[1].accountId,discount.id);assert.equal(row.discountJournalEntryId,null);
 await source("sa-free");const free=await complete("invoice","sa-free",{discountAmount:"100"});assert.equal(free.amount,"0.000");assert.equal((await item(free.arDocumentId)).settlement,"settled");
});
pgTest("AC08 customer payments use AR and Cash/Bank services and settle the discounted invoice once",async()=>{
 const receipt=await paid(discounted,"89.875","SA-DISCOUNT-COLLECTION");assert.equal(receipt.postedDocument.journalEntry.lines[0].accountId,bank.ledgerAccountId);assert.equal(receipt.postedDocument.journalEntry.lines[1].accountId,ar.id);assert.equal((await item(discounted.arDocumentId)).settlement,"settled");
 assert.equal((await arRead(prisma,"reconciliation",{asOf:"2026-02-28"})).postedScopeReconciled,true);
});
pgTest("AC08 returns and credit notes explicitly credit AR or cash without stock movements",async()=>{
 const stock=await prisma.medicine.findMany();const note=await complete("credit-note",credit.saleId,{reference:"SA-CREDIT-NOTE",amount:"20.001"});assert.equal(note.journalEntry.lines[0].accountId,returns.id);assert.equal(note.journalEntry.lines[1].accountId,ar.id);assert.equal((await item(credit.arDocumentId)).outstanding,"79.999");
 const refund=await complete("return",cash.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-CASH-RETURN",amount:"30.125"});assert.equal(refund.journalEntry.lines[0].accountId,returns.id);assert.equal(refund.journalEntry.lines[1].accountId,bank.ledgerAccountId);assert.equal(refund.arDocumentId,null);
 const storeCredit=await complete("credit-note",cash.saleId,{reference:"SA-CASH-STORE-CREDIT",amount:"10"});assert.equal(storeCredit.arDocument.kind,"credit-note");assert.deepEqual(await prisma.medicine.findMany(),stock);
});
pgTest("AC08 direct-cash recognition is excluded from AR legacy totals without hiding operational gaps",async()=>{
 const report=await arRead(prisma,"reconciliation",{asOf:"2026-02-28"});assert.equal(report.postedScopeReconciled,true);assert.equal(report.difference,"0.000");
 assert.equal(report.legacyCoverage.directCashSales.invoiceCount,2);assert.equal(report.legacyCoverage.invoices.find(row=>row.id===cash.saleId).accountingSettlement,"direct-cash-outside-AR");
 assert.ok(report.legacyCoverage.issues.some(row=>row.type==="cash-sale-operational-payment-gap"));
 const all=await read(prisma,"reconciliation",{from:"2026-01-01",to:"2026-02-28"});assert.equal(all.postedScopeReconciled,true);assert.equal(all.ar.difference,"0.000");assert.equal(all.cash.difference,"0.000");
 const cashbooks=await cashRead(prisma,"mappings",{asOf:"2026-02-28"});assert.equal(all.cash.mappedBalances.find(row=>row.mappingId===bank.id).balance,cashbooks.mappings.find(row=>row.id===bank.id).balance);
 const invoice=await read(prisma,"invoice",{},discounted.saleId);assert.equal(invoice.workflows.find(row=>row.id===discounted.id).journalHref,`/api/journals/${discounted.journalEntryId}`);assert.ok(invoice.relatedARCreditsAndPayments.some(row=>row.kind==="payment"));
});
pgTest("AC08 cash recognition reuses full legacy receipts, rejects part payments and prevents later receipt duplication",async()=>{
 const legacy=await source("sa-legacy-cash","100",{totalPaid:"80",remainingBalance:"20",paymentStatus:"PartiallyPaid"});
 const receipt=await prisma.customerPayment.create({data:{id:"sa-legacy-cash-receipt",receiptNumber:"SA-LEGACY-CASH",date:date("2026-01-05"),saleId:legacy.id,customerId:customer.id,invoiceNumber:legacy.invoiceNumber,invoiceTotal:"100",amount:"80",method:"Cash",bankAccountId:bank.bankAccountId,bankAccountName:bank.accountName,createdAt:new Date()}});
 await assert.rejects(create("invoice",legacy.id,{mode:"cash",mappingId:bank2.id,cashReceiptReference:"WRONG-ACCOUNT"}),{statusCode:409});
 const posted=await complete("invoice",legacy.id,{mode:"cash",mappingId:bank.id,cashReceiptReference:receipt.receiptNumber,discountAmount:"20"});assert.equal(posted.journalEntry.lines[0].debit,"80.000");assert.deepEqual(await prisma.customerPayment.findUnique({where:{id:receipt.id}}),receipt);
 await assert.rejects(arWrite(prisma,"create",{legacyPaymentId:receipt.id,postingDate:"2026-01-10",counterAccountId:bank.ledgerAccountId,description:"Cannot post cash twice"},maker,undefined,undefined,"payment"),{statusCode:409});
 await source("sa-partial-cash","100",{totalPaid:"20",remainingBalance:"80",paymentStatus:"PartiallyPaid"});await prisma.customerPayment.create({data:{...receipt,id:"sa-partial-cash-receipt",receiptNumber:"SA-PARTIAL-CASH",saleId:"sa-partial-cash",invoiceNumber:"INV-sa-partial-cash",amount:"20"}});
 await assert.rejects(create("invoice","sa-partial-cash",{mode:"cash",mappingId:bank.id,cashReceiptReference:"SA-PARTIAL-CASH"}),{statusCode:409});
});
pgTest("AC08 rejects legacy-payment recognition before a canonical invoice without side effects",async()=>{
 await source("sa-future-receipt","100",{totalPaid:"100",remainingBalance:"0",paymentStatus:"Paid"});
 const deposit=await prisma.accountTransaction.create({data:{id:"sa-future-receipt-deposit",accountId:bank.bankAccountId,accountName:bank.accountName,date:date("2026-02-01"),type:"deposit",source:"customer_payment",sourceId:"sa-future-receipt-payment",description:"Synthetic legacy receipt deposit",amount:"100",createdAt:new Date()}});
 const legacy=await prisma.customerPayment.create({data:{id:"sa-future-receipt-payment",receiptNumber:"SA-FUTURE-PAYMENT",date:date("2026-02-01"),saleId:"sa-future-receipt",customerId:customer.id,invoiceNumber:"INV-sa-future-receipt",invoiceTotal:"100",amount:"100",method:"Cash",bankAccountId:bank.bankAccountId,bankAccountName:bank.accountName,accountTransactionId:deposit.id,createdAt:new Date()}});
 // The historical future-capacity order is illegal under the payment-integrity guard.
 // This is a rejection/rollback test, not evidence of discount reservation coverage.
 const snapshot=async()=>({accounting:await footprint(),
  workflows:await prisma.receivableWorkflow.findMany({orderBy:{id:"asc"}}),
  workflowEvents:await prisma.receivableWorkflowEvent.findMany({orderBy:{id:"asc"}}),
  invoice:await prisma.sale.findUnique({where:{id:"sa-future-receipt"}}),
  receipt:await prisma.customerPayment.findUnique({where:{id:legacy.id}})});
 const before=await snapshot();
 await assert.rejects(arWrite(prisma,"create",{legacyPaymentId:legacy.id,postingDate:"2026-02-01",counterAccountId:bank.ledgerAccountId,description:"Reviewed existing receipt"},maker,undefined,undefined,"payment"),{
  statusCode:409,message:"AR write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely."
 });
 assert.deepEqual(await snapshot(),before,"Rejected pre-recognition payment must preserve the complete observed footprint");
});
pgTest("AC08 lawful invoice-before-payment ordering reserves future legacy receipt capacity without double allocation",async()=>{
 const saleId="sa-lawful-future-receipt";
 await source(saleId,"100",{totalPaid:"100",remainingBalance:"0",paymentStatus:"Paid"});
 const deposit=await prisma.accountTransaction.create({data:{id:"sa-lawful-future-receipt-deposit",accountId:bank.bankAccountId,accountName:bank.accountName,date:date("2026-02-01"),type:"deposit",source:"customer_payment",sourceId:"sa-lawful-future-receipt-payment",description:"Synthetic legacy receipt deposit",amount:"100",createdAt:new Date()}});
 const legacy=await prisma.customerPayment.create({data:{id:"sa-lawful-future-receipt-payment",receiptNumber:"SA-LAWFUL-FUTURE-PAYMENT",date:date("2026-02-01"),saleId,customerId:customer.id,invoiceNumber:`INV-${saleId}`,invoiceTotal:"100",amount:"100",method:"Cash",bankAccountId:bank.bankAccountId,bankAccountName:bank.accountName,accountTransactionId:deposit.id,createdAt:new Date()}});
 // Operational receipt exists first; its AR workflow must follow canonical invoice recognition.
 // Retain the historical future-headroom oracle, not permission to post payment before invoice.
 const row=await complete("invoice",saleId,{mode:"credit",recognitionDate:"2026-01-10",discountAmount:"10"});
 let payment=(await arWrite(prisma,"create",{legacyPaymentId:legacy.id,postingDate:"2026-02-01",counterAccountId:bank.ledgerAccountId,description:"Reviewed lawful future receipt"},maker,undefined,undefined,"payment")).body.workflow;
 payment=(await arWrite(prisma,"approve",{expectedRevision:payment.revision,reason:"Independent lawful receipt approval"},admin,undefined,payment.id)).body.workflow;
 payment=(await arWrite(prisma,"post",{expectedRevision:payment.revision},maker,undefined,payment.id)).body.workflow;
 assert.equal(payment.status,"posted");assert.ok(row.discountDocumentId);assert.ok(payment.postedDocumentId);
 for(const model of [prisma.receivableAllocation,prisma.receivableAllocationEvent]){
  assert.equal(await model.count({where:{creditId:row.discountDocumentId}}),0,"Future receipt must reserve the discount allocation capacity");
 }
 const statement=await arRead(prisma,"statement",{from:"2026-01-01",to:"2026-02-28"},customer.id);
 const allocations=statement.allocations.filter(allocation=>allocation.debitId===row.arDocumentId);
 assert.equal(allocations.length,1,"Invoice must have only one allocation, without a discount/receipt double allocation");
 assert.equal(allocations[0].creditId,payment.postedDocumentId);assert.equal(allocations[0].amount,"100.000");
 assert.equal(allocations[0].date,"2026-02-01");assert.equal(allocations[0].derived,true);
 assert.equal((await item(row.arDocumentId)).settlement,"settled");
 assert.equal(await prisma.receivableDocument.count({where:{sourceType:"customer-payment",sourceId:legacy.id}}),1);
 assert.equal(await prisma.journalSourceClaim.count({where:{sourceType:"customer-payment",sourceId:legacy.id}}),1);
 assert.equal(await prisma.receivableWorkflow.count({where:{sourceType:"customer-payment",sourceId:legacy.id,status:"posted"}}),1);
 assert.deepEqual(await prisma.customerPayment.findUnique({where:{id:legacy.id}}),legacy);
 assert.equal((await read(prisma,"reconciliation",{from:"2026-01-01",to:"2026-02-28"})).postedScopeReconciled,true);
});
pgTest("AC08 duplicate retries and concurrent invoice/return posting cannot duplicate sources or exceed concessions",async()=>{
 await source("sa-retry");const body={saleId:"sa-retry",mode:"credit",recognitionDate:"2026-01-10",description:"Retry sales invoice"},key=idem("create",body);
 const first=await write(prisma,"create",body,maker,key,undefined,"invoice");assert.deepEqual(await write(prisma,"create",body,maker,key,undefined,"invoice"),first);
 await assert.rejects(write(prisma,"create",body,maker,idem("create",body),undefined,"invoice"),{statusCode:409});const approved=await approve(first.body.workflow),postKey=idem("post",{expectedRevision:approved.revision});
 const posted=await Promise.allSettled([post(approved,postKey),post(approved,postKey)]);assert.ok(posted.some(row=>row.status==="fulfilled"));const replay=await post(approved,postKey);assert.equal(replay.journalEntryId,posted.find(row=>row.status==="fulfilled").value.journalEntryId);
 await source("sa-return-race");const invoice=await complete("invoice","sa-return-race",{mode:"cash",mappingId:bank.id,cashReceiptReference:"SA-RACE-CASH",discountAmount:"20"});
 const a=await approve(await create("return",invoice.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-RACE-A",amount:"50"})),b=await approve(await create("return",invoice.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-RACE-B",amount:"50"}));
 const outcomes=await Promise.allSettled([post(a),post(b)]);assert.equal(outcomes.filter(row=>row.status==="fulfilled").length,1);assert.equal(await prisma.salesAccountingWorkflow.count({where:{saleId:invoice.saleId,kind:"return",status:"posted"}}),1);
 const accepted=outcomes.find(row=>row.status==="fulfilled").value;await assert.rejects(create("credit-note",invoice.saleId,{reference:accepted.sourceId,amount:"1"}),{statusCode:409});
});
pgTest("AC08 concurrent Sales and legacy AR invoice drafts share one financial source",async()=>{
 await source("sa-cross-draft");const attempts=await Promise.allSettled([create("invoice","sa-cross-draft"),arWrite(prisma,"create",{saleId:"sa-cross-draft",postingDate:"2026-01-10",counterAccountId:revenue.id,description:"Competing old AR recognition"},maker,undefined,undefined,"invoice")]);assert.equal(attempts.filter(row=>row.status==="fulfilled").length,1);
});
pgTest("AC08 cash refunds require collected funds and prevent reversal of their funding receipt",async()=>{
 await source("sa-refund-funds");const invoice=await complete("invoice","sa-refund-funds");const pending=await approve(await create("return",invoice.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-UNFUNDED-RETURN",amount:"1"}));const before=await footprint();await assert.rejects(post(pending),{statusCode:409});assert.equal(await footprint(),before);
 const receipt=await paid(invoice,"40","SA-REFUND-FUNDING");const refund=await complete("return",invoice.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-FUNDED-RETURN",amount:"40"});
 await assert.rejects(arWrite(prisma,"reverse",{postingDate:"2026-02-20",reason:"Cannot reverse receipt funding an active refund"},admin,undefined,receipt.postedDocumentId),{statusCode:409});
 await reverse(refund);await arWrite(prisma,"reverse",{postingDate:"2026-02-20",reason:"Refund reversed first"},admin,undefined,receipt.postedDocumentId);
});
pgTest("AC08 external invoice credit allocations reduce return capacity",async()=>{
 await source("sa-external-credit");const invoice=await complete("invoice","sa-external-credit");
 let note=(await arWrite(prisma,"create",{customerId:customer.id,reference:"EXTERNAL-SA-CREDIT",amount:"30",postingDate:"2026-02-01",counterAccountId:returns.id,description:"Existing approved AR credit",allocations:[{invoiceId:invoice.arDocumentId,amount:"30"}]},maker,undefined,undefined,"credit-note")).body.workflow;note=(await arWrite(prisma,"approve",{expectedRevision:note.revision,reason:"Independent AR approval"},admin,undefined,note.id)).body.workflow;await arWrite(prisma,"post",{expectedRevision:note.revision},maker,undefined,note.id);
 const over=await approve(await create("return",invoice.saleId,{reference:"SA-OVER-EXTERNAL",amount:"71"}));await assert.rejects(post(over),{statusCode:409});const valid=await complete("return",invoice.saleId,{reference:"SA-VALID-EXTERNAL",amount:"70"});assert.equal(valid.state,"posted");
});
pgTest("AC08 void and reversal preserve posted bundles and block isolated discount reversals",async()=>{
 await source("sa-void");const draft=await create("invoice","sa-void");assert.equal((await write(prisma,"void",{expectedRevision:draft.revision,reason:"Cancel unposted request"},admin,undefined,draft.id)).body.workflow.state,"voided");assert.notEqual((await create("invoice","sa-void")).id,draft.id);
 await source("sa-reverse");const row=await complete("invoice","sa-reverse",{discountAmount:"10"});const original=await prisma.journalEntry.findUnique({where:{id:row.journalEntryId},include:{lines:true}}),child=await prisma.journalEntry.findUnique({where:{id:row.discountJournalEntryId},include:{lines:true}}),before=await footprint();
 await assert.rejects(journals(prisma,"reverse",{expectedRevision:row.discountJournalEntry.revision,postingDate:"2026-02-20",reason:"Cannot reverse discount alone"},admin,undefined,row.discountJournalEntryId),{statusCode:409});assert.equal(await footprint(),before);
 await assert.rejects(write(prisma,"void",{expectedRevision:row.revision,reason:"Posted is not a void"},admin,undefined,row.id),{statusCode:409});assert.equal((await reverse(row)).state,"reversed");
 assert.deepEqual(await prisma.journalEntry.findUnique({where:{id:row.journalEntryId},include:{lines:true}}),original);assert.deepEqual(await prisma.journalEntry.findUnique({where:{id:row.discountJournalEntryId},include:{lines:true}}),child);
 await assert.rejects(create("invoice",row.saleId),{statusCode:409});
});
pgTest("AC08 invoice reversal requires linked returns reversed first",async()=>{
 await source("sa-related-return");const invoice=await complete("invoice","sa-related-return"),note=await complete("return",invoice.saleId,{reference:"SA-LINKED-RETURN",amount:"10"});await assert.rejects(reverse(invoice),{statusCode:409});await reverse(note);assert.equal((await reverse(invoice)).state,"reversed");
});
pgTest("AC08 rollback after the primary journal leaves no discount, AR, numbering or idempotency residue",async()=>{
 await source("sa-rollback");const row=await approve(await create("invoice","sa-rollback",{discountAmount:"10"})),before=await footprint(),key=idem("post",{expectedRevision:row.revision});
 await prisma.$executeRawUnsafe(`CREATE FUNCTION test_sales_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceSnapshot"->>'salesRole'='discount' AND NEW."sourceSnapshot"->>'salesWorkflowId'='${row.id}' THEN RAISE EXCEPTION 'Synthetic sales discount failure' USING ERRCODE='23514'; END IF; RETURN NEW; END $$`);await prisma.$executeRawUnsafe('CREATE TRIGGER test_sales_fail BEFORE INSERT ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION test_sales_fail()');
 try{await assert.rejects(post(row,key),{statusCode:409});assert.equal(await footprint(),before);}finally{await prisma.$executeRawUnsafe('DROP TRIGGER test_sales_fail ON "JournalEntry"');await prisma.$executeRawUnsafe('DROP FUNCTION test_sales_fail()');}assert.equal((await post(row,key)).state,"posted");
});
pgTest("AC08 authorization and immutable snapshots reject role spoofing, self approval and historical edits",async()=>{
 await source("sa-auth");await assert.rejects(create("invoice","sa-auth",{}, {...sales,role:"Admin"}),{statusCode:403});const draft=await create("invoice","sa-auth");await assert.rejects(write(prisma,"approve",{expectedRevision:draft.revision,reason:"Not approver"},maker,undefined,draft.id),{statusCode:403});await assert.rejects(post(draft),{statusCode:409});
 await source("sa-own");const own=await create("invoice","sa-own",{},admin);await assert.rejects(approve(own),{statusCode:409});await assert.rejects(write(prisma,"void",{expectedRevision:draft.revision,reason:"Not void permission"},maker,undefined,draft.id),{statusCode:403});
 await assert.rejects(prisma.salesAccountingWorkflow.update({where:{id:credit.id},data:{amount:"1",updatedById:admin.id,updatedByName:admin.name}}),/immutable/);await assert.rejects(prisma.salesAccountingEvent.deleteMany(),/cannot be changed/);await assert.rejects(prisma.salesAccountingSettings.update({where:{companyId:"default"},data:{revenueAccountId:discount.id}}),/immutable/);
});
pgTest("AC08 source line edits require review while current medicine costs never revalue invoices",async()=>{
 await source("sa-stale");const draft=await create("invoice","sa-stale");await prisma.saleItem.update({where:{id:"item-sa-stale"},data:{unitCost:"41"}});await assert.rejects(approve(draft),{statusCode:409});
 await source("sa-recorded-cost");const current=await approve(await create("invoice","sa-recorded-cost"));await prisma.medicine.update({where:{id:medicine.id},data:{cost:"999"}});const posted=await post(current);assert.equal(posted.snapshot.costReference.recordedCost,"40.125");
 await source("sa-no-lines","100",{},false);assert.equal((await complete("invoice","sa-no-lines")).snapshot.costReference.status,"unavailable");
 await source("sa-bad-lines");await prisma.saleItem.update({where:{id:"item-sa-bad-lines"},data:{lineTotal:"99"}});await assert.rejects(create("invoice","sa-bad-lines"),{statusCode:409});
 await source("sa-no-tax");await assert.rejects(create("invoice","sa-no-tax",{taxAmount:"5"}),{statusCode:400});
});
pgTest("AC08 historical AR recognition is reused for returns without posting invoice revenue again",async()=>{
 await source("sa-legacy-ar");let row=(await arWrite(prisma,"create",{saleId:"sa-legacy-ar",postingDate:"2026-01-10",counterAccountId:revenue.id,description:"Previously recognized invoice"},maker,undefined,undefined,"invoice")).body.workflow;row=(await arWrite(prisma,"approve",{expectedRevision:row.revision,reason:"Existing invoice approval"},admin,undefined,row.id)).body.workflow;row=(await arWrite(prisma,"post",{expectedRevision:row.revision},maker,undefined,row.id)).body.workflow;
 await assert.rejects(create("invoice","sa-legacy-ar"),{statusCode:409});const note=await complete("credit-note","sa-legacy-ar",{reference:"SA-LEGACY-RETURN",amount:"10"});assert.equal(note.originalJournalId,row.postedDocument.journalEntryId);assert.equal((await read(prisma,"invoice",{},"sa-legacy-ar")).original.costReference,null);
});
pgTest("AC08 Sales payment reversal is distinct from void and safely replays",async()=>{
 await source("sa-payment-reverse");const invoice=await complete("invoice","sa-payment-reverse"),receipt=await paid(invoice,"10","SA-SEPARATE-REVERSE");
 await assert.rejects(pay(prisma,"void",{expectedRevision:receipt.revision,reason:"Wrong operation"},admin,undefined,receipt.id),{statusCode:409});
 await assert.rejects(pay(prisma,"reverse",{postingDate:"2026-02-20",reason:"No reversal authority"},maker,undefined,receipt.id),{statusCode:403});
 const input={postingDate:"2026-02-20",reason:"Separate sales receipt reversal"},key=idem("payment-reverse",input,undefined,admin),result=await pay(prisma,"reverse",input,admin,key,receipt.id);
 assert.deepEqual(await pay(prisma,"reverse",input,admin,key,receipt.id),result);assert.equal((await item(invoice.arDocumentId)).outstanding,"100.000");
});
pgTest("AC08 database rejects empty approval/void reasons and orphan managed journals",async()=>{
 await source("sa-db-guard");const row=await create("invoice","sa-db-guard");
 await assert.rejects(prisma.salesAccountingWorkflow.update({where:{id:row.id},data:{status:"approved",approvedById:admin.id,approvedByName:admin.name,approvalReason:null,updatedById:admin.id,updatedByName:admin.name}}),/constraint/);
 await assert.rejects(prisma.salesAccountingWorkflow.update({where:{id:row.id},data:{status:"voided",voidedById:admin.id,voidedByName:admin.name,voidReason:null,updatedById:admin.id,updatedByName:admin.name}}),/constraint/);
 const orphan=(await journals(prisma,"create",{postingDate:"2026-02-10",description:"Cannot impersonate a cash workflow with null discount slot",source:{type:"manual",id:"SA-ORPHAN",snapshot:{salesWorkflowId:cash.id}},lines:[{accountId:bank.ledgerAccountId,debit:"1"},{accountId:revenue.id,credit:"1"}]},maker)).body.journal;
 const before=await footprint();await assert.rejects(journals(prisma,"post",{expectedRevision:orphan.revision},maker,undefined,orphan.id),{statusCode:409});assert.equal(await footprint(),before);
});
pgTest("AC08 rejects inactive accounts and source changes after approval",async()=>{
 await source("sa-inactive");const pending=await approve(await create("invoice","sa-inactive"));
 await accounts(prisma,"update",{expectedRevision:(await prisma.ledgerAccount.findUnique({where:{id:revenue.id}})).revision,active:false,reason:"Synthetic account pause"},admin,undefined,revenue.id);
 await assert.rejects(post(pending),{statusCode:409});
 await accounts(prisma,"update",{expectedRevision:(await prisma.ledgerAccount.findUnique({where:{id:revenue.id}})).revision,active:true,reason:"Restore synthetic account"},admin,undefined,revenue.id);
 await prisma.saleItem.update({where:{id:"item-sa-inactive"},data:{name:"Changed reviewed detail"}});await assert.rejects(post(pending),{statusCode:409});
});
pgTest("AC08 validates recognition dates and explicit pre-cutover legacy review",async()=>{
 await source("sa-dates");await assert.rejects(create("invoice","sa-dates",{recognitionDate:"2025-12-31"}),{statusCode:409});
 await source("sa-pre-cutover","100",{date:date("2025-12-31")});await assert.rejects(create("invoice","sa-pre-cutover"),{statusCode:409});
 const reviewed=await approve(await create("invoice","sa-pre-cutover",{recognitionDate:"2025-12-31",legacyReviewReason:"Explicitly reviewed opening balance and source claims"}));
 await assert.rejects(post(reviewed),{statusCode:409});
 await source("sa-legacy-reviewed","100",{date:date("2025-12-31")});assert.equal((await complete("invoice","sa-legacy-reviewed",{legacyReviewReason:"No opening or prior invoice posting; recognize at cutover"})).state,"posted");
 await source("sa-outside-period","100",{date:date("2027-01-01")});const outside=await approve(await create("invoice","sa-outside-period",{recognitionDate:"2027-01-01"}));await assert.rejects(post(outside),{statusCode:409});
});
pgTest("AC08 reconciliation retains original and reversal movements and equals AR and Cash/Bank",async()=>{
 const report=await read(prisma,"reconciliation",{from:"2026-01-01",to:"2026-02-28"});assert.equal(report.postedScopeReconciled,true,JSON.stringify(report));
 for(const account of report.ledger.accounts){assert.equal(account.expectedDebit,account.ledgerDebit);assert.equal(account.expectedCredit,account.ledgerCredit);}
 assert.equal(report.ar.balance,(await arRead(prisma,"reconciliation",{asOf:"2026-02-28"})).postedArBalance);
 const cashbooks=await cashRead(prisma,"mappings",{asOf:"2026-02-28"});for(const mapping of report.cash.mappedBalances)assert.equal(mapping.balance,cashbooks.mappings.find(row=>row.id===mapping.mappingId).balance);
});
pgTest("AC08 reports use one read-only repeatable snapshot during concurrent recognition",async()=>{
 await source("sa-snapshot");const pending=await approve(await create("invoice","sa-snapshot")),query={from:"2026-01-01",to:"2026-02-28"},before=await read(prisma,"reconciliation",query);
 const proxy={$transaction:(work,options)=>prisma.$transaction(tx=>work(new Proxy(tx,{get(target,key){if(key!=="salesAccountingSettings")return target[key];return new Proxy(target.salesAccountingSettings,{get(model,field){if(field!=="findUnique")return model[field];return async args=>{const result=await model.findUnique(args);const[mode]=await tx.$queryRaw`SELECT current_setting('transaction_read_only') AS readonly,current_setting('transaction_isolation') AS isolation`;assert.equal(mode.readonly,"on");assert.equal(mode.isolation,"repeatable read");await post(pending);return result;};}});}})),options)};
 const during=await read(proxy,"reconciliation",query);assert.deepEqual(during.sales,before.sales);assert.deepEqual(during.ar,before.ar);assert.deepEqual(during.ledger,before.ledger);
 const after=await read(prisma,"reconciliation",query);assert.notEqual(after.sales.recognizedGross,before.sales.recognizedGross);assert.equal(after.postedScopeReconciled,true);
});
pgTest("AC08 subsequent external AR credits cannot overrun an existing cash refund",async()=>{
 await source("sa-cash-ar-capacity");const cashInvoice=await complete("invoice","sa-cash-ar-capacity");
 await paid(cashInvoice,"70","SA-CASH-AR-RECEIPT");await complete("return",cashInvoice.saleId,{mode:"cash",mappingId:bank.id,reference:"SA-CASH-AR-REFUND",amount:"70"});
 const before=await footprint();await assert.rejects(arWrite(prisma,"create",{customerId:customer.id,reference:"SA-LATE-EXTERNAL-CREDIT",amount:"31",postingDate:"2026-02-15",counterAccountId:returns.id,description:"Do not exceed real sale through alternate AR route",allocations:[{invoiceId:cashInvoice.arDocumentId,amount:"31"}]},maker,undefined,undefined,"credit-note"),{statusCode:409});assert.equal(await footprint(),before);
});
pgTest("AC08 direct cash recognition rejects offsetting negative legacy receipts",async()=>{
 const invoice=await source("sa-negative-receipts","100",{totalPaid:"100",remainingBalance:"0",paymentStatus:"Paid"});
 // Simulate records predating the NOT VALID positivity constraint, in this
 // disposable schema only. Restore the original constraint before exercising sales.
 await prisma.$transaction(async tx=>{
  const[check]=await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='"CustomerPayment"'::regclass AND conname='CustomerPayment_amount_positive') AS present`;
  if(check.present)await tx.$executeRaw`ALTER TABLE "CustomerPayment" DROP CONSTRAINT "CustomerPayment_amount_positive"`;
  for(const[id,amount]of[["SA-POSITIVE","110"],["SA-NEGATIVE","-10"]])await tx.customerPayment.create({data:{id,receiptNumber:id,saleId:invoice.id,customerId:customer.id,date:date("2026-01-05"),invoiceNumber:invoice.invoiceNumber,invoiceTotal:"100",amount,method:"Cash",bankAccountId:bank.bankAccountId,bankAccountName:bank.accountName,createdAt:new Date()}});
  // AC16 adds deferred capture triggers: finish their checks before fixture-only DDL.
  await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
  if(check.present)await tx.$executeRaw`ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_amount_positive" CHECK (amount>0) NOT VALID`;
 });
 await assert.rejects(create("invoice",invoice.id,{mode:"cash",mappingId:bank.id,cashReceiptReference:"SA-OFFSETTING"}),{statusCode:409});
});
pgTest("AC08 locked periods reject posting and reversal without changing committed history",async()=>{
 await source("sa-period-lock");const pending=await approve(await create("invoice","sa-period-lock"));await settings(prisma,"lock",{id:period.id,reason:"Synthetic close after tests"},admin);
 const before=await footprint();await assert.rejects(post(pending),{statusCode:409});assert.equal(await footprint(),before);await assert.rejects(reverse(credit),{statusCode:409});assert.equal(await footprint(),before);
 const report=await read(prisma,"reconciliation",{from:"2026-01-01",to:"2026-02-28"});assert.equal(report.postedScopeReconciled,true);
});
