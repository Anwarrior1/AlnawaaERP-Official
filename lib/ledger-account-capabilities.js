'use strict';
const {Prisma}=require('@prisma/client');
const fail=(message,statusCode)=>Object.assign(new Error(message),{statusCode});
/**
 * @typedef {'code'|'name'|'type'|'parentId'|'active'|'isPosting'} AccountCapabilityField
 *
 * Only the metadata consumed by the pure projection. Database reads supply Date
 * values for usedAt; serialized metadata may supply the same marker as a string.
 * @typedef {object} CapabilityAccountMetadata
 * @property {boolean} active
 * @property {boolean} isPosting
 * @property {Date|string|null} [usedAt]
 *
 * @typedef {object} AccountCapabilityInput
 * @property {CapabilityAccountMetadata|null} [account]
 * @property {boolean} configured
 * @property {string[]} [authorizationCodes]
 * @property {boolean} [hasChildren]
 * @property {boolean} [hasInactiveAncestor]
 * @property {boolean} [referenced]
 *
 * @typedef {object} AccountCapabilityDecision
 * @property {boolean} authorized
 * @property {boolean} eligible
 * @property {boolean} available
 * @property {string[]} authorizationCodes
 * @property {string[]} restrictionCodes
 * @property {string[]} conditions
 */
/** @type {readonly AccountCapabilityField[]} */
const FIELDS=['code','name','type','parentId','active','isPosting'];
/**
 * Codes are opaque strings here: the caller supplies authorization denials,
 * while the projection supplies record restrictions and write conditions.
 * @param {string[]} authorizationCodes
 * @param {string[]} [restrictionCodes]
 * @param {string[]} [conditions]
 * @returns {AccountCapabilityDecision}
 */
