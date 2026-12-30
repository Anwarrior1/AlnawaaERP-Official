"use strict";
const crypto=require("node:crypto"),{permissionFor,httpPermission}=require("./accounting-control-permissions");
/** @typedef {import("@prisma/client").Prisma.TransactionClient} TransactionClient */
/** @typedef {import("./backend-contracts").AccountingActor} AccountingActor */
/** @typedef {import("./backend-contracts").IdempotentRequest} IdempotentRequest */
/** @param {string} message */
const fail=(message,statusCode=403)=>Object.assign(new Error(message),{statusCode});
/** @param {Pick<TransactionClient, "$queryRaw">} tx */
async function installed(tx) {
 if (typeof tx?.$queryRaw !== "function") return false;
 /** @type {{installed: boolean}[]} */
 const [row] = await tx.$queryRaw`SELECT to_regprocedure('ac_context(text,text,text,text,jsonb,text)') IS NOT NULL AS installed`;
 return row.installed;
}
/** @param {AccountingActor} actor @param {IdempotentRequest | undefined} [idempotency] */
function metadata(actor,idempotency){return{actorName:actor.name,...(idempotency?{method:idempotency.method,path:idempotency.path,requestHash:idempotency.requestHash,keyHash:crypto.createHash("sha256").update(idempotency.key).digest("hex"),rootPermission:httpPermission(idempotency.method,idempotency.path)}:{})};}
/** @param {unknown} cause @returns {Error & {code?: string, statusCode?: number}} */
function controlError(cause) {
 const error = cause instanceof Error ? cause : new Error("Accounting operation failed", { cause });
 if (/Accounting control permission denied|42501/.test(error.message)) return fail("Accounting permission denied by the current role or control policy");
 return error;
}
/**
 * @param {TransactionClient} tx
 * @param {AccountingActor} actor
 * @param {string} module
 * @param {string} action
 * @param {Record<string, unknown>} [input]
 * @param {IdempotentRequest | undefined} [idempotency]
 * @param {string} [id]
 */
async function enforceAccountingPermission(tx,actor,module,action,input={},idempotency,id){
 if(!await installed(tx))return;const permission=permissionFor(module,action),reason=typeof input?.reason==="string"?input.reason:typeof input?.description==="string"?input.description:`Accounting operation: ${permission}`;
 try{await tx.$queryRaw`SELECT ac_context(${actor.id},${module},${permission.split(".")[1]},${reason},${JSON.stringify(metadata(actor,idempotency))}::jsonb,${id??null}::text)`;
 const source = input?.source;
 const sourceType = source && typeof source === "object" && "type" in source ? source.type : undefined;
 if ((module === "inventory" && input?.kind === "opening")
   || (module === "journals" && (sourceType === "opening-balance" || sourceType === "accounting-opening"))) {
   /** @type {{active: boolean}[]} */
   const [row] = await tx.$queryRaw`SELECT ac_active() AS active`;
   if (row.active) await tx.$queryRaw`SELECT ac_require(${actor.id},${module + ".opening"})::text`;
 }
 }catch(e){throw controlError(e);}
}
/** @param {TransactionClient} tx @param {IdempotentRequest} input */
async function accountingRequestContext(tx,input){if(!await installed(tx))return;try{await tx.$queryRaw`SELECT ac_request(${input.userId},${JSON.stringify(metadata({id:input.userId},input))}::jsonb)`;}catch(e){throw controlError(e);}}
/** @param {TransactionClient} prisma @param {AccountingActor} actor @param {string | undefined} method @param {string} path */
async function assertAccountingRequest(prisma, actor, method, path) {
 const permission = httpPermission(method, path);
 if (!permission || !actor?.id || !await installed(prisma)) return;
 const ledgerAlias = method === "GET" && path === "/api/financial-statements/general-ledger";
 /** @type {{allowed: boolean}[]} */
 const [result] = ledgerAlias
   ? await prisma.$queryRaw`SELECT ac_access(${actor.id},${permission}) AND ac_access(${actor.id},${"reports.read"}) AS allowed`
   : await prisma.$queryRaw`SELECT ac_access(${actor.id},${permission}) AS allowed`;
 if (!result.allowed) throw fail("Accounting permission denied by the current role or control policy");
}
/** @param {TransactionClient} tx @param {AccountingActor} actor @param {readonly string[]} [permissions] */
async function requireAccountingPermissions(tx, actor, permissions = []) {
 if (!permissions.length || !await installed(tx)) return;
 try {
   /** @type {{active: boolean}[]} */
   const [row] = await tx.$queryRaw`SELECT ac_active() AS active`;
   if (row.active) for (const permission of permissions) {
     await tx.$queryRaw`SELECT ac_require(${actor.id},${permission})::text`;
   }
 } catch (error) { throw controlError(error); }
}
/** @param {TransactionClient} tx @param {AccountingActor} actor */
async function scopedAutomaticReversal(tx, actor) {
 if (!await installed(tx)) return false;
 /** @type {{installed: boolean}[]} */
 const [r] = await tx.$queryRaw`SELECT to_regprocedure('auto_service_reverse_authorized(text,text)') IS NOT NULL AS installed`;
 if (!r.installed) return false;
 /** @type {{allowed: boolean}[]} */
 const [scope] = await tx.$queryRaw`SELECT auto_service_reverse_authorized(${actor.id}) AS allowed`;
 return scope.allowed;
}
module.exports={scopedAutomaticReversal,requireAccountingPermissions,installed,metadata,controlError,enforceAccountingPermission,accountingRequestContext,assertAccountingRequest};
