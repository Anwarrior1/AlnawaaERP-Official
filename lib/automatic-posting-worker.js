"use strict";
const { enforceAccountingPermission, controlError } = require("./accounting-controls"), { executeAutomaticPlan } = require("./automatic-posting-adapters"), { fail } = require("./automatic-posting");
async function runAutomaticPosting(prisma, options = {}) {
 const policy = await prisma.automaticPostingPolicy.findFirst({ where: { status: "active" }, orderBy: { sequence: "desc" } });
 if (!policy) return { posted: false, state: "disabled" };
 const actor = await prisma.user.findUnique({ where: { id: policy.serviceActorId }, select: { id: true, name: true, role: true, status: true } });
 if (!actor || actor.role !== "Accountant" || actor.status !== "Active") throw fail("Configured accounting service is not active", 403);
 try { return await prisma.$transaction(async tx => {
  await enforceAccountingPermission(tx, actor, "automatic-posting", "post", { reason: "Execute independently approved source operation" });
  const plan = options.planId ? await tx.automaticPostingPlan.findUnique({ where: { id: options.planId } }) : await tx.automaticPostingPlan.findFirst({ where: { status: "approved", policyId: policy.id }, orderBy: [{ postingDate: "asc" }, { createdAt: "asc" }] });
  if (!plan) return { posted: false, state: "idle" };
  const locked = await tx.$queryRaw`SELECT id FROM "AutomaticPostingPlan" WHERE id=${plan.id} FOR UPDATE SKIP LOCKED`; if (!locked.length) return { posted: false, state: "busy" };
  const current = await tx.automaticPostingPlan.findUnique({ where: { id: plan.id } });
  if (current.status === "posted") return { posted: true, replay: true, planId: plan.id };
  if (current.status !== "approved") return { posted: false, state: current.status, planId: plan.id };
  await tx.$queryRaw`SELECT auto_begin(${plan.id})`;
  const [intent] = !current.originalPlanId && current.semantics.steps.some(step => step.key === "stock-return" && step.input.kind === "sales-return" && step.input.disposition === "restock")
   ? await tx.$queryRaw`SELECT * FROM "SalesAnalyticsReturnIntent" WHERE "planId" = ${current.id}` : [];
  if (intent && (process.env.ALNAWAA_ENABLE_SALES_ANALYTICS !== "true" || intent.fingerprint !== current.fingerprint)) {
   throw fail("Sales attribution source changed; reload", 409);
  }
  const roles = await executeAutomaticPlan(tx, current, actor, intent);
  await enforceAccountingPermission(tx, actor, "automatic-posting", "post", { reason: "Commit complete canonical source operation" });
  await tx.automaticPostingPlan.update({ where: { id: plan.id }, data: { status: "posted", updatedById: actor.id, updatedByName: actor.name } });
  return { posted: true, replay: false, planId: plan.id, roles };
 }, { isolationLevel: "Serializable", timeout: 30000 }); } catch (cause) { const error = controlError(cause); if (error.statusCode) throw error; if (["P2002", "P2003", "P2004", "P2010", "P2034"].includes(error.code) || /23514|Automatic posting|constraint/.test(error.message)) throw fail("Canonical posting rolled back because current source, role approval, balance or period checks failed. Review and retry safely.", 409); throw error; }
}
module.exports = { runAutomaticPosting };

