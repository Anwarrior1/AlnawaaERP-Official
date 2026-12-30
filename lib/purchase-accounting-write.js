"use strict";
const { enforceAccountingPermission } = require("./accounting-controls");
const crypto=require("node:crypto");
const {assertRecordId}=require("./security");
const {dateOnly}=require("./accounting-settings");
const {decimalUnits,formatUnits}=require("./accounting-reports");
const {fields,text,reference,fail}=require("./cash-bank");
const {authorize,canonical,writeCashSettlement}=require("./cash-bank-write");
const {amounts,purchaseEntries}=require("./purchase-accounting");
const {createJournalDraftInTransaction,postJournalInTransaction,reverseJournalInTransaction}=require("./journal-entries");
const {createPayableReferenceInTransaction,allocatePayableInTransaction,writePayable}=require("./payables-write");
const {reserveIdempotencyKey,completeIdempotencyKey}=require("./postgres-store");
const iso=value=>value?value.toISOString().slice(0,10):null;
const dbDate=value=>new Date(`${dateOnly(value)}T00:00:00Z`);
const journalInclude={lines:{orderBy:{lineNumber:"asc"}},reversal:{select:{id:true,status:true,postingDate:true}}};
const include={journalEntry:{include:journalInclude},discountJournalEntry:{include:journalInclude},apDocument:true,discountDocument:true,mapping:true};
function present(row){return {...row,state:row.journalEntry?.reversal?.status==="posted"?"reversed":row.status};}
async function settings(tx){const row=await tx.purchaseAccountingSettings.findUnique({where:{companyId:"default"}});if(!row)throw fail("Configure purchase accounting first",409);return row;}
async function source(tx,id,cash){const[row]=await tx.$queryRaw`SELECT accounting_purchase_invoice_source(${assertRecordId(id,"Purchase id")}::text,${cash}::boolean) AS source`;if(!row.source)throw fail("Purchase invoice not found",404);return row.source;}
async function original(tx,id){const[row]=await tx.$queryRaw`SELECT accounting_purchase_original(${assertRecordId(id,"Purchase id")}::text) AS original`;if(!row.original)throw fail("Invoice has no recognized original; use existing references or recognize it first",409);return row.original;}
async function allocate(tx,credit,invoiceId,date,actor,reason){
 if(!invoiceId)return;
 const[row]=await tx.$queryRaw`SELECT accounting_purchase_invoice_headroom(${invoiceId}::text,${date}::date)::text AS headroom`;
 const value=decimalUnits(credit.amount.toFixed(3)),room=decimalUnits(row.headroom);const used=value<room?value:room;
 if(used>0n)await allocatePayableInTransaction(tx,credit,[{invoiceId,amount:formatUnits(used)}],date,`PURCHASE:${crypto.randomUUID()}`.toUpperCase(),reason,actor);
}
async function postJournal(tx,input,actor){const draft=await createJournalDraftInTransaction(tx,input,actor);return postJournalInTransaction(tx,draft,actor);}
async function reverseJournal(tx,id,date,reason,actor){await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${id} FOR UPDATE`;const row=await tx.journalEntry.findUnique({where:{id},include:journalInclude});if(!row)throw fail("Purchase journal not found",404);return reverseJournalInTransaction(tx,row,actor,date,reason);}
async function writePurchaseAccounting(prisma,action,input,identity,idempotency,id,kind){
 try{return await prisma.$transaction(async tx=>{
      await enforceAccountingPermission(tx, identity, "purchases", action, input, idempotency, id);
  const actor=await authorize(tx,identity,["configure","approve","void","reverse"].includes(action));let reservation;
  if(idempotency){reservation=await reserveIdempotencyKey(tx,idempotency);if(reservation.state==="completed")return{statusCode:reservation.responseCode,body:reservation.responseBody};}
  const editor={updatedById:actor.id,updatedByName:actor.name};let body,statusCode=200;
  if(action==="configure"){
   fields(input,["acquisitionTreatment","acquisitionAccountId","discountAccountId","returnsAccountId","payableAccountId","reason"]);
   const keys=["acquisitionAccountId","discountAccountId","returnsAccountId","payableAccountId"];for(const key of keys)assertRecordId(input[key],key);
   const current=await tx.purchaseAccountingSettings.findUnique({where:{companyId:"default"}});
   if(!["expense","inventory-clearing"].includes(input.acquisitionTreatment))throw fail("Choose expense or inventory-clearing acquisition treatment");
   if(current){if(current.acquisitionTreatment!==input.acquisitionTreatment||keys.some(key=>current[key]!==input[key]))throw fail("Purchase mappings are immutable",409);body={settings:current};}
   else body={settings:await tx.purchaseAccountingSettings.create({data:{...input,reason:text(input.reason,"Purchase mapping reason"),createdById:actor.id,createdByName:actor.name}})};
  }else if(action==="create"){
   await settings(tx);const mode=input.mode;
   if(!["credit","cash"].includes(mode)||!["invoice","return","debit-note"].includes(kind)||(kind!=="invoice"&&mode!=="credit"))throw fail("Use an explicit credit or cash purchase settlement");
   fields(input,["purchaseId","mode","recognitionDate","description",...(mode==="cash"?["mappingId",...(kind==="invoice"?["cashPaymentReference"]:[])]:[]),...(kind==="invoice"?["discountAmount","legacyReviewReason",...(mode==="credit"?["dueDate"]:[])]:["reference","amount"])]);
   let snapshot,values,supplierId,supplierName,originalJournalId,sourceType,sourceId;
   if(kind==="invoice"){
    const invoice=await source(tx,input.purchaseId,mode==="cash");values=amounts(invoice.total,input.discountAmount??"0");supplierId=invoice.supplierId;supplierName=invoice.supplierName;sourceType="purchase";sourceId=invoice.purchaseId;
    snapshot={source:invoice,acquisitionTreatment:(await settings(tx)).acquisitionTreatment,stockCostPostingDeferred:true,...(input.legacyReviewReason!==undefined?{legacyReviewReason:text(input.legacyReviewReason,"Legacy opening-balance review reason")}: {})};
   }else{
    const invoice=await original(tx,input.purchaseId);values=amounts(input.amount);supplierId=invoice.supplierId;supplierName=invoice.supplierName;originalJournalId=invoice.journalId;
    snapshot={original:invoice};sourceId=reference(input.reference);if(sourceId.startsWith("PURCHASE-DISCOUNT:"))throw fail("Internal purchase discount references are reserved");
    sourceType="ap-debit-note";
   }
   const mapping=mode==="cash"?await tx.cashBankMapping.findUnique({where:{id:assertRecordId(input.mappingId,"Cash mapping id")}}):null;
   if(mode==="cash"&&!mapping)throw fail("Cash mapping not found",404);
   purchaseEntries({kind,mode,...values},await settings(tx),mapping);
   const row=await tx.purchaseAccountingWorkflow.create({data:{id:`purchase-${crypto.randomUUID()}`,kind,mode,purchaseId:assertRecordId(input.purchaseId,"Purchase id"),supplierId,supplierName,recognitionDate:dbDate(input.recognitionDate),dueDate:kind==="invoice"&&mode==="credit"?dbDate(input.dueDate):null,supplierInvoiceCode:kind==="invoice"?snapshot.source.invoiceNumber.trim().toUpperCase():null,...values,mappingId:mapping?.id,
    cashPaymentReference:kind==="invoice"&&mode==="cash"?reference(input.cashPaymentReference):undefined,sourceType,sourceId,description:text(input.description,"Purchase accounting description"),snapshot,originalJournalId,createdById:actor.id,createdByName:actor.name,...editor},include});
   body={workflow:present(row)};statusCode=201;
  }else{
   fields(input,action==="post"?["expectedRevision"]:action==="reverse"?["expectedRevision","recognitionDate","reason"]:["expectedRevision","reason"]);
   if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<1)throw fail("expectedRevision is required");
   await tx.$queryRaw`SELECT id FROM "PurchaseAccountingWorkflow" WHERE id=${id} FOR UPDATE`;
   let row=await tx.purchaseAccountingWorkflow.findUnique({where:{id},include});if(!row)throw fail("Purchase workflow not found",404);if(row.revision!==input.expectedRevision)throw fail("Purchase request changed; reload",409);
   if(action==="approve"){
    if(row.status!=="draft"||row.createdById===actor.id)throw fail("An independent Admin must approve the purchase draft",409);
    row=await tx.purchaseAccountingWorkflow.update({where:{id},data:{...editor,status:"approved",approvedById:actor.id,approvedByName:actor.name,approvalReason:text(input.reason,"Purchase approval reason")},include});
   }else if(action==="post"){
    if(row.status!=="approved")throw fail("Only approved purchase requests can post",409);
    if(row.mode==="credit"&&row.approvedById===actor.id)throw fail("AP attribution requires a poster independent of the approving Admin",409);
    const config=await settings(tx),plan=purchaseEntries({...row,grossAmount:row.grossAmount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),amount:row.amount.toFixed(3)},config,row.mapping);
    const approver=await tx.user.findUnique({where:{id:row.approvedById}});if(!approver||approver.status!=="Active"||approver.role!=="Admin")throw fail("Active purchase approval required",409);
    const snapshot={...row.snapshot,purchaseWorkflowId:row.id,purchaseRole:row.kind,supplierId:row.supplierId,supplierName:row.supplierName,amount:row.kind==="invoice"?row.grossAmount.toFixed(3):row.amount.toFixed(3),netAmount:row.amount.toFixed(3),discountAmount:row.discountAmount.toFixed(3),dueDate:iso(row.dueDate),originalPurchaseId:row.purchaseId,
     approval:{id:row.approvedById,name:row.approvedByName,at:row.approvedAt.toISOString(),reason:row.approvalReason}};
    const journal=await postJournal(tx,{postingDate:iso(row.recognitionDate),description:row.description,source:{type:row.sourceType,id:row.sourceId,snapshot},lines:plan.primary},actor);
    let doc,discountDoc,discountJournal;
    if(row.mode==="credit"){
     doc=await createPayableReferenceInTransaction(tx,journal,approver,row.approvalReason);
     if(row.kind!=="invoice")await allocate(tx,doc,row.snapshot.original.apDocumentId,iso(row.recognitionDate),actor,"Approved purchase concession settlement");
    }
    if(plan.discount.length){
     const discountSource={supplierId:row.supplierId,supplierName:row.supplierName,amount:row.discountAmount.toFixed(3),purchaseWorkflowId:row.id,purchaseRole:"discount",originalPurchaseId:row.purchaseId,originalJournalId:journal.id,approval:snapshot.approval};
     discountJournal=await postJournal(tx,{postingDate:iso(row.recognitionDate),description:`Approved purchase discount: ${row.description}`,source:{type:"ap-debit-note",id:`PURCHASE-DISCOUNT:${row.id}`.toUpperCase(),snapshot:discountSource},lines:plan.discount},actor);
     discountDoc=await createPayableReferenceInTransaction(tx,discountJournal,approver,row.approvalReason);await allocate(tx,discountDoc,doc.id,iso(row.recognitionDate),actor,"Approved purchase discount settlement");
    }
    row=await tx.purchaseAccountingWorkflow.update({where:{id},data:{...editor,status:"posted",journalEntryId:journal.id,apDocumentId:doc?.id,discountJournalEntryId:discountJournal?.id,discountDocumentId:discountDoc?.id},include});
   }else if(action==="void"){
    if(!["draft","approved"].includes(row.status))throw fail("Posted purchase require the separate reversal operation",409);
    row=await tx.purchaseAccountingWorkflow.update({where:{id},data:{...editor,status:"voided",voidedById:actor.id,voidedByName:actor.name,voidReason:text(input.reason,"Purchase void reason")},include});
   }else if(action==="reverse"){
    if(row.status!=="posted")throw fail("Only posted purchase can reverse",409);const reason=text(input.reason,"Purchase reversal reason"),date=dateOnly(input.recognitionDate);
    if(row.discountJournalEntryId)await reverseJournal(tx,row.discountJournalEntryId,date,reason,actor);
    const journal=await reverseJournal(tx,row.journalEntryId,date,reason,actor);
    await tx.purchaseAccountingEvent.create({data:{workflowId:row.id,action:"reverse",actorId:actor.id,actorName:actor.name,reason,snapshot:{reversalJournalId:journal.id,date}}});
    row=await tx.purchaseAccountingWorkflow.findUnique({where:{id},include});
   }else throw fail("Unsupported purchase accounting operation",405);
   body={workflow:present(row)};
  }
  const result={statusCode,body:canonical(body)};if(reservation)await completeIdempotencyKey(tx,reservation.id,result.statusCode,result.body);return result;
 },{isolationLevel:"Serializable",timeout:30000});}catch(error){if(error.statusCode)throw error;if(["P2002","P2003","P2004","P2010","P2025","P2034"].includes(error.code)||/23514|constraint/i.test(error.message))throw fail("Purchase write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.",409);throw error;}
}
async function writePurchasePayment(prisma,action,input,identity,idempotency,id){
 const payload={...input};let documentId;
 await prisma.$transaction(async tx=>{
    await enforceAccountingPermission(tx, identity, "purchases", action, input, idempotency, id);
  await authorize(tx,identity,["approve","void","reverse"].includes(action));
  if(idempotency){const{userId,method,path,key}=idempotency;const prior=await tx.idempotencyKey.findUnique({where:{userId_method_path_key:{userId,method,path,key}}});if(prior?.status==="completed")return;}
  if(action==="create"){
   const invoice=await original(tx,id);if(invoice.mode!=="credit"||invoice.reversedOn||!invoice.apDocumentId)throw fail("Cash or reversed purchases cannot pay the same invoice through AP",409);
   fields(input,input.legacyPaymentId?["legacyPaymentId","mappingId","postingDate","description"]:["mappingId","reference","amount","postingDate","description","allocations"]);
   if(input.legacyPaymentId){const payment=await tx.supplierPayment.findUnique({where:{id:assertRecordId(input.legacyPaymentId,"Legacy payment id")}});if(!payment||payment.purchaseId!==id)throw fail("Legacy payment belongs to another invoice",409);}
   else{payload.supplierId=invoice.supplierId;payload.allocations=input.allocations??[{invoiceId:invoice.apDocumentId,amount:input.amount}];if(!Array.isArray(payload.allocations)||!payload.allocations.some(row=>row.invoiceId===invoice.apDocumentId))throw fail("Payment must explicitly allocate to this invoice");}
  }else if(action==="void"||action==="reverse"){
   const row=await tx.payableWorkflow.findUnique({where:{id:assertRecordId(id,"Payment workflow id")}});
   if(!row||row.kind!=="payment")throw fail("Supplier payment not found",404);
   if(action==="void"&&row.status==="posted")throw fail("Posted payments require the separate reversal permission and operation",409);
   if(action==="reverse"){fields(input,["postingDate","reason"]);if(row.status!=="posted"||!row.postedDocumentId)throw fail("Only posted supplier payments can reverse",409);documentId=row.postedDocumentId;}
  }
 },{isolationLevel:"RepeatableRead"});
 if(action==="reverse")return writePayable(prisma,"reverse",payload,identity,idempotency,documentId,undefined,["purchases.reverse","cash-bank.reverse"]);
 return writeCashSettlement(prisma,"supplier",action,payload,identity,idempotency,action==="create"?undefined:id,[require("./accounting-control-permissions").permissionFor("purchases",action)]);
}
module.exports={writePurchaseAccounting,writePurchasePayment,include,present,original};