function capability(authorizationCodes,restrictionCodes=[],conditions=[]){
 return {authorized:authorizationCodes.length===0,eligible:restrictionCodes.length===0,
  available:authorizationCodes.length===0&&restrictionCodes.length===0,authorizationCodes:[...authorizationCodes],restrictionCodes,conditions};
}
// This is metadata-change eligibility, not validation of an unspecified future payload.
/** @param {AccountCapabilityInput} input */
function projectCapabilities({account=null,configured,authorizationCodes=[],hasChildren=false,hasInactiveAncestor=false,referenced=false}){
 const used=Boolean(account?.usedAt),missing=account?[]:['account_not_selected'];
 const structural=used?['account_used']:[];
 const common=['reason_required','payload_validation_required','csrf_required','idempotency_key_required','server_revalidation_required'];
 const actions={
  create:capability(authorizationCodes,configured?[]:['accounting_unconfigured'],common),
  edit:capability(authorizationCodes,missing,[...common,'current_revision_required','may_invalidate_draft_approvals']),
  activate:capability(authorizationCodes,[...missing,...(account?.active?['account_already_active']:[])],[...common,'current_revision_required']),
  deactivate:capability(authorizationCodes,[...missing,...(account&&!account.active?['account_already_inactive']:[])],[...common,'current_revision_required',...(hasChildren?['may_block_descendant_posting']:[])]),
  delete:capability(authorizationCodes,[...missing,...structural,...(hasChildren?['account_has_children']:[]),...(referenced?['account_referenced']:[])],[...common,'current_revision_required','dependencies_rechecked_on_write'])
 };
 const fieldRestrictions={code:structural,name:[],type:[...structural,...(hasChildren?['account_has_children']:[])],
  parentId:structural,active:[],isPosting:[...structural,...(hasChildren?['account_has_children']:[])]};
 const conditions={code:['valid_code','unique_code'],name:['valid_name'],type:['valid_account_type','same_type_as_parent'],
  parentId:['existing_group_parent_or_root','same_type_parent','same_company_parent','no_hierarchy_cycle'],active:[],isPosting:['posting_requires_no_children']};
 const fields=Object.fromEntries(FIELDS.map(key=>[key,capability(authorizationCodes,account?fieldRestrictions[key]:(configured?[]:['accounting_unconfigured']),conditions[key])]));
 const postingCodes=[...missing,...(account&&!account.active?['account_inactive']:[]),...(account&&!account.isPosting?['group_account']:[]),...(hasChildren?['account_has_children']:[]),...(hasInactiveAncestor?['inactive_ancestor']:[])];
 return {actions,fields,postingEligibility:{eligible:postingCodes.length===0,restrictionCodes:postingCodes},
  warnings:[...(hasInactiveAncestor?['inactive_ancestor']:[]),...(account&&!account.active?['account_inactive']:[])]};
}
const quoteIdentifier=value=>'"'+value.replaceAll('"','""')+'"';
async function hasDeletionReferences(tx,accountId){
 // Discover ALL inbound FK relations, not just reference reservations or journal states.
 // Identifiers come from PostgreSQL's catalog and are quoted; account IDs remain bound parameters.
 const keys=await tx.$queryRaw`
  SELECT ns.nspname AS schema,rel.relname AS table_name,src.attname AS column_name,
   cardinality(c.conkey) AS source_columns,cardinality(c.confkey) AS target_columns,dst.attname AS target_column
  FROM pg_constraint c JOIN pg_class rel ON rel.oid=c.conrelid JOIN pg_namespace ns ON ns.oid=rel.relnamespace
  JOIN pg_attribute src ON src.attrelid=c.conrelid AND src.attnum=c.conkey[1]
  JOIN pg_attribute dst ON dst.attrelid=c.confrelid AND dst.attnum=c.confkey[1]
  WHERE c.contype='f' AND c.confrelid=to_regclass(format('%I.%I',current_schema(),'LedgerAccount'))
  ORDER BY ns.nspname,rel.relname,c.conname`;
 if(!keys.length||keys.some(k=>k.source_columns!==1||k.target_columns!==1||k.target_column!=='id')){
  throw fail('Account capability dependency coverage is unavailable',503);
 }
 const checks=keys.map(k=>Prisma.sql`EXISTS(SELECT 1 FROM ${Prisma.raw(quoteIdentifier(k.schema)+'.'+quoteIdentifier(k.table_name))} WHERE ${Prisma.raw(quoteIdentifier(k.column_name))}=${accountId})`);
 const [row]=await tx.$queryRaw(Prisma.sql`SELECT ${Prisma.join(checks,' OR ')} AS referenced`);
 return row.referenced;
}
async function readLedgerAccountCapabilities(prisma,actor,id,{hasPermission}){
 if(!actor?.id)throw fail('Authentication required',401);
 return prisma.$transaction(async tx=>{
  // Transaction-control only; every subsequent application/catalog statement is SELECT.
  // PostgreSQL will reject any accidental write or write-locking helper added to this path.
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;
  const user=await tx.user.findUnique({where:{id:actor.id},select:{id:true,role:true,status:true}});
  if(!user||user.status!=='Active')throw fail('Authentication required',401);
  if(!hasPermission(user,'viewAccounting'))throw fail('You do not have permission for this action',403);
  const hidden=await tx.hiddenFeature.findUnique({where:{role_featureKey:{role:user.role,featureKey:'accounting'}}});
  if(user.role!=='Admin'&&hidden)throw fail('This feature is hidden for your role',403);
  const [policyAccess]=await tx.$queryRaw`SELECT ac_active() AS active,
   ac_access(${user.id},'accounts.read') AS can_read,ac_access(${user.id},'accounts.configure') AS can_configure`;
  if(!policyAccess.can_read)throw fail('Accounting permission denied by the current role or control policy',403);
  const authorizationCodes=[];
  // Use the server's EXISTING legacy permission evaluator against the fresh database user.
  if(!hasPermission(user,'manageAccounting'))authorizationCodes.push('legacy_permission_denied');
  if(policyAccess.active&&!policyAccess.can_configure)authorizationCodes.push('account_control_policy_denied');
  const settings=await tx.accountingSettings.findUnique({where:{companyId:'default'},select:{companyId:true}});
  const chart=await tx.ledgerChartState.findUnique({where:{companyId:'default'}});
  const control=await tx.accountingControlState.findUnique({where:{companyId:'default'}});
  const policy=await tx.accountingControlPolicy.findFirst({where:{status:'active'},orderBy:{sequence:'desc'},select:{sequence:true}});
  const configuration=await tx.companySettings.findUnique({where:{id:'default'},select:{storageRevision:true}});
  const account=id?await tx.ledgerAccount.findUnique({where:{id},select:{id:true,companyId:true,revision:true,active:true,isPosting:true,usedAt:true}}):null;
  if(id&&!account)throw fail('Ledger account not found',404);
  let hasChildren=false,hasInactiveAncestor=false,referenced=false;
  if(account){
   hasChildren=Boolean(await tx.ledgerAccount.findFirst({where:{parentId:id},select:{id:true}}));
   const [ancestry]=await tx.$queryRaw`WITH RECURSIVE ancestors AS (
    SELECT id,"parentId",active FROM "LedgerAccount" WHERE id=(SELECT "parentId" FROM "LedgerAccount" WHERE id=${id})
    UNION SELECT a.id,a."parentId",a.active FROM "LedgerAccount" a JOIN ancestors p ON a.id=p."parentId"
   ) SELECT EXISTS(SELECT 1 FROM ancestors WHERE NOT active) AS inactive`;
   hasInactiveAncestor=ancestry.inactive;
   referenced=await hasDeletionReferences(tx,id);
  }
  return {advisory:true,generatedAt:new Date().toISOString(),
   scope:{mode:account?'edit':'create',companyId:account?.companyId??'default',userId:user.id,role:user.role,accountId:account?.id??null,accountRevision:account?.revision??null,
    chartRevision:chart?.revision??null,controlRevision:control?String(control.revision):null,policyActive:policyAccess.active,
    policySequence:policy?.sequence??null,configurationRevision:configuration?.storageRevision??null},
   ...projectCapabilities({account,configured:Boolean(settings),authorizationCodes,hasChildren,hasInactiveAncestor,referenced})};
 },{isolationLevel:'RepeatableRead',timeout:15000});
}
module.exports={projectCapabilities,readLedgerAccountCapabilities};
