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
let prisma,schema,server;
const hasPermission=(user,permission)=>user.role==='Admin'||(permission==='viewAccounting'?['Accountant','Manager'].includes(user.role):user.role==='Accountant');
const capability=(id,actor=admin)=>read(prisma,actor,id,{hasPermission});
const create=async(code,extra={})=>(await write(prisma,'create',{code,name:code,type:'asset',reason:'Synthetic capability fixture',...extra},admin)).body.account;
async function request(path,id=admin.id,body,options={}){
 const method=options.method||(body?'POST':'GET');const session=sessions[id];
 const headers={...(session?{cookie:session.cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...(session&&method!=='GET'&&options.csrf!==false?{'X-CSRF-Token':session.csrfToken}:{}),...(options.key?{'Idempotency-Key':options.key}:{}),...options.headers};
 const response=await fetch(server.base+path,{method,headers,body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json(),cookie:(response.headers.get('set-cookie')||'').split(';')[0]};
}
const key=()=>crypto.randomBytes(16).toString('hex');
const mutation=(path,body,method='POST',id=admin.id,requestKey=key())=>request(path,id,body,{method,key:requestKey});
const accountUrl=a=>'/api/ledger-accounts/'+a.id;
const patch=(a,data={},id=admin.id,requestKey=key())=>mutation(accountUrl(a),{expectedRevision:a.revision,reason:'Synthetic diagnostic edit',...data},'PATCH',id,requestKey);
const remove=(a,id=admin.id,requestKey=key())=>mutation(accountUrl(a),{expectedRevision:a.revision,reason:'Synthetic diagnostic delete'},'DELETE',id,requestKey);
const input=(code,extra={})=>({code,name:code,type:'asset',reason:'Synthetic diagnostic create',...extra});
const expectError=(r,status,code)=>{assert.equal(r.status,status,JSON.stringify(r.body));assert.equal(r.body.code,code,JSON.stringify(r.body));assert.equal(typeof r.body.error,'string');assert.deepEqual(Object.keys(r.body).sort(),code?['code','error']:['error']);};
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
 schema='write_diag_'+crypto.randomBytes(10).toString('hex');url.searchParams.set('schema',schema);
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:url.toString()},stdio:'pipe'});
 prisma=new PrismaClient({datasources:{db:{url:url.toString()}},log:[{emit:'event',level:'query'}]});prisma.$on('query',event=>queries.push(event.query));
 await prisma.companySettings.create({data:{companyName:'Isolated account capabilities'}});
 for(const [id,role] of [[admin.id,'Admin'],[checker.id,'Admin'],['cap-accountant','Accountant'],['cap-manager','Manager'],['cap-sales','Sales'],['cap-pharmacist','Pharmacist'],['cap-revoked','Accountant'],['cap-expired','Accountant']]){
  const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
  await prisma.user.create({data:{id,name:id===admin.id?admin.name:id===checker.id?checker.name:id,role,status:'Active',email:id+'@example.org',salt,passwordHash:`scrypt$32768$8$1$${hash}`}});
 }
 await prisma.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});await settings(prisma,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Synthetic diagnostic foundation'},admin);
 const year=(await settings(prisma,'fiscal-years',{code:'WRITE-2027',startDate:'2027-01-01',endDate:'2027-12-31'},admin)).body.record;
 await settings(prisma,'periods',{fiscalYearId:year.id,code:'WRITE-JAN',startDate:'2027-01-01',endDate:'2027-01-31'},admin);
 server=await startServer(url.toString());
 for(const id of [admin.id,'cap-accountant','cap-manager','cap-sales','cap-pharmacist','cap-revoked','cap-expired']){const r=await request('/api/login','anonymous',{email:id+'@example.org',password});assert.equal(r.status,200);sessions[id]={cookie:r.cookie,csrfToken:r.body.csrfToken};}
});
after(async()=>{await server?.close();if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});
pgTest('P2D write diagnostics preserve existing responses and distinguish duplicate, stale, missing and invalid requests',async()=>{
 const created=await mutation('/api/ledger-accounts',input('DIAG-CODE'));assert.equal(created.status,201);const a=created.body.account;
 const duplicate=await mutation('/api/ledger-accounts',input(' diag-code '));expectError(duplicate,409,'ACCOUNT_CODE_DUPLICATE');assert.equal(duplicate.body.error,'Ledger account conflicts with an existing code, hierarchy, reference or immutable classification. Reload and verify the request.');
 const update=await patch(a,{name:'Updated'});assert.equal(update.status,200);expectError(await patch(a,{name:'Stale'}),409,'ACCOUNT_REVISION_CONFLICT');expectError(await remove(a),409,'ACCOUNT_REVISION_CONFLICT');
 expectError(await patch({id:'missing-account',revision:1},{name:'Missing'}),404,'ACCOUNT_NOT_FOUND');
 for(const data of [{reason:''},{expectedRevision:0},{code:'INVALID CODE'},{usedAt:'2027-01-01'},{name:'\u0000invalid'}])expectError(await patch(update.body.account,data),400,'ACCOUNT_VALIDATION_FAILED');
 const c=await capability(a.id);assert.equal(c.scope.accountRevision,update.body.account.revision);assert.equal(c.actions.edit.available,true);
});
pgTest('P2D hierarchy diagnostics cover invalid parents, type/group restrictions and cycles without preflight writes',async()=>{
 const parent=await create('DIAG-PARENT',{isPosting:false}),child=await create('DIAG-CHILD',{isPosting:false,parentId:parent.id}),posting=await create('DIAG-POSTING');
 for(const extra of [{parentId:'missing'},{parentId:posting.id},{parentId:parent.id,type:'expense'}])expectError(await mutation('/api/ledger-accounts',input('DIAG-BAD-PARENT',extra)),409,'ACCOUNT_HIERARCHY_CONFLICT');
 for(const [account,data] of [[parent,{parentId:child.id}],[child,{parentId:child.id}],[parent,{isPosting:true}],[parent,{type:'income'}]])expectError(await patch(account,data),409,'ACCOUNT_HIERARCHY_CONFLICT');
 expectError(await remove(parent),409,'ACCOUNT_DELETE_BLOCKED');
 const childPosting=await create('DIAG-ANCESTOR-LEAF',{parentId:child.id});await prisma.$transaction(tx=>reserveLedgerAccountReference(tx,{accountId:childPosting.id,kind:'mapping',sourceType:'synthetic',sourceId:'private'},admin));
 const current=await prisma.ledgerAccount.findUnique({where:{id:parent.id}});expectError(await patch(current,{code:'FROZEN-ANCESTOR'}),409,'ACCOUNT_CLASSIFICATION_PROTECTED');
});
pgTest('P2D used-account diagnostics preserve posted snapshots while permitted name/status edits remain authoritative',async()=>{
 const cash=await create('DIAG-USED'),equity=await create('DIAG-EQUITY',{type:'equity'});
 let j=(await journals(prisma,'create',{postingDate:'2027-01-02',description:'Synthetic snapshot evidence',lines:[{accountId:cash.id,debit:'99999999999.001'},{accountId:equity.id,credit:'99999999999.001'}]},admin)).body.journal;
 j=(await journals(prisma,'post',{expectedRevision:j.revision},admin,undefined,j.id)).body.journal;
 const original=await prisma.journalLine.findMany({where:{journalEntryId:j.id},orderBy:{id:'asc'}});let a=await prisma.ledgerAccount.findUnique({where:{id:cash.id}});
 for(const data of [{code:'USED-NEW'},{type:'expense'},{parentId:equity.id},{isPosting:false}])expectError(await patch(a,data),409,'ACCOUNT_CLASSIFICATION_PROTECTED');
 expectError(await remove(a),409,'ACCOUNT_DELETE_BLOCKED');
 const renamed=await patch(a,{name:'اسم جديد <img src=x onerror=alert(1)>',active:false});assert.equal(renamed.status,200);assert.equal(renamed.body.account.active,false);assert.deepEqual(await prisma.journalLine.findMany({where:{journalEntryId:j.id},orderBy:{id:'asc'}}),original);
 const c=await capability(a.id);assert.equal(c.fields.code.available,false);assert.equal(c.fields.name.available,true);assert.equal(c.actions.activate.available,true);
});
pgTest('P2D draft-only and restricted future FK dependencies return only sanitized generic deletion blockers',async()=>{
 const a=await create('DIAG-DRAFT'),other=await create('DIAG-DRAFT-INCOME',{type:'income'});
 await journals(prisma,'create',{postingDate:'2027-01-02',description:'restricted-source-secret',source:{type:'manual',id:'private-source-id',snapshot:{secret:'never-return'}},lines:[{accountId:a.id,debit:'1.001'},{accountId:other.id,credit:'1.001'}]},admin);
 assert.equal((await prisma.ledgerAccount.findUnique({where:{id:a.id}})).usedAt,null);const r=await remove(a);expectError(r,409,'ACCOUNT_DELETE_BLOCKED');for(const hidden of ['JournalLine','private-source-id','restricted-source-secret','never-return','_fkey'])assert.ok(!JSON.stringify(r.body).includes(hidden));
 assert.ok((await capability(a.id)).actions.delete.restrictionCodes.includes('account_referenced'));
 const b=await create('DIAG-EXTERNAL');await prisma.$executeRaw`CREATE TABLE "PrivateSyntheticDependency" ("accountId" text REFERENCES "LedgerAccount"(id))`;
 try{await prisma.$executeRaw`INSERT INTO "PrivateSyntheticDependency" VALUES (${b.id})`;expectError(await remove(b),409,'ACCOUNT_DELETE_BLOCKED');}finally{await prisma.$executeRaw`DROP TABLE "PrivateSyntheticDependency"`;}
});
pgTest('P2D authentication, role ceilings, CSRF, origin, idempotency prerequisites and hidden features are unchanged',async()=>{
 const body=input('DIAG-DENIED');expectError(await mutation('/api/ledger-accounts',body,'POST','anonymous'),401);
 for(const id of ['cap-manager','cap-sales','cap-pharmacist'])expectError(await mutation('/api/ledger-accounts',body,'POST',id),403);
 expectError(await request('/api/ledger-accounts',admin.id,body,{key:key(),csrf:false}),403,'CSRF_TOKEN_INVALID');
 expectError(await request('/api/ledger-accounts',admin.id,body,{key:key(),headers:{Origin:'http://untrusted.invalid'}}),403);
 expectError(await request('/api/ledger-accounts',admin.id,body),428,'ACCOUNT_IDEMPOTENCY_KEY_REQUIRED');
 assert.equal((await mutation('/api/feature-visibility',{role:'Accountant',hiddenFeatures:['accounting']},'PATCH')).status,200);
 expectError(await mutation('/api/ledger-accounts',body,'POST','cap-accountant'),403);
 assert.equal((await mutation('/api/feature-visibility',{role:'Accountant',hiddenFeatures:[]},'PATCH')).status,200);
 await prisma.session.updateMany({where:{userId:'cap-revoked'},data:{revokedAt:new Date()}});expectError(await mutation('/api/ledger-accounts',body,'POST','cap-revoked'),401);
 assert.equal(await prisma.ledgerAccount.count({where:{code:'DIAG-DENIED'}}),0);
});
pgTest('P2D exact POST/PATCH/DELETE replay remains one account mutation and changed-key payloads fail safely',async()=>{
 const k=key(),body=input('DIAG-REPLAY'),first=await mutation('/api/ledger-accounts',body,'POST',admin.id,k);assert.equal(first.status,201);assert.deepEqual((await mutation('/api/ledger-accounts',body,'POST',admin.id,k)).body,first.body);expectError(await mutation('/api/ledger-accounts',{...body,name:'Changed payload'},'POST',admin.id,k),409,'ACCOUNT_IDEMPOTENCY_CONFLICT');
 const a=first.body.account,patchKey=key(),updated=await patch(a,{name:'Revision two'},admin.id,patchKey);assert.equal(updated.status,200);assert.equal((await patch(updated.body.account,{name:'Revision three'})).status,200);assert.deepEqual((await patch(a,{name:'Revision two'},admin.id,patchKey)).body,updated.body);
 const current=await prisma.ledgerAccount.findUnique({where:{id:a.id}});const deleteKey=key(),deleted=await remove(current,admin.id,deleteKey);assert.equal(deleted.status,200);assert.deepEqual((await remove(current,admin.id,deleteKey)).body,deleted.body);assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),4);assert.equal(await prisma.ledgerAccount.findUnique({where:{id:a.id}}),null);
});
pgTest('P2D concurrent edits and duplicate-code races commit one winner, preserving history and complete rollback for the loser',async()=>{
 const a=await create('DIAG-CONCURRENT'),historyBefore=await prisma.ledgerAccountHistory.count({where:{accountId:a.id}});
 const result=await Promise.all([patch(a,{name:'First concurrent editor'}),patch(a,{name:'Second concurrent editor'})]);assert.equal(result.filter(r=>r.status===200).length,1);const failed=result.find(r=>r.status!==200);assert.equal(failed.status,409);assert.ok(['ACCOUNT_REVISION_CONFLICT','ACCOUNT_CONCURRENT_MODIFICATION'].includes(failed.body.code));assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),historyBefore+1);
 const sameCode=await Promise.all([mutation('/api/ledger-accounts',input('DIAG-CODE-RACE')),mutation('/api/ledger-accounts',input('DIAG-CODE-RACE'))]);assert.equal(sameCode.filter(r=>r.status===201).length,1);const codeFailure=sameCode.find(r=>r.status!==201);assert.equal(codeFailure.status,409);assert.ok(['ACCOUNT_CODE_DUPLICATE','ACCOUNT_CONCURRENT_MODIFICATION'].includes(codeFailure.body.code));assert.equal(await prisma.ledgerAccount.count({where:{code:'DIAG-CODE-RACE'}}),1);
 const direct=await create('DIAG-DIRECT-RACE');const attempts=await Promise.allSettled(['Writer A','Writer B'].map(name=>write(prisma,'update',{expectedRevision:direct.revision,name,reason:'Synthetic concurrent transaction'},admin,undefined,direct.id)));
 assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);const loser=attempts.find(r=>r.status==='rejected').reason;assert.equal(loser.statusCode,409);assert.ok(['ACCOUNT_REVISION_CONFLICT','ACCOUNT_CONCURRENT_MODIFICATION'].includes(loser.accountCode));assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:direct.id}}),2);

});
pgTest('ledger writes classify the shared accounting lock conflict without changing account history', async () => {
 const account = await create('DIAG-SHARED-LOCK');
 const where = { id: account.id };
 await prisma.$transaction(async lockHolder => {
  await lockHolder.$queryRaw`SELECT er_lock()::text`;
  await assert.rejects(
   write(prisma, 'update', { expectedRevision: account.revision, name: 'Rejected lock contender', reason: 'Synthetic lock contention' }, admin, undefined, account.id),
   { statusCode: 409, accountCode: 'ACCOUNT_CONCURRENT_MODIFICATION' },
  );
 });
 const unchanged = await prisma.ledgerAccount.findUnique({ where });
 assert.equal(unchanged.revision, account.revision);
 assert.equal(unchanged.name, account.name);
 assert.equal(await prisma.ledgerAccountHistory.count({ where: { accountId: account.id } }), 1);
});