// A failed snapshot is held for human review instead of a hot retry loop. A new
// source fact/policy or an explicit prepare/execute request can be reviewed again.
async function recordAttempt(prisma, actor, operationId, plan, factId, policyId, stage) {
 return prisma.$transaction(async tx => {
  await enforceAccountingPermission(tx, actor, "automatic-posting", stage === "prepare" ? "create" : "post", { reason: "Automatic accounting work requires review" });
  if (plan) { const current = await tx.automaticPostingPlan.findUnique({ where: { id: plan.id } }); if (current?.status !== "approved") return; }
  else if (await tx.automaticPostingPlan.count({ where: { operationId, originalPlanId: null, status: { in: ["draft", "approved", "posted"] } } })) return;
  const request = plan ? await tx.automaticPostingEvent.findFirst({ where: { planId: plan.id, action: "execution-requested" }, orderBy: { sequence: "desc" } }) : null;
  const snapshot = { stage, factId, policyId, requestId: request?.id ?? "automatic", category: "source-policy-period-or-balance-conflict", retry: "Review evidence, then explicitly prepare or execute; changed snapshots are eligible for a new review" };
  await tx.$executeRaw`INSERT INTO "AutomaticPostingEvent"(id,"operationId","planId",action,"actorId","actorName",reason,snapshot) VALUES(${"attempt-"+require("node:crypto").randomUUID()},${operationId},${plan?.id??null},'attempt-failed',${actor.id},${actor.name},'Automatic accounting work held for review; no partial financial posting committed',${JSON.stringify(snapshot)}::jsonb) ON CONFLICT DO NOTHING`;
 },{isolationLevel:"Serializable",timeout:10000});
}
async function runAutomaticPostingCycle(prisma) {
 const [installed] = await prisma.$queryRaw`SELECT to_regclass('"AutomaticPostingPolicy"') IS NOT NULL AS installed`;
 if (!installed.installed) return { state:"uninstalled",posted:0,prepared:0 };
 const policy=await prisma.automaticPostingPolicy.findFirst({where:{status:"active"},orderBy:{sequence:"desc"}});
 if (!policy) return {state:"disabled",posted:0,prepared:0};
 const actor=await prisma.user.findUnique({where:{id:policy.serviceActorId},select:{id:true,name:true,role:true,status:true}});
 if (!actor || actor.role!=="Accountant" || actor.status!=="Active") return {state:"service-unavailable",posted:0,prepared:0};
 const [candidate]=await prisma.$queryRaw`SELECT o.id,f.id AS "factId",f.snapshot FROM "AutomaticOperation" o CROSS JOIN LATERAL (SELECT id,snapshot FROM "AutomaticSourceFact" WHERE "operationId"=o.id ORDER BY version DESC LIMIT 1) f WHERE o.eligible AND ${JSON.stringify(policy.configuration.scopes)}::jsonb ? o."sourceType" AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "operationId"=o.id AND "originalPlanId" IS NULL AND status IN('draft','approved','posted')) AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingEvent" e WHERE e."operationId"=o.id AND e.action='attempt-failed' AND e."planId" IS NULL AND e.snapshot->>'factId'=f.id AND e.snapshot->>'policyId'=${policy.id}) ORDER BY o."createdAt",o.id LIMIT 1`;
 let prepared=0,reviewRequired=0;
 const [rights]=await prisma.$queryRaw`SELECT ac_permitted(${actor.id},'automatic-posting.draft') AS draft,ac_permitted(${actor.id},'automatic-posting.post') AS post`;
 if (candidate && rights.draft) {
  try { await require("./automatic-posting-write").writeAutomaticPosting(prisma,"prepare",{postingDate:candidate.snapshot.date,parameters:{},reason:"Service prepared current captured source for independent accounting review"},actor,undefined,candidate.id);prepared=1; }
  catch(error) { if (error.statusCode!==409 && error.statusCode!==403) throw error; await recordAttempt(prisma,actor,candidate.id,null,candidate.factId,policy.id,"prepare");reviewRequired++; }
 }
 const [queued]=await prisma.$queryRaw`SELECT p.id FROM "AutomaticPostingPlan" p WHERE p."policyId"=${policy.id} AND p.status='approved' AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingEvent" e WHERE e."planId"=p.id AND e.action='attempt-failed' AND e.sequence>coalesce((SELECT max(sequence) FROM "AutomaticPostingEvent" WHERE "planId"=p.id AND action='execution-requested'),0)) ORDER BY p."postingDate",p."createdAt" LIMIT 1`;
 const plan=queued?await prisma.automaticPostingPlan.findUnique({where:{id:queued.id}}):null;
 let posted=0;
 if (plan && rights.post) { try { const result=await runAutomaticPosting(prisma,{planId:plan.id});posted=result.posted&&!result.replay?1:0; } catch(error) { if(error.statusCode!==409 && error.statusCode!==403)throw error;await recordAttempt(prisma,actor,plan.operationId,plan,plan.factId,policy.id,"execute");reviewRequired++; } }
 return {state:"enabled",posted,prepared,reviewRequired};
}
module.exports.runAutomaticPostingCycle=runAutomaticPostingCycle;
