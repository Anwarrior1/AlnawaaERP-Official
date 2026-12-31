'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{performance}=require('node:perf_hooks');
const q=createRequire(process.cwd()+'/server.js'),{PrismaClient,Prisma}=q('@prisma/client');
const {readSalesAnalytics}=q('./lib/sales-analytics-report'),{authorizeSalesAnalytics}=q('./lib/sales-analytics-access');
const {createPostgresStore}=q('./lib/postgres-store');
const out=path.resolve(process.env.PERF_TIER_OUT),tier=process.argv[2];assert.ok(['A','B'].includes(tier)&&out.includes('/docs/performance/runs/'));
const prisma=new PrismaClient({log:[{emit:'event',level:'query'}]});let capture=false,queries=[];
prisma.$on('query',e=>{if(capture){queries.push({query:e.query,params:JSON.parse(e.params),durationMs:e.duration});if(/^WITH events AS MATERIALIZED/i.test(e.query.trim()))fs.writeFileSync(path.join(out,'tier-'+tier+'-critical-query.json'),JSON.stringify(queries.at(-1),null,2)+'\n');}});
const begun=performance.now();
async function verifyIntegrity(seed){return prisma.$transaction(async tx=>{await tx.$executeRaw`SET TRANSACTION READ ONLY`;
 const [postLoadIntegrity]=await tx.$queryRaw`SELECT (SELECT count(*)::int FROM "Sale" WHERE id LIKE 'tier-sale-%') sales,(SELECT coalesce(sum(stock),0)::int FROM "Medicine" WHERE id LIKE 'tier-batch-%') stock,(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted') difference,(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "InventoryAccountingSettings" s ON l."accountId"=s."inventoryAccountId" WHERE j.status='posted') AS "inventoryValue",(SELECT coalesce(sum(value),0)::text FROM "InventoryMovement") AS "movementValue",(SELECT count(*)::int FROM "JournalSourceClaim" WHERE "sourceType"='sale') AS "saleClaims",(SELECT count(*)-count(DISTINCT ("sourceType","sourceId")) FROM "JournalSourceClaim")::int AS "duplicateClaims" `;
 assert.equal(postLoadIntegrity.sales,seed.plan.sales);assert.equal(postLoadIntegrity.stock,seed.plan.remainingUnits);assert.equal(postLoadIntegrity.saleClaims,seed.plan.sales+2);assert.equal(postLoadIntegrity.duplicateClaims,0);
 assert.equal(new Prisma.Decimal(postLoadIntegrity.difference).toFixed(3),'0.000');for(const key of ['inventoryValue','movementValue'])assert.equal(new Prisma.Decimal(postLoadIntegrity[key]).toFixed(3),seed.plan.remainingUnits.toFixed(3));
 const schemas=await tx.$queryRaw`SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname!='information_schema' ORDER BY nspname`;assert.deepEqual(schemas.map(r=>r.nspname).sort(),['public',process.env.PREVIEW_SCHEMA].sort());
 return {postLoadIntegrity,schemas};
},{isolationLevel:'RepeatableRead',timeout:5000});}
async function main(){
 const [identity]=await prisma.$queryRaw`SELECT current_database() db,current_user role,current_schema() schema,current_setting('cluster_name') cluster`;
 assert.deepEqual(identity,{db:process.env.PREVIEW_DB,role:process.env.PREVIEW_OWNER,schema:process.env.PREVIEW_SCHEMA,cluster:process.env.PREVIEW_SCHEMA});
 const seed=JSON.parse(fs.readFileSync(path.join(out,'tier-'+tier+'-seed.json')));assert.equal(seed.pass,true);
 if(process.argv.includes('--integrity-only')){const facts=await verifyIntegrity(seed);fs.writeFileSync(path.join(out,'tier-'+tier+'-postload-integrity.json'),JSON.stringify({pass:true,phase:'after-load',...facts},null,2)+'\n');return;}
 const session=await prisma.session.findFirst({where:{userId:'sample-admin',revokedAt:null,expiresAt:{gt:new Date()}},orderBy:{createdAt:'desc'}});assert.ok(session,'Real HTTP login session required');
 const filters={from:seed.plan.postingDay,to:seed.plan.postingDay,clientId:'tier-client-0'};
 const context={userId:'sample-admin',tokenHash:session.tokenHash,exporting:false};
 const authorize=(tx,filters)=>authorizeSalesAnalytics(tx,context,filters);
 const measurements=[];let representativeQueries=[];
 for(const view of ['client','product'])for(let n=0;n<20;n++){
  queries=[];capture=true;const start=performance.now();const report=await readSalesAnalytics(prisma,{...filters,view},authorize);capture=false;
  assert.equal(report.net,null);assert.equal(report.rows.reduce((n,row)=>n+BigInt(row.gross.replace('.','')),0n),BigInt(seed.plan.clientGross.replace('.','')));assert.ok(report.rows.length>0&&report.rows.length<=200);
  measurements.push({view,ms:performance.now()-start,queryCount:queries.length,rows:report.rows.length});if(view==='client'&&n===0)representativeQueries=queries;
 }
 const plans=[];
 async function explain(sql,phase,index){
  const result=await prisma.$transaction(async tx=>{await tx.$executeRaw`SET TRANSACTION READ ONLY`;return tx.$queryRawUnsafe('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql.query,...sql.params.map(v=>Number.isSafeInteger(v)?BigInt(v):v));},{timeout:5000});
  const plan=result[0]['QUERY PLAN'];fs.writeFileSync(path.join(out,'tier-'+tier+'-plan-'+phase+'-'+index+'.json'),JSON.stringify({query:sql.query,parameters:sql.params,plan},null,2)+'\n');
  const nodes=[];function visit(node){nodes.push({type:node['Node Type'],relation:node['Relation Name'],index:node['Index Name'],actualRows:node['Actual Rows'],loops:node['Actual Loops'],estimatedRows:node['Plan Rows'],sharedHitBlocks:node['Shared Hit Blocks'],sharedReadBlocks:node['Shared Read Blocks'],tempReadBlocks:node['Temp Read Blocks'],tempWrittenBlocks:node['Temp Written Blocks'],sortSpaceType:node['Sort Space Type'],sortSpaceUsed:node['Sort Space Used']});for(const child of node.Plans??[])visit(child);}visit(plan[0].Plan);
  plans.push({phase,queryHash:crypto.createHash('sha256').update(sql.query).digest('hex'),queryIndex:index,executionMs:plan[0]['Execution Time'],planningMs:plan[0]['Planning Time'],nodes});
 }
 for(const [i,sql]of representativeQueries.entries())if(/^WITH events AS MATERIALIZED/i.test(sql.query.trim())||sql.query.includes('ac_access('))await explain(sql,'report',i);
 const overLimit=await readSalesAnalytics(prisma,{view:'client',from:filters.from,to:filters.to},authorize);assert.equal(overLimit.coverage,'event-limit-exceeded');assert.equal(overLimit.rows,null);assert.equal(overLimit.net,null);
 queries=[];capture=true;const loadStart=performance.now(),memoryBefore=process.memoryUsage().rss;
 const snapshot=await createPostgresStore(prisma).loadDatabase();capture=false;
 const reload={ms:performance.now()-loadStart,queryCount:queries.length,sales:snapshot.sales.length,saleLines:snapshot.sales.reduce((n,s)=>n+s.items.length,0),bytes:Buffer.byteLength(JSON.stringify(snapshot)),rssBeforeMiB:memoryBefore/1024**2,rssAfterMiB:process.memoryUsage().rss/1024**2};
 assert.equal(snapshot.sales.filter(s=>s.id.startsWith('tier-sale-')).length,seed.plan.sales);assert.ok(reload.saleLines>=seed.plan.lines);
 for(const [i,sql]of queries.entries())if(/FROM\s+[^\n]+\."(?:Sale|SaleItem|Purchase|Medicine)"\s/i.test(sql.query))await explain(sql,'reload',i);

 const {postLoadIntegrity,schemas}=await verifyIntegrity(seed);
 const settings=await prisma.$queryRaw`SELECT current_setting('max_connections') max_connections,current_setting('shared_buffers') shared_buffers,current_setting('work_mem') work_mem,(SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database()) connections`;
 const result={tier,phase:'before-load',measurements,plans,reload,integrityAtAnalysis:postLoadIntegrity,schemas:schemas.map(r=>r.nspname),settings,seconds:(performance.now()-begun)/1000,fullRangeGuardPreserved:true,authenticatedScope:true};
 fs.writeFileSync(path.join(out,'tier-'+tier+'-analysis.json'),JSON.stringify(result,null,2)+'\n');console.log('TIER_ANALYSIS',tier,'PASS');
}
main().catch(e=>{fs.writeFileSync(path.join(out,'tier-'+tier+'-analysis-error.json'),JSON.stringify({error:e.message,seconds:(performance.now()-begun)/1000})+'\n');process.exitCode=1;}).finally(()=>prisma.$disconnect());
