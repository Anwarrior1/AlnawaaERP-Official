'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),net=require('node:net'),{spawn,execFileSync}=require('node:child_process'),{PrismaClient}=require('@prisma/client');
const {readAccountingSettings,writeAccountingSettings:write}=require('../lib/accounting-settings');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const browserTest=(name,fn)=>test(name,{skip:!chromeAvailable&&'Requires local Chrome (or ALNAWAA_TEST_CHROME)'},fn);
const url=process.env.ALNAWAA_TEST_DATABASE_URL;
const pgTest=(name,fn)=>test(name,{skip:!url&&'Requires dedicated local ALNAWAA_TEST_DATABASE_URL'},fn);
const pgBrowserTest=(name,fn)=>test(name,{skip:!url ? 'Requires dedicated local ALNAWAA_TEST_DATABASE_URL' : !chromeAvailable&&'Requires local Chrome (or ALNAWAA_TEST_CHROME)'},fn);
const password='Synthetic!'+crypto.randomBytes(18).toString('hex'),actor={id:'ui-admin',name:'UI test administrator'};
let prisma,schema,pgServer,jsonServer,year;
const sessions={};
const freePort=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
async function startServer(databaseUrl) {
  const port=await freePort(),dataDir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-ui01a-api-"));let logs='';
  const child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:databaseUrl||'',ALNAWAA_DATA_DIR:dataDir,ALNAWAA_ALLOW_JSON_FALLBACK:'false',ALNAWAA_SECURE_COOKIES:'false',ALNAWAA_BOOTSTRAP_ADMIN_EMAIL:databaseUrl?'':'ui-json@example.org',ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD:databaseUrl?'':password,ALNAWAA_SESSION_SIGNING_KEY:'ui01a-synthetic-session-key-0123456789',ALNAWAA_BACKUP_SIGNING_KEY:'ui01a-synthetic-backup-key-01234567890'},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
  const server={base:`http://127.0.0.1:${port}`,async close(){if(child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}fs.rmSync(dataDir,{recursive:true,force:true});}};
  try {for(let i=0;i<200;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(server.base+'/api/health')).ok)return server;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Test server did not start: '+logs);}catch(e){await server.close();throw e;}
}
async function request(server,path,session,body){const r=await fetch(server.base+path,{method:body?'POST':'GET',headers:{...(session?{cookie:session.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};}
const login=(server,id)=>request(server,'/api/login',null,{email:id+'@example.org',password});
before(async()=>{
  jsonServer=await startServer();
  if(!url)return;
  const u=new URL(url);assert.ok(['127.0.0.1','localhost','[::1]'].includes(u.hostname));assert.match(u.pathname,/^\/alnawaa_regression_[a-z0-9_]+$/);
  schema='ui01a_'+crypto.randomBytes(10).toString('hex');u.searchParams.set('schema',schema);
  execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:u.toString()},stdio:'pipe'});
  prisma=new PrismaClient({datasources:{db:{url:u.toString()}}});
  await prisma.companySettings.create({data:{companyName:'Isolated UI01A'}});
  for(const [id,role] of [[actor.id,'Admin'],['ui-checker','Admin'],['ui-accountant','Accountant'],['ui-sales','Sales']]){
    const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
    await prisma.user.create({data:{id,name:id,role,status:'Active',email:id+'@example.org',salt,passwordHash:`scrypt$32768$8$1$${hash}`,createdAt:new Date()}});
  }
  await prisma.migrationState.create({data:{key:'postgres_import_validated',active:true,value:{test:true}}});
  pgServer=await startServer(u.toString());
  for(const id of [actor.id,'ui-accountant','ui-sales']){sessions[id]=await login(pgServer,id);assert.equal(sessions[id].status,200);}
});
after(async()=>{await pgServer?.close();await jsonServer?.close();if(prisma){await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await prisma.$disconnect();}});
test('UI01A calendar preserves JSON-storage 503 and authenticated access',async()=>{
  const s=await login(jsonServer,'ui-json');assert.equal(s.status,200);
  assert.equal((await request(jsonServer,'/api/accounting-settings/calendar',s)).status,503);
  assert.equal((await request(jsonServer,'/api/accounting-settings/calendar')).status,401);
});
pgTest('UI01A unconfigured calendar is honest; anonymous and sales access is denied',async()=>{
  const result=await request(pgServer,'/api/accounting-settings/calendar',sessions[actor.id]);assert.equal(result.status,200);assert.equal(result.body.status,'unconfigured');assert.equal(result.body.settings,null);assert.deepEqual(result.body.fiscalYears.items,[]);
  assert.equal((await request(pgServer,'/api/accounting-settings/calendar')).status,401);
  assert.equal((await request(pgServer,'/api/accounting-settings/calendar',sessions['ui-sales'])).status,403);
  assert.equal((await request(pgServer,'/api/accounting-settings/calendar',sessions['ui-accountant'])).status,200);
});
pgTest('UI01A configured calendar handles empty years and periods, then locked/open bounded pagination',async()=>{
  await write(prisma,'configure',{cutoverDate:'2027-01-01',effectiveDate:'2027-01-01',reason:'Synthetic UI calendar'},actor);
  let r=(await request(pgServer,'/api/accounting-settings/calendar',sessions[actor.id])).body;assert.equal(r.status,'configured');assert.equal(r.selectedFiscalYear,null);
  for(let y=2027;y<=2047;y++)year=(await write(prisma,'fiscal-years',{code:'UI-'+y,startDate:`${y}-01-01`,endDate:`${y}-12-31`},actor)).body.record;
  r=(await request(pgServer,'/api/accounting-settings/calendar',sessions[actor.id])).body;assert.equal(r.selectedFiscalYear.id,year.id);assert.deepEqual(r.periods.items,[]);
  for(let d=1;d<=24;d++)await write(prisma,'periods',{fiscalYearId:year.id,code:`UI-P${String(d).padStart(2,'0')}`,startDate:`2047-01-${String(d).padStart(2,'0')}`,endDate:`2047-01-${String(d).padStart(2,'0')}`},actor);
  const p=await prisma.accountingPeriod.findFirst({orderBy:{startDate:'asc'}});await write(prisma,'lock',{id:p.id,reason:'Synthetic read-only locked period'},actor);
  r=(await request(pgServer,'/api/accounting-settings/calendar',sessions[actor.id])).body;
  assert.equal(r.fiscalYears.items.length,20);assert.equal(r.periods.items.length,20);assert.equal(r.periods.items[0].status,'locked');assert.equal(r.periods.items[1].status,'open');assert.ok(r.fiscalYears.nextCursor);assert.ok(r.periods.nextCursor);
  const next=(await request(pgServer,'/api/accounting-settings/calendar?'+new URLSearchParams({fiscalYearId:year.id,yearCursor:r.fiscalYears.nextCursor,periodCursor:r.periods.nextCursor}),sessions[actor.id])).body;
  assert.equal(next.fiscalYears.items.length,1);assert.equal(next.periods.items.length,4);assert.equal(next.periods.nextCursor,null);assert.equal(next.fiscalYears.nextCursor,null);
  assert.equal(new Set([...r.periods.items,...next.periods.items].map(p=>p.id)).size,24);
  for(const q of ['limit=51','limit=1&limit=2','policyVersions=true','yearCursor=bad','fiscalYearId=missing','periodCursor='+r.periods.nextCursor])assert.ok([400,404].includes((await request(pgServer,'/api/accounting-settings/calendar?'+q,sessions[actor.id])).status));
});
pgTest('UI01A calendar preserves the legacy contract and cannot change financial/configuration/audit records',async()=>{
  const before=JSON.stringify(await readAccountingSettings(prisma));
  const old=await request(pgServer,'/api/accounting-settings',sessions[actor.id]);assert.equal(old.status,200);assert.deepEqual(old.body,JSON.parse(before));
  const tables=['journalEntry','journalLine','automaticPostingPolicy','automaticOperation','sale','purchase','expense','salaryPayment','accountTransaction'];
  const available=tables;
  assert.ok(available.every(name=>prisma[name]),'Every protected model must be checked');
  const counts=await Promise.all(available.map(name=>prisma[name].count()));
  const auditBefore=await prisma.accountingAuditEvent.count();
  await Promise.all(Array.from({length:5},()=>request(pgServer,'/api/accounting-settings/calendar?limit=2',sessions[actor.id])));
  assert.equal(JSON.stringify(await readAccountingSettings(prisma)),before);
  assert.deepEqual(await Promise.all(available.map(name=>prisma[name].count())),counts);assert.ok(counts.every(n=>n===0));assert.equal(await prisma.accountingAuditEvent.count(),auditBefore);
});
async function browserLogin(browser,server,id) {
  await browser.call('Page.navigate',{url:server.base});
  await browser.wait("document.readyState === 'complete' && typeof checkSession === 'function' && Boolean(document.getElementById('loginEmail'))");
  await browser.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(id+'@example.org')};document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit();`);
  await browser.wait("!document.getElementById('appShell').classList.contains('hidden')");
}
const click=(browser,id)=>browser.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const read=(browser,id)=>browser.evaluate(`document.getElementById(${JSON.stringify(id)}).textContent`);
browserTest('UI01A real Chrome shows PostgreSQL-unavailable state and retries safely on JSON storage',async t=>{
  const browser=await startChrome();t.after(()=>browser.close());
  await browserLogin(browser,jsonServer,'ui-json');
  await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");
  assert.equal(await browser.evaluate("document.getElementById('accountingPostedPanel').hidden"),true);
  await click(browser,'accountingPostedTab');await browser.wait("!document.getElementById('accountingCalendarRetry').hidden");
  assert.match(await read(browser,'accountingCalendarStatus'),/PostgreSQL/);
  assert.equal(await browser.evaluate("document.getElementById('accountingCalendarMetadata').hidden"),true);
  await click(browser,'accountingCalendarRetry');await browser.wait("!document.getElementById('accountingCalendarRetry').hidden");assert.match(await read(browser,'accountingCalendarStatus'),/PostgreSQL/);
  await click(browser,'accountingSettingsButton');
  await browser.wait("document.getElementById('accountingSettingsFeedback').textContent.includes('PostgreSQL')");
  assert.equal(await browser.evaluate("document.getElementById('accountingSetup').hidden"),true);
});
pgBrowserTest('UI01A real Chrome preserves operational screens, lazy reads, period navigation, RTL, themes, mobile and keyboard access',async t=>{
  const browser=await startChrome();t.after(()=>browser.close());
  const errors=[],requests=[];
  browser.events(event=>{if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);if(event.method==='Network.requestWillBeSent')requests.push(event.params.request);});
  await browser.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await browserLogin(browser,pgServer,actor.id);
  const start=requests.length;
  for(const feature of ['accounting','banking','sales','purchases','payroll','reports']){
    await browser.evaluate(`document.querySelector('.nav-item[data-view=${feature}]').click()`);
    assert.equal(await browser.evaluate(`document.getElementById('${feature}View').classList.contains('active')`),true);
  }
  assert.equal(requests.slice(start).filter(r=>r.url.includes('/api/accounting-settings')).length,0);
  await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");
  assert.ok(await browser.evaluate("document.getElementById('accountingSummary').children.length > 0"));
  await browser.evaluate("document.getElementById('accountingOperationalTab').focus()");
  await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End'});
  await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End'});
  await browser.wait("document.getElementById('accountingFiscalYear').options.length === 20");
  assert.equal(await browser.evaluate('document.activeElement.id'),'accountingPostedTab');
  assert.equal(await browser.evaluate("document.getElementById('accountingPostedTab').getAttribute('aria-selected')"),'true');
  assert.equal(await read(browser,'accountingBaseCurrency'),'LYD');assert.equal(await read(browser,'accountingPrecision'),'3');
  await browser.evaluate("const p=document.getElementById('accountingPeriod');p.value=p.options[1].value;p.dispatchEvent(new Event('change'))");
  assert.equal(await read(browser,'accountingPeriodStatus'),'Locked');
  assert.match(await read(browser,'accountingPeriodRange'),/2047-01-01/);
  await browser.evaluate("document.getElementById('accountingNextPeriods').focus()");
  await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
  await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await browser.wait("document.getElementById('accountingPeriod').options.length === 5");
  assert.equal(await browser.evaluate('document.activeElement.id'),'accountingPreviousPeriods');
  assert.equal(await browser.evaluate("document.getElementById('accountingNextPeriods').disabled"),true);
  assert.equal(await browser.evaluate("document.getElementById('accountingPeriod').value"),'');
  await click(browser,'accountingPreviousPeriods');await browser.wait("document.getElementById('accountingPeriod').options.length === 21");
  await click(browser,'accountingNextYears');await browser.wait("document.getElementById('accountingFiscalYear').options.length === 1");
  assert.equal(await browser.evaluate("document.getElementById('accountingFiscalYear').selectedOptions[0].textContent"),'UI-2027');
  assert.match(await read(browser,'accountingCalendarStatus'),/No accounting periods/);
  await click(browser,'accountingPreviousYears');await browser.wait("document.getElementById('accountingFiscalYear').options.length === 20");
  const beforeLocale=requests.length;
  await click(browser,'languageToggle');
  assert.equal(await browser.evaluate('document.documentElement.dir'),'rtl');
  assert.equal(await read(browser,'accountingPostedTab'),'المحاسبة المُرحّلة');
  assert.equal(await browser.evaluate("document.querySelector('label[for=accountingFiscalYear]').textContent"),'السنة المالية');
  // Re-rendering operational data must not restore English labels or fetch again.
  await browser.evaluate('render()');
  assert.equal(await browser.evaluate("document.querySelector('label[for=accountingFiscalYear]').textContent"),'السنة المالية');
  await click(browser,'themeToggle');assert.equal(await browser.evaluate("document.body.classList.contains('theme-dark')"),false);
  assert.equal(requests.slice(beforeLocale).filter(r=>r.url.includes('/api/accounting-settings')).length,0);
  await browser.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await browser.evaluate("getComputedStyle(document.getElementById('accountingCalendarControls')).gridTemplateColumns.split(' ').length"),1);
  await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01a-mobile-ar.png',Buffer.from(r.data,'base64')));
  const mobileLayout=await browser.evaluate("['accountingPostedPanel','accountingCalendarControls','accountingView','appShell'].map(id=>{const p=document.getElementById(id),r=p.getBoundingClientRect();return {id,width:r.width,scroll:p.scrollWidth,client:p.clientWidth};})");
  assert.ok(mobileLayout[0].scroll<=mobileLayout[0].client+1&&mobileLayout[0].width<=390,JSON.stringify(mobileLayout));
  await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01a-mobile-ar.png',Buffer.from(r.data,'base64')));
  await click(browser,'languageToggle');assert.equal(await browser.evaluate('document.documentElement.dir'),'ltr');
  await click(browser,'themeToggle');assert.equal(await browser.evaluate("document.body.classList.contains('theme-dark')"),true);
  await browser.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await browser.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync('/private/tmp/alnawaa-ui01a-desktop-en.png',Buffer.from(r.data,'base64')));
  assert.deepEqual(errors,[]);
  assert.ok(requests.slice(start).filter(r=>r.url.includes('/api/')).every(r=>r.method==='GET'),'Opening/using workspace must not send financial writes');
  assert.equal(await prisma.journalEntry.count(),0);assert.equal(await prisma.automaticPostingPolicy.count(),0);assert.equal(await prisma.accountTransaction.count(),0);
});
pgBrowserTest('UI01A real Chrome renders denied, loading, unconfigured and empty states without stale financial data',async t=>{
  const browser=await startChrome();t.after(()=>browser.close());await browserLogin(browser,pgServer,actor.id);
  let responseBody={error:'Synthetic permission denial'},responseCode=403,paused=[];
  browser.events(event=>{if(event.method==='Fetch.requestPaused')paused.push(event.params.requestId);});
  await browser.call('Fetch.enable',{patterns:[{urlPattern:'*/api/accounting-settings/calendar*',requestStage:'Request'}]});
  async function release(){await browser.wait('true');for(let i=0;i<100&&!paused.length;i++)await new Promise(r=>setTimeout(r,20));assert.ok(paused.length);await browser.call('Fetch.fulfillRequest',{requestId:paused.shift(),responseCode,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(responseBody)).toString('base64')});}
  await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");await click(browser,'accountingPostedTab');
  assert.match(await read(browser,'accountingCalendarStatus'),/Loading/);await release();await browser.wait("!document.getElementById('accountingCalendarRetry').hidden");assert.match(await read(browser,'accountingCalendarStatus'),/permission/);
  responseCode=200;responseBody={status:'unconfigured',settings:null,fiscalYears:{items:[],nextCursor:null},selectedFiscalYear:null,periods:{items:[],nextCursor:null}};
  await click(browser,'accountingCalendarRetry');await release();await browser.wait("document.getElementById('accountingCalendarStatus').textContent.includes('not configured')");
  assert.equal(await browser.evaluate("document.getElementById('accountingCalendarMetadata').hidden"),true);
  // Fresh view reads also support a configured company with no calendar, without inventing balances.
  responseBody={...responseBody,status:'configured',settings:{baseCurrency:'LYD',precision:3,cutoverDate:'2027-01-01'}};
  await click(browser,'accountingOperationalTab');await click(browser,'accountingPostedTab');await release();await browser.wait("document.getElementById('accountingCalendarStatus').textContent.includes('No fiscal years')");
  assert.equal(await browser.evaluate("document.getElementById('accountingCalendarControls').hidden"),true);
  await browser.call('Fetch.disable');
});
pgTest('UI01A calendar enforces current AC15 settings.read denial before returning data',async()=>{
  const controls=require('../lib/accounting-controls-write').writeAccountingControls;
  const proposed=await controls(prisma,'propose-policy',{denials:[{role:'Accountant',permission:'settings.read'}],reason:'Synthetic read authorization boundary'},actor);
  await controls(prisma,'activate-policy',{expectedRevision:proposed.body.policy.revision,reason:'Independent synthetic control review'},{id:'ui-checker',name:'ui-checker'},undefined,proposed.body.policy.id);
  const count=await prisma.accountingAuditEvent.count();
  assert.equal((await request(pgServer,'/api/accounting-settings/calendar',sessions['ui-accountant'])).status,403);
  assert.equal((await request(pgServer,'/api/accounting-settings/calendar',sessions[actor.id])).status,200);
  assert.equal(await prisma.accountingAuditEvent.count(),count);
  assert.equal(await prisma.automaticPostingPolicy.count(),0);
});

test('Calendar and Settings HTTP rejects anonymous and invalid-CSRF requests and fails closed on JSON storage', async () => {
  const admin = await login(jsonServer, 'ui-json');
  assert.equal(admin.status, 200);
  const settingsPath = '/api/accounting-settings';
  assert.equal((await request(jsonServer, settingsPath)).status, 401);
  assert.equal((await request(jsonServer, settingsPath, admin)).status, 503);
  const body = JSON.stringify({ cutoverDate:'2026-01-01', effectiveDate:'2026-01-01', reason:'Synthetic setup' });
  const writeSettings = headers => fetch(jsonServer.base + settingsPath, {
    method:'PUT', body, headers:{ 'Content-Type':'application/json', ...headers },
  });
  assert.equal((await writeSettings({})).status, 401);
  const denied = await writeSettings({ cookie:admin.cookie, 'X-CSRF-Token':'invalid' });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'CSRF_TOKEN_INVALID');
  assert.equal((await writeSettings({ cookie:admin.cookie, 'X-CSRF-Token':admin.body.csrfToken })).status, 503);
});

pgTest('Calendar and Settings PostgreSQL HTTP enforces Admin, CSRF, idempotency and safe conflict', async () => {
  const base = '/api/accounting-settings';
  const admin = sessions[actor.id];
  const accountant = sessions['ui-accountant'];
  const policy = { effectiveDate:'2048-01-01', reason:'Synthetic Phase 1 policy' };
  async function post(session, body, key, token = session.body.csrfToken) {
    const response = await fetch(pgServer.base + base + '/policy-versions', {
      method:'POST', body:JSON.stringify(body),
      headers:{ 'Content-Type':'application/json', cookie:session.cookie, 'X-CSRF-Token':token, ...(key ? { 'Idempotency-Key':key } : {}) },
    });
    return { status:response.status, body:await response.json() };
  }
  const key = crypto.randomBytes(16).toString('hex');
  const count = await prisma.accountingPolicyVersion.count();
  assert.equal((await post(accountant, policy, key)).status, 403);
  assert.equal((await post(admin, policy, key, 'invalid')).status, 403);
  assert.equal((await post(admin, policy)).status, 428);
  assert.equal(await prisma.accountingPolicyVersion.count(), count);
  const saved = await post(admin, policy, key);
  // A replay returns the saved representation of the same operation.
  assert.equal(saved.status, 200);
  assert.deepEqual(await post(admin, policy, key), saved);
  assert.equal((await post(admin, policy, crypto.randomBytes(16).toString('hex'))).status, 409);
  assert.equal(await prisma.accountingPolicyVersion.count(), count + 1);
  assert.equal(await prisma.journalEntry.count(), 0);
  const snapshot = await request(pgServer, base, admin);
  assert.ok(snapshot.body.policyVersions.some(row => row.id === saved.body.record.id && row.reason === policy.reason));
});

test('period control HTTP routes reject anonymous, invalid-CSRF and unsupported storage', async () => {
  const admin = await login(jsonServer,'ui-json');
  assert.equal(admin.status,200);
  for (const [path,body] of [
    ['/api/accounting-settings/lock',{id:'sample',reason:'Synthetic test'}],
    ['/api/accounting-controls/reopenings',{periodId:'sample',reason:'Synthetic test'}],
    ['/api/accounting-controls/reopenings/sample/apply',{expectedRevision:2,reason:'Synthetic test'}],
  ]) {
    const post = headers => fetch(jsonServer.base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
    assert.equal((await post({})).status,401);
    assert.equal((await post({cookie:admin.cookie,'X-CSRF-Token':'invalid'})).status,403);
    assert.equal((await post({cookie:admin.cookie,'X-CSRF-Token':admin.body.csrfToken})).status,503);
  }
});

pgTest('period controls HTTP preserves revisions, authorization, period restrictions and audit', async () => {
  const admin=sessions[actor.id], accountant=sessions['ui-accountant'], checker=await login(pgServer,'ui-checker');
  assert.equal(checker.status,200);
  const period=await prisma.accountingPeriod.findFirstOrThrow({where:{status:'open'},orderBy:{startDate:'asc'}});
  const journal=()=>prisma.journalEntry.findMany({orderBy:{id:'asc'},include:{lines:{orderBy:{id:'asc'}}}});
  const original=await journal();
  const lock='/api/accounting-settings/lock', reopen='/api/accounting-controls/reopenings';
  async function post(path,user,body,key=crypto.randomBytes(16).toString('hex')) {
    const response=await fetch(pgServer.base+path,{method:'POST',headers:{cookie:user.cookie,'X-CSRF-Token':user.body.csrfToken,
      'Idempotency-Key':key,'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  }
  assert.equal((await post(lock,accountant,{id:period.id,reason:'Denied lock'})).status,403);
  assert.equal((await post(lock,admin,{id:period.id,reason:' '})).status,400);
  const lockBody={id:period.id,reason:'Phase 2 reviewed lock'}, key=crypto.randomBytes(16).toString('hex');
  const locked=await post(lock,admin,lockBody,key);
  assert.equal(locked.status,200);
  assert.deepEqual(await post(lock,admin,lockBody,key),locked);
  const {assertPostingDate}=require('../lib/accounting-settings');
  await assert.rejects(prisma.$transaction(tx=>assertPostingDate(tx,period.startDate.toISOString().slice(0,10))));
  const proposed=await post(reopen,admin,{periodId:period.id,reason:'Phase 2 reopening request'});
  assert.equal(proposed.status,201);
  const draft=proposed.body.request;
  const approve=reopen+'/'+draft.id+'/approve', apply=reopen+'/'+draft.id+'/apply';
  const approvalReason='Independent review', applyReason='Phase 2 reviewed application';
  assert.equal((await post(approve,admin,{expectedRevision:draft.revision,reason:'Cannot self approve'})).status,409);
  const approved=await post(approve,checker,{expectedRevision:draft.revision,reason:approvalReason});
  assert.equal(approved.status,200);
  assert.equal((await post(apply,admin,{expectedRevision:draft.revision,reason:'Stale revision'})).status,409);
  assert.equal((await post(apply,checker,{expectedRevision:approved.body.request.revision,reason:'Cannot self apply'})).status,409);
  assert.equal((await post(apply,accountant,{expectedRevision:approved.body.request.revision,reason:'Unauthorized application'})).status,403);
  const applied=await post(apply,admin,{expectedRevision:approved.body.request.revision,reason:applyReason});
  assert.equal(applied.status,200);
  assert.equal((await prisma.accountingPeriod.findUniqueOrThrow({where:{id:period.id}})).status,'open');
  assert.deepEqual(await journal(),original);
  const auditPath='/api/accounting-controls?'+new URLSearchParams({
    kind:'audit',entityType:'AccountingPeriod',entityId:period.id,
  });
  assert.equal((await request(pgServer,auditPath)).status,401);
  assert.equal((await request(pgServer,auditPath,sessions['ui-sales'])).status,403);
  const audit=await request(pgServer,auditPath,admin);
  assert.equal(audit.status,200);
  // Creation is historical row evidence. Successful transitions each appear once,
  // despite replay, rejected lock, and rejected reopening attempts.
  assert.deepEqual(audit.body.events.map(row=>[row.action,row.businessAction]),[
    ['insert',null],['update','lock'],['update','reopen'],
  ]);
  const [,lockEvent,reopenEvent]=audit.body.events;
  for(const [event,businessAction,permission,reason,path] of [
    [lockEvent,'lock','settings.lock',lockBody.reason,lock],
    [reopenEvent,'reopen','controls.reopen',applyReason,apply],
  ]){
    assert.equal(event.businessAction,businessAction);
    assert.equal(event.permission,permission);
    assert.equal(event.reason,reason);
    assert.equal(event.actorId,actor.id);
    assert.equal(event.actorName,actor.id); // Synthetic users are named by ID.
    assert.equal(event.actorVerified,true);
    assert.equal(event.requestMethod,'POST');
    assert.equal(event.requestPath,path);
    assert.ok(Number.isFinite(Date.parse(event.at)));
    for(const [json,hash] of [[event.beforeJson,event.beforeHash],[event.afterJson,event.afterHash]]){
      assert.equal(crypto.createHash('sha256').update(json).digest('hex'),hash);
      assert.equal(JSON.parse(json).id,period.id);
    }
  }
  const originalPeriod=JSON.parse(lockEvent.beforeJson);
  const lockedPeriod=JSON.parse(lockEvent.afterJson);
  const reopenedPeriod=JSON.parse(reopenEvent.afterJson);
  assert.equal(originalPeriod.status,'open');
  assert.equal(lockedPeriod.status,'locked');
  assert.equal(lockedPeriod.lockedById,actor.id);
  assert.equal(lockedPeriod.lockReason,lockBody.reason);
  assert.equal(new Date(lockedPeriod.lockedAt+'Z').toISOString(),locked.body.record.lockedAt);
  assert.equal(reopenEvent.beforeJson,lockEvent.afterJson);
  assert.equal(reopenedPeriod.status,'open');
  for(const field of ['lockedAt','lockedById','lockedByName','lockReason']){
    assert.equal(reopenedPeriod[field],null);
  }
  assert.ok(BigInt(lockEvent.sequence)<BigInt(reopenEvent.sequence));
  assert.equal(reopenEvent.references.operationId,draft.id);

  const reopenings=await request(pgServer,'/api/accounting-controls?kind=reopenings',admin);
  assert.equal(reopenings.status,200);
  const reopening=reopenings.body.records.find(item=>item.id===reopenEvent.references.operationId);
  assert.equal(reopening.status,'applied');
  assert.equal(reopening.periodId,period.id);
  assert.equal(reopening.createdById,actor.id);
  assert.equal(reopening.approvedById,'ui-checker');
  assert.equal(reopening.approvalReason,approvalReason);
  assert.equal(reopening.updatedById,reopenEvent.actorId);
  assert.equal(reopening.approvedAt,approved.body.request.approvedAt);
  assert.equal(reopening.appliedAt,applied.body.request.appliedAt);
  assert.ok(Date.parse(reopening.approvedAt)<=Date.parse(reopening.appliedAt));
  const persisted=await prisma.accountingPeriodReopen.findUniqueOrThrow({where:{id:draft.id}});
  assert.deepEqual(persisted.snapshot.period,lockedPeriod);
});

test('posted subledger HTTP routes reject anonymous access, invalid CSRF and unsupported storage', async () => {
  const admin = await login(jsonServer,'ui-json');
  assert.equal(admin.status,200);
  for(const path of ['/api/receivables/aging?asOf=2026-01-31','/api/payables/aging?asOf=2026-01-31',
    '/api/cash-bank/mappings?asOf=2026-01-31','/api/sales-accounting/workflows','/api/purchase-accounting/workflows']){
    assert.equal((await request(jsonServer,path)).status,401);
    assert.equal((await request(jsonServer,path,admin)).status,503);
  }
  for(const path of ['/api/receivables/allocations','/api/payables/adjustments','/api/cash-bank/reconciliations',
    '/api/sales-accounting/invoices','/api/purchase-accounting/invoices']){
    const post=token=>fetch(jsonServer.base+path,{method:'POST',
      headers:{cookie:admin.cookie,'X-CSRF-Token':token,'Content-Type':'application/json'},body:'{}'});
    assert.equal((await post('invalid')).status,403);
    assert.equal((await post(admin.body.csrfToken)).status,503);
  }
});

test('specialist accounting HTTP routes preserve authentication, CSRF and storage gates', async () => {
  const admin=await login(jsonServer,'ui-json');
  assert.equal(admin.status,200);
  const reads=['/api/inventory-accounting/valuation?asOf=2026-01-31','/api/fixed-assets/assets','/api/expenses-revenue/documents',
    '/api/tax-currencies/quote?currencyCode=LYD&taxRateId=t1&date=2026-01-31&taxMode=exclusive&recoverablePpm=0&amount=1.000'];
  for(const path of reads){
    assert.equal((await request(jsonServer,path)).status,401);
    assert.equal((await request(jsonServer,path,admin)).status,503);
  }
  for(const path of ['/api/inventory-accounting/movements','/api/fixed-assets/workflows','/api/expenses-revenue/documents','/api/tax-currencies/tax-rates']){
    const post=token=>fetch(jsonServer.base+path,{method:'POST',
      headers:{cookie:admin.cookie,'X-CSRF-Token':token,'Content-Type':'application/json'},body:'{}'});
    assert.equal((await post('invalid')).status,403);
    assert.equal((await post(admin.body.csrfToken)).status,503);
  }
});

browserTest('Phase 4 loads through the existing application shell and handles PostgreSQL-unavailable reads', async t=>{
  const browser=await startChrome();
  t.after(()=>browser.close());
  await browserLogin(browser,jsonServer,'ui-json');
  await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");
  await click(browser,'accountingPostedTab');
  await click(browser,'accountingSpecialistButton');
  for(const area of ['inventory','assets','expenses','tax']){
    await browser.evaluate(`(()=>{const select=document.getElementById('specialistArea');select.value='${area}';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await browser.wait("document.getElementById('specialistStatus').textContent.includes('PostgreSQL')");
    assert.equal(await read(browser,'specialistResult'),'');
  }
  await click(browser,'accountingSubledgerButton');
  assert.equal(await browser.evaluate("document.getElementById('accountingSpecialistSurface').hidden"),true);
});

