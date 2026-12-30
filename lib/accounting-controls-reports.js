"use strict";
const {registry}=require("./accounting-control-permissions"),{controlError}=require("./accounting-controls"),{Prisma}=require("@prisma/client");
const fail=message=>Object.assign(new Error(message),{statusCode:400});
async function readAccountingControls(prisma,identity,query={}){
 if(Object.keys(query).some(k=>!["kind","cursor","entityType","entityId","module","limit"].includes(k)))throw fail("Unsupported accounting audit filter");
 const kind=query.kind??"status",limit=Number(query.limit??100);if(!Number.isInteger(limit)||limit<1||limit>200)throw fail("limit must be 1–200");if(query.cursor!==undefined&&(!/^\d{1,19}$/.test(query.cursor)||BigInt(query.cursor)>9223372036854775807n))throw fail("Invalid audit sequence cursor");
 try { return await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT ac_require(${identity.id},'controls.read')::text`;
  if(kind==="status")return{registry,activePolicy:await tx.accountingControlPolicy.findFirst({where:{status:"active"},orderBy:{sequence:"desc"}}),policies:await tx.accountingControlPolicy.findMany({take:100,orderBy:{createdAt:"desc"}}),coverage:{newChanges:"Database captured since AC15 migration; no historical backfill",legacyEvents:"Existing domain event APIs preserve earlier evidence; absent before-images are not reconstructed",databaseTrustBoundary:"Application database owner and schema administrators are trusted"}};
  if(kind==="audit"){
   const clauses=[Prisma.sql`TRUE`];if(query.cursor)clauses.push(Prisma.sql`sequence>${BigInt(query.cursor)}`);for(const key of ["entityType","entityId","module"]){if(query[key]!==undefined){if(typeof query[key]!=="string"||query[key].length>160)throw fail("Invalid audit filter");clauses.push(Prisma.sql`${Prisma.raw('"'+key+'"')}=${query[key]}`);}}
   const rows=await tx.$queryRaw(Prisma.sql`
     SELECT id,sequence::text,at,"transactionId",module,permission,"entityType","entityId",action,
       CASE WHEN "entityType" = 'AccountingPeriod' AND action = 'update' AND "actorVerified" THEN
         CASE
           WHEN permission = 'settings.lock'
             AND "beforeData"->>'status' = 'open' AND "afterData"->>'status' = 'locked'
             THEN 'lock'
           WHEN permission = 'controls.reopen' AND "references"->>'operationId' IS NOT NULL
             AND "beforeData"->>'status' = 'locked' AND "afterData"->>'status' = 'open'
             THEN 'reopen'
         END
       END AS "businessAction",
       "actorId","actorName","actorVerified",reason,"sourceType","sourceId","references",
       "beforeData"::text AS "beforeJson","afterData"::text AS "afterJson",
       "beforeHash","afterHash","requestMethod","requestPath","requestHash","keyHash","approvalId"
     FROM "AccountingAuditEvent" WHERE ${Prisma.join(clauses," AND ")} ORDER BY sequence LIMIT ${limit+1}`);
   return{events:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].sequence:null};
  }
  const models={approvals:tx.accountingJournalApproval,reversals:tx.accountingReversalRequest,reopenings:tx.accountingPeriodReopen};if(!Object.hasOwn(models,kind))throw fail("Unsupported accounting control report");const model=models[kind];if(!model)throw fail("Unsupported accounting control report");return{records:await model.findMany({take:limit,orderBy:{createdAt:"desc"},omit:{snapshot:true}})};
 },{isolationLevel:"RepeatableRead",timeout:30000}); } catch(error) { throw controlError(error); }
}
module.exports={readAccountingControls};
