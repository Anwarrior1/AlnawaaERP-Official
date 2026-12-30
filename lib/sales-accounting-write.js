"use strict";
const { enforceAccountingPermission } = require("./accounting-controls");
const crypto=require("node:crypto");
const {assertRecordId}=require("./security");
const {dateOnly}=require("./accounting-settings");
const {decimalUnits,formatUnits}=require("./accounting-reports");
const {fields,text,reference,fail}=require("./cash-bank");
const {authorize,canonical,writeCashSettlement}=require("./cash-bank-write");
const {amounts,salesEntries,costReference}=require("./sales-accounting");
const {createJournalDraftInTransaction,postJournalInTransaction,reverseJournalInTransaction}=require("./journal-entries");
const {createReceivableReferenceInTransaction,allocateReceivableInTransaction,writeReceivable}=require("./receivables-write");
const {reserveIdempotencyKey,completeIdempotencyKey}=require("./postgres-store");
const iso=value=>value?value.toISOString().slice(0,10):null;
const dbDate=value=>new Date(`${dateOnly(value)}T00:00:00Z`);
const journalInclude={lines:{orderBy:{lineNumber:"asc"}},reversal:{select:{id:true,status:true,postingDate:true}}};
const include={journalEntry:{include:journalInclude},discountJournalEntry:{include:journalInclude},arDocument:true,discountDocument:true,mapping:true};
function present(row){return {...row,state:row.journalEntry?.reversal?.status==="posted"?"reversed":row.status};}
async function settings(tx){const row=await tx.salesAccountingSettings.findUnique({where:{companyId:"default"}});if(!row)throw fail("Configure sales accounting first",409);return row;}
async function source(tx,id,cash){const[row]=await tx.$queryRaw`SELECT accounting_sales_invoice_source(${assertRecordId(id,"Sale id")}::text,${cash}::boolean) AS source`;if(!row.source)throw fail("Sales invoice not found",404);return row.source;}
async function original(tx,id){const[row]=await tx.$queryRaw`SELECT accounting_sales_original(${assertRecordId(id,"Sale id")}::text) AS original`;if(!row.original)throw fail("Invoice has no recognized original; use existing references or recognize it first",409);return row.original;}
async function allocate(tx,credit,invoiceId,date,actor,reason){
 if(!invoiceId)return;
 const[row]=await tx.$queryRaw`SELECT accounting_sales_invoice_headroom(${invoiceId}::text,${date}::date)::text AS headroom`;
 const value=decimalUnits(credit.amount.toFixed(3)),room=decimalUnits(row.headroom);const used=value<room?value:room;
 if(used>0n)await allocateReceivableInTransaction(tx,credit,[{invoiceId,amount:formatUnits(used)}],date,`SALES:${crypto.randomUUID()}`.toUpperCase(),reason,actor);
}
async function postJournal(tx,input,actor){const draft=await createJournalDraftInTransaction(tx,input,actor);return postJournalInTransaction(tx,draft,actor);}
async function reverseJournal(tx,id,date,reason,actor){await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${id} FOR UPDATE`;const row=await tx.journalEntry.findUnique({where:{id},include:journalInclude});if(!row)throw fail("Sales journal not found",404);return reverseJournalInTransaction(tx,row,actor,date,reason);}
async function writeSalesAccounting(prisma,action,input,identity,idempotency,id,kind){
 try{return await prisma.$transaction(async tx=>{
      await enforceAccountingPermission(tx, identity, "sales", action, input, idempotency, id);
  const actor=await authorize(tx,identity,["configure","approve","void","reverse"].includes(action));let reservation;
  if(idempotency){reservation=await reserveIdempotencyKey(tx,idempotency);if(reservation.state==="completed")return{statusCode:reservation.responseCode,body:reservation.responseBody};}
  const editor={updatedById:actor.id,updatedByName:actor.name};let body,statusCode=200;
  if(action==="configure"){
   fields(input,["revenueAccountId","discountAccountId","returnsAccountId","receivableAccountId","reason"]);
   const keys=["revenueAccountId","discountAccountId","returnsAccountId","receivableAccountId"];for(const key of keys)assertRecordId(input[key],key);
   const current=await tx.salesAccountingSettings.findUnique({where:{companyId:"default"}});
   if(current){if(keys.some(key=>current[key]!==input[key]))throw fail("Sales mappings are immutable",409);body={settings:current};}
   else body={settings:await tx.salesAccountingSettings.create({data:{...input,reason:text(input.reason,"Sales mapping reason"),createdById:actor.id,createdByName:actor.name}})};
  }else if(action==="create"){
   await settings(tx);const mode=input.mode;
   if(!["credit","cash"].includes(mode)||!["invoice","return","credit-note"].includes(kind))throw fail("Use an explicit credit or cash sales settlement");
   fields(input,["saleId","mode","recognitionDate","description",...(mode==="cash"?["mappingId",...(kind==="invoice"?["cashReceiptReference"]:[])]:[]),...(kind==="invoice"?["discountAmount","legacyReviewReason"]:["reference","amount"])]);
   let snapshot,values,customerId,customerName,originalJournalId,sourceType,sourceId;
   if(kind==="invoice"){
    const invoice=await source(tx,input.saleId,mode==="cash");values=amounts(invoice.total,input.discountAmount??"0");customerId=invoice.customerId;customerName=invoice.customerName;sourceType="sale";sourceId=invoice.saleId;
    snapshot={source:invoice,costReference:costReference(invoice.items,values.amount),...(input.legacyReviewReason!==undefined?{legacyReviewReason:text(input.legacyReviewReason,"Legacy opening-balance review reason")}: {})};
   }else{
    const invoice=await original(tx,input.saleId);values=amounts(input.amount);customerId=invoice.customerId;customerName=invoice.customerName;originalJournalId=invoice.journalId;
    snapshot={original:invoice};sourceId=reference(input.reference);if(sourceId.startsWith("SALES-DISCOUNT:"))throw fail("Internal sales discount references are reserved");
    sourceType=mode==="credit"?"ar-credit-note":kind==="return"?"sales-return":"sales-credit-note";
   }
   const mapping=mode==="cash"?await tx.cashBankMapping.findUnique({where:{id:assertRecordId(input.mappingId,"Cash mapping id")}}):null;
   if(mode==="cash"&&!mapping)throw fail("Cash mapping not found",404);
   salesEntries({kind,mode,...values},await settings(tx),mapping);
   const row=await tx.salesAccountingWorkflow.create({data:{id:`sales-${crypto.randomUUID()}`,kind,mode,saleId:assertRecordId(input.saleId,"Sale id"),customerId,customerName,recognitionDate:dbDate(input.recognitionDate),...values,mappingId:mapping?.id,
    cashReceiptReference:kind==="invoice"&&mode==="cash"?reference(input.cashReceiptReference):undefined,sourceType,sourceId,description:text(input.description,"Sales accounting description"),snapshot,originalJournalId,createdById:actor.id,createdByName:actor.name,...editor},include});
   body={workflow:present(row)};statusCode=201;
  }else{
   fields(input,action==="post"?["expectedRevision"]:action==="reverse"?["expectedRevision","recognitionDate","reason"]:["expectedRevision","reason"]);
   if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<1)throw fail("expectedRevision is required");
   await tx.$queryRaw`SELECT id FROM "SalesAccountingWorkflow" WHERE id=${id} FOR UPDATE`;
   let row=await tx.salesAccountingWorkflow.findUnique({where:{id},include});if(!row)throw fail("Sales workflow not found",404);if(row.revision!==input.expectedRevision)throw fail("Sales request changed; reload",409);
   if(action==="approve"){
    if(row.status!=="draft"||row.createdById===actor.id)throw fail("An independent Admin must approve the sales draft",409);
    row=await tx.salesAccountingWorkflow.update({where:{id},data:{...editor,status:"approved",approvedById:actor.id,approvedByName:actor.name,approvalReason:text(input.reason,"Sales approval reason")},include});
   }else if(action==="post"){
    if(row.status!=="approved")throw fail("Only approved sales requests can post",409);
    const config=await settings(tx),plan=salesEntries({...row,grossAmount:row.grossAmount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),amount:row.amount.toFixed(3)},config,row.mapping);
    const approver=await tx.user.findUnique({where:{id:row.approvedById}});if(!approver||approver.status!=="Active"||approver.role!=="Admin")throw fail("Active sales approval required",409);
    const snapshot={...row.snapshot,salesWorkflowId:row.id,salesRole:row.kind,customerId:row.customerId,customerName:row.customerName,amount:row.kind==="invoice"?row.grossAmount.toFixed(3):row.amount.toFixed(3),netAmount:row.amount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),dueDate:row.snapshot.source?.dueDate??null,originalSaleId:row.saleId,
     approval:{id:row.approvedById,name:row.approvedByName,at:row.approvedAt.toISOString(),reason:row.approvalReason}};
    const journal=await postJournal(tx,{postingDate:iso(row.recognitionDate),description:row.description,source:{type:row.sourceType,id:row.sourceId,snapshot},lines:plan.primary},actor);
    let doc,discountDoc,discountJournal;
    if(row.mode==="credit"){
     doc=await createReceivableReferenceInTransaction(tx,journal,approver,row.approvalReason);
     if(row.kind!=="invoice")await allocate(tx,doc,row.snapshot.original.arDocumentId,iso(row.recognitionDate),actor,"Approved sales concession settlement");
    }
    if(plan.discount.length){
     const discountSource={customerId:row.customerId,customerName:row.customerName,amount:row.discountAmount.toFixed(3),salesWorkflowId:row.id,salesRole:"discount",originalSaleId:row.saleId,originalJournalId:journal.id,approval:snapshot.approval};
     discountJournal=await postJournal(tx,{postingDate:iso(row.recognitionDate),description:`Approved sales discount: ${row.description}`,source:{type:"ar-credit-note",id:`SALES-DISCOUNT:${row.id}`.toUpperCase(),snapshot:discountSource},lines:plan.discount},actor);
     discountDoc=await createReceivableReferenceInTransaction(tx,discountJournal,approver,row.approvalReason);await allocate(tx,discountDoc,doc.id,iso(row.recognitionDate),actor,"Approved sales discount settlement");
    }
    row=await tx.salesAccountingWorkflow.update({where:{id},data:{...editor,status:"posted",journalEntryId:journal.id,arDocumentId:doc?.id,discountJournalEntryId:discountJournal?.id,discountDocumentId:discountDoc?.id},include});
   }else if(action==="void"){
    if(!["draft","approved"].includes(row.status))throw fail("Posted sales require the separate reversal operation",409);
    row=await tx.salesAccountingWorkflow.update({where:{id},data:{...editor,status:"voided",voidedById:actor.id,voidedByName:actor.name,voidReason:text(input.reason,"Sales void reason")},include});
   }else if(action==="reverse"){
    if(row.status!=="posted")throw fail("Only posted sales can reverse",409);const reason=text(input.reason,"Sales reversal reason"),date=dateOnly(input.recognitionDate);
    if(row.discountJournalEntryId)await reverseJournal(tx,row.discountJournalEntryId,date,reason,actor);
    const journal=await reverseJournal(tx,row.journalEntryId,date,reason,actor);
    await tx.salesAccountingEvent.create({data:{workflowId:row.id,action:"reverse",actorId:actor.id,actorName:actor.name,reason,snapshot:{reversalJournalId:journal.id,date}}});
    row=await tx.salesAccountingWorkflow.findUnique({where:{id},include});
   }else throw fail("Unsupported sales accounting operation",405);
   body={workflow:present(row)};
  }
  const result={statusCode,body:canonical(body)};if(reservation)await completeIdempotencyKey(tx,reservation.id,result.statusCode,result.body);return result;
 },{isolationLevel:"Serializable",timeout:30000});}catch(error){if(error.statusCode)throw error;if(["P2002","P2003","P2004","P2010","P2025","P2034"].includes(error.code)||/23514|constraint/i.test(error.message))throw fail("Sales write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.",409);throw error;}
}
async function writeSalesPayment(prisma,action,input,identity,idempotency,id){
 const payload={...input};let documentId;
 await prisma.$transaction(async tx=>{
    await enforceAccountingPermission(tx, identity, "sales", action, input, idempotency, id);
  await authorize(tx,identity,["approve","void","reverse"].includes(action));
  if(idempotency){const{userId,method,path,key}=idempotency;const prior=await tx.idempotencyKey.findUnique({where:{userId_method_path_key:{userId,method,path,key}}});if(prior?.status==="completed")return;}
  if(action==="create"){
   const invoice=await original(tx,id);if(invoice.mode!=="credit"||invoice.reversedOn||!invoice.arDocumentId)throw fail("Cash or reversed sales cannot collect the same invoice through AR",409);
   fields(input,input.legacyPaymentId?["legacyPaymentId","mappingId","postingDate","description"]:["mappingId","reference","amount","postingDate","description","allocations"]);
   if(input.legacyPaymentId){const payment=await tx.customerPayment.findUnique({where:{id:assertRecordId(input.legacyPaymentId,"Legacy payment id")}});if(!payment||payment.saleId!==id)throw fail("Legacy payment belongs to another invoice",409);}
   else{payload.customerId=invoice.customerId;payload.allocations=input.allocations??[{invoiceId:invoice.arDocumentId,amount:input.amount}];if(!Array.isArray(payload.allocations)||!payload.allocations.some(row=>row.invoiceId===invoice.arDocumentId))throw fail("Payment must explicitly allocate to this invoice");}
  }else if(action==="void"||action==="reverse"){
   const row=await tx.receivableWorkflow.findUnique({where:{id:assertRecordId(id,"Receipt workflow id")}});
   if(!row||row.kind!=="payment")throw fail("Customer receipt not found",404);
   if(action==="void"&&row.status==="posted")throw fail("Posted receipts require the separate reversal permission and operation",409);
   if(action==="reverse"){fields(input,["postingDate","reason"]);if(row.status!=="posted"||!row.postedDocumentId)throw fail("Only posted customer receipts can reverse",409);documentId=row.postedDocumentId;}
  }
 },{isolationLevel:"RepeatableRead"});
 if(action==="reverse")return writeReceivable(prisma,"reverse",payload,identity,idempotency,documentId,undefined,["sales.reverse","cash-bank.reverse"]);
 return writeCashSettlement(prisma,"customer",action,payload,identity,idempotency,action==="create"?undefined:id,[require("./accounting-control-permissions").permissionFor("sales",action)]);
}
module.exports={writeSalesAccounting,writeSalesPayment,include,present,original};