test('financial statement reads and writes preserve application authentication, CSRF and storage gates', async () => {
  const admin=await login(jsonServer,'ui-json');
  assert.equal(admin.status,200);
  for(const path of ['/api/financial-statements/income-statement?periodId=p1','/api/financial-statements/balance-sheet?fiscalYearId=y1',
    '/api/financial-statements/cash-flow?periodId=p1','/api/financial-statements/earnings-review?periodId=p1',
    '/api/financial-statements/reconciliation?periodId=p1','/api/financial-statements/closes/c1']){
    assert.equal((await request(jsonServer,path)).status,401);
    assert.equal((await request(jsonServer,path,admin)).status,503);
  }
  for(const [path,method] of [['configuration','PUT'],['cash-classifications','POST'],['cash-classifications/c1/approve','POST'],['closes/c2/seal','POST']]){
    const post=token=>fetch(jsonServer.base+'/api/financial-statements/'+path,{method,
      headers:{cookie:admin.cookie,'X-CSRF-Token':token,'Content-Type':'application/json'},body:'{}'});
    assert.equal((await post('invalid')).status,403);
    assert.equal((await post(admin.body.csrfToken)).status,503);
  }
});

browserTest('Phase 5 loads through the existing application and handles unavailable statement storage',async t=>{
  const browser=await startChrome();
  t.after(()=>browser.close());
  await browserLogin(browser,jsonServer,'ui-json');
  await browser.evaluate("document.querySelector('.nav-item[data-view=accounting]').click()");
  await click(browser,'accountingPostedTab');
  await click(browser,'accountingFinancialButton');
  await browser.evaluate("(()=>{const select=document.getElementById('financialStatementReport');select.value='configuration';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await browser.wait("document.getElementById('financialStatus').textContent.includes('PostgreSQL')");
  assert.equal(await read(browser,'financialOutput'),'');
  await click(browser,'accountingReportsButton');
  assert.equal(await browser.evaluate("document.getElementById('accountingFinancialSurface').hidden"),true);
});

test('automatic posting report routes require a session and PostgreSQL',async()=>{
  const admin=await login(jsonServer,'ui-json');
  assert.equal(admin.status,200);
  for(const suffix of ['','/policies','/operations','/operations/op-test','/legacy-review?sourceType=sale','/reconciliation?periodId=period-test']){
    const route='/api/automatic-posting'+suffix;
    assert.equal((await request(jsonServer,route)).status,401,route);
    assert.equal((await request(jsonServer,route,admin)).status,503,route);
  }
});
