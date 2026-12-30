"use strict";
const { fields, text, fail, canonical } = { ...require("./cash-bank"), canonical: require("./cash-bank-write").canonical };
const { assertRecordId } = require("./security"), { dateOnly } = require("./accounting-settings");
const { enforceAccountingPermission, controlError, requireAccountingPermissions } = require("./accounting-controls");
const { prepareAutomaticReturnAttribution } = require("./sales-analytics-attribution");
const { reserveIdempotencyKey, completeIdempotencyKey } = require("./postgres-store");
function expectedRevision(value) { if (!Number.isInteger(value) || value < 1) throw fail("expectedRevision is required"); return value; }
async function writeAutomaticPosting(prisma, action, input, identity, idempotency, id) {
 try { return await prisma.$transaction(async tx => {
  const capability = action === "activate-policy" || action === "approve" ? "approve" : action === "prepare" ? "create" : action.startsWith("void") ? "void" : action === "reverse" ? "reverse" : action === "execute" ? "post" : "configure";
  await enforceAccountingPermission(tx, identity, "automatic-posting", capability, input, idempotency, id);
  const actor = await tx.user.findUnique({ where: { id: identity.id }, select: { id: true, name: true, role: true, status: true } });
  if (!actor || actor.status !== "Active" || !["Admin", "Accountant"].includes(actor.role)) throw fail("Active accounting actor required", 403);
  let reservation; if (idempotency) { reservation = await reserveIdempotencyKey(tx, idempotency); if (reservation.state === "completed") { await requireResultReads(tx, actor, reservation.responseBody); return { statusCode: reservation.responseCode, body: reservation.responseBody }; } }
  const author = { createdById: actor.id, createdByName: actor.name }, editor = { updatedById: actor.id, updatedByName: actor.name }; let body, statusCode = 200;
  if (action === "propose-policy") {
   fields(input, ["serviceActorId", "cutoverDate", "configuration", "reason"]);
   body = { policy: await tx.automaticPostingPolicy.create({ data: { serviceActorId: assertRecordId(input.serviceActorId), cutoverDate: new Date(`${dateOnly(input.cutoverDate)}T00:00:00Z`), configuration: input.configuration, reason: text(input.reason, "Integration policy reason"), ...author, ...editor } }) }; statusCode = 201;
  } else if (["activate-policy", "void-policy"].includes(action)) {
   fields(input, ["expectedRevision", "reason"]); assertRecordId(id); const row = await tx.automaticPostingPolicy.findUnique({ where: { id } }); if (!row) throw fail("Integration policy not found", 404); if (row.revision !== expectedRevision(input.expectedRevision)) throw fail("Policy changed; reload", 409);
   const reason = text(input.reason, "Policy transition reason"), data = action === "activate-policy" ? { status: "active", approvedById: actor.id, approvedByName: actor.name, approvalReason: reason } : { status: "voided", voidReason: reason };
   body = { policy: await tx.automaticPostingPolicy.update({ where: { id }, data: { ...data, ...editor } }) };
  } else if (action === "prepare") {
   fields(input, ["postingDate", "parameters", "reason", "returnAttribution"]); assertRecordId(id); const planId = "plan-" + require("node:crypto").randomUUID(), day = new Date(`${dateOnly(input.postingDate)}T00:00:00Z`), parameters = JSON.stringify(input.parameters ?? {}), why = text(input.reason, "Plan review evidence");
   await tx.$executeRaw`INSERT INTO "AutomaticPostingPlan"(id,"operationId","policyId","factId",version,"postingDate",parameters,semantics,fingerprint,reason,"createdById","createdByName","updatedById","updatedByName") SELECT ${planId},o.id,p.id,f.id,1,${day}::date,${parameters}::jsonb,s,auto_plan_fingerprint(f."sourceHash",p.id,${day}::date,${parameters}::jsonb,s),${why},${actor.id},${actor.name},${actor.id},${actor.name} FROM "AutomaticOperation" o CROSS JOIN LATERAL (SELECT * FROM "AutomaticSourceFact" WHERE "operationId"=o.id ORDER BY version DESC LIMIT 1) f CROSS JOIN LATERAL (SELECT (auto_policy()).*) p CROSS JOIN LATERAL (SELECT auto_prepare_semantics(o.id,${day}::date,${parameters}::jsonb,p.id) s) prepared WHERE o.id=${id}`;
   const plan = await tx.automaticPostingPlan.findUnique({ where: { id: planId } }); if (!plan) throw fail("Eligible source not found", 404);
   if (input.returnAttribution) {
    if (process.env.ALNAWAA_ENABLE_SALES_ANALYTICS !== "true") throw fail("Sales analytics unavailable", 404);
    await requireAccountingPermissions(tx, actor, ["sales.read", "inventory.read"]);
    await prepareAutomaticReturnAttribution(tx, plan, actor.id, input.returnAttribution);
   }
   body = { plan }; statusCode = 201;
  } else if (action === "execute") {
   fields(input, ["expectedRevision", "reason"]); assertRecordId(id); const row = await tx.automaticPostingPlan.findUnique({ where: { id } });
   if (!row || row.revision !== expectedRevision(input.expectedRevision) || !["approved", "posted"].includes(row.status)) throw fail("Approved current canonical plan required", 409);
   const reason = text(input.reason, "Execution request reason");
   if (row.status === "approved") await tx.automaticPostingEvent.create({ data: { id: "request-" + require("node:crypto").randomUUID(), operationId: row.operationId, planId: row.id, action: "execution-requested", actorId: actor.id, actorName: actor.name, reason, snapshot: { factId: row.factId, policyId: row.policyId } } });
   body = { queued: row.status === "approved", planId: row.id, executor: "configured-accounting-service", state: row.status }; statusCode = 202;
  } else if (action === "reverse") {
   fields(input, ["postingDate", "reason"]); assertRecordId(id);
   const original = await tx.automaticPostingPlan.findUnique({ where: { id } }); if (!original || original.status !== "posted" || original.originalPlanId) throw fail("Posted original canonical operation required", 409);
   const planId = "plan-" + require("node:crypto").randomUUID(), day = new Date(`${dateOnly(input.postingDate)}T00:00:00Z`), why = text(input.reason, "Canonical reversal reason");
   await tx.$executeRaw`INSERT INTO "AutomaticPostingPlan"(id,"operationId","policyId","factId",version,"postingDate",parameters,semantics,fingerprint,reason,"originalPlanId","createdById","createdByName","updatedById","updatedByName") SELECT ${planId},o."operationId",p.id,o."factId",1,${day}::date,'{}',s,auto_plan_fingerprint(f."sourceHash",p.id,${day}::date,'{}',s),${why},o.id,${actor.id},${actor.name},${actor.id},${actor.name} FROM "AutomaticPostingPlan" o JOIN "AutomaticSourceFact" f ON f.id=o."factId" CROSS JOIN LATERAL (SELECT (auto_policy()).*) p CROSS JOIN LATERAL (SELECT auto_reversal_semantics(o.id,${day}::date,'{}',p.id) s) prepared WHERE o.id=${id}`;
   body = { plan: await tx.automaticPostingPlan.findUnique({ where: { id: planId } }) }; statusCode = 201;
  } else if (action === "approve" || action === "void") {
   fields(input, ["expectedRevision", "reason"]); assertRecordId(id); const row = await tx.automaticPostingPlan.findUnique({ where: { id } }); if (!row) throw fail("Plan not found", 404); if (row.revision !== expectedRevision(input.expectedRevision)) throw fail("Plan changed; reload", 409);
   const reason = text(input.reason, "Plan transition reason"), data = action === "approve" ? { status: "approved", approvedById: actor.id, approvedByName: actor.name, approvalReason: reason } : { status: "voided", voidReason: reason }; body = { plan: await tx.automaticPostingPlan.update({ where: { id }, data: { ...data, ...editor } }) };
  } else throw fail("Unknown automatic posting operation", 405);
  await requireResultReads(tx, actor, body);
  const result = { statusCode, body: canonical(body) }; if (reservation) await completeIdempotencyKey(tx, reservation.id, statusCode, result.body); return result;
 }, { isolationLevel: "Serializable", timeout: 30000 }); } catch (cause) { const error = controlError(cause); if (error.statusCode) throw error; if (["P2002", "P2003", "P2004", "P2010", "P2025", "P2034"].includes(error.code) || /23514|Automatic posting|constraint/.test(error.message)) throw fail("Automatic posting conflicts with current approval, source ownership, eligibility or immutable evidence. Reload and retry safely.", 409); throw error; }
}
async function requireResultReads(tx, actor, body) {
 const scopes = new Set();
 if (body?.plan) {
  const operation = await tx.automaticOperation.findUnique({ where: { id: body.plan.operationId } });
  if (operation) scopes.add(operation.sourceType);
  for (const step of body.plan.semantics.steps) scopes.add(step.module);
 }
 if (body?.policy) {
  for (const scope of body.policy.configuration.scopes ?? []) scopes.add(scope);
  for (const [key, module] of Object.entries({ payroll: "payroll", expenses: "expenses-revenue", withdrawals: "cash-bank", bankMovements: "cash-bank", inventory: "inventory", assets: "fixed-assets", taxCurrencies: "tax-currencies" })) if (body.policy.configuration[key]) scopes.add(module);
 }
 for (const scope of scopes) await tx.$queryRaw`SELECT ac_require(${actor.id},auto_source_module(${scope})||'.read')::text`;
}
module.exports = { writeAutomaticPosting, expectedRevision };
