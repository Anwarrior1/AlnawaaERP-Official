'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {summarize}=require('./summarize.cjs');
const {decimalUnits}=require('../../lib/accounting-reports');
function validateLoad(input){
 const roster=['1','5','10','25','50','soak','recovery'];
 assert.deepEqual(input.stages.map(s=>s.module),roster.map(n=>'tier-a-'+n));
 input.stages.forEach((s,i)=>{
  assert.equal(s.concurrency,[1,5,10,25,50,50,1][i]);assert.ok(s.durationSeconds>=(i===5?1800:i===6?60:300));
  assert.ok(s.samples.length>0&&s.samples.every(r=>r.status===200&&r.timeout===false&&r.valid===true));
 });
 const stages=summarize(input);assert.ok(stages.every(s=>s.errors===0&&s.timeouts===0&&s.p95Ms<=500&&s.p99Ms<=1000));return stages;
}
function validateContinuity(rows,seconds){
 const blocked=message=>Object.assign(new Error(message),{acceptanceStatus:'BLOCKED'});
 if(rows.length<2||rows.some(r=>!Number.isFinite(r.at)))throw blocked('Insufficient timestamp evidence');
 const end=rows.at(-1).at,cutoff=end-seconds-10;
 if(rows[0].at>cutoff)throw blocked('Sustained window not fully observed');
 const gaps=rows.slice(1).map((r,i)=>({end:r.at,seconds:r.at-rows[i].at})).filter(r=>r.end>=cutoff);
 if(gaps.some(r=>r.seconds<=0||r.seconds>15))throw blocked('Sustained window contains a host clock/sampling interruption');
 return {windowSeconds:seconds,largestGapSeconds:Math.max(...gaps.map(r=>r.seconds)),cutoff,end};
}
module.exports={validateLoad,validateContinuity};

