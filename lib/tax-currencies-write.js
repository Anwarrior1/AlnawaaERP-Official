"use strict";
const { enforceAccountingPermission } = require("./accounting-controls");
const crypto=require("node:crypto"),{isDeepStrictEqual}=require("node:util"),{Prisma}=require("@prisma/client");
const{assertRecordId}=require("./security"),{dateOnly}=require("./accounting-settings"),{fields,text,reference,fail}=require("./cash-bank"),{authorize}=require("./cash-bank-write");
const{precision,units,decimal,rateUnits,ppm,taxQuote,returnQuote,convert,carryingPortion,taxCurrencyLines}=require("./tax-currencies"),{decimalUnits,formatUnits}=require("./accounting-reports");
const{createJournalDraftInTransaction,postJournalInTransaction,reverseJournalInTransaction}=require("./journal-entries"),{reserveIdempotencyKey,completeIdempotencyKey}=require("./postgres-store");
const iso=d=>d.toISOString().slice(0,10),dbDate=d=>new Date(`${dateOnly(d)}T00:00:00Z`),journalInclude={lines:{orderBy:{lineNumber:"asc"}},reversal:{select:{id:true,status:true,postingDate:true}}},workflowInclude={journalEntry:{include:journalInclude},reversalJournal:{include:journalInclude}};
function canonical(value){return JSON.parse(JSON.stringify(value,function(key,item){const raw=this[key];if(Prisma.Decimal.isDecimal(raw))return raw.toFixed(key==="rate"?12:key==="foreignAmount"?(this.calculation?.precision??6):3);return item;}));}
const present=row=>({...row,state:row.reversalDate?"reversed":row.status});
function currency(value){if(typeof value!=="string"||!/^[A-Za-z]{3}$/.test(value))throw fail("Use a three-letter currency code");return value.toUpperCase();}
async function prepare(tx,input){
 const data={...input};delete data.evidence;
 if(data.originalId){fields(input,["originalId","source","foreignAmount","resultAccountId","evidence"]);assertRecordId(data.originalId,"Original tax document");}
 else{fields(input,["mode","kind","source","currencyCode","exchangeRateId","taxRateId","taxMode","recoverablePpm","foreignAmount","resultAccountId","evidence"]);if(!["external","adopt"].includes(data.mode)||!["sale","purchase","expense"].includes(data.kind))throw fail("Use explicit document mode and kind");data.currencyCode=currency(data.currencyCode);assertRecordId(data.taxRateId,"Tax version");if(data.exchangeRateId!==undefined)assertRecordId(data.exchangeRateId,"Exchange quotation");ppm(data.recoverablePpm);if(!["inclusive","exclusive"].includes(data.taxMode))throw fail("Explicit inclusive or exclusive tax treatment required");}
 if(data.resultAccountId!==undefined)assertRecordId(data.resultAccountId,"Result account");
 fields(data.source,data.source?.id!==undefined?["type","id"]:["type","reference","date","partyReference","description"]);
 if(data.source?.id!==undefined)assertRecordId(data.source.id,"Approved source id");else{data.source={type:data.source.type,reference:reference(data.source.reference),date:dateOnly(data.source.date),partyReference:text(data.source.partyReference,"Party reference",200),description:text(data.source.description,"Source description")};}
 if(data.foreignAmount!==undefined&&typeof data.foreignAmount!=="string")throw fail("Use an exact foreign amount string");
 const[row]=await tx.$queryRaw`SELECT tc_prepare(${JSON.stringify(data)}::jsonb) AS prepared`;
 const result=row.prepared,q=result.calculation,amount=new Prisma.Decimal(result.foreignAmount).toFixed(q.precision);let expected;
 if(result.originalId){const original=await tx.taxCurrencyDocument.findUnique({where:{id:result.originalId}}),used=await tx.taxCurrencyDocument.findMany({where:{originalId:result.originalId,workflows:{some:{kind:"recognize",status:"posted",reversalDate:null}}},select:{calculation:true}});expected=returnQuote(original.calculation,amount,used.map(r=>r.calculation));}
 else expected=taxQuote({amount,precision:q.precision,rate:q.rate,ratePpm:q.ratePpm,mode:result.taxMode,recoverablePpm:result.recoverablePpm});
 if(!isDeepStrictEqual(expected,q))throw fail("SQL tax calculation differs from integer monetary calculation",409);
 return result;
}
async function plan(tx,id,kind,payload,postingDate){
 const[row]=await tx.$queryRaw`SELECT tc_plan(${id}::text,${kind}::text,${JSON.stringify(payload)}::jsonb,${postingDate}::date) AS plan`;const result=row.plan;taxCurrencyLines(result.components);
 if(kind!=="recognize"){const d=await tx.taxCurrencyDocument.findUnique({where:{id}}),p=d.calculation.precision;if(kind==="settle"){if(carryingPortion(result.state.carryingValue,result.state.foreignOutstanding,payload.foreignAmount,p)!==result.carrying||convert(payload.foreignAmount,p,result.rate)!==result.cashBase)throw fail("Settlement differs from exact carrying value",409);}else if(formatUnits(decimalUnits(convert(result.state.foreignOutstanding,p,result.rate))-decimalUnits(result.state.carryingValue))!==result.carryingDelta)throw fail("Revaluation differs from exact monetary calculation",409);}
 return result;
}
async function writeTaxCurrencies(prisma,action,input,identity,idempotency,id){
 try{return await prisma.$transaction(async tx=>{
      await enforceAccountingPermission(tx, identity, "tax-currencies", action, input, idempotency, id);
  const actor=await authorize(tx,identity,["configure","currency","exchange-rate","tax-code","tax-rate","approve","void","reverse","cancel-document"].includes(action));let reservation;
  if(idempotency){reservation=await reserveIdempotencyKey(tx,idempotency);if(reservation.state==="completed")return{statusCode:reservation.responseCode,body:reservation.responseBody};}
  await tx.$queryRaw`SELECT er_lock()::text AS boundary`;
  const author={createdById:actor.id,createdByName:actor.name},editor={updatedById:actor.id,updatedByName:actor.name};let body,statusCode=200;
  if(action==="configure"){
   const keys=["receivableAccountId","payableAccountId","gainAccountId","lossAccountId"];fields(input,["baseCurrency","precision","reason",...keys]);if(input.baseCurrency!=="LYD"||input.precision!==3)throw fail("AC01 base currency must remain LYD with precision 3");for(const k of keys)assertRecordId(input[k],k);const reason=text(input.reason,"Currency policy reason"),current=await tx.taxCurrencySettings.findUnique({where:{companyId:"default"}});
   if(current){if(keys.some(k=>current[k]!==input[k]))throw fail("Currency control mappings are immutable",409);body={settings:current};}else{body={settings:await tx.taxCurrencySettings.create({data:{...input,reason,...author}})};if(!await tx.currencyDefinition.findUnique({where:{code:"LYD"}}))await tx.currencyDefinition.create({data:{code:"LYD",name:"Libyan dinar",precision:3,reason:"Explicit AC01 LYD base configuration",...author}});}
  }else if(action==="currency"){
   fields(input,["code","name","precision","reason"]);body={currency:await tx.currencyDefinition.create({data:{code:currency(input.code),name:text(input.name,"Currency name",200),precision:precision(input.precision),reason:text(input.reason,"Currency precision approval"),...author}})};statusCode=201;
  }else if(action==="exchange-rate"){
   fields(input,["currencyCode","date","rate","reference","evidence"]);rateUnits(input.rate);body={rate:await tx.exchangeRate.create({data:{currencyCode:currency(input.currencyCode),date:dbDate(input.date),rate:input.rate,reference:reference(input.reference),evidence:text(input.evidence,"Quotation source and approval"),...author}})};statusCode=201;
  }else if(action==="tax-code"){
   fields(input,["code","name","jurisdiction","outputAccountId","inputAccountId","reason"]);body={taxCode:await tx.taxCode.create({data:{code:reference(input.code),name:text(input.name,"Tax name",200),jurisdiction:text(input.jurisdiction,"Jurisdiction",200),outputAccountId:assertRecordId(input.outputAccountId),inputAccountId:assertRecordId(input.inputAccountId),reason:text(input.reason,"Tax mapping approval"),...author}})};statusCode=201;
  }else if(action==="tax-rate"){
   fields(input,["taxCodeId","effectiveDate","ratePpm","treatment","reference","evidence"]);ppm(input.ratePpm);if(!["standard","zero","exempt","out-of-scope"].includes(input.treatment))throw fail("Explicit tax treatment required");body={taxRate:await tx.taxRate.create({data:{taxCodeId:assertRecordId(input.taxCodeId),effectiveDate:dbDate(input.effectiveDate),ratePpm:input.ratePpm,treatment:input.treatment,reference:reference(input.reference),evidence:text(input.evidence,"Tax authority/policy evidence"),...author}})};statusCode=201;
  }else if(action==="register"){
   const data=await prepare(tx,input);body={document:await tx.taxCurrencyDocument.create({data:{...data,sourceDate:dbDate(data.sourceDate),evidence:text(input.evidence,"Explicit source/tax/FX review"),...author}})};statusCode=201;
  }else if(action==="cancel-document"){
   fields(input,["expectedVersion","reason"]);assertRecordId(id,"Tax document id");if(!Number.isInteger(input.expectedVersion)||input.expectedVersion<0)throw fail("expectedVersion required");await tx.$queryRaw`SELECT id FROM "TaxCurrencyDocument" WHERE id=${id} FOR UPDATE`;const d=await tx.taxCurrencyDocument.findUnique({where:{id}});if(!d)throw fail("Tax document not found",404);if(d.lockVersion!==input.expectedVersion||d.voidedAt)throw fail("Document changed or canceled",409);body={document:await tx.taxCurrencyDocument.update({where:{id},data:{voidedAt:new Date(),voidedById:actor.id,voidedByName:actor.name,voidReason:text(input.reason,"Document cancellation reason")}})};
  }else if(action==="create"){
   fields(input,["documentId","kind","reference","postingDate",...(input.kind==="settle"?["foreignAmount","mappingId","paymentReference","exchangeRateId"]:input.kind==="revalue"?["exchangeRateId"]:[])]);if(!["recognize","settle","revalue"].includes(input.kind))throw fail("Invalid tax/currency action");const documentId=assertRecordId(input.documentId),postingDate=dateOnly(input.postingDate),payload={};
   if(input.exchangeRateId!==undefined)payload.exchangeRateId=assertRecordId(input.exchangeRateId);if(input.kind==="settle"){const d=await tx.taxCurrencyDocument.findUnique({where:{id:documentId}});if(!d)throw fail("Tax document not found",404);const value=units(input.foreignAmount,d.calculation.precision);if(value<=0n)throw fail("Positive settlement required");payload.foreignAmount=decimal(value,d.calculation.precision);payload.mappingId=assertRecordId(input.mappingId);payload.paymentReference=reference(input.paymentReference);}
   const snapshot=await plan(tx,documentId,input.kind,payload,postingDate);body={workflow:present(await tx.taxCurrencyWorkflow.create({data:{id:`tc-${crypto.randomUUID()}`,documentId,kind:input.kind,reference:reference(input.reference),postingDate:dbDate(postingDate),payload,snapshot,...author,...editor},include:workflowInclude}))};statusCode=201;
  }else{
   fields(input,action==="post"?["expectedRevision"]:action==="reverse"?["expectedRevision","postingDate","reason"]:["expectedRevision","reason"]);assertRecordId(id,"Tax workflow id");if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<1||input.expectedRevision>2147483647)throw fail("expectedRevision required");await tx.$queryRaw`SELECT id FROM "TaxCurrencyWorkflow" WHERE id=${id} FOR UPDATE`;let row=await tx.taxCurrencyWorkflow.findUnique({where:{id},include:workflowInclude});if(!row)throw fail("Tax workflow not found",404);if(row.revision!==input.expectedRevision)throw fail("Tax workflow changed; reload",409);
   if(action==="approve"){
    if(row.status!=="draft"||row.createdById===actor.id)throw fail("Independent Admin approval required",409);row=await tx.taxCurrencyWorkflow.update({where:{id},data:{...editor,status:"approved",approvedById:actor.id,approvedByName:actor.name,approvalReason:text(input.reason,"Tax/FX approval reason")},include:workflowInclude});
   }else if(action==="post"){
    if(row.status!=="approved")throw fail("Only approved tax/FX workflows post",409);const computed=await plan(tx,row.documentId,row.kind,row.payload,iso(row.postingDate));if(!isDeepStrictEqual(computed,row.snapshot))throw fail("Tax/FX source or carrying state changed; replace draft",409);let journal;const lines=taxCurrencyLines(row.snapshot.components);
    if(lines.length){const[hash]=await tx.$queryRaw`SELECT encode(sha256(convert_to(${JSON.stringify(row.snapshot)}::jsonb::text,'UTF8')),'hex') AS "planHash"`;const d=await tx.taxCurrencyDocument.findUnique({where:{id:row.documentId}});const draft=await createJournalDraftInTransaction(tx,{postingDate:iso(row.postingDate),description:`Tax/FX ${row.kind}: ${row.reference}`,source:{type:`tc-${row.kind}`,id:row.id,snapshot:{workflowId:row.id,documentId:row.documentId,...hash,taxRateId:d.taxRateId,exchangeRateId:row.snapshot.exchangeRateId,approval:{id:row.approvedById,reason:row.approvalReason}}},lines},actor);journal=await postJournalInTransaction(tx,draft,actor);}
    row=await tx.taxCurrencyWorkflow.update({where:{id},data:{...editor,status:"posted",journalEntryId:journal?.id},include:workflowInclude});
   }else if(action==="void"){
    if(!["draft","approved"].includes(row.status))throw fail("Posted tax/FX history requires reversal",409);row=await tx.taxCurrencyWorkflow.update({where:{id},data:{...editor,status:"voided",voidReason:text(input.reason,"Void reason")},include:workflowInclude});
   }else if(action==="reverse"){
    if(row.status!=="posted"||row.reversalDate)throw fail("Only unreversed posted tax/FX actions reverse",409);const postingDate=dateOnly(input.postingDate),reason=text(input.reason,"Reversal reason");const reversal=row.journalEntryId?await reverseJournalInTransaction(tx,row.journalEntry,actor,postingDate,reason):null;row=await tx.taxCurrencyWorkflow.update({where:{id},data:{...editor,reversalDate:dbDate(postingDate),reversalJournalId:reversal?.id,reversalReason:reason,reversedById:actor.id,reversedByName:actor.name},include:workflowInclude});
   }else throw fail("Unsupported tax/currency operation",405);body={workflow:present(row)};
  }
  const result={statusCode,body:canonical(body)};if(reservation)await completeIdempotencyKey(tx,reservation.id,result.statusCode,result.body);return result;
 },{isolationLevel:"Serializable",timeout:30000});}catch(error){if(error.statusCode)throw error;if(["P2002","P2003","P2004","P2010","P2025","P2034"].includes(error.code)||/23514|constraint/i.test(error.message))throw fail("Tax/currency write conflicts with frozen rates, source, carrying balance, period, approval or immutable history. Reload and retry safely.",409);throw error;}
}
module.exports={writeTaxCurrencies,prepare,plan,workflowInclude,present,canonical};
