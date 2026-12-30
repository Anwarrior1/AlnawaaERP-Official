"use strict";
const{loadTaxSourceBridges}=require("./tax-currencies-reports");
const{assertRecordId}=require("./security");const{dateOnly}=require("./accounting-settings");const{fields,fail}=require("./cash-bank");const{decimalUnits,formatUnits}=require("./accounting-reports");const{canonical}=require("./cash-bank-write");const{salesEntries}=require("./sales-accounting");const{include,present}=require("./sales-accounting-write");const{loadReferences,loadLegacyReceivableCoverage}=require("./receivables-reports");const{calculateReceivables}=require("./receivables");
const iso=value=>value?value.toISOString().slice(0,10):null;const dbDate=value=>new Date(`${dateOnly(value)}T00:00:00Z`);
const journalInclude={lines:true,reversal:{include:{lines:true}}};
async function readSalesAccounting(prisma,action,input={},id){
 const allowed={configuration:[],workflows:["cursor"],workflow:[],invoice:[],reconciliation:["from","to"]};if(!allowed[action])throw fail("Unknown sales accounting report",404);fields(input,allowed[action]);
 if(action==="reconciliation"){dateOnly(input.from);dateOnly(input.to);if(input.from>input.to)throw fail("Sales period start must precede end");}
 return prisma.$transaction(async tx=>{
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;const[clock]=await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
  const context={currency:"LYD",precision:3,basis:"approved-posted-sales-accounting",generatedAt:clock.generatedAt,costBasis:"stored-line-cost-no-COGS"};
  const config=await tx.salesAccountingSettings.findUnique({where:{companyId:"default"}});
  if(action==="configuration")return{...context,configured:Boolean(config),settings:config,taxesSupported:false,inventoryPosting:false};
  if(action==="workflows"){
   if(input.cursor)assertRecordId(input.cursor,"Sales workflow cursor");const rows=await tx.salesAccountingWorkflow.findMany({take:101,...(input.cursor?{cursor:{id:input.cursor},skip:1}:{}),orderBy:{id:"asc"},include});
   return{...context,workflows:rows.slice(0,100).map(present),nextCursor:rows.length>100?rows[99].id:null};
  }
  if(action==="workflow"){
   const row=await tx.salesAccountingWorkflow.findUnique({where:{id:assertRecordId(id,"Sales workflow id")},include});if(!row)throw fail("Sales workflow not found",404);
   return{...context,workflow:present(row),events:await tx.salesAccountingEvent.findMany({where:{workflowId:id},orderBy:[{at:"asc"},{id:"asc"}]})};
  }
  if(action==="invoice"){
   assertRecordId(id,"Sale id");const current=await tx.sale.findUnique({where:{id},include:{items:{orderBy:[{kind:"asc"},{lineNo:"asc"}]},payments:true}});
   const archived=current?null:await tx.financialVoid.findUnique({where:{entityType_entityId:{entityType:"sale",entityId:id}}});
   const workflows=await tx.salesAccountingWorkflow.findMany({where:{saleId:id},include,orderBy:[{recognitionDate:"asc"},{id:"asc"}]});
   const[original]=await tx.$queryRaw`SELECT accounting_sales_original(${id}::text) AS original`;
   if(!current&&!archived&&!workflows.length&&!original.original)throw fail("Sales invoice not found",404);
   const doc=original.original?.arDocumentId?await tx.receivableDocument.findUnique({where:{id:original.original.arDocumentId}}):null;
   const old=doc?await tx.receivableAllocation.findMany({where:{debitId:doc.id},include:{credit:true}}):[];
   const recent=doc?await tx.receivableAllocationEvent.findMany({where:{debitId:doc.id},include:{credit:true}}):[];
   const credits=[...new Map([...old,...recent].map(row=>[row.credit.id,row.credit])).values()];
   if(doc){const legacy=await tx.receivableDocument.findMany({where:{sourceType:"customer-payment",invoiceSourceId:id}});for(const row of legacy)if(!credits.some(credit=>credit.id===row.id))credits.push(row);}
   return{...context,saleId:id,source:{basis:current?"current-operational-invoice":archived?"archived-operational-snapshot":"immutable-accounting-reference",record:current||archived?.snapshot||null},original:original.original,workflows:workflows.map(row=>({...present(row),journalHref:row.journalEntryId?`/api/journals/${row.journalEntryId}`:null,discountJournalHref:row.discountJournalEntryId?`/api/journals/${row.discountJournalEntryId}`:null})),
    relatedARCreditsAndPayments:credits.map(row=>({...row,journalHref:`/api/journals/${row.journalEntryId}`,sourceHref:`/api/cash-bank/sources/${encodeURIComponent(row.sourceType)}/${encodeURIComponent(row.sourceId)}`}))};
  }
  if(!config)throw fail("Configure sales accounting first",409);
  const from=input.from,to=input.to;const inPeriod=date=>date&&iso(date)>=from&&iso(date)<=to;
  const workflows=await tx.salesAccountingWorkflow.findMany({where:{status:"posted",recognitionDate:{lte:dbDate(to)}},include:{...include,journalEntry:{include:journalInclude},discountJournalEntry:{include:journalInclude}}});
  const documents=await tx.receivableDocument.findMany({where:{date:{lte:dbDate(to)}},include:{journalEntry:{include:journalInclude}}});
  const mappings=await tx.cashBankMapping.findMany();const cashIds=new Set(mappings.map(row=>row.ledgerAccountId));
  const own=new Set(workflows.flatMap(row=>[row.journalEntryId,row.discountJournalEntryId]).filter(Boolean)),attributed=new Set(),cashJournals=new Set();
  const ids=[config.revenueAccountId,config.discountAccountId,config.returnsAccountId];
  const expected=new Map(ids.map(id=>[id,{debit:0n,credit:0n}]));const legacyMappingGaps=[],unmappedSettlements=[];
  let gross=0n,concessions=0n,returned=0n,externalCredits=0n,expectedCash=0n;
  function mark(journal){if(!journal)return;attributed.add(journal.id);if(journal.reversal?.status==="posted"&&iso(journal.reversal.postingDate)<=to)attributed.add(journal.reversal.id);}
  function add(lines,journal){
   if(!journal)return;mark(journal);
   for(const reverse of[false,true]){
    if(!reverse&&!inPeriod(journal.postingDate))continue;
    if(reverse&&(journal.reversal?.status!=="posted"||!inPeriod(journal.reversal.postingDate)))continue;
    for(const line of lines){if(!expected.has(line.accountId))continue;const debit=decimalUnits(typeof line.debit==="string"?line.debit:line.debit?.toFixed(3)||"0"),credit=decimalUnits(typeof line.credit==="string"?line.credit:line.credit?.toFixed(3)||"0"),target=expected.get(line.accountId);target.debit+=reverse?credit:debit;target.credit+=reverse?debit:credit;}
   }
  }
  function movement(journal){return(inPeriod(journal.postingDate)?1n:0n)-(journal.reversal?.status==="posted"&&inPeriod(journal.reversal.postingDate)?1n:0n);}
  for(const row of workflows){
   const plan=salesEntries({...row,grossAmount:row.grossAmount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),amount:row.amount.toFixed(3)},config,row.mapping);
   add(plan.primary,row.journalEntry);add(plan.discount,row.discountJournalEntry);
   const sign=movement(row.journalEntry);if(row.kind==="invoice"){gross+=decimalUnits(row.grossAmount.toFixed(3))*sign;concessions+=decimalUnits(row.discountAmount.toFixed(3))*sign;}else returned+=decimalUnits(row.amount.toFixed(3))*sign;
   if(row.mode==="cash"){expectedCash+=decimalUnits(row.amount.toFixed(3))*(row.kind==="invoice"?1n:-1n)*sign;cashJournals.add(row.journalEntryId);if(row.journalEntry.reversal?.status==="posted")cashJournals.add(row.journalEntry.reversal.id);}
  }
  for(const doc of documents){
   const journal=doc.journalEntry;if(journal.status!=="posted")continue;
   if(doc.sourceType==="sale"&&!own.has(journal.id)){
    add([{accountId:config.revenueAccountId,credit:doc.amount.toFixed(3)}],journal);gross+=decimalUnits(doc.amount.toFixed(3))*movement(journal);
    const actual=journal.lines.filter(row=>row.accountId===config.revenueAccountId).reduce((sum,row)=>sum+decimalUnits(row.credit.toFixed(3))-decimalUnits(row.debit.toFixed(3)),0n);
    if(actual!==decimalUnits(doc.amount.toFixed(3)))legacyMappingGaps.push({saleId:doc.sourceId,journalEntryId:journal.id,reason:"existing-invoice-outside-configured-revenue-mapping"});
   }else if(!own.has(journal.id)&&["credit-note","credit-adjustment","debit-adjustment"].includes(doc.kind)&&journal.lines.some(row=>expected.has(row.accountId))){add(journal.lines,journal);externalCredits+=journal.lines.filter(row=>expected.has(row.accountId)).reduce((sum,row)=>sum+decimalUnits(row.debit.toFixed(3))-decimalUnits(row.credit.toFixed(3)),0n)*movement(journal);}
   const mapped=journal.lines.some(row=>cashIds.has(row.accountId));
   if(doc.kind==="payment"||(["debit-adjustment","credit-adjustment","credit-note"].includes(doc.kind)&&mapped&&!own.has(journal.id))){
    expectedCash+=decimalUnits(doc.amount.toFixed(3))*(doc.kind==="debit-adjustment"?-1n:1n)*movement(journal);cashJournals.add(journal.id);if(journal.reversal?.status==="posted")cashJournals.add(journal.reversal.id);if(!mapped&&(inPeriod(journal.postingDate)||(journal.reversal?.status==="posted"&&inPeriod(journal.reversal.postingDate))))unmappedSettlements.push({documentId:doc.id,journalEntryId:journal.id});
   }
  }
  const taxBridges=await loadTaxSourceBridges(tx,"sale",to);let taxReclassified=0n;
  for(const row of taxBridges){const j=row.journalEntry;if(!j)continue;add(j.lines,j);taxReclassified+=j.lines.filter(l=>expected.has(l.accountId)).reduce((sum,l)=>sum+decimalUnits(l.debit.toFixed(3))-decimalUnits(l.credit.toFixed(3)),0n)*movement(j);}
  const actual=await tx.journalLine.groupBy({by:["accountId"],where:{accountId:{in:ids},journalEntry:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const accounts=ids.map(id=>{const row=actual.find(row=>row.accountId===id),e=expected.get(id),debit=decimalUnits(row?._sum.debit?.toFixed(3)||"0"),credit=decimalUnits(row?._sum.credit?.toFixed(3)||"0");return{accountId:id,expectedDebit:formatUnits(e.debit),expectedCredit:formatUnits(e.credit),ledgerDebit:formatUnits(debit),ledgerCredit:formatUnits(credit),debitDifference:formatUnits(debit-e.debit),creditDifference:formatUnits(credit-e.credit)};});
  const unattributed=await tx.journalEntry.findMany({where:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)},id:{notIn:[...attributed]},lines:{some:{accountId:{in:ids}}}},select:{id:true,journalNumber:true,sourceType:true,sourceId:true}});
  const arData=await loadReferences(tx,to),ar=calculateReceivables({...arData,asOf:to});
  const[arLedger]=await tx.$queryRaw`SELECT coalesce(sum(l.debit-l.credit),0)::text AS balance FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=${config.receivableAccountId} AND j.status='posted' AND j."postingDate"<=${to}::date`;
  const arAttributed=new Set();for(const doc of documents){arAttributed.add(doc.journalEntryId);if(doc.journalEntry.reversal?.status==="posted"&&iso(doc.journalEntry.reversal.postingDate)<=to)arAttributed.add(doc.journalEntry.reversal.id);}
  const arUnattributed=await tx.journalEntry.findMany({where:{status:"posted",postingDate:{lte:dbDate(to)},id:{notIn:[...arAttributed]},lines:{some:{accountId:config.receivableAccountId}}},select:{id:true,journalNumber:true}});
  const cashRows=await tx.journalLine.aggregate({where:{accountId:{in:[...cashIds]},journalEntryId:{in:[...cashJournals]},journalEntry:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const actualCash=decimalUnits(cashRows._sum.debit?.toFixed(3)||"0")-decimalUnits(cashRows._sum.credit?.toFixed(3)||"0");
  const balances=await tx.journalLine.groupBy({by:["accountId"],where:{accountId:{in:[...cashIds]},journalEntry:{status:"posted",postingDate:{lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const arDifference=decimalUnits(ar.balance)-decimalUnits(arLedger.balance),cashDifference=actualCash-expectedCash;
  const ledgerReconciled=accounts.every(row=>row.debitDifference==="0.000"&&row.creditDifference==="0.000")&&unattributed.length===0&&legacyMappingGaps.length===0;
  return{...context,from,to,settings:config,sales:{recognizedGross:formatUnits(gross),additionalDiscounts:formatUnits(concessions),returnsAndCreditNotes:formatUnits(returned),externalApprovedCredits:formatUnits(externalCredits),netSalesReference:formatUnits(gross-concessions-returned-externalCredits),taxReclassified:formatUnits(taxReclassified),taxAdjustedNetSalesReference:formatUnits(gross-concessions-returned-externalCredits-taxReclassified)},
   taxSourceAdjustments:taxBridges.map(w=>({documentId:w.documentId,sourceType:w.document.sourceType,sourceId:w.document.sourceId,journalEntryId:w.journalEntryId,reversalJournalId:w.journalEntry?.reversal?.id??null})),
   ledger:{accounts,unattributedJournals:unattributed,legacyMappingGaps,reconciled:ledgerReconciled},ar:{balance:ar.balance,generalLedgerBalance:formatUnits(decimalUnits(arLedger.balance)),difference:formatUnits(arDifference),unattributedJournals:arUnattributed,reconciled:arDifference===0n&&arUnattributed.length===0},
   cash:{scope:"direct-sales-and-customer-settlements",expectedMovement:formatUnits(expectedCash),ledgerMovement:formatUnits(actualCash),difference:formatUnits(cashDifference),unmappedSettlements,reconciled:cashDifference===0n&&unmappedSettlements.length===0,mappedBalances:mappings.map(mapping=>{const row=balances.find(row=>row.accountId===mapping.ledgerAccountId);return{mappingId:mapping.id,accountId:mapping.ledgerAccountId,balance:formatUnits(decimalUnits(row?._sum.debit?.toFixed(3)||"0")-decimalUnits(row?._sum.credit?.toFixed(3)||"0"))};})},
   postedScopeReconciled:ledgerReconciled&&arDifference===0n&&arUnattributed.length===0&&cashDifference===0n&&unmappedSettlements.length===0,legacyCoverage:await loadLegacyReceivableCoverage(tx,to,arData.documents)};
 },{isolationLevel:"RepeatableRead",timeout:30000}).then(canonical);
}
module.exports={readSalesAccounting};