function main(){
 const root=path.resolve(__dirname,'../..'),run=fs.realpathSync(process.argv[2]);
 assert.equal(path.dirname(run),path.join(root,'docs/performance/runs'));
 const read=name=>JSON.parse(fs.readFileSync(path.join(run,name),'utf8'));
 assert.ok(fs.existsSync(path.join(run,'cleanup.json')),'Core run not yet cleaned up; no final verdict');
 const gates={},artifacts={};let stages=[];
 function gate(name,files,check){
  const missing=files.filter(f=>!fs.existsSync(path.join(run,f)));
  if(missing.length){gates[name]={status:'BLOCKED',missing};return;}
  try{const values=files.map(read);check(...values);gates[name]={status:'PASS',evidence:files};}
  catch(error){gates[name]={status:error.acceptanceStatus||'FAIL',error:error.message,evidence:files};}
 }
 gate('authenticTierA',['tier-A-seed.json','tier-A-dimensions.json'],(seed,dimensions)=>{
  assert.equal(seed.pass,true);assert.equal(dimensions.pass,true);
  const expected={customers:1000,suppliers:200,batches:2000,purchases:3000,sales:10000,saleLines:50000,distinctLoadUsers:50,readonly:true};
  for(const [key,value]of Object.entries(expected))assert.equal(dimensions.facts[key],value);
  assert.equal(seed.facts.stock,2950000);assert.equal(decimalUnits(seed.facts.difference),0n);
  for(const key of ['inventoryValue','movementValue'])assert.equal(decimalUnits(seed.facts[key]),2950000000n);
  artifacts.dataset=seed;artifacts.dimensions=dimensions;
 });
 gate('startupApisPaginationExports',['tier-A-baseline-result.json'],baseline=>{
  assert.equal(baseline.pass,true);assert.equal(baseline.startups.length,3);assert.ok(baseline.startups.every(r=>r.ms<=15000));
  assert.ok(baseline.endpoints.every(r=>r.pass===true&&r.samples>=20));
  let files=0;
  for(const view of ['client','product'])for(const locale of ['en','ar'])for(const format of ['xlsx','pdf'])for(let i=0;i<20;i++){
   const target=path.join(run,'tier-A-'+view+'-'+locale+'-'+i+'.'+format),body=fs.readFileSync(target);
   assert.ok(body.length>0);assert.equal(body.subarray(0,format==='pdf'?5:2).toString(),format==='pdf'?'%PDF-':'PK');
   if(format==='pdf')assert.ok(fs.statSync(target+'.txt').size>0);files++;
  }
  assert.equal(files,160);artifacts.baseline=baseline;artifacts.exportFiles=files;
 });
 gate('runtimeQueryPlansAndReload',['tier-A-analysis.json'],analysis=>{
  assert.equal(analysis.phase,'before-load');assert.equal(analysis.authenticatedScope,true);assert.equal(analysis.fullRangeGuardPreserved,true);
  assert.ok(analysis.plans.some(p=>p.phase==='report')&&analysis.plans.some(p=>p.phase==='reload'));
  assert.equal(analysis.measurements.length,40);assert.ok(analysis.measurements.every(r=>r.rows>0&&r.rows<=200&&r.queryCount>0));
  assert.equal(analysis.reload.sales,10002);assert.equal(analysis.reload.saleLines,50000);artifacts.analysis=analysis;
 });
 gate('fullLoadProtocol',['tier-A-load.json','tier-A-clients.json'],(load,clients)=>{
  stages=summarize(load);artifacts.stages=stages;
  validateLoad(load);assert.equal(clients.users,50);assert.equal(clients.distinctSessions,50);assert.equal(clients.trustedLoopbackProxyContract,true);
 });
 gate('resourcesRecoveryAndPlateau',['tier-A-load-result.json','tier-A-load-telemetry.json'],(result,rows)=>{
  assert.equal(result.pass,true);assert.equal(result.stages,7);assert.ok(rows.length>0);
  assert.ok(rows.every(r=>r.rssMiB<4096&&r.freeDiskBytes>2*1024**3&&r.database.deadlocks===0&&r.database.connections<=.8*r.database.maxConnections));
  assert.ok(result.recoveryP95<=1.2*result.baselineP95);assert.equal(result.memoryPlateau,true);
  const end=rows.at(-1).at,mean=values=>values.reduce((n,r)=>n+r.rssMiB,0)/values.length;
  assert.ok(stages.length===7,'Complete load metrics required for continuity');
  artifacts.continuity=validateContinuity(rows,stages[5].durationSeconds+stages[6].durationSeconds);
  const last=rows.filter(r=>r.at>end-300),prior=rows.filter(r=>r.at>end-600&&r.at<=end-300);
  assert.ok(last.length&&prior.length&&mean(last)<=1.2*mean(prior));
  artifacts.resources={samples:rows.length,seconds:end-rows[0].at,peakCPUPercentOneCore:Math.max(...rows.map(r=>r.cpuPercentOneCore)),peakSummedRSSMiB:Math.max(...rows.map(r=>r.rssMiB)),peakConnections:Math.max(...rows.map(r=>r.database.connections)),peakSampledLockWaiters:Math.max(...rows.map(r=>r.database.locksWaiting)),deadlocks:Math.max(...rows.map(r=>r.database.deadlocks)),finalFiveMinuteRSSMiB:mean(last),priorFiveMinuteRSSMiB:mean(prior),recovery:result};
 });
 gate('postedStockAndValuationAfterLoad',['tier-A-postload-integrity.json'],result=>{
  assert.equal(result.pass,true);assert.equal(result.phase,'after-load');const f=result.postLoadIntegrity;
  assert.equal(f.sales,10000);assert.equal(f.stock,2950000);assert.equal(f.saleClaims,10002);assert.equal(f.duplicateClaims,0);assert.equal(decimalUnits(f.difference),0n);
  for(const key of ['inventoryValue','movementValue'])assert.equal(decimalUnits(f[key]),2950000000n);
  artifacts.postload=result;
 });
 gate('independentTwoSidedRevenueOracles',['independent-revenue-oracles.json','independent-revenue-oracles-result.json'],(record,result)=>{
  assert.equal(result.pass,true);assert.deepEqual(result.scope,['A']);assert.equal(result.observations,2);
  for(const phase of ['before-load','after-soak']){
   const row=record.observations.find(r=>r.tier==='A'&&r.phase===phase);assert.equal(row.pass,true);assert.equal(row.identityReverified,true);
   const f=row.facts;assert.equal(f.readOnly,true);assert.equal(f.sales,10000);assert.equal(f.stock,2950000);assert.equal(f.saleClaims,10002);assert.equal(f.duplicateClaims,0);
   assert.equal(decimalUnits(f.sourceNominalTotal),50000000n);assert.equal(decimalUnits(f.lineNominalTotal),50000000n);assert.equal(decimalUnits(f.postedSalesNet),50035007n);assert.equal(decimalUnits(f.ledgerDifference),0n);
  }
  artifacts.revenueOracles=record;
 });
 gate('businessIntegrityUnderTierALoad',['business-tier-a-preflight.json','business-tier-a-result.json','business-tier-a-telemetry.json'],(preflight,result,rows)=>{
  assert.equal(preflight.ownerRestricted,true);assert.equal(preflight.ipDenied,true);assert.equal(preflight.ownedUnixSocket,true);
  assert.equal(result.pass,true);assert.equal(result.exit,0);assert.equal(result.schemaInventoryRestored,true);assert.equal(result.identityReverified,true);
  assert.deepEqual(result.counts,{tests:77,pass:77,fail:0,cancelled:0,skipped:0,todo:0});
  assert.ok(rows.length&&rows.every(r=>r.rssMiB<4096&&r.seconds<=180));artifacts.business=result;artifacts.businessResources={samples:rows.length,peakSummedRSSMiB:Math.max(...rows.map(r=>r.rssMiB)),peakCPUPercentOneCore:Math.max(...rows.map(r=>r.cpuPercentOneCore))};
 });
 gate('ownerStageBoundaryAndFinalIdentity',['owner-scope-decision.json'],decision=>{
  assert.equal(decision.requiredScope,'Tier A only');assert.equal(decision.tierARequirementsUnchanged,true);
  const captures=fs.readdirSync(run).filter(n=>n.startsWith('launcher-capture-')).map(read);
  const output=captures.map(r=>r.output||'').join('\n');
  if(!output.includes('TIER_HTTP A PASS'))throw Object.assign(new Error('Final A identity/B owner boundary not reached; retain earlier failure'),{acceptanceStatus:'BLOCKED'});
  assert.ok(captures.some(r=>r.exit_code===1)&&output.includes('FileExistsError')&&output.includes('tier-B-seed.log'),'Expected owner boundary not witnessed');
  assert.ok(!fs.existsSync(path.join(run,'tier-B-seed.json'))&&!fs.existsSync(path.join(run,'tier-B-progress.json'))&&!fs.existsSync(path.join(run,'tier-B-load.json')));
  artifacts.ownerStop={expectedBoundary:true,launcherExit:1,tierBWorkerNotLaunched:true};
 });
 gate('cleanup',['cleanup.json','filesystem-verification.json','listener-cleanup-verification.json'],(cleanup,paths,listeners)=>{
  assert.ok(Object.values(cleanup).every(v=>v===true));assert.equal(paths.socketPathAbsent,true);assert.equal(paths.candidateAbsent,true);assert.equal(paths.clusterStorageAbsent,true);
  assert.equal(listeners.ownedPortsHaveNoListeners,true);artifacts.cleanup={...cleanup,...paths,...listeners};
 });
 gate('preservedApplicationAndPinnedHarness',['preservation-start.json','preservation-final.json','audit-source-hashes.json'],(start,end,hashes)=>{
  assert.ok(Object.values(start.originalManifestMatches).every(Boolean)&&Object.values(start.candidateMatchesRoot).every(Boolean)&&start.headUnchanged);
  assert.ok(Object.values(end.originalManifestMatches).every(Boolean)&&end.headUnchanged);
  for(const [name,hash]of Object.entries(hashes))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'scripts/performance',name))).digest('hex'),hash);
  artifacts.preservation=end;
 });
 const status=Object.values(gates).every(g=>g.status==='PASS')?'PASS':Object.values(gates).some(g=>g.status==='FAIL')?'FAIL':'BLOCKED';
 const summary={scope:'Owner-required Tier A only',status,acceptanceComplete:status==='PASS',gates,artifacts,deferred:{tierB:'OWNER-DEFERRED — NOT EXECUTED',browser:'OWNER-DEFERRED — UNRESOLVED; historical FAIL retained'},previousFullScopeVerdict:'FAIL',productionCapacityEstablished:false,backupDisasterRecoveryStarted:false};
 fs.writeFileSync(path.join(run,'tier-A-acceptance.json'),JSON.stringify(summary,null,2)+'\n');
 console.log(JSON.stringify({status,gates,requests:stages.reduce((n,s)=>n+s.requests,0)},null,2));
}
if(require.main===module)main();