pgTest('P2D active policy reauthorizes completed replay without changing capabilities or committed account results',async()=>{
 await activate([]);
 const k=key(),body=input('DIAG-POLICY-REPLAY'),created=await mutation('/api/ledger-accounts',body,'POST','cap-accountant',k);assert.equal(created.status,201);const a=created.body.account;
 const history=await prisma.ledgerAccountHistory.count({where:{accountId:a.id}});assert.deepEqual((await mutation('/api/ledger-accounts',body,'POST','cap-accountant',k)).body,created.body);assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),history);
 await activate([{role:'Accountant',permission:'accounts.configure'}]);const denied=await mutation('/api/ledger-accounts',body,'POST','cap-accountant',k);expectError(denied,403);assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),history);assert.equal(await prisma.ledgerAccount.count({where:{id:a.id}}),1);
 const c=await request(accountUrl(a)+'/capabilities','cap-accountant');assert.equal(c.status,200);assert.equal(c.body.actions.edit.authorized,false);assert.deepEqual(c.body.actions.edit.authorizationCodes,['account_control_policy_denied']);await activate([]);assert.deepEqual((await mutation('/api/ledger-accounts',body,'POST','cap-accountant',k)).body,created.body);
});
pgTest('P2D classified failures roll back chart/account/history/audit/control context and idempotency atomically',async()=>{
 const a=await create('DIAG-ROLLBACK');const baseline=await snapshot();const start=queries.length;
 expectError(await mutation('/api/ledger-accounts',input('DIAG-ROLLBACK')),409,'ACCOUNT_CODE_DUPLICATE');
 expectError(await patch(a,{parentId:a.id}),409,'ACCOUNT_HIERARCHY_CONFLICT');
 expectError(await patch({...a,revision:a.revision+1},{name:'Stale proposal'}),409,'ACCOUNT_REVISION_CONFLICT');
 assert.deepEqual(await snapshot(),baseline);
 // Classification runs after rollback and never queries source dependencies or performs a diagnostic mutation.
 const writes=queries.slice(start);assert.ok(!writes.some(q=>/pg_constraint|pg_tables/.test(q)&&!q.startsWith('SELECT tablename')));
});
pgTest('P2D unresolved idempotency records fail closed without guessing or repeating an account mutation',async()=>{
 const body=input('DIAG-UNRESOLVED'),k=key(),requestHash=crypto.createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(body).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
 await prisma.idempotencyKey.create({data:{userId:admin.id,method:'POST',path:'/api/ledger-accounts',key:k,requestHash,status:'processing'}});
 const before=await snapshot();expectError(await mutation('/api/ledger-accounts',body,'POST',admin.id,k),409,'ACCOUNT_IDEMPOTENCY_UNRESOLVED');assert.deepEqual(await snapshot(),before);assert.equal(await prisma.ledgerAccount.count({where:{code:body.code}}),0);
});
pgTest('P2D an unclassified deferred database failure rolls back successful row/history/audit/idempotency work at commit',async()=>{
 await prisma.$executeRawUnsafe(`CREATE FUNCTION synthetic_account_commit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.code='DIAG-DEFERRED-FAILURE' THEN RAISE EXCEPTION 'Synthetic private unclassified constraint failure' USING ERRCODE='23514'; END IF; RETURN NULL; END $$`);
 await prisma.$executeRawUnsafe(`CREATE CONSTRAINT TRIGGER synthetic_account_commit_failure AFTER INSERT ON "LedgerAccount" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION synthetic_account_commit_failure()`);
 try{const before=await snapshot();const r=await mutation('/api/ledger-accounts',input('DIAG-DEFERRED-FAILURE'));expectError(r,409,'ACCOUNT_WRITE_CONFLICT');assert.ok(!JSON.stringify(r.body).includes('Synthetic private'));assert.deepEqual(await snapshot(),before);}finally{await prisma.$executeRaw`DROP TRIGGER synthetic_account_commit_failure ON "LedgerAccount"`;await prisma.$executeRaw`DROP FUNCTION synthetic_account_commit_failure()`;}
});
