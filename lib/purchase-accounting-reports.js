"use strict";
const{loadTaxSourceBridges}=require("./tax-currencies-reports");
const{assertRecordId}=require("./security");const{dateOnly}=require("./accounting-settings");const{fields,fail}=require("./cash-bank");const{decimalUnits,formatUnits}=require("./accounting-reports");const{canonical}=require("./cash-bank-write");const{purchaseEntries}=require("./purchase-accounting");const{include,present}=require("./purchase-accounting-write");const{loadReferences,loadLegacyPayableCoverage}=require("./payables-reports");const{calculatePayables}=require("./payables");
const iso=value=>value?value.toISOString().slice(0,10):null;const dbDate=value=>new Date(`${dateOnly(value)}T00:00:00Z`);
const journalInclude={lines:true,reversal:{include:{lines:true}}};
async function readPurchaseAccounting(prisma,action,input={},id){
 const allowed={configuration:[],workflows:["cursor"],workflow:[],invoice:[],reconciliation:["from","to"]};if(!allowed[action])throw fail("Unknown purchase accounting report",404);fields(input,allowed[action]);
 if(action==="reconciliation"){dateOnly(input.from);dateOnly(input.to);if(input.from>input.to)throw fail("Purchase period start must precede end");}
 return prisma.$transaction(async tx=>{
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;const[clock]=await tx.$queryRaw`SELECT CURRENT_TIMESTAMP AS "generatedAt"`;
  const context={currency:"LYD",precision:3,basis:"approved-posted-purchase-accounting",generatedAt:clock.generatedAt,inventoryValuation:false};
  const config=await tx.purchaseAccountingSettings.findUnique({where:{companyId:"default"}});
  if(action==="configuration")return{...context,configured:Boolean(config),settings:config,taxesSupported:false,inventoryPosting:false};
  if(action==="workflows"){
   if(input.cursor)assertRecordId(input.cursor,"Purchase workflow cursor");const rows=await tx.purchaseAccountingWorkflow.findMany({take:101,...(input.cursor?{cursor:{id:input.cursor},skip:1}:{}),orderBy:{id:"asc"},include});
   return{...context,workflows:rows.slice(0,100).map(present),nextCursor:rows.length>100?rows[99].id:null};
  }
  if(action==="workflow"){
   const row=await tx.purchaseAccountingWorkflow.findUnique({where:{id:assertRecordId(id,"Purchase workflow id")},include});if(!row)throw fail("Purchase workflow not found",404);
   return{...context,workflow:present(row),events:await tx.purchaseAccountingEvent.findMany({where:{workflowId:id},orderBy:[{at:"asc"},{id:"asc"}]})};
  }
  if(action==="invoice"){
   assertRecordId(id,"Purchase id");const current=await tx.purchase.findUnique({where:{id},include:{supplierPayments:true}});
   const archived=current?null:await tx.financialVoid.findUnique({where:{entityType_entityId:{entityType:"purchase",entityId:id}}});
   const workflows=await tx.purchaseAccountingWorkflow.findMany({where:{purchaseId:id},include,orderBy:[{recognitionDate:"asc"},{id:"asc"}]});
   const[original]=await tx.$queryRaw`SELECT accounting_purchase_original(${id}::text) AS original`;
   if(!current&&!archived&&!workflows.length&&!original.original)throw fail("Purchase invoice not found",404);
   const doc=original.original?.apDocumentId?await tx.payableDocument.findUnique({where:{id:original.original.apDocumentId}}):null;
   
   const recent=doc?await tx.payableAllocationEvent.findMany({where:{invoiceId:doc.id},include:{payment:true}}):[];
   const credits=[...new Map(recent.map(row=>[row.payment.id,row.payment])).values()];
   if(doc){const legacy=await tx.payableDocument.findMany({where:{sourceType:"supplier-payment",invoiceSourceId:id}});for(const row of legacy)if(!credits.some(credit=>credit.id===row.id))credits.push(row);}
   return{...context,purchaseId:id,source:{basis:current?"current-operational-invoice":archived?"archived-operational-snapshot":"immutable-accounting-reference",record:current||archived?.snapshot||null},original:original.original,workflows:workflows.map(row=>({...present(row),journalHref:row.journalEntryId?`/api/journals/${row.journalEntryId}`:null,discountJournalHref:row.discountJournalEntryId?`/api/journals/${row.discountJournalEntryId}`:null})),
    relatedAPNotesAndPayments:credits.map(row=>({...row,journalHref:`/api/journals/${row.journalEntryId}`,sourceHref:`/api/cash-bank/sources/${encodeURIComponent(row.sourceType)}/${encodeURIComponent(row.sourceId)}`}))};
  }
  if(!config)throw fail("Configure purchase accounting first",409);
  const from=input.from,to=input.to;const inPeriod=date=>date&&iso(date)>=from&&iso(date)<=to;
  const workflows=await tx.purchaseAccountingWorkflow.findMany({where:{status:"posted",recognitionDate:{lte:dbDate(to)}},include:{...include,journalEntry:{include:journalInclude},discountJournalEntry:{include:journalInclude}}});
  const documents=await tx.payableDocument.findMany({where:{date:{lte:dbDate(to)}},include:{journalEntry:{include:journalInclude}}});
  const mappings=await tx.cashBankMapping.findMany();const cashIds=new Set(mappings.map(row=>row.ledgerAccountId));
  const own=new Set(workflows.flatMap(row=>[row.journalEntryId,row.discountJournalEntryId]).filter(Boolean)),attributed=new Set(),cashJournals=new Set();
  const ids=[config.acquisitionAccountId,config.discountAccountId,config.returnsAccountId];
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
   const plan=purchaseEntries({...row,grossAmount:row.grossAmount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),amount:row.amount.toFixed(3)},config,row.mapping);
   add(plan.primary,row.journalEntry);add(plan.discount,row.discountJournalEntry);
   const sign=movement(row.journalEntry);if(row.kind==="invoice"){gross+=decimalUnits(row.grossAmount.toFixed(3))*sign;concessions+=decimalUnits(row.discountAmount.toFixed(3))*sign;}else returned+=decimalUnits(row.amount.toFixed(3))*sign;
   if(row.mode==="cash"){expectedCash-=decimalUnits(row.amount.toFixed(3))*sign;cashJournals.add(row.journalEntryId);if(row.journalEntry.reversal?.status==="posted")cashJournals.add(row.journalEntry.reversal.id);}
  }
  for(const doc of documents){
   const journal=doc.journalEntry;if(journal.status!=="posted")continue;
   if(doc.sourceType==="purchase"&&!own.has(journal.id)){
    add([{accountId:config.acquisitionAccountId,debit:doc.amount.toFixed(3)}],journal);gross+=decimalUnits(doc.amount.toFixed(3))*movement(journal);
    const actual=journal.lines.filter(row=>row.accountId===config.acquisitionAccountId).reduce((sum,row)=>sum+decimalUnits(row.debit.toFixed(3))-decimalUnits(row.credit.toFixed(3)),0n);
    if(actual!==decimalUnits(doc.amount.toFixed(3)))legacyMappingGaps.push({purchaseId:doc.sourceId,journalEntryId:journal.id,reason:"existing-invoice-outside-configured-acquisition-mapping"});
   }else if(!own.has(journal.id)&&["debit-note","credit-adjustment","debit-adjustment"].includes(doc.kind)&&journal.lines.some(row=>expected.has(row.accountId))){add(journal.lines,journal);externalCredits+=journal.lines.filter(row=>expected.has(row.accountId)).reduce((sum,row)=>sum+decimalUnits(row.credit.toFixed(3))-decimalUnits(row.debit.toFixed(3)),0n)*movement(journal);}
   const mapped=journal.lines.some(row=>cashIds.has(row.accountId));
   if(doc.kind==="payment"||(["debit-adjustment","credit-adjustment","debit-note"].includes(doc.kind)&&mapped&&!own.has(journal.id))){
    expectedCash+=decimalUnits(doc.amount.toFixed(3))*(doc.kind==="credit-adjustment"?1n:-1n)*movement(journal);cashJournals.add(journal.id);if(journal.reversal?.status==="posted")cashJournals.add(journal.reversal.id);if(!mapped&&(inPeriod(journal.postingDate)||(journal.reversal?.status==="posted"&&inPeriod(journal.reversal.postingDate))))unmappedSettlements.push({documentId:doc.id,journalEntryId:journal.id});
   }
  }
  const taxBridges=await loadTaxSourceBridges(tx,"purchase",to);let taxReclassified=0n;
  for(const row of taxBridges){const j=row.journalEntry;if(!j)continue;add(j.lines,j);taxReclassified+=j.lines.filter(l=>expected.has(l.accountId)).reduce((sum,l)=>sum+decimalUnits(l.credit.toFixed(3))-decimalUnits(l.debit.toFixed(3)),0n)*movement(j);}
  const actual=await tx.journalLine.groupBy({by:["accountId"],where:{accountId:{in:ids},journalEntry:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const accounts=ids.map(id=>{const row=actual.find(row=>row.accountId===id),e=expected.get(id),debit=decimalUnits(row?._sum.debit?.toFixed(3)||"0"),credit=decimalUnits(row?._sum.credit?.toFixed(3)||"0");return{accountId:id,expectedDebit:formatUnits(e.debit),expectedCredit:formatUnits(e.credit),ledgerDebit:formatUnits(debit),ledgerCredit:formatUnits(credit),debitDifference:formatUnits(debit-e.debit),creditDifference:formatUnits(credit-e.credit)};});
  const unattributed=await tx.journalEntry.findMany({where:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)},id:{notIn:[...attributed]},lines:{some:{accountId:{in:ids}}}},select:{id:true,journalNumber:true,sourceType:true,sourceId:true}});
  const apData=await loadReferences(tx,to),ap=calculatePayables({...apData,asOf:to});
  const[apLedger]=await tx.$queryRaw`SELECT coalesce(sum(l.credit-l.debit),0)::text AS balance FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=${config.payableAccountId} AND j.status='posted' AND j."postingDate"<=${to}::date`;
  const apAttributed=new Set();for(const doc of documents){apAttributed.add(doc.journalEntryId);if(doc.journalEntry.reversal?.status==="posted"&&iso(doc.journalEntry.reversal.postingDate)<=to)apAttributed.add(doc.journalEntry.reversal.id);}
  const apUnattributed=await tx.journalEntry.findMany({where:{status:"posted",postingDate:{lte:dbDate(to)},id:{notIn:[...apAttributed]},lines:{some:{accountId:config.payableAccountId}}},select:{id:true,journalNumber:true}});
  const cashRows=await tx.journalLine.aggregate({where:{accountId:{in:[...cashIds]},journalEntryId:{in:[...cashJournals]},journalEntry:{status:"posted",postingDate:{gte:dbDate(from),lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const actualCash=decimalUnits(cashRows._sum.debit?.toFixed(3)||"0")-decimalUnits(cashRows._sum.credit?.toFixed(3)||"0");
  const balances=await tx.journalLine.groupBy({by:["accountId"],where:{accountId:{in:[...cashIds]},journalEntry:{status:"posted",postingDate:{lte:dbDate(to)}}},_sum:{debit:true,credit:true}});
  const apDifference=decimalUnits(ap.balance)-decimalUnits(apLedger.balance),cashDifference=actualCash-expectedCash;
  const ledgerReconciled=accounts.every(row=>row.debitDifference==="0.000"&&row.creditDifference==="0.000")&&unattributed.length===0&&legacyMappingGaps.length===0;
  return{...context,from,to,settings:config,purchase:{recognizedGross:formatUnits(gross),additionalDiscounts:formatUnits(concessions),returnsAndDebitNotes:formatUnits(returned),externalApprovedCredits:formatUnits(externalCredits),netPurchaseReference:formatUnits(gross-concessions-returned-externalCredits),taxReclassified:formatUnits(taxReclassified),taxAdjustedNetPurchaseReference:formatUnits(gross-concessions-returned-externalCredits-taxReclassified)},
   taxSourceAdjustments:taxBridges.map(w=>({documentId:w.documentId,sourceType:w.document.sourceType,sourceId:w.document.sourceId,journalEntryId:w.journalEntryId,reversalJournalId:w.journalEntry?.reversal?.id??null})),
   ledger:{accounts,unattributedJournals:unattributed,legacyMappingGaps,reconciled:ledgerReconciled},ap:{balance:ap.balance,generalLedgerBalance:formatUnits(decimalUnits(apLedger.balance)),difference:formatUnits(apDifference),unattributedJournals:apUnattributed,reconciled:apDifference===0n&&apUnattributed.length===0},
   cash:{scope:"direct-purchases-and-supplier-settlements",expectedMovement:formatUnits(expectedCash),ledgerMovement:formatUnits(actualCash),difference:formatUnits(cashDifference),unmappedSettlements,reconciled:cashDifference===0n&&unmappedSettlements.length===0,mappedBalances:mappings.map(mapping=>{const row=balances.find(row=>row.accountId===mapping.ledgerAccountId);return{mappingId:mapping.id,accountId:mapping.ledgerAccountId,balance:formatUnits(decimalUnits(row?._sum.debit?.toFixed(3)||"0")-decimalUnits(row?._sum.credit?.toFixed(3)||"0"))};})},
   postedScopeReconciled:ledgerReconciled&&apDifference===0n&&apUnattributed.length===0&&cashDifference===0n&&unmappedSettlements.length===0,legacyCoverage:await loadLegacyPayableCoverage(tx,to,apData.documents)};
 },{isolationLevel:"RepeatableRead",timeout:30000}).then(canonical);
}
module.exports={readPurchaseAccounting};
