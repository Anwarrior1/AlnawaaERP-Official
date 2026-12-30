"use strict";
const crypto=require("node:crypto"),{assertRecordId}=require("./security"),{dateOnly}=require("./accounting-settings"),{normalizeDenials}=require("./accounting-control-permissions"),{enforceAccountingPermission,controlError}=require("./accounting-controls"),{reserveIdempotencyKey,completeIdempotencyKey}=require("./postgres-store"),{reverseJournalInTransaction}=require("./journal-entries");
const include={lines:{orderBy:{lineNumber:"asc"}},reversal:{select:{id:true,status:true,journalNumber:true}}};
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
function fields(input,keys){if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k)))throw fail("Unsupported accounting control field");}
function reason(value){if(typeof value!=="string"||!value.trim()||value.length>2000)throw fail("A reason of 1–2000 characters is required");return value.trim();}
function expected(value){if(!Number.isInteger(value)||value<1)throw fail("expectedRevision is required");return value;}
const capability=a=>a.startsWith("approve-")||a==="activate-policy"?"approve":a.startsWith("void-")?"void":a==="apply-reopen"?"reopen":a==="execute-reversal"?"reverse":"configure";
async function writeAccountingControls(prisma,action,input,identity,idempotency,id){
 try{return await prisma.$transaction(async tx=>{
  await enforceAccountingPermission(tx,identity,"controls",capability(action),input,idempotency,id);
  const actor=await tx.user.findUnique({where:{id:identity.id},select:{id:true,name:true,role:true,status:true}});if(!actor||actor.role!=="Admin"||actor.status!=="Active")throw fail("Active accounting administrator required",403);
  let reservation;if(idempotency){reservation=await reserveIdempotencyKey(tx,idempotency);if(reservation.state==="completed")return{statusCode:reservation.responseCode,body:reservation.responseBody};}
  const created={createdById:actor.id,createdByName:actor.name},updated={updatedById:actor.id,updatedByName:actor.name};let body,statusCode=200;
  if(action==="propose-policy"){
   fields(input,["denials","reason"]);body={policy:await tx.accountingControlPolicy.create({data:{denials:normalizeDenials(input.denials),reason:reason(input.reason),...created,...updated}})};statusCode=201;
  }else if(action==="approve-journal"){
   fields(input,["journalId","kind","reason"]);const jid=assertRecordId(input.journalId),aid="ac15_"+crypto.randomUUID(),kind=input.kind??"manual",why=reason(input.reason);if(!["manual","opening"].includes(kind))throw fail("Use manual or opening approval kind");
   await tx.$executeRaw`INSERT INTO "AccountingJournalApproval"(id,"journalId",kind,snapshot,"contentHash","createdById","createdByName",reason) SELECT ${aid},${jid},${kind},s,encode(sha256(convert_to(s::text,'UTF8')),'hex'),${actor.id},${actor.name},${why} FROM (SELECT ac_journal_snapshot(${jid}) s) x`;
   body={approval:await tx.accountingJournalApproval.findUnique({where:{id:aid},omit:{snapshot:true}})};statusCode=201;
  }else if(action==="request-reversal"||action==="request-reopen"){
   fields(input,action==="request-reopen"?["periodId","reason"]:["originalJournalId","postingDate","reason"]);const rid="ac15_"+crypto.randomUUID(),why=reason(input.reason);
   if(action==="request-reopen"){const pid=assertRecordId(input.periodId);await tx.$executeRaw`INSERT INTO "AccountingPeriodReopen"(id,"periodId",snapshot,reason,"createdById","createdByName","updatedById","updatedByName","updatedAt") VALUES(${rid},${pid},ac_period_snapshot(${pid}),${why},${actor.id},${actor.name},${actor.id},${actor.name},CURRENT_TIMESTAMP)`;body={request:await tx.accountingPeriodReopen.findUnique({where:{id:rid},omit:{snapshot:true}})};}
   else{const jid=assertRecordId(input.originalJournalId),day=new Date(`${dateOnly(input.postingDate)}T00:00:00Z`);await tx.$executeRaw`INSERT INTO "AccountingReversalRequest"(id,"originalJournalId","postingDate",snapshot,reason,"createdById","createdByName","updatedById","updatedByName","updatedAt") VALUES(${rid},${jid},${day}::date,ac_reversal_snapshot(${jid},${day}::date),${why},${actor.id},${actor.name},${actor.id},${actor.name},CURRENT_TIMESTAMP)`;body={request:await tx.accountingReversalRequest.findUnique({where:{id:rid},omit:{snapshot:true}})};}
   statusCode=201;
  }else{
   assertRecordId(id);fields(input,action==="void-journal-approval"?["reason"]:["expectedRevision","reason"]);const why=reason(input.reason);let model,row;
   if(action==="void-journal-approval"){body={approval:await tx.accountingJournalApproval.update({where:{id},data:{status:"voided",voidReason:why,voidedById:actor.id,voidedByName:actor.name},omit:{snapshot:true}})};}
   else{
    model=action.endsWith("policy")?tx.accountingControlPolicy:action.endsWith("reopen")?tx.accountingPeriodReopen:action.endsWith("reversal")?tx.accountingReversalRequest:null;if(!model)throw fail("Unknown accounting control action");row=await model.findUnique({where:{id}});if(!row)throw fail("Control request not found",404);if(row.revision!==expected(input.expectedRevision))throw fail("Control request changed; reload",409);
    let data={...updated};
    if(action==="activate-policy"||action.startsWith("approve-"))data={...data,status:action==="activate-policy"?"active":"approved",approvedById:actor.id,approvedByName:actor.name,approvalReason:why};
    else if(action.startsWith("void-"))data={...data,status:"voided",voidReason:why};
    else if(action==="apply-reopen")data={...data,status:"applied"};
    else if(action==="execute-reversal"){
     const original=await tx.journalEntry.findUnique({where:{id:row.originalJournalId},include});if(!original)throw fail("Original journal missing",404);const reversal=await reverseJournalInTransaction(tx,original,actor,row.postingDate.toISOString().slice(0,10),row.reason);data={...data,status:"applied",reversalJournalId:reversal.id};
    }else throw fail("Unknown control transition");
    const result=await model.update({where:{id},data,...(!action.endsWith("policy")?{omit:{snapshot:true}}:{})});body={[action.endsWith("policy")?"policy":"request"]:result};
   }
  }
  const result={statusCode,body:JSON.parse(JSON.stringify(body))};if(reservation)await completeIdempotencyKey(tx,reservation.id,statusCode,result.body);return result;
 },{isolationLevel:"Serializable",timeout:30000});}catch (cause){const error = controlError(cause);if(error.statusCode)throw error;if(["P2002","P2003","P2004","P2010","P2025","P2034"].includes(error.code)||/23514|constraint|Accounting control/.test(error.message))throw fail("Accounting control conflicts with approval, source ownership, current policy, period or immutable evidence. Reload and retry safely.",409);throw error;}
}
module.exports={writeAccountingControls};
