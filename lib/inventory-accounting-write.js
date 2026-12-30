"use strict";
const { enforceAccountingPermission } = require("./accounting-controls");
const { persistReturnAttribution } = require("./sales-analytics-attribution");
const crypto=require("node:crypto");
const{assertRecordId}=require("./security"),{dateOnly}=require("./accounting-settings"),{fields,text,reference,fail}=require("./cash-bank"),{authorize,canonical}=require("./cash-bank-write"),{quantity,recordedCost,returnCost,inventoryLines}=require("./inventory-accounting"),{decimalUnits,formatUnits}=require("./accounting-reports");
const{createJournalDraftInTransaction,postJournalInTransaction,reverseJournalInTransaction}=require("./journal-entries"),{reserveIdempotencyKey,completeIdempotencyKey}=require("./postgres-store");
const date=value=>new Date(`${dateOnly(value)}T00:00:00Z`),iso=value=>value.toISOString().slice(0,10);
const journalInclude={lines:{orderBy:{lineNumber:"asc"}},reversal:{select:{id:true,status:true,postingDate:true}}};
const include={journalEntry:{include:journalInclude},movements:{orderBy:[{date:"asc"},{lineNumber:"asc"},{id:"asc"}]}};
const kinds=["opening","receipt","issue","sales-return","purchase-return","adjustment-in","adjustment-out","write-off","value-in","value-out"];
function present(row){return{...row,state:row.movements.some(m=>m.originalMovementId)?"reversed":row.status};}
async function plan(tx,kind,payload,postingDate){
 const[row]=await tx.$queryRaw`SELECT inventory_plan(${kind}::text,${JSON.stringify(payload)}::jsonb,${postingDate}::date) AS plan`;
 // Independently verify the database plan using the project's integer money type.
 inventoryLines(row.plan.components);
 for(const line of row.plan.lines){
  const absolute=decimalUnits(line.value)<0n?-decimalUnits(line.value):decimalUnits(line.value);let expected;
  if(kind==="issue"){const item=row.plan.source.items.find(item=>item.id===line.sourceLineId);expected=recordedCost(item.unitCost,Math.abs(line.quantity));}
  else if(["adjustment-in","adjustment-out","write-off"].includes(kind))expected=recordedCost(row.plan.source.recordedUnitCost,Math.abs(line.quantity));
  else if(line.returnedMovementId){const original=row.plan.source[`original:${line.returnedMovementId}`],used=row.plan.source[`used:${line.returnedMovementId}`],value=original.value.startsWith("-")?original.value.slice(1):original.value;expected=returnCost(value,Math.abs(original.quantity),used.quantity,used.value,Math.abs(line.quantity));}
  if(expected!==undefined&&formatUnits(absolute)!==expected)throw fail("Inventory recorded-cost plan differs from integer monetary calculation",409);
 }
 return row.plan;
}
async function context(tx,id,action,actor){await tx.$queryRaw`SELECT set_config('alnawaa.inventory_context',${JSON.stringify({workflowId:id,action,actorId:actor.id,actorName:actor.name})},true)`;}
async function applyPhysical(tx,lines,sign){
 const sums=new Map();for(const line of lines)sums.set(line.medicineId,(sums.get(line.medicineId)||0)+line.physicalQuantity*sign);
 for(const[id,delta]of [...sums].sort(([a],[b])=>a.localeCompare(b)))if(delta){const count=await tx.medicine.updateMany({where:{id,stock:{gte:Math.max(0,-delta)}},data:{stock:{increment:delta}}});if(count.count!==1)throw fail("Physical stock changed or is insufficient for this inventory movement",409);}
}
function payloadFor(kind,input){
 const common=["evidenceReason","expiryReviewReason"],specific=kind==="opening"?["medicineId","amount","journalId","reference"]:kind==="receipt"?["purchaseId"]:kind==="issue"?["saleId"]:kind==="sales-return"?["noteWorkflowId","returns","disposition"]:kind==="purchase-return"?["noteWorkflowId","returns","reference"]:["medicineId","reference",...(["value-in","value-out"].includes(kind)?["amount"]:["quantity"])];
 fields(input,["kind","postingDate",...common,...specific]);const{kind:_,postingDate,...payload}=input;
 payload.evidenceReason=text(payload.evidenceReason,"Inventory source/cost evidence");if(payload.expiryReviewReason!==undefined)payload.expiryReviewReason=text(payload.expiryReviewReason,"Expiry review reason");
 for(const key of["medicineId","purchaseId","saleId","noteWorkflowId","journalId"])if(payload[key]!==undefined)assertRecordId(payload[key],key);
 if(payload.reference!==undefined)payload.reference=reference(payload.reference);
 if(payload.quantity!==undefined)quantity(payload.quantity);
 if(payload.amount!==undefined){const{moneyUnits}=require("./journal-entries");payload.amount=formatUnits(moneyUnits(payload.amount));}
 if(payload.returns!==undefined){if(!Array.isArray(payload.returns)||payload.returns.length<1||payload.returns.length>100)throw fail("Use 1–100 return movements");for(const row of payload.returns){fields(row,["movementId","quantity"]);assertRecordId(row.movementId,"Original inventory movement id");quantity(row.quantity);}}
 return payload;
}
async function writeInventoryAccounting(prisma,action,input,identity,idempotency,id){
 try{return await prisma.$transaction(async tx=>{
      await enforceAccountingPermission(tx, identity, "inventory", action, input, idempotency, id);
  const actor=await authorize(tx,identity,["configure","approve","void","reverse"].includes(action));let reservation;
  if(idempotency){reservation=await reserveIdempotencyKey(tx,idempotency);if(reservation.state==="completed")return{statusCode:reservation.responseCode,body:reservation.responseBody};}
  let body,statusCode=200;const editor={updatedById:actor.id,updatedByName:actor.name};
  if(action==="configure"){
   const keys=["method","effectiveDate","inventoryAccountId","cogsAccountId","writeoffAccountId","adjustmentAccountId","varianceAccountId","openingAccountId"];fields(input,[...keys,"reason"]);
   if(input.method!=="recorded-transaction-cost")throw fail("Only explicitly approved recorded-transaction-cost is implemented; no FIFO, average or standard-cost default");
   dateOnly(input.effectiveDate);for(const key of keys.filter(k=>k.endsWith("AccountId")))assertRecordId(input[key],key);const reason=text(input.reason,"Valuation policy approval reason");
   const current=await tx.inventoryAccountingSettings.findUnique({where:{companyId:"default"}});
   if(current){if(keys.some(key=>(key==="effectiveDate"?iso(current[key]):current[key])!==input[key]))throw fail("Inventory policy and mappings are immutable",409);body={settings:current};}
   else body={settings:await tx.inventoryAccountingSettings.create({data:{...input,effectiveDate:date(input.effectiveDate),reason,approvedById:actor.id,approvedByName:actor.name}})};
  }else if(action==="create"){
   if(!kinds.includes(input.kind))throw fail("Invalid inventory movement kind");const payload=payloadFor(input.kind,input),postingDate=dateOnly(input.postingDate),snapshot=await plan(tx,input.kind,payload,postingDate);
   const sourceId=input.kind==="opening"?`${payload.medicineId}${payload.reference?":"+payload.reference:""}`:input.kind==="receipt"?payload.purchaseId:input.kind==="issue"?payload.saleId:input.kind.endsWith("return")?(payload.noteWorkflowId??payload.reference):payload.reference;
   body={workflow:present(await tx.inventoryAccountingWorkflow.create({data:{id:`inv-${crypto.randomUUID()}`,kind:input.kind,sourceType:`inventory-${input.kind}`,sourceId,postingDate:date(postingDate),payload,snapshot,createdById:actor.id,createdByName:actor.name,...editor},include}))};statusCode=201;
  }else{
   fields(input,action==="post"?["expectedRevision","returnAttribution"]:action==="reverse"?["expectedRevision","postingDate","reason"]:["expectedRevision","reason"]);
   if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<1)throw fail("expectedRevision is required");assertRecordId(id,"Inventory workflow id");
   // Same first lock as operational persistence, preventing stale physical openings.
   if(["post","reverse"].includes(action))await tx.companySettings.update({where:{id:"default"},data:{storageRevision:{increment:1}}});
   await tx.$queryRaw`SELECT id FROM "InventoryAccountingWorkflow" WHERE id=${id} FOR UPDATE`;
   let row=await tx.inventoryAccountingWorkflow.findUnique({where:{id},include});if(!row)throw fail("Inventory workflow not found",404);if(row.revision!==input.expectedRevision)throw fail("Inventory workflow changed; reload",409);
   if(action==="approve"){
    if(row.status!=="draft"||row.createdById===actor.id)throw fail("Independent Admin approval required",409);
    row=await tx.inventoryAccountingWorkflow.update({where:{id},data:{...editor,status:"approved",approvedById:actor.id,approvedByName:actor.name,approvalReason:text(input.reason,"Inventory approval reason")},include});
   }else if(action==="post"){
    if(row.status!=="approved")throw fail("Only approved inventory can post",409);
    await context(tx,id,"post",actor);const computed=await plan(tx,row.kind,row.payload,iso(row.postingDate));if(!require("node:util").isDeepStrictEqual(computed,row.snapshot))throw fail("Inventory evidence changed; void and review replacement",409);
    let journal;const lines=inventoryLines(row.snapshot.components);
    if(row.payload.journalId)journal=await tx.journalEntry.findUnique({where:{id:row.payload.journalId},include:journalInclude});
    else if(lines.length){const[hashes]=await tx.$queryRaw`SELECT encode(sha256(convert_to(${JSON.stringify(row.snapshot)}::jsonb::text,'UTF8')),'hex') AS "planHash",encode(sha256(convert_to(${JSON.stringify(row.payload)}::jsonb::text,'UTF8')),'hex') AS "payloadHash"`;const draft=await createJournalDraftInTransaction(tx,{postingDate:iso(row.postingDate),description:`Inventory ${row.kind}: ${row.payload.evidenceReason}`,source:{type:row.sourceType,id:row.sourceId,snapshot:{inventoryWorkflowId:id,...hashes,approval:{id:row.approvedById,name:row.approvedByName,reason:row.approvalReason}}},lines},actor);journal=await postJournalInTransaction(tx,draft,actor);}
    if(input.returnAttribution)await persistReturnAttribution(tx,row,actor.id,input.returnAttribution);
    await applyPhysical(tx,row.snapshot.lines,1);
    for(const[lineNumber,line]of row.snapshot.lines.entries())await tx.inventoryMovement.create({data:{...line,lineNumber:lineNumber+1,workflowId:id,date:row.postingDate,journalEntryId:journal?.id,actorId:actor.id,actorName:actor.name,reason:row.approvalReason}});
    row=await tx.inventoryAccountingWorkflow.update({where:{id},data:{...editor,status:"posted",journalEntryId:journal?.id},include});
   }else if(action==="void"){
    if(!["draft","approved"].includes(row.status))throw fail("Posted inventory requires reversal",409);
    row=await tx.inventoryAccountingWorkflow.update({where:{id},data:{...editor,status:"voided",voidedById:actor.id,voidedByName:actor.name,voidReason:text(input.reason,"Void reason")},include});
   }else if(action==="reverse"){
    if(row.status!=="posted"||row.movements.some(m=>m.originalMovementId))throw fail("Only unreversed posted inventory may reverse",409);const postingDate=dateOnly(input.postingDate),reason=text(input.reason,"Inventory reversal reason");
    await context(tx,id,"reverse",actor);let journal;
    if(row.journalEntryId){await tx.$queryRaw`SELECT id FROM "JournalEntry" WHERE id=${row.journalEntryId} FOR UPDATE`;const original=await tx.journalEntry.findUnique({where:{id:row.journalEntryId},include:journalInclude});journal=await reverseJournalInTransaction(tx,original,actor,postingDate,reason);}
    await applyPhysical(tx,row.snapshot.lines,-1);
    for(const original of row.movements)await tx.inventoryMovement.create({data:{workflowId:id,medicineId:original.medicineId,lineNumber:original.lineNumber,kind:original.kind,date:date(postingDate),quantity:-original.quantity,value:formatUnits(-decimalUnits(original.value.toFixed(3))),physicalQuantity:-original.physicalQuantity,productSnapshot:original.productSnapshot,sourceLineId:original.sourceLineId,returnedMovementId:original.returnedMovementId,originalMovementId:original.id,journalEntryId:journal?.id,actorId:actor.id,actorName:actor.name,reason}});
    await tx.inventoryAccountingEvent.create({data:{workflowId:id,action:"reverse",actorId:actor.id,actorName:actor.name,reason,snapshot:{date:postingDate,reversalJournalId:journal?.id??null}}});row=await tx.inventoryAccountingWorkflow.findUnique({where:{id},include});
   }else throw fail("Unknown inventory operation",405);
   body={workflow:present(row)};
  }
  const result={statusCode,body:canonical(body)};if(reservation)await completeIdempotencyKey(tx,reservation.id,statusCode,result.body);return result;
 },{isolationLevel:"Serializable",timeout:30000});}catch(error){if(error.statusCode)throw error;if(["P2002","P2003","P2004","P2010","P2025","P2034"].includes(error.code)||/23514|constraint|Inventory|inventory|Stock quantity/.test(error.message))throw fail("Inventory write conflicts with policy, source, quantity/value, period, approval or immutable history. Reload and retry safely.",409);throw error;}
}
module.exports={writeInventoryAccounting,include,present,plan};
