'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),net=require('node:net'),{spawn,execFileSync}=require('node:child_process'),{PrismaClient}=require('@prisma/client');
const {writeAccountingSettings:write}=require('../lib/accounting-settings');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const url=process.env.ALNAWAA_TEST_DATABASE_URL;
const pgTest=(name,fn)=>test(name,{skip:!url&&'Requires dedicated local ALNAWAA_TEST_DATABASE_URL'},fn);
const pgBrowserTest=(name,fn)=>test(name,{skip:!url ? 'Requires dedicated local ALNAWAA_TEST_DATABASE_URL' : !chromeAvailable&&'Requires local Chrome (or ALNAWAA_TEST_CHROME)'},fn);
const password='Synthetic!'+crypto.randomBytes(18).toString('hex'),actor={id:'ui-admin',name:'UI test administrator'};
let prisma,schema,pgServer,jsonServer,year,jan,feb,cash,equity,revenue;
const {writeLedgerAccount:accounts}=require('../lib/ledger-accounts'),{writeJournalEntry:journals}=require('../lib/journal-entries');
let sourceNumber=0;
async function post(date,lines,posted=true){let row=(await journals(prisma,'create',{postingDate:date,description:'Synthetic UI01B journal <safe>',source:{type:'ui01b-synthetic',id:'SOURCE-'+(++sourceNumber),snapshot:{reference:'SYNTHETIC'}},lines},actor)).body.journal;return posted?(await journals(prisma,'post',{expectedRevision:row.revision},actor,undefined,row.id)).body.journal:row;}
const tbPath=(periodId,extra={})=>'/api/financial-statements/trial-balance?'+new URLSearchParams({periodId,limit:'25',...extra});
const glPath=(periodId,accountId,extra={})=>'/api/general-ledger?'+new URLSearchParams({periodId,accountId,limit:'25',...extra});
const sessions={};
const freePort=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
async function startServer(databaseUrl) {
  const port=await freePort(),dataDir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-ui01b-api-"));let logs='';
  const child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:databaseUrl||'',ALNAWAA_DATA_DIR:dataDir,ALNAWAA_ALLOW_JSON_FALLBACK:'false',ALNAWAA_SECURE_COOKIES:'false',ALNAWAA_BOOTSTRAP_ADMIN_EMAIL:databaseUrl?'':'ui-json@example.org',ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD:databaseUrl?'':password,ALNAWAA_SESSION_SIGNING_KEY:'ui01b-synthetic-session-key-0123456789',ALNAWAA_BACKUP_SIGNING_KEY:'ui01b-synthetic-backup-key-01234567890'},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
  const server={base:`http://127.0.0.1:${port}`,async close(){if(child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}fs.rmSync(dataDir,{recursive:true,force:true});}};
  try {for(let i=0;i<200;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(server.base+'/api/health')).ok)return server;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Test server did not start: '+logs);}catch(e){await server.close();throw e;}
}
async function request(server,path,session,body){const r=await fetch(server.base+path,{method:body?'POST':'GET',headers:{...(session?{cookie:session.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};}
const login=(server,id)=>request(server,'/api/login',null,{email:id+'@example.org',password});
before(async()=>{
 jsonServer=await startServer();if(!url)return;
 const u=new URL(url);assert.ok(['127.0.0.1','localhost','[::1]'].includes(u.hostname));assert.match(u.pathname,/^\/alnawaa_regression_[a-z0-9_]+$/);
 schema='ui01b_'+crypto.randomBytes(10).toString('hex');u.searchParams.set('schema',schema);
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:u.toString()},stdio:'pipe'});
 prisma=new PrismaClient({datasources:{db:{url:u.toString()}}});await prisma.companySettings.create({data:{companyName:'Synthetic UI01B isolated verification'}});
 for(const [id,role]of[[actor.id,'Admin'],['ui-checker','Admin'],['ui-accountant','Accountant'],['ui-manager','Manager'],['ui-sales','Sales']]){
  const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
  await prisma.user.create({data:{id,name:id,role,status:'Active',email:id+'@example.org',salt,passwordHash:`scrypt$32768$8$1$${hash}`,createdAt:new Date()}});
 }
 await prisma.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});
 await write(prisma,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Synthetic UI01B'},actor);
 year=(await write(prisma,'fiscal-years',{code:'UI-2027',startDate:'2027-01-01',endDate:'2027-12-31'},actor)).body.record;
 for(const [code,start,end]of[['JAN','2027-01-01','2027-01-31'],['FEB','2027-02-01','2027-02-28']]){const p=(await write(prisma,'periods',{fiscalYearId:year.id,code,startDate:start,endDate:end},actor)).body.record;if(code==='JAN')jan=p;else feb=p;}
 const make=async(code,name,type,extra={})=>(await accounts(prisma,'create',{code,name,type,reason:'Synthetic UI01B chart',...extra},actor)).body.account;
 const parent=await make('0000','Parent excluded from totals','asset',{isPosting:false});
 cash=await make('1000','Cash — نقدية <safe>','asset',{parentId:parent.id});
 for(let i=0;i<26;i++)await make(String(2000+i),'Synthetic account '+i,'asset');
 equity=await make('3000','Opening equity','equity');revenue=await make('4000','Revenue','income');
 const lines=[];for(let i=0;i<100;i++)lines.push({accountId:cash.id,debit:'99999999999.999'},{accountId:equity.id,credit:'99999999999.999'});
 await post('2027-01-01',lines);
 let original;for(let i=0;i<28;i++)original=await post('2027-02-01',[{accountId:cash.id,debit:'1.001'},{accountId:revenue.id,credit:'1.001'}]);
 await journals(prisma,'reverse',{expectedRevision:original.revision,reason:'Synthetic reversal',postingDate:'2027-02-02'},actor,undefined,original.id);
 await post('2027-02-01',[{accountId:cash.id,debit:'500'},{accountId:revenue.id,credit:'500'}],false);
 cash=await prisma.ledgerAccount.findUnique({where:{id:cash.id}});
 await accounts(prisma,'update',{active:false,expectedRevision:cash.revision,reason:'Historical inactive account remains readable'},actor,undefined,cash.id);
 await write(prisma,'lock',{id:feb.id,reason:'Read locked-period history'},actor);
 pgServer=await startServer(u.toString());for(const id of [actor.id,'ui-accountant','ui-manager','ui-sales']){sessions[id]=await login(pgServer,id);assert.equal(sessions[id].status,200);}
});
after(async()=>{await pgServer?.close();await jsonServer?.close();if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});
pgTest('UI01B real API full totals exclude parents/drafts, include opening and reversals, remain exact across pages',async()=>{
 const first=await request(pgServer,tbPath(feb.id),sessions[actor.id]);assert.equal(first.status,200,JSON.stringify(first.body));const r=first.body;
 assert.equal(r.rows.length,25);assert.ok(r.nextCursor);assert.equal(r.period.status,'locked');
 assert.deepEqual(r.totals.trialBalance,{openingDebit:'9999999999999.900',openingCredit:'9999999999999.900',periodDebit:'29.029',periodCredit:'29.029',closingDebit:'10000000000026.927',closingCredit:'10000000000026.927',differences:{opening:'0.000',movement:'0.000',closing:'0.000'},balanced:true});
 const second=(await request(pgServer,tbPath(feb.id,{cursor:r.nextCursor}),sessions[actor.id])).body;assert.equal(second.rows.length,4);assert.deepEqual(second.totals,r.totals);assert.equal(second.nextCursor,null);
 assert.ok([...r.rows,...second.rows].every(x=>x.account.code!=='0000'));assert.equal(r.rows[0].account.active,false);
 assert.ok(r.warnings.includes('financial-statement-policy-unconfigured'));
 const ledger=(await request(pgServer,glPath(feb.id,cash.id),sessions[actor.id])).body;assert.equal(ledger.lineCount,'29');assert.equal(ledger.openingBalance.debit,'9999999999999.900');assert.equal(ledger.closingBalance.debit,'10000000000026.927');assert.equal(ledger.lines.length,25);assert.equal(ledger.lines[0].runningBalance.debit,'10000000000000.901');
 const rest=(await request(pgServer,glPath(feb.id,cash.id,{cursor:ledger.nextCursor}),sessions[actor.id])).body;assert.equal(rest.lines.length,4);assert.equal(rest.lines.at(-1).runningBalance.debit,ledger.closingBalance.debit);assert.ok(rest.lines.some(x=>x.originalJournalHref));assert.equal(new Set([...ledger.lines,...rest.lines].map(x=>x.id)).size,29);
 assert.equal((await request(pgServer,tbPath(jan.id,{cursor:r.nextCursor}),sessions[actor.id])).status,400);
 assert.equal((await request(pgServer,glPath(jan.id,cash.id,{cursor:ledger.nextCursor}),sessions[actor.id])).status,400);
});
pgTest('UI01B API authorization preserves Manager ceiling and repeated reports do not mutate journals, audit or operational rows',async()=>{
 for(const path of [tbPath(feb.id),glPath(feb.id,cash.id)]){assert.equal((await request(pgServer,path)).status,401);assert.equal((await request(pgServer,path,sessions['ui-sales'])).status,403);assert.equal((await request(pgServer,path,sessions['ui-accountant'])).status,200);}
 assert.equal((await request(pgServer,tbPath(feb.id),sessions['ui-manager'])).status,403);
 const snapshot=async()=>JSON.stringify({journals:await prisma.journalEntry.findMany({include:{lines:true},orderBy:{id:'asc'}}),audit:await prisma.accountingAuditEvent.findMany({orderBy:{id:'asc'}}),settings:await prisma.accountingSettings.findMany(),periods:await prisma.accountingPeriod.findMany(),policies:await prisma.automaticPostingPolicy.count(),operations:await prisma.automaticOperation.count(),sales:await prisma.sale.count(),purchases:await prisma.purchase.count(),expenses:await prisma.expense.count(),salaries:await prisma.salaryPayment.count(),transactions:await prisma.accountTransaction.count()},(key,value)=>typeof value==='bigint'?String(value):value);
 const before=await snapshot();await request(pgServer,tbPath(feb.id),sessions[actor.id]);await request(pgServer,glPath(feb.id,cash.id),sessions[actor.id]);assert.equal(await snapshot(),before);assert.equal(await prisma.automaticPostingPolicy.count(),0);
});

