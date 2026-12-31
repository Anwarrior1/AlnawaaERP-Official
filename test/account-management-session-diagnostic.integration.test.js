'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const net=require('node:net');
const {spawn,execFileSync}=require('node:child_process');
const {PrismaClient}=require('@prisma/client');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const pgBrowserTest=(name,fn)=>test(name,{skip:!process.env.ALNAWAA_TEST_DATABASE_URL?'Requires isolated PostgreSQL':!chromeAvailable&&'Requires local Chrome'},fn);
const {writeAccountingSettings:settings}=require('../lib/accounting-settings');
const {writeLedgerAccount:write,reserveLedgerAccountReference}=require('../lib/ledger-accounts');

const databaseUrl=process.env.ALNAWAA_TEST_DATABASE_URL;

const admin={id:'cap-admin',name:'Synthetic proposer'},checker={id:'cap-checker',name:'Synthetic checker'};
const password='Synthetic!'+crypto.randomBytes(18).toString('hex');
const sessions={};
let prisma,schema,server,group,leaf;
const create=async(code,extra={})=>(await write(prisma,'create',{code,name:code,type:'asset',reason:'Synthetic capability fixture',...extra},admin)).body.account;
async function request(path,id=admin.id,body,options={}){
 const method=options.method||(body?'POST':'GET');const session=sessions[id];
 const headers={...(session?{cookie:session.cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...(session&&method!=='GET'&&options.csrf!==false?{'X-CSRF-Token':session.csrfToken}:{}),...(options.key?{'Idempotency-Key':options.key}:{}),...options.headers};
 const response=await fetch(server.base+path,{method,headers,body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json(),cookie:(response.headers.get('set-cookie')||'').split(';')[0]};
}
async function startServer(url){
 const port=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port));});});
 const dataDir=fs.mkdtempSync('/private/tmp/alnawaa-capability-');let logs='';
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:url,ALNAWAA_DATA_DIR:dataDir,ALNAWAA_ALLOW_JSON_FALLBACK:'false',ALNAWAA_SECURE_COOKIES:'false',ALNAWAA_BOOTSTRAP_ADMIN_EMAIL:'',ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD:'',ALNAWAA_SESSION_SIGNING_KEY:'capability-synthetic-session-key-0123456789',ALNAWAA_BACKUP_SIGNING_KEY:'capability-synthetic-backup-key-01234567890'},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const result={base:`http://127.0.0.1:${port}`,async close(){if(child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}fs.rmSync(dataDir,{recursive:true,force:true});}};
 try{for(let i=0;i<200;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(result.base+'/api/health')).ok)return result;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Synthetic capability server startup timed out');}catch(e){await result.close();throw e;}
}

before(async()=>{
 if(!databaseUrl)return;
 const url=new URL(databaseUrl);
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));assert.notEqual(url.port,'55460');assert.match(url.pathname,/^\/alnawaa_regression_[a-z0-9_]+$/);assert.notEqual(url.pathname,'/alnawaa_dev_accounting');
 schema='phase6_session_diagnostic_'+crypto.randomBytes(10).toString('hex');url.searchParams.set('schema',schema);
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:url.toString()},stdio:'pipe'});
 prisma=new PrismaClient({datasources:{db:{url:url.toString()}}});
 await prisma.companySettings.create({data:{companyName:'Isolated account capabilities'}});
 for(const [id,role] of [[admin.id,'Admin'],[checker.id,'Admin'],['cap-accountant','Accountant'],['cap-manager','Manager'],['cap-sales','Sales'],['cap-pharmacist','Pharmacist'],['cap-revoked','Accountant'],['cap-expired','Accountant']]){
  const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
  await prisma.user.create({data:{id,name:id===admin.id?admin.name:id===checker.id?checker.name:id,role,status:'Active',email:id+'@example.org',salt,passwordHash:`scrypt$32768$8$1$${hash}`}});
 }
 await prisma.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});await settings(prisma,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Synthetic diagnostic foundation'},admin);
 const year=(await settings(prisma,'fiscal-years',{code:'WRITE-2027',startDate:'2027-01-01',endDate:'2027-12-31'},admin)).body.record;
 await settings(prisma,'periods',{fiscalYearId:year.id,code:'WRITE-JAN',startDate:'2027-01-01',endDate:'2027-01-31'},admin);
 group=await create('P5-GROUP',{isPosting:false});leaf=await create('P5-USED',{parentId:group.id});await create('P5-UNUSED');await prisma.$transaction(tx=>reserveLedgerAccountReference(tx,{accountId:leaf.id,kind:'mapping',sourceType:'synthetic',sourceId:'p5-used-fixture'},admin));
 server=await startServer(url.toString());
 for(const id of [admin.id,'cap-accountant','cap-manager','cap-sales','cap-pharmacist','cap-revoked','cap-expired']){const r=await request('/api/login','anonymous',{email:id+'@example.org',password});assert.equal(r.status,200);sessions[id]={cookie:r.cookie,csrfToken:r.body.csrfToken};}
});
after(async()=>{await server?.close();if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});




pgBrowserTest('P6 diagnostic: a late anonymous startup session check cannot hide a newly authenticated session',async t=>{
 const b=await startChrome();t.after(()=>b.close());let paused;const events=[];
 b.events(e=>{if(e.method==='Fetch.requestPaused'){if(e.params.request.url.endsWith('/api/me')){paused=e.params.requestId;events.push({event:'startup-session-paused',status:e.params.responseStatusCode});}else b.call('Fetch.continueRequest',{requestId:e.params.requestId});}if(e.method==='Network.responseReceived'&&e.params.response.url.includes('/api/'))events.push({path:new URL(e.params.response.url).pathname,status:e.params.response.status});});
 await b.call('Fetch.enable',{patterns:[{urlPattern:'*/api/me',requestStage:'Response'}]});await b.call('Page.navigate',{url:server.base});await b.wait("Boolean(document.getElementById('loginEmail'))");for(let i=0;i<200&&!paused;i++)await new Promise(r=>setTimeout(r,20));assert.ok(paused);
 await b.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(admin.id+'@example.org')};document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit()`);await b.wait("!document.getElementById('appShell').classList.contains('hidden')");events.push({event:'login-completed',appVisible:true});
 await b.call('Fetch.continueRequest',{requestId:paused});await b.call('Fetch.disable');await new Promise(r=>setTimeout(r,500));const state=await b.evaluate("({appVisible:!document.getElementById('appShell').classList.contains('hidden'),loginVisible:!document.getElementById('loginScreen').classList.contains('hidden'),userId:currentUser?.id})");
 fs.writeFileSync('docs/p2d-phase6-session-resolution/session-race-evidence.json',JSON.stringify({events,state},null,2));const shot=await b.call('Page.captureScreenshot',{format:'png'});fs.writeFileSync('docs/p2d-phase6-session-resolution/session-race.png',Buffer.from(shot.data,'base64'));assert.equal(state.appVisible,true,'An obsolete anonymous /api/me result hid the newly authenticated app');
});
