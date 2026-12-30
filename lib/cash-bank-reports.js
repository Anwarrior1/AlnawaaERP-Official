"use strict";
const { assertRecordId } = require("./security");
const { dateOnly } = require("./accounting-settings");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { fields, fail } = require("./cash-bank");
const { canonical, present, movementInclude } = require("./cash-bank-write");
const iso = value => value.toISOString().slice(0,10);
const dbDate = value => new Date(`${dateOnly(value)}T00:00:00Z`);
const href = (type,id) => `/api/cash-bank/sources/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
const lineInclude = { journalEntry: { select: { id:true,journalNumber:true,postingDate:true,description:true,sourceType:true,sourceId:true,sourceSnapshot:true,originalJournalId:true,
  original:{select:{sourceType:true,sourceId:true}},reversal:{select:{id:true,status:true,postingDate:true}} } } };
function line(row) {
 const journal=row.journalEntry, source=journal.originalJournalId?journal.original:journal;
 return { id:row.id,journalEntryId:journal.id,journalNumber:journal.journalNumber,journalHref:`/api/journals/${encodeURIComponent(journal.id)}`,date:iso(journal.postingDate),description:journal.description,
  debit:row.debit.toFixed(3),credit:row.credit.toFixed(3),amount:formatUnits(decimalUnits(row.debit.toFixed(3))-decimalUnits(row.credit.toFixed(3))),isReversal:Boolean(journal.originalJournalId),
  sourceType:source?.sourceType,sourceId:source?.sourceId,sourceHref:source?.sourceType?href(source.sourceType,source.sourceId):null };
}
function duplicates(rows) {
 const groups=new Map();
 for(const row of rows.filter(row=>!row.isReversal)) {const key=JSON.stringify([row.date,row.amount,row.description.trim().toLowerCase()]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row.id);}
 return [...groups.values()].filter(ids=>ids.length>1).map(lineIds=>({lineIds,classification:"review-required-not-automatic-deduplication"}));
}
async function selectedMapping(tx,id) {
 const row=await tx.cashBankMapping.findUnique({where:{id:assertRecordId(id,"Mapping id")}});
 if(!row)throw fail("Cash/bank mapping not found",404);return row;
}
async function source(tx,type,id) {
 if(typeof type!=="string"||!/^[a-z][a-z0-9-]{0,39}$/.test(type)||typeof id!=="string"||!id.trim()||id.length>160)throw fail("Invalid cash/bank source");
 const models={sale:tx.sale,purchase:tx.purchase,"customer-payment":tx.customerPayment,"supplier-payment":tx.supplierPayment,expense:tx.expense,"salary-payment":tx.salaryPayment,"internal-transfer":tx.internalTransfer,withdrawal:tx.withdrawal};
 const claim=await tx.journalSourceClaim.findUnique({where:{sourceType_sourceId:{sourceType:type,sourceId:id}},include:{journalEntry:{select:{id:true,sourceSnapshot:true,receivableDocument:{include:{workflow:true}},payableDocument:{include:{workflow:true}},cashMovement:{select:{id:true,kind:true}}}}}});
 let record,basis="immutable-journal-snapshot";
 if(models[type]) {
  record=await models[type].findUnique({where:{id}});basis="current-operational-record";
  if(!record) {const archived=await tx.financialVoid.findUnique({where:{entityType_entityId:{entityType:type,entityId:id}}});if(archived){record=archived.snapshot;basis="voided-operational-snapshot";}}
 }
 if(!record && claim) {record=claim.journalEntry.sourceSnapshot;basis=models[type]?"immutable-journal-snapshot-missing-operational-source":"immutable-journal-snapshot";}
 if(!record)throw fail("Cash/bank source not found",404);
 const document=claim?.journalEntry.receivableDocument||claim?.journalEntry.payableDocument;
 const invoiceLinks=[];
 if(type==="customer-payment"&&record.saleId)invoiceLinks.push({type:"sale",id:record.saleId,href:href("sale",record.saleId)});
 if(type==="supplier-payment"&&record.purchaseId)invoiceLinks.push({type:"purchase",id:record.purchaseId,href:href("purchase",record.purchaseId)});
 if(document) {
  if(document.invoiceSourceId) {
   const invoiceType=sideModel(document)==="customer"?"sale":"purchase";
   invoiceLinks.push({type:invoiceType,id:document.invoiceSourceId,href:href(invoiceType,document.invoiceSourceId)});
  }
  const targets=await(sideModel(document)==="customer"?tx.receivableDocument:tx.payableDocument).findMany({where:{id:{in:(document.workflow?.allocations||[]).map(row=>row.invoiceId)}}});
  for(const target of targets)invoiceLinks.push({type:target.sourceType,id:target.sourceId,href:href(target.sourceType,target.sourceId)});
  {
   const events=sideModel(document)==="customer"?await tx.receivableAllocationEvent.findMany({where:{creditId:document.id},include:{debit:true}}):await tx.payableAllocationEvent.findMany({where:{paymentId:document.id},include:{invoice:true}});
   for(const event of events){const target=event.debit||event.invoice;invoiceLinks.push({type:target.sourceType,id:target.sourceId,href:href(target.sourceType,target.sourceId)});}
  }
  if(sideModel(document)==="customer") {
   const previous=await tx.receivableAllocation.findMany({where:{creditId:document.id},include:{debit:true}});
   for(const event of previous)invoiceLinks.push({type:event.debit.sourceType,id:event.debit.sourceId,href:href(event.debit.sourceType,event.debit.sourceId)});
  }
 }
 const distinctLinks=[...new Map(invoiceLinks.map(link=>[JSON.stringify([link.type,link.id]),link])).values()];
 return {type,id,basis,source:record,accountingSnapshot:claim?.journalEntry.sourceSnapshot||null,journalHref:claim?`/api/journals/${encodeURIComponent(claim.journalEntryId)}`:null,invoiceLinks:distinctLinks};
}
function sideModel(document){return Object.prototype.hasOwnProperty.call(document,"customerId")?"customer":"supplier";}
async function readCashBank(prisma,action,input={},id,type) {
 const allowed={mappings:["asOf"],movements:["cursor"],movement:[],ledger:["from","to","limit","cursor"],unreconciled:["asOf"],reconciliations:["mappingId"],reconciliation:[],source:[]};
 if(!allowed[action])throw fail("Unknown cash/bank report",404);fields(input,allowed[action]);
 return prisma.$transaction(async tx=>{
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;
  const [clock]=await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
  const context={currency:"LYD",precision:3,basis:"committed-cash-bank-journal-lines",generatedAt:clock.generatedAt};
  if(action==="source")return {...context,...await source(tx,type,id)};
  if(action==="mappings") {
   const asOf=input.asOf?dateOnly(input.asOf):iso(clock.generatedAt);
   const rows=await tx.cashBankMapping.findMany({orderBy:{id:"asc"},include:{ledgerAccount:true}});
   const totals=await tx.$queryRaw`SELECT l."accountId",sum(l.debit-l.credit)::text AS balance FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted' AND j."postingDate"<=${asOf}::date AND l."accountId" IN (SELECT "ledgerAccountId" FROM "CashBankMapping") GROUP BY l."accountId"`;
   return {...context,asOf,mappings:rows.map(row=>({...row,balance:formatUnits(decimalUnits(totals.find(total=>total.accountId===row.ledgerAccountId)?.balance||"0"))}))};
  }
  if(action==="movements") {
   if(input.cursor)assertRecordId(input.cursor,"Movement cursor");
   const rows=await tx.cashMovement.findMany({take:101,...(input.cursor?{cursor:{id:input.cursor},skip:1}:{}),orderBy:{id:"asc"},include:movementInclude});
   return {...context,movements:rows.slice(0,100).map(present),nextCursor:rows.length>100?rows[99].id:null};
  }
  if(action==="movement") {
   const movement=await tx.cashMovement.findUnique({where:{id:assertRecordId(id,"Movement id")},include:movementInclude});
   if(!movement)throw fail("Cash movement not found",404);
   return {...context,movement:present(movement),events:await tx.cashMovementEvent.findMany({where:{movementId:id},orderBy:[{at:"asc"},{id:"asc"}]})};
  }
  if(action==="reconciliations") {
   if(input.mappingId)await selectedMapping(tx,input.mappingId);
   return {...context,reconciliations:await tx.bankReconciliation.findMany({where:input.mappingId?{mappingId:input.mappingId}:{},orderBy:[{startDate:"asc"},{id:"asc"}]})};
  }
  if(action==="reconciliation") {
   const reconciliation=await tx.bankReconciliation.findUnique({where:{id:assertRecordId(id,"Reconciliation id")},include:{lines:{orderBy:{lineNumber:"asc"}},matches:true,events:{orderBy:[{at:"asc"},{id:"asc"}]}}});
   if(!reconciliation)throw fail("Bank reconciliation not found",404);
   const [row]=await tx.$queryRaw`SELECT accounting_bank_state(${id}::text) AS state`;
   const state={...row.state};for(const key of ["bookClosing","outstandingTotal","adjustedStatementClosing","statementDifference","bookDifference"])state[key]=formatUnits(decimalUnits(state[key]));
   const outstanding=await tx.$queryRaw`SELECT * FROM accounting_bank_outstanding(${id}::text)`;
   const entries=await tx.journalLine.findMany({where:{id:{in:outstanding.map(row=>row.lineId)}},orderBy:[{journalEntry:{postingDate:"asc"}},{id:"asc"}],include:lineInclude});
   const duplicateCandidates=await tx.$queryRaw`SELECT array_agg(id ORDER BY "lineNumber") AS "statementLineIds" FROM "BankStatementLine" WHERE "reconciliationId"=${id} GROUP BY date,amount,lower(btrim(reference)) HAVING count(*)>1`;
   return {...context,reconciliation,state,outstanding:entries.map(line),duplicateCandidates};
  }
  const mapping=await selectedMapping(tx,id);
  if(action==="unreconciled") {
   const asOf=dateOnly(input.asOf);
   const first=await tx.bankReconciliation.findFirst({where:{mappingId:id,status:"completed",endDate:{lte:dbDate(asOf)}},orderBy:{startDate:"asc"}});
   const rows=await tx.journalLine.findMany({where:{accountId:mapping.ledgerAccountId,journalEntry:{status:"posted",postingDate:{lte:dbDate(asOf),...(first?{gte:first.startDate}:{})}},bankReconciliationMatches:{none:{reconciliation:{status:"completed",endDate:{lte:dbDate(asOf)}}}}},include:lineInclude,orderBy:[{journalEntry:{postingDate:"asc"}},{id:"asc"}]});
   const entries=rows.map(line);return {...context,mapping,asOf,unreconciled:entries,total:formatUnits(entries.reduce((sum,row)=>sum+decimalUnits(row.amount),0n)),duplicateCandidates:duplicates(entries),openingVerifiedThrough:first?iso(first.startDate):null};
  }
  const from=dateOnly(input.from),to=dateOnly(input.to);if(from>to)throw fail("Cashbook start must precede end");
  const limit=input.limit===undefined?50:Number(input.limit);if(!/^\d{1,3}$/.test(String(limit))||limit<1||limit>100)throw fail("Use a ledger page size of 1–100");
  let cursor;
  if(input.cursor){try{if(typeof input.cursor!=="string"||input.cursor.length>2000||!/^[A-Za-z0-9_-]+$/.test(input.cursor))throw Error();cursor=JSON.parse(Buffer.from(input.cursor,"base64url").toString("utf8"));if(cursor.mappingId!==id||cursor.from!==from||cursor.to!==to)throw Error();dateOnly(cursor.date);assertRecordId(cursor.id);}catch{throw fail("Invalid cashbook cursor or filters changed");}}
  const scope={accountId:mapping.ledgerAccountId,journalEntry:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)}}};
  const [total]=await tx.$queryRaw`SELECT coalesce(sum(CASE WHEN j."postingDate"<${from}::date THEN l.debit-l.credit ELSE 0 END),0)::text AS opening,
   coalesce(sum(CASE WHEN j."postingDate">=${from}::date THEN l.debit ELSE 0 END),0)::text AS debit,coalesce(sum(CASE WHEN j."postingDate">=${from}::date THEN l.credit ELSE 0 END),0)::text AS credit
   FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=${mapping.ledgerAccountId} AND j.status='posted' AND j."postingDate"<=${to}::date`;
  const after=cursor?{OR:[{journalEntry:{postingDate:{gt:dbDate(cursor.date)}}},{journalEntry:{postingDate:dbDate(cursor.date)},id:{gt:cursor.id}}]}:{};
  const rows=await tx.journalLine.findMany({where:{AND:[scope,after]},orderBy:[{journalEntry:{postingDate:"asc"}},{id:"asc"}],take:limit+1,include:lineInclude});
  let running=decimalUnits(total.opening);
  if(cursor){const previous=await tx.journalLine.aggregate({where:{AND:[scope,{OR:[{journalEntry:{postingDate:{lt:dbDate(cursor.date)}}},{journalEntry:{postingDate:dbDate(cursor.date)},id:{lte:cursor.id}}]}]},_sum:{debit:true,credit:true}});running+=decimalUnits(previous._sum.debit?.toFixed(3)||"0")-decimalUnits(previous._sum.credit?.toFixed(3)||"0");}
  const entries=rows.slice(0,limit).map(row=>{const value=line(row);running+=decimalUnits(value.amount);return {...value,runningBalance:formatUnits(running)};});
  const last=entries.at(-1);return {...context,mapping,from,to,openingBalance:formatUnits(decimalUnits(total.opening)),periodDebit:formatUnits(decimalUnits(total.debit)),periodCredit:formatUnits(decimalUnits(total.credit)),closingBalance:formatUnits(decimalUnits(total.opening)+decimalUnits(total.debit)-decimalUnits(total.credit)),entries,
   nextCursor:rows.length>limit?Buffer.from(JSON.stringify({mappingId:id,from,to,date:last.date,id:last.id})).toString("base64url"):null};
 },{isolationLevel:"RepeatableRead",timeout:30000}).then(canonical);
}
module.exports={readCashBank};