async function browserLogin(browser,server,id) {
  await browser.call('Page.navigate',{url:server.base});
  await browser.wait("document.readyState === 'complete' && Boolean(document.getElementById('loginEmail'))");
  await browser.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(id+'@example.org')};document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit();`);
  await browser.wait("!document.getElementById('appShell').classList.contains('hidden')");
}
const click=(browser,id)=>browser.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const read=(browser,id)=>browser.evaluate(`document.getElementById(${JSON.stringify(id)}).textContent`);
async function openPosted(browser,server=pgServer,id=actor.id){await browserLogin(browser,server,id);await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");await click(browser,'accountingPostedTab');await browser.wait("document.getElementById('accountingPeriod').options.length===3");}
async function choosePeriod(browser,id){await browser.evaluate(`(()=>{const period=document.getElementById('accountingPeriod');period.value=${JSON.stringify(id)};period.dispatchEvent(new Event('change'));})()`);}
pgBrowserTest('UI01B Chrome overview/TB/GL show exact server totals, same-period drill-down, cursor running balances and accessible paging',async t=>{
 const browser=await startChrome();t.after(()=>browser.close());const errors=[],requests=[];
 browser.events(e=>{if(e.method==='Runtime.exceptionThrown')errors.push(e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text);if(e.method==='Network.requestWillBeSent')requests.push(e.params.request);});
 await browser.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await browserLogin(browser,pgServer,actor.id);const start=requests.length;
 for(const feature of ['accounting','banking','sales','purchases','payroll','reports']){await browser.evaluate(`document.querySelector('.nav-item[data-view=${feature}]').click()`);assert.ok(await browser.evaluate(`document.getElementById('${feature}View').classList.contains('active')`));}
 assert.equal(requests.slice(start).filter(r=>/accounting-settings|financial-statements|general-ledger/.test(r.url)).length,0);
 await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");await click(browser,'accountingPostedTab');await browser.wait("document.getElementById('accountingPeriod').options.length===3");
 assert.equal(requests.slice(start).filter(r=>r.url.includes('/api/financial-statements')).length,0);
 await choosePeriod(browser,feb.id);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");
 assert.match(await read(browser,'postedOverview'),/LYD 9,999,999,999,999\.900/);assert.match(await read(browser,'postedOverview'),/LYD 10,000,000,000,026\.927/);assert.match(await read(browser,'postedOverview'),/Debits equal credits/);assert.match(await read(browser,'postedOverview'),/unconfigured/);
 assert.match(await read(browser,'postedPeriodScope'),/FEB.*Locked/);const footer=await read(browser,'postedTrialTotals');
 await browser.evaluate("document.getElementById('postedTrialNext').focus()");await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===4");assert.equal(await read(browser,'postedTrialTotals'),footer);assert.equal(await browser.evaluate('document.activeElement.id'),'postedTrialPrevious');
 await click(browser,'postedTrialPrevious');await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");
 await click(browser,'postedAccountLink-'+cash.id);await browser.wait("document.querySelectorAll('#postedLedgerRows tr').length===25");
 assert.equal(await browser.evaluate('document.activeElement.id'),'postedLedgerHeading');assert.equal(await browser.evaluate("document.getElementById('postedAccount').value"),cash.id);
 assert.match(await read(browser,'postedLedgerSummary'),/10,000,000,000,026\.927/);assert.match(await read(browser,'postedLedgerRows'),/SOURCE-/);assert.equal(await browser.evaluate("document.querySelector('#postedLedgerRows bdi').dir"),'ltr');
 assert.equal(await browser.evaluate("document.querySelector('#postedTrialRows script')!==null"),false);assert.match(await read(browser,'postedTrialRows'),/<safe>/);
 const summary=await browser.evaluate("document.querySelector('#postedLedgerSummary .accounting-ledger-balances').textContent");await click(browser,'postedLedgerNext');await browser.wait("document.querySelectorAll('#postedLedgerRows tr').length===4");assert.equal(await browser.evaluate("document.querySelector('#postedLedgerSummary .accounting-ledger-balances').textContent"),summary);assert.match(await read(browser,'postedLedgerRows'),/Reversal of original/);assert.match(await read(browser,'postedLedgerRows'),/10,000,000,000,026\.927/);
 const ledgerRequests=requests.filter(r=>r.url.includes('/api/general-ledger?'));assert.ok(ledgerRequests.every(r=>new URL(r.url).searchParams.get('periodId')===feb.id));
 await click(browser,'languageToggle');assert.equal(await browser.evaluate('document.documentElement.dir'),'rtl');assert.equal(await read(browser,'postedTrialHeading'),'ميزان المراجعة');assert.match(await read(browser,'postedOverview'),/د.ل 10,000,000,000,026\.927/);
 await browser.evaluate('render()');assert.equal(await browser.evaluate("document.querySelector('label[for=postedAccount]').textContent"),'الحساب');
 await click(browser,'themeToggle');assert.equal(await browser.evaluate("document.body.classList.contains('theme-dark')"),false);
 await browser.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const widths=await browser.evaluate("[...document.querySelectorAll('#postedReportContent .accounting-report-table')].map(p=>({client:p.clientWidth,scroll:p.scrollWidth,parent:p.parentElement.clientWidth}))");assert.equal(widths.length,2);assert.ok(widths.every(w=>w.client>0 && w.client<=w.parent && w.scroll>w.client),JSON.stringify(widths));
 await browser.evaluate("document.getElementById('postedTrialHeading').scrollIntoView()");await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01b-mobile-ar.png',Buffer.from(r.data,'base64')));
 await click(browser,'languageToggle');await click(browser,'themeToggle');await browser.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});await browser.evaluate("document.getElementById('postedOverviewHeading').scrollIntoView()");await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01b-overview-en.png',Buffer.from(r.data,'base64')));
 await browser.evaluate("document.getElementById('postedLedgerHeading').scrollIntoView()");await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01b-ledger-en.png',Buffer.from(r.data,'base64')));
 const before=ledgerRequests.length;await choosePeriod(browser,jan.id);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25 && document.getElementById('postedPeriodScope').textContent.includes('JAN')");assert.equal(await browser.evaluate("document.getElementById('postedLedgerSummary').hidden"),true);assert.equal(await browser.evaluate("document.getElementById('postedAccount').value"),'');
 assert.equal(requests.filter(r=>r.url.includes('/api/general-ledger?')).length,before);assert.ok(requests.slice(start).filter(r=>r.url.includes('/api/')).every(r=>r.method==='GET'));assert.deepEqual(errors,[]);
});
pgBrowserTest('UI01B Chrome Manager denial clears posted figures without weakening operational Accounting access',async t=>{
 const browser=await startChrome();t.after(()=>browser.close());await openPosted(browser,pgServer,'ui-manager');await choosePeriod(browser,feb.id);await browser.wait("!document.getElementById('postedTrialRetry').hidden");assert.match(await read(browser,'postedTrialStatus'),/permission/);assert.equal(await browser.evaluate("document.getElementById('postedOverview').hidden"),true);assert.equal(await read(browser,'postedTrialTotals'),'');
});
pgBrowserTest('UI01B Chrome preserves the current keyboard target when a pending ledger response completes',async t=>{
 const browser=await startChrome();t.after(()=>browser.close());await openPosted(browser);await choosePeriod(browser,feb.id);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");
 let paused;browser.events(e=>{if(e.method==='Fetch.requestPaused')paused=e.params.requestId;});
 await browser.call('Fetch.enable',{patterns:[{urlPattern:'*/api/general-ledger*',requestStage:'Request'}]});
 await click(browser,'postedAccountLink-'+cash.id);
 const target=await browser.evaluate("document.querySelectorAll('#postedTrialRows button')[1].id");await browser.evaluate(`document.getElementById(${JSON.stringify(target)}).focus()`);
 for(let i=0;i<100&&!paused;i++)await new Promise(r=>setTimeout(r,20));assert.ok(paused);await browser.call('Fetch.continueRequest',{requestId:paused});
 await browser.wait("document.querySelectorAll('#postedLedgerRows tr').length===25");assert.equal(await browser.evaluate('document.activeElement.id'),target);await browser.call('Fetch.disable');
});
pgBrowserTest('UI01B Chrome shows real empty-chart server totals without invented balances',async t=>{
 const emptySchema='ui01b_empty_'+crypto.randomBytes(8).toString('hex'),u=new URL(url);u.searchParams.set('schema',emptySchema);
 let empty,server,browser;
 t.after(async()=>{await browser?.close();await server?.close();if(empty){await empty.$executeRawUnsafe(`DROP SCHEMA "${emptySchema}" CASCADE`);await empty.$disconnect();}});
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:u.toString()},stdio:'pipe'});empty=new PrismaClient({datasources:{db:{url:u.toString()}}});
 await empty.companySettings.create({data:{companyName:'Synthetic empty accounting'}});const user=await prisma.user.findUnique({where:{id:actor.id}});await empty.user.create({data:user});
 await empty.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});await write(empty,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Empty fixture'},actor);
 const fy=(await write(empty,'fiscal-years',{code:'EMPTY',startDate:'2027-01-01',endDate:'2027-12-31'},actor)).body.record;
 const p=(await write(empty,'periods',{fiscalYearId:fy.id,code:'EMPTY-ALL',startDate:'2027-01-01',endDate:'2027-12-31'},actor)).body.record;
 server=await startServer(u.toString());browser=await startChrome();await browserLogin(browser,server,actor.id);await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");await click(browser,'accountingPostedTab');await browser.wait("document.getElementById('accountingPeriod').options.length===2");await choosePeriod(browser,p.id);
 await browser.wait("document.getElementById('postedTrialRows').textContent.includes('No posting accounts')");assert.match(await read(browser,'postedOverview'),/no opening balances/);assert.match(await read(browser,'postedOverview'),/Debits equal credits/);assert.equal(await browser.evaluate("document.getElementById('postedAccount').disabled"),true);assert.equal(await empty.journalEntry.count(),0);
});
pgBrowserTest('UI01B Chrome clears figures on read failures, resets invalid cursors and displays an empty account ledger',async t=>{
 const browser=await startChrome();t.after(()=>browser.close());await openPosted(browser);await choosePeriod(browser,feb.id);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");
 await browser.evaluate("(()=>{const p=document.getElementById('postedAccount');p.value=[...p.options].find(option=>option.textContent.startsWith('2000 ')).value;p.dispatchEvent(new Event('change'));})()");await browser.wait("document.getElementById('postedLedgerRows').textContent.includes('No posted journal movements')");
 let paused=[];browser.events(e=>{if(e.method==='Fetch.requestPaused')paused.push(e.params.requestId);});
 await browser.call('Fetch.enable',{patterns:[{urlPattern:'*/api/financial-statements/trial-balance*',requestStage:'Request'}]});
 const release=async(status)=>{for(let i=0;i<100&&!paused.length;i++)await new Promise(r=>setTimeout(r,20));assert.ok(paused.length);const requestId=paused.shift();if(status===200)await browser.call('Fetch.continueRequest',{requestId});else await browser.call('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify({error:'Synthetic read failure'})).toString('base64')});};
 await click(browser,'postedTrialNext');assert.match(await read(browser,'postedTrialStatus'),/Loading/);await release(400);await browser.wait("document.getElementById('postedTrialStatus').textContent.includes('cursor')");assert.equal(await read(browser,'postedTrialTotals'),'');
 await click(browser,'postedTrialRetry');await release(200);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");assert.equal(await browser.evaluate("document.getElementById('postedTrialPrevious').disabled"),true);
 await click(browser,'postedRefresh');await release(503);await browser.wait("document.getElementById('postedTrialStatus').textContent.includes('PostgreSQL')");assert.equal(await browser.evaluate("document.getElementById('postedOverview').hidden"),true);
 await click(browser,'postedTrialRetry');await release(403);await browser.wait("document.getElementById('postedTrialStatus').textContent.includes('permission')");assert.equal(await browser.evaluate("document.getElementById('postedAccount').disabled"),false);await browser.call('Fetch.disable');
});
pgTest('UI01B current AC15 read denials remain enforced for statements and ledger',async()=>{
 const controls=require('../lib/accounting-controls-write').writeAccountingControls;
 const p=(await controls(prisma,'propose-policy',{denials:[{role:'Accountant',permission:'financial-statements.read'},{role:'Accountant',permission:'reports.read'}],reason:'Synthetic read authorization boundary'},actor)).body.policy;
 await controls(prisma,'activate-policy',{expectedRevision:p.revision,reason:'Independent synthetic read policy'},{id:'ui-checker',name:'ui-checker'},undefined,p.id);
 for(const path of [tbPath(feb.id),glPath(feb.id,cash.id)]){assert.equal((await request(pgServer,path,sessions['ui-accountant'])).status,403);assert.equal((await request(pgServer,path,sessions[actor.id])).status,200);}
 assert.equal(await prisma.automaticPostingPolicy.count(),0);
});
pgBrowserTest('UI01B Chrome retains keyboard focus on a journal reference during independent Trial Balance paging',async t=>{
 const browser=await startChrome();t.after(()=>browser.close());await openPosted(browser);await choosePeriod(browser,feb.id);await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===25");await click(browser,'postedAccountLink-'+cash.id);await browser.wait("document.querySelectorAll('#postedLedgerRows tr').length===25");
 let paused;browser.events(e=>{if(e.method==='Fetch.requestPaused')paused=e.params.requestId;});await browser.call('Fetch.enable',{patterns:[{urlPattern:'*/api/financial-statements/trial-balance*',requestStage:'Request'}]});await click(browser,'postedTrialNext');
 const journalButtonId=await browser.evaluate("document.querySelector('#postedLedgerRows button[id^=postedJournal-]').id");await browser.evaluate("document.querySelector('#postedLedgerRows button[id^=postedJournal-]').focus()");
 for(let i=0;i<100&&!paused;i++)await new Promise(r=>setTimeout(r,20));assert.ok(paused);await browser.call('Fetch.continueRequest',{requestId:paused});await browser.wait("document.querySelectorAll('#postedTrialRows tr').length===4");assert.equal(await browser.evaluate("document.activeElement.id"),journalButtonId);await browser.call('Fetch.disable');
});

test('Ledger routes reject unauthenticated direct access and require PostgreSQL after login', async () => {
 const admin = await login(jsonServer, 'ui-json');
 assert.equal(admin.status, 200);
 const ledger = glPath('period', 'account');
 for (const path of [ledger, '/api/general-ledger/options', ledger.replace('/api/', '/api/financial-statements/')]) {
   assert.equal((await request(jsonServer, path)).status, 401, path);
   assert.equal((await request(jsonServer, path, admin)).status, 503, path);
 }
});

pgTest('Ledger HTTP reads enforce independent AC15 grants, role ceilings and company scope', async () => {
 const controls = require('../lib/accounting-controls-write').writeAccountingControls;
 const canonical = glPath(feb.id, cash.id);
 const options = '/api/general-ledger/options';
 const alias = canonical.replace('/api/', '/api/financial-statements/');
 const trial = tbPath(feb.id);
 const paths = [canonical, options, alias, trial, '/api/ledger-accounts'];
 const statuses = async id => Promise.all(paths.map(async path => (await request(pgServer,path,sessions[id])).status));
 const activate = async permissions => {
   const {body:{policy}} = await controls(prisma, 'propose-policy', {
     denials:permissions.map(permission => ({role:'Accountant',permission})), reason:'Synthetic ledger read separation',
   }, actor);
   await controls(prisma,'activate-policy',{expectedRevision:policy.revision,reason:'Independent synthetic approval'},{id:'ui-checker',name:'ui-checker'},undefined,policy.id);
 };
 await activate(['reports.read']);
 assert.deepEqual(await statuses('ui-accountant'), [403,403,403,200,200]);
 await activate(['financial-statements.read','accounts.read']);
 assert.deepEqual(await statuses('ui-accountant'), [200,200,403,403,403]);
 assert.deepEqual(await statuses(actor.id), [200,200,200,200,200]);
 assert.deepEqual(await statuses('ui-manager'), [200,200,403,403,200]);
 assert.deepEqual(await statuses('ui-sales'), [403,403,403,403,403]);
 const directory = await request(pgServer, options, sessions['ui-accountant']);
 const persistedCash = await prisma.ledgerAccount.findUniqueOrThrow({
   where: { id: cash.id }, select: { id: true, code: true, name: true, active: true },
 });
 assert.equal(persistedCash.active, false);
 assert.deepEqual(directory.body.accounts.find(account => account.id === cash.id), persistedCash);
 assert.ok(directory.body.accounts.every(account => Object.keys(account).sort().join(',') === 'active,code,id,name'));
 assert.equal((await request(pgServer, options+'?companyId=other', sessions['ui-accountant'])).status,400);
 assert.equal((await request(pgServer, glPath(feb.id,cash.id,{companyId:'other'}), sessions['ui-accountant'])).status,400);
 await activate(['settings.read']);
 assert.equal((await request(pgServer, '/api/accounting-settings/calendar', sessions['ui-accountant'])).status,403);
 assert.deepEqual(await statuses('ui-accountant'), [200,200,200,200,200]);
 await activate([]);
});
