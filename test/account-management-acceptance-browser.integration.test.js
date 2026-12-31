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
 schema='phase6_browser_'+crypto.randomBytes(10).toString('hex');url.searchParams.set('schema',schema);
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
async function browser(t,id=admin.id){const b=await startChrome();t.after(()=>b.close());await b.call('Page.navigate',{url:server.base});await b.wait("Boolean(document.getElementById('loginEmail'))");await b.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(id+'@example.org')};document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit()`);await b.wait("!document.getElementById('appShell').classList.contains('hidden')");await b.evaluate("document.querySelector('[data-view=accounting]').click();document.getElementById('accountingPostedTab').click();document.getElementById('accountingChartButton').click()");await b.wait("document.querySelectorAll('#chartTree button').length>=3");return b;}
const click=(b,id)=>b.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const fill=(b,id,value)=>b.evaluate(`{const el=document.getElementById(${JSON.stringify(id)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}`);
const save=async b=>{await click(b,'accountManagementSave');await b.wait("!document.getElementById('accountManagementDialog').open");};

pgBrowserTest('P6 Chrome validates and retains rejected form input across both locales, both themes and three widths before an explicit safe retry',async t=>{
 const b=await browser(t),requests=[],statuses=[],errors=[];b.events(e=>{if(e.method==='Network.requestWillBeSent'&&e.params.request.url.endsWith('/api/ledger-accounts')&&e.params.request.method==='POST')requests.push(e.params.request.postData);if(e.method==='Network.responseReceived'&&e.params.response.url.endsWith('/api/ledger-accounts'))statuses.push(e.params.response.status);if(e.method==='Runtime.exceptionThrown')errors.push(e.params.exceptionDetails.text);});
 await b.wait("Boolean(document.getElementById('accountAdd'))");await click(b,'accountAdd');await b.wait("document.getElementById('accountManagementDialog').open");await fill(b,'accountManage-code','P5-UNUSED');await fill(b,'accountManage-name','SYNTHETIC محفوظ — proposed name');
 await click(b,'accountManagementSave');assert.equal(await b.evaluate("document.getElementById('accountManage-reason').validity.valueMissing"),true);assert.equal(requests.length,0);
 await fill(b,'accountManage-reason','P6 explicit duplicate validation');await click(b,'accountManagementSave');await b.wait("Boolean(document.getElementById('accountManagementReconcile'))");assert.ok(statuses.includes(409));assert.equal(requests.length,1);assert.equal(await prisma.ledgerAccount.count({where:{code:'P5-UNUSED'}}),1);
 assert.equal(await b.evaluate("document.getElementById('accountManage-name').value"),'SYNTHETIC محفوظ — proposed name');assert.equal(await b.evaluate("document.getElementById('accountManage-reason').value"),'P6 explicit duplicate validation');
 for(const width of [390,768,1440])for(const lang of ['ar','en'])for(const dark of [false,true]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width===390});await b.evaluate(`if(currentLanguage!==${JSON.stringify(lang)})document.getElementById('accountManagementLanguage').click();if(document.body.classList.contains('theme-dark')!==${dark})document.getElementById('accountManagementTheme').click();`);await b.evaluate("Promise.all([document.fonts.ready,...document.getElementById('accountManagementDialog').getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))])");
  assert.equal(await b.evaluate('document.documentElement.dir'),lang==='ar'?'rtl':'ltr');assert.equal(await b.evaluate("document.getElementById('accountManage-name').value"),'SYNTHETIC محفوظ — proposed name');assert.ok(await b.evaluate("{const r=document.getElementById('accountManagementDialog').getBoundingClientRect();r.x>=0&&r.right<=innerWidth+1}"));
  if(lang==='ar')assert.match(await b.evaluate("getComputedStyle(document.getElementById('accountManage-name')).fontFamily"),/Cairo/);
  const shot=await b.call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(`docs/p2d-phase6/rejected-${lang}-${dark?'dark':'light'}-${width}.png`,Buffer.from(shot.data,'base64'));
 }
 await click(b,'accountManagementReconcile');await fill(b,'accountManage-code','P6-BROWSER-SAFE-RETRY');await save(b);const row=await prisma.ledgerAccount.findUnique({where:{code:'P6-BROWSER-SAFE-RETRY'}});assert.ok(row);assert.equal(row.name,'SYNTHETIC محفوظ — proposed name');assert.equal(await prisma.ledgerAccountHistory.count({where:{accountId:row.id}}),1);assert.equal(await prisma.journalEntry.count(),0);assert.equal(await prisma.accountTransaction.count(),0);assert.deepEqual(errors,[]);
});
