'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const net=require('node:net');
const {spawn,execFileSync}=require('node:child_process');
const {PrismaClient}=require('@prisma/client');
const {writeAccountingSettings:settings}=require('../lib/accounting-settings');
const {writeLedgerAccount:write}=require('../lib/ledger-accounts');
const {writeJournalEntry:journals}=require('../lib/journal-entries');
const {writeAccountingControls:controls}=require('../lib/accounting-controls-write');
const databaseUrl=process.env.ALNAWAA_TEST_DATABASE_URL;
const pgTest=(name,fn)=>test(name,{skip:!databaseUrl&&'Requires dedicated local ALNAWAA_TEST_DATABASE_URL'},fn);
const admin={id:'cap-admin',name:'Synthetic proposer'},checker={id:'cap-checker',name:'Synthetic checker'};
const password='Synthetic!'+crypto.randomBytes(18).toString('hex');
const sessions={},queries=[];
let prisma,schema,server;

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
 schema='phase6_acceptance_'+crypto.randomBytes(10).toString('hex');url.searchParams.set('schema',schema);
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

const {readTrialBalance,readGeneralLedger}=require('../lib/accounting-reports');
async function unchangedAfter(reject){const before=await snapshot();await reject();assert.deepEqual(await snapshot(),before);}
pgTest('P6 rejected validation, company injection, hierarchy and duplicate operations leave every fixture table unchanged',async()=>{
 const root=await create('P6-ROOT',{isPosting:false}),child=await create('P6-CHILD',{parentId:root.id}),other=await create('P6-OTHER',{type:'income'});
 for(const extra of [{code:' p6-child '},{parentId:child.id},{parentId:other.id},{parentId:'missing'},{isPosting:'true'},{active:1},{type:'invented'},{companyId:'unauthorized-company'},{name:'bad\u0000name'},{reason:''}]){
  await unchangedAfter(async()=>{const r=await mutation('/api/ledger-accounts',input('P6-INVALID',extra));assert.ok([400,409].includes(r.status),JSON.stringify(r.body));});
 }
 for(const data of [{parentId:child.id},{parentId:root.id},{isPosting:true},{type:'expense'}])await unchangedAfter(async()=>{const r=await patch(root,data);assert.equal(r.status,409);});
 await unchangedAfter(async()=>{assert.equal((await remove(root)).status,409);});
});
pgTest('P6 metadata rename and status preserve exact Trial Balance, General Ledger, historical snapshots and posted journal immutability',async()=>{
 let a=await create('P6-CASH'),income=await create('P6-INCOME',{type:'income'});
 let j=(await journals(prisma,'create',{postingDate:'2027-01-02',description:'P6 invariant journal',lines:[{accountId:a.id,debit:'99999999999.001'},{accountId:income.id,credit:'99999999999.001'}]},admin)).body.journal;
 j=(await journals(prisma,'post',{expectedRevision:j.revision},admin,undefined,j.id)).body.journal;
 a=await prisma.ledgerAccount.findUnique({where:{id:a.id}});const period=await prisma.accountingPeriod.findFirst();
 const finance=async()=>({journal:await prisma.journalEntry.findMany({orderBy:{id:'asc'}}),lines:await prisma.journalLine.findMany({orderBy:{id:'asc'}}),operational:await prisma.accountTransaction.findMany({orderBy:{id:'asc'}})});
 const financialBefore=await finance(),tb=await readTrialBalance(prisma,{periodId:period.id}),gl=await readGeneralLedger(prisma,{periodId:period.id,accountId:a.id});
 for(const data of [{code:'P6-FROZEN'},{type:'expense'},{parentId:income.id},{isPosting:false}])await unchangedAfter(async()=>expectError(await patch(a,data),409,'ACCOUNT_CLASSIFICATION_PROTECTED'));
 for(const [name,active]of [['اسم حساب مستخدم — SYNTHETIC',false],['اسم حساب مستخدم — SYNTHETIC',true]]){const before=a;a=(await patch(a,{name,active})).body.account;assert.equal(a.revision,before.revision+1);const h=await prisma.ledgerAccountHistory.findFirst({where:{accountId:a.id},orderBy:[{at:'desc'},{id:'desc'}]});assert.ok(h);assert.equal(a.updatedById,admin.id);assert.equal(a.changeReason,'Synthetic diagnostic edit');}
 assert.deepEqual(await finance(),financialBefore);
 const afterTb=await readTrialBalance(prisma,{periodId:period.id}),afterGl=await readGeneralLedger(prisma,{periodId:period.id,accountId:a.id});assert.deepEqual(afterTb.totals,tb.totals);
 for(const field of ['openingBalance','closingBalance','periodDebit','periodCredit','lineCount'])assert.deepEqual(afterGl[field],gl[field]);assert.equal(afterGl.periodDebit,'99999999999.001');
 await unchangedAfter(async()=>{await assert.rejects(prisma.journalEntry.update({where:{id:j.id},data:{description:'Forbidden'}}));});
 await unchangedAfter(async()=>{await assert.rejects(prisma.journalLine.deleteMany({where:{journalEntryId:j.id}}));});
});
pgTest('P6 inactive leaf and inactive ancestor reject actual posting with no partial journal, references, history or control changes',async()=>{
 const parent=await create('P6-INACTIVE-GROUP',{isPosting:false}),a=await create('P6-INACTIVE-LEAF',{parentId:parent.id}),credit=await create('P6-INACTIVE-CREDIT',{type:'income'});
 for(const target of [a,parent]){
  const current=await prisma.ledgerAccount.findUnique({where:{id:target.id}});assert.equal((await patch(current,{active:false})).status,200);
  const j=(await journals(prisma,'create',{postingDate:'2027-01-03',description:'P6 rejected inactive posting',lines:[{accountId:a.id,debit:'1.001'},{accountId:credit.id,credit:'1.001'}]},admin)).body.journal;
  await unchangedAfter(async()=>{await assert.rejects(journals(prisma,'post',{expectedRevision:j.revision},admin,undefined,j.id));});
  const inactive=await prisma.ledgerAccount.findUnique({where:{id:target.id}});assert.equal((await patch(inactive,{active:true})).status,200);
 }
});
pgTest('P6 direct account history/capability reads and every management verb enforce current role, feature, session and AC15 boundaries',async()=>{
 const a=await create('P6-AUTH');const paths=[accountUrl(a),accountUrl(a)+'/capabilities','/api/ledger-accounts/capabilities'];
 for(const [id,status]of [['anonymous',401],['cap-sales',403],['cap-pharmacist',403],['cap-manager',200],['cap-accountant',200],[admin.id,200]])for(const url of paths)assert.equal((await request(url,id)).status,status,id+' '+url);
 for(const id of ['cap-manager','cap-sales','cap-pharmacist'])for(const method of ['POST','PATCH','DELETE'])await unchangedAfter(async()=>{const r=await mutation(method==='POST'?'/api/ledger-accounts':accountUrl(a),method==='POST'?input('P6-DENIED'):{expectedRevision:a.revision,reason:'Direct unauthorized request',...(method==='PATCH'?{active:false}:{})},method,id);assert.equal(r.status,403);});
 await activate([{role:'Accountant',permission:'accounts.configure'},{role:'Admin',permission:'accounts.configure'}]);
 for(const id of [admin.id,'cap-accountant']){assert.equal((await request(accountUrl(a),id)).status,200);const cap=await request(accountUrl(a)+'/capabilities',id);assert.equal(cap.body.actions.edit.authorized,false);for(const method of ['POST','PATCH','DELETE'])await unchangedAfter(async()=>{const r=await mutation(method==='POST'?'/api/ledger-accounts':accountUrl(a),method==='POST'?input('P6-POLICY-DENIED'):{expectedRevision:a.revision,reason:'Denied configuration',...(method==='PATCH'?{active:false}:{})},method,id);assert.equal(r.status,403);});}
 await activate([{role:'Accountant',permission:'accounts.read'}]);for(const url of paths)assert.equal((await request(url,'cap-accountant')).status,403);await activate([]);
 await prisma.session.updateMany({where:{userId:'cap-expired'},data:{expiresAt:new Date('2000-01-01')}});for(const url of paths)assert.equal((await request(url,'cap-expired')).status,401);
});
pgTest('P6 simultaneous same-key account submissions commit exactly once and edit/delete contention never loses history',async()=>{
 const k=key(),body=input('P6-SAME-KEY');const results=await Promise.all([mutation('/api/ledger-accounts',body,'POST',admin.id,k),mutation('/api/ledger-accounts',body,'POST',admin.id,k)]);assert.ok(results.some(r=>r.status===201));assert.ok(results.every(r=>[201,409].includes(r.status)));const a=await prisma.ledgerAccount.findUnique({where:{code:body.code}});assert.ok(a);assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),1);const replay=await mutation('/api/ledger-accounts',body,'POST',admin.id,k);assert.equal(replay.status,201);assert.equal(replay.body.account.id,a.id);
 const races=await Promise.all([patch(a,{name:'P6 racing editor'}),remove(a)]);assert.equal(races.filter(r=>r.status===200).length,1);assert.ok(races.some(r=>[404,409].includes(r.status)));assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:a.id}}),2);
});
