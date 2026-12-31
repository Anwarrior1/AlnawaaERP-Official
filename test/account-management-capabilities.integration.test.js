'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const net=require('node:net');
const {spawn,execFileSync}=require('node:child_process');
const {PrismaClient}=require('@prisma/client');
const {readLedgerAccountCapabilities:read}=require('../lib/ledger-account-capabilities');
const {writeAccountingSettings:settings}=require('../lib/accounting-settings');
const {writeLedgerAccount:write,reserveLedgerAccountReference}=require('../lib/ledger-accounts');
const {writeJournalEntry:journals}=require('../lib/journal-entries');
const {writeAccountingControls:controls}=require('../lib/accounting-controls-write');
const databaseUrl=process.env.ALNAWAA_TEST_DATABASE_URL;
const pgTest=(name,fn)=>test(name,{skip:!databaseUrl&&'Requires dedicated local ALNAWAA_TEST_DATABASE_URL'},fn);
const admin={id:'cap-admin',name:'Synthetic proposer'},checker={id:'cap-checker',name:'Synthetic checker'};
const password='Synthetic!'+crypto.randomBytes(18).toString('hex');
const sessions={},queries=[];
let prisma,schema,server,group,leaf,credit,draftAccount,unused;
const hasPermission=(user,permission)=>user.role==='Admin'||(permission==='viewAccounting'?['Accountant','Manager'].includes(user.role):user.role==='Accountant');
const capability=(id,actor=admin)=>read(prisma,actor,id,{hasPermission});
const create=async(code,extra={})=>(await write(prisma,'create',{code,name:code,type:'asset',reason:'Synthetic capability fixture',...extra},admin)).body.account;
async function request(path,id=admin.id,body){
 const response=await fetch(server.base+path,{method:body?'POST':'GET',headers:{...(sessions[id]?{cookie:sessions[id]}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json(),cookie:(response.headers.get('set-cookie')||'').split(';')[0],cache:response.headers.get('cache-control')};
}
async function startServer(url){
 const port=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port));});});
 const dataDir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-capability-"));let logs='';
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:url,ALNAWAA_DATA_DIR:dataDir,ALNAWAA_ALLOW_JSON_FALLBACK:'false',ALNAWAA_SECURE_COOKIES:'false',ALNAWAA_BOOTSTRAP_ADMIN_EMAIL:'',ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD:'',ALNAWAA_SESSION_SIGNING_KEY:'capability-synthetic-session-key-0123456789',ALNAWAA_BACKUP_SIGNING_KEY:'capability-synthetic-backup-key-01234567890'},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const result={base:`http://127.0.0.1:${port}`,async close(){if(child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}fs.rmSync(dataDir,{recursive:true,force:true});}};
 try{for(let i=0;i<200;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(result.base+'/api/health')).ok)return result;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Synthetic capability server startup timed out');}catch(e){await result.close();throw e;}
}
async function activate(denials){
 const {policy}=(await controls(prisma,'propose-policy',{denials,reason:'Synthetic capability policy'},admin)).body;
 return (await controls(prisma,'activate-policy',{expectedRevision:policy.revision,reason:'Independent synthetic review'},checker,undefined,policy.id)).body.policy;
}
async function snapshot(){
 const rows=await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname=current_schema() ORDER BY tablename`;
 const result={};
 for(const {tablename} of rows){assert.match(tablename,/^[A-Za-z0-9_]+$/);const data=await prisma.$queryRawUnsafe(`SELECT row_to_json(t)::text AS row FROM "${tablename}" t ORDER BY row_to_json(t)::text`);result[tablename]=crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');}
 return result;
}
before(async()=>{
 if(!databaseUrl)return;
 const url=new URL(databaseUrl);
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));assert.notEqual(url.port,'55460');assert.match(url.pathname,/^\/alnawaa_regression_[a-z0-9_]+$/);assert.notEqual(url.pathname,'/alnawaa_dev_accounting');
 schema='capabilities_'+crypto.randomBytes(10).toString('hex');url.searchParams.set('schema',schema);
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:url.toString()},stdio:'pipe'});
 prisma=new PrismaClient({datasources:{db:{url:url.toString()}},log:[{emit:'event',level:'query'}]});prisma.$on('query',event=>queries.push(event.query));
 await prisma.companySettings.create({data:{companyName:'Isolated account capabilities'}});
 for(const [id,role] of [[admin.id,'Admin'],[checker.id,'Admin'],['cap-accountant','Accountant'],['cap-manager','Manager'],['cap-sales','Sales'],['cap-pharmacist','Pharmacist'],['cap-revoked','Accountant'],['cap-expired','Accountant']]){
  const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
  await prisma.user.create({data:{id,name:id===admin.id?admin.name:id===checker.id?checker.name:id,role,status:'Active',email:id+'@example.org',salt,passwordHash:`scrypt$32768$8$1$${hash}`}});
 }
 await prisma.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});server=await startServer(url.toString());
 for(const id of [admin.id,'cap-accountant','cap-manager','cap-sales','cap-pharmacist','cap-revoked','cap-expired']){const r=await request('/api/login','anonymous',{email:id+'@example.org',password});assert.equal(r.status,200);sessions[id]=r.cookie;}
});
after(async()=>{await server?.close();if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});
pgTest('P2D capabilities are account-read scoped with honest unconfigured state and unchanged legacy contracts',async()=>{
 const r=await request('/api/ledger-accounts/capabilities');assert.equal(r.status,200);assert.equal(r.body.advisory,true);assert.equal(r.body.actions.create.available,false);assert.deepEqual(r.body.actions.create.restrictionCodes,['accounting_unconfigured']);assert.equal(r.body.scope.accountRevision,null);assert.match(r.cache,/no-store/);
 assert.equal((await request('/api/ledger-accounts/capabilities','anonymous')).status,401);
 for(const id of ['cap-sales','cap-pharmacist'])assert.equal((await request('/api/ledger-accounts/capabilities',id)).status,403);
 for(const id of ['cap-accountant','cap-manager']){const c=await request('/api/ledger-accounts/capabilities',id);assert.equal(c.status,200);assert.equal(c.body.actions.create.authorized,id==='cap-accountant');if(id==='cap-manager')assert.deepEqual(c.body.actions.create.authorizationCodes,['legacy_permission_denied']);}
 assert.equal((await request('/api/ledger-accounts/capabilities?search=x')).status,400);
 assert.equal((await request('/api/ledger-accounts/missing/capabilities')).status,404);
 assert.deepEqual((await request('/api/ledger-accounts')).body.accounts,[]);
 await settings(prisma,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Synthetic foundation'},admin);
 const year=(await settings(prisma,'fiscal-years',{code:'CAP-2027',startDate:'2027-01-01',endDate:'2027-12-31'},admin)).body.record;
 await settings(prisma,'periods',{fiscalYearId:year.id,code:'CAP-JAN',startDate:'2027-01-01',endDate:'2027-01-31'},admin);
 group=await create('CAP-GROUP',{isPosting:false});leaf=await create('CAP-LEAF',{parentId:group.id});credit=await create('CAP-CREDIT',{type:'income'});draftAccount=await create('CAP-DRAFT');unused=await create('CAP-UNUSED',{name:'<img src=x onerror=alert(1)> حساب long name'});
 assert.equal((await capability()).actions.create.available,true);
 const detail=await request(`/api/ledger-accounts/${unused.id}`);assert.equal(detail.status,200);assert.equal(detail.body.account.name,unused.name);assert.equal('actions' in detail.body,false);
});
pgTest('P2D used structure, group constraints, inactive ancestry and draft-only references are accurate and source-safe',async()=>{
 let c=await capability(group.id);assert.deepEqual(c.actions.delete.restrictionCodes,['account_has_children','account_referenced']);assert.equal(c.fields.type.available,false);assert.equal(c.fields.isPosting.available,false);assert.equal(c.fields.parentId.available,true);
 const draft=(await journals(prisma,'create',{postingDate:'2027-01-02',description:'Restricted secret-source-description',lines:[{accountId:draftAccount.id,debit:'10.001'},{accountId:credit.id,credit:'10.001'}]},admin)).body.journal;
 c=await capability(draftAccount.id);assert.equal((await prisma.ledgerAccount.findUnique({where:{id:draftAccount.id}})).usedAt,null);assert.deepEqual(c.actions.delete.restrictionCodes,['account_referenced']);assert.equal(c.fields.code.available,true);assert.ok(!JSON.stringify(c).includes(draft.id));assert.ok(!JSON.stringify(c).includes('secret-source-description'));
 await prisma.$transaction(tx=>reserveLedgerAccountReference(tx,{accountId:leaf.id,kind:'journal',sourceType:'synthetic',sourceId:'private-used-source'},admin));
 for(const id of [leaf.id,group.id]){c=await capability(id);for(const key of ['code','type','parentId','isPosting'])assert.ok(c.fields[key].restrictionCodes.includes('account_used'));for(const key of ['name','active'])assert.equal(c.fields[key].available,true);assert.equal(c.actions.edit.available,true);assert.equal(c.actions.delete.available,false);}
 const current=await prisma.ledgerAccount.findUnique({where:{id:group.id}});await write(prisma,'update',{expectedRevision:current.revision,active:false,reason:'Synthetic inactive ancestor'},admin,undefined,group.id);
 c=await capability(leaf.id);assert.equal(c.actions.edit.available,true);assert.deepEqual(c.postingEligibility.restrictionCodes,['inactive_ancestor']);assert.equal(c.actions.deactivate.available,true);
 c=await capability(group.id);assert.equal(c.actions.activate.available,true);assert.equal(c.actions.deactivate.available,false);
});
pgTest('P2D catalog-driven deletion coverage includes every current FK and newly introduced dependencies, failing closed on unsupported shapes',async()=>{
 const [{count}]=await prisma.$queryRaw`SELECT count(*)::int AS count FROM pg_constraint WHERE contype='f' AND confrelid='"LedgerAccount"'::regclass`;assert.equal(count,39);
 assert.equal((await capability(unused.id)).actions.delete.available,true);
 await prisma.$executeRaw`CREATE TABLE "SyntheticCapabilityReference" ("accountId" text REFERENCES "LedgerAccount"(id))`;
 try{await prisma.$executeRaw`INSERT INTO "SyntheticCapabilityReference" VALUES (${unused.id})`;assert.deepEqual((await capability(unused.id)).actions.delete.restrictionCodes,['account_referenced']);}finally{await prisma.$executeRaw`DROP TABLE "SyntheticCapabilityReference"`;}
 assert.equal((await capability(unused.id)).actions.delete.available,true);
 // Composite FKs require a new explicit supported contract rather than silently missing blockers.
 await prisma.$executeRaw`CREATE UNIQUE INDEX "SyntheticCapabilityComposite" ON "LedgerAccount"(id,code)`;
 await prisma.$executeRaw`CREATE TABLE "SyntheticCapabilityCompositeReference" ("accountId" text,code text,FOREIGN KEY ("accountId",code) REFERENCES "LedgerAccount"(id,code))`;
 try{await assert.rejects(capability(unused.id),{statusCode:503});}finally{await prisma.$executeRaw`DROP TABLE "SyntheticCapabilityCompositeReference"`;await prisma.$executeRaw`DROP INDEX "SyntheticCapabilityComposite"`;}
});
pgTest('P2D current user/feature/session state overrides stale actor flags and invalidates reads',async()=>{
 await assert.rejects(capability(unused.id,{id:'missing',role:'Admin'}),{statusCode:401});
 const accountant={id:'cap-accountant',role:'Admin'};
 await prisma.user.update({where:{id:accountant.id},data:{status:'Suspended'}});await assert.rejects(capability(unused.id,accountant),{statusCode:401});assert.equal((await request(`/api/ledger-accounts/${unused.id}/capabilities`,accountant.id)).status,401);await prisma.user.update({where:{id:accountant.id},data:{status:'Active'}});
 await prisma.hiddenFeature.create({data:{role:'Accountant',featureKey:'accounting'}});await assert.rejects(capability(unused.id,accountant),{statusCode:403});assert.equal((await request('/api/ledger-accounts/capabilities',accountant.id)).status,403);await prisma.hiddenFeature.delete({where:{role_featureKey:{role:'Accountant',featureKey:'accounting'}}});
 await prisma.user.update({where:{id:accountant.id},data:{role:'Manager'}});assert.deepEqual((await capability(unused.id,accountant)).actions.edit.authorizationCodes,['legacy_permission_denied']);await prisma.user.update({where:{id:accountant.id},data:{role:'Accountant'}});
 await prisma.session.updateMany({where:{userId:'cap-revoked'},data:{revokedAt:new Date()}});assert.equal((await request('/api/ledger-accounts/capabilities','cap-revoked')).status,401);
 await prisma.session.updateMany({where:{userId:'cap-expired'},data:{expiresAt:new Date('2000-01-01')}});assert.equal((await request('/api/ledger-accounts/capabilities','cap-expired')).status,401);
});
pgTest('P2D active policy separates read/configure denial, retains legacy ceilings, and does not require report/calendar/journal/control access',async()=>{
 const before=await capability(unused.id);
 await activate([{role:'Accountant',permission:'accounts.configure'},{role:'Admin',permission:'accounts.configure'}]);
 const c=(await request(`/api/ledger-accounts/${unused.id}/capabilities`,'cap-accountant')).body;assert.equal(c.scope.policyActive,true);assert.notEqual(c.scope.controlRevision,before.scope.controlRevision);assert.ok(c.scope.policySequence);assert.equal(c.actions.edit.eligible,true);for(const action of Object.values(c.actions))assert.equal(action.authorized,false);for(const field of Object.values(c.fields))assert.equal(field.authorized,false);assert.equal(c.actions.edit.authorized,false);assert.deepEqual(c.actions.edit.authorizationCodes,['account_control_policy_denied']);assert.equal((await capability(unused.id)).actions.edit.available,false);
 const manager=await request('/api/ledger-accounts/capabilities','cap-manager');assert.equal(manager.status,200);assert.ok(manager.body.actions.create.authorizationCodes.includes('legacy_permission_denied'));
 await activate([{role:'Accountant',permission:'accounts.read'},{role:'Admin',permission:'accounts.read'}]);assert.equal((await request('/api/ledger-accounts/capabilities')).status,403);assert.equal((await request('/api/ledger-accounts/capabilities','cap-accountant')).status,403);await assert.rejects(capability(unused.id,{id:'cap-accountant'}),{statusCode:403});
 await activate([{role:'Accountant',permission:'reports.read'},{role:'Accountant',permission:'financial-statements.read'},{role:'Accountant',permission:'settings.read'},{role:'Accountant',permission:'journals.read'},{role:'Accountant',permission:'controls.read'}]);
 const allowed=await request(`/api/ledger-accounts/${unused.id}/capabilities`,'cap-accountant');assert.equal(allowed.status,200);assert.equal(allowed.body.actions.edit.available,true);assert.equal((await request('/api/journals','cap-accountant')).status,403);
});
pgTest('P2D repeated capability GETs are SELECT-only and leave every application table, audit/history/idempotency and revisions unchanged',async()=>{
 const before=await snapshot();const start=queries.length;
 for(let i=0;i<3;i++){await capability(unused.id);assert.equal((await request(`/api/ledger-accounts/${leaf.id}/capabilities`,'cap-accountant')).status,200);assert.equal((await request('/api/ledger-accounts/capabilities','cap-manager')).status,200);}
 const statements=queries.slice(start);assert.ok(statements.some(q=>/SET TRANSACTION READ ONLY/.test(q)));assert.ok(statements.every(q=>/^\s*(SELECT|WITH|BEGIN|COMMIT|ROLLBACK|SET TRANSACTION)/i.test(q)));assert.ok(statements.every(q=>!/(FOR UPDATE|accounting_assert_ledger_account\s*\(|accounting_lock_chart\s*\(|ac_context\s*\()/i.test(q)));assert.deepEqual(await snapshot(),before);
});

pgTest('P2D capability revisions change after metadata edits and advisory reads never bypass authoritative mutation guards',async()=>{
 const a=await create('CAP-RACE');const before=await capability(a.id);
 const edited=(await write(prisma,'update',{expectedRevision:a.revision,name:'Renamed synthetic account',reason:'Synthetic revision test'},admin,undefined,a.id)).body.account;
 const after=await capability(a.id);assert.equal(after.scope.accountRevision,edited.revision);assert.notEqual(after.scope.accountRevision,before.scope.accountRevision);assert.notEqual(after.scope.chartRevision,before.scope.chartRevision);assert.equal(after.actions.delete.available,true);
 await assert.rejects(write(prisma,'update',{expectedRevision:a.revision,name:'Stale proposal',reason:'Synthetic stale revision'},admin,undefined,a.id),{statusCode:409});
 await journals(prisma,'create',{postingDate:'2027-01-02',description:'Concurrent synthetic draft dependency',lines:[{accountId:a.id,debit:'1.001'},{accountId:credit.id,credit:'1.001'}]},admin);
 assert.equal((await capability(a.id)).actions.delete.available,false);
 await assert.rejects(write(prisma,'delete',{expectedRevision:edited.revision,reason:'Previously allowed, now blocked'},admin,undefined,a.id),{statusCode:409});assert.ok(await prisma.ledgerAccount.findUnique({where:{id:a.id}}));
});
