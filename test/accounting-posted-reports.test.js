'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createReportController}=require('../public/accounting-posted-reports');
const flush=()=>new Promise(r=>setImmediate(r));
const balances={openingDebit:'9007199254740993.001',openingCredit:'9007199254740993.001',periodDebit:'25.001',periodCredit:'25.001',closingDebit:'9007199254741018.002',closingCredit:'9007199254741018.002',differences:{opening:'0.000',movement:'0.000',closing:'0.000'},balanced:true};
const balance={signed:'0.000',debit:'0.000',credit:'0.000',side:'zero',normalSide:'debit'};
const trial=(id='p')=>({currency:'LYD',precision:3,period:{id},generatedAt:'2027-01-01',rows:[{account:{id:'a',code:'100',name:'Cash'},openingBalance:balance,closingBalance:balance,periodDebit:'0.000',periodCredit:'0.000'}],totals:{trialBalance:balances},warnings:['financial-statement-policy-unconfigured'],nextCursor:'page2'});
const ledger=(account='a',period='p')=>({currency:'LYD',precision:3,period:{id:period},account:{id:account,code:'100',name:'Cash'},openingBalance:balance,closingBalance:balance,periodDebit:'0.000',periodCredit:'0.000',lines:[],lineCount:'0',nextCursor:null});
test('UI01B lazy GET-only report contract, full totals remain independent of row/page, drill-down same period',async()=>{
 const calls=[],seen=[];const c=createReportController({request:async(url,opts)=>{calls.push({url,opts});return url.startsWith('/api/general-ledger')?ledger():trial();},onChange:s=>seen.push(s)});
 c.context({session:'s',active:false,period:{id:'p'}});assert.equal(calls.length,0);
 c.context({session:'s',active:true,period:{id:'p'}});await flush();assert.deepEqual(seen.at(-1).trial.data.totals.trialBalance,balances);
 const q=new URL(calls[0].url,'http://local');assert.equal(q.pathname,'/api/financial-statements/trial-balance');assert.deepEqual([...q.searchParams.keys()],['periodId','limit']);
 c.page('trial',true);assert.deepEqual(seen.at(-1).trial.data.totals.trialBalance,balances);await flush();assert.match(calls[1].url,/cursor=page2/);
 c.account('a');await flush();assert.equal(new URL(calls[2].url,'http://local').searchParams.get('periodId'),'p');assert.equal(seen.at(-1).accountId,'a');
 assert.ok(calls.every(c=>c.opts.signal && !c.opts.method && !c.opts.body));
});
test('UI01B account/period/session changes reset cursors, abort and reject stale replies',async()=>{
 const pending=[],seen=[];const c=createReportController({request:(url,opts)=>new Promise((resolve,reject)=>pending.push({url,...opts,resolve,reject})),onChange:s=>seen.push(s)});
 c.context({session:'alice',active:true,period:{id:'p'}});c.context({session:'alice',active:true,period:{id:'q'}});
 assert.equal(pending[0].signal.aborted,true);pending[1].resolve(trial('q'));await flush();pending[0].resolve(trial('p'));await flush();assert.equal(seen.at(-1).trial.data.period.id,'q');
 c.account('a');c.account('b');assert.equal(pending[2].signal.aborted,true);pending[3].resolve(ledger('b','q'));await flush();pending[2].resolve(ledger('a','q'));await flush();assert.equal(seen.at(-1).ledger.data.account.id,'b');
 c.context({session:'bob',active:true,period:{id:'q'}});assert.equal(seen.at(-1).trial.data,undefined);assert.equal(seen.at(-1).accountId,'');assert.doesNotMatch(pending[4].url,/cursor/);
 c.context({session:null,active:false,period:null});pending[4].resolve(trial('q'));await flush();assert.equal(seen.at(-1).trial.phase,'idle');
});
test('UI01B permission/unavailable errors clear data; invalid cursor retry restarts page one',async()=>{
 const calls=[],seen=[];let reply=trial();const c=createReportController({request:async(url)=>{calls.push(url);if(reply instanceof Error)throw reply;return reply;},onChange:s=>seen.push(s)});
 c.context({session:'s',active:true,period:{id:'p'}});await flush();reply=Object.assign(Error(),{statusCode:400});c.page('trial',true);await flush();assert.equal(seen.at(-1).trial.phase,'cursor');assert.equal(seen.at(-1).trial.data,undefined);
 reply=trial();c.retry('trial');await flush();assert.doesNotMatch(calls.at(-1),/cursor/);
 reply=Object.assign(Error(),{statusCode:403});c.retry('trial');await flush();assert.equal(seen.at(-1).trial.phase,'forbidden');assert.equal(seen.at(-1).trial.data,undefined);
 reply=Object.assign(Error(),{statusCode:503});c.retry('trial');await flush();assert.equal(seen.at(-1).trial.phase,'unavailable');
});
test('UI01B malformed/mismatched exact response fails closed instead of showing invented totals',async()=>{
 for(const bad of [{...trial(),period:{id:'wrong'}},{...trial(),currency:'USD'},{...trial(),totals:{trialBalance:{...balances,periodDebit:25.001}}}]){
  let state;const c=createReportController({request:async()=>bad,onChange:s=>state=s});c.context({session:'s',active:true,period:{id:'p'}});await flush();assert.equal(state.trial.phase,'error');assert.equal(state.trial.data,undefined);
 }
});
test('UI01B ledger cursors are independent of Trial Balance and reset for a different account',async()=>{
 const calls=[];const c=createReportController({request:async(path)=>{calls.push(path);const u=new URL(path,'http://local');return u.pathname.includes('general-ledger')?{...ledger(u.searchParams.get('accountId')),nextCursor:'ledger-page-2'}:trial();},onChange:()=>{}});
 c.context({session:'s',active:true,period:{id:'p'}});await flush();c.account('a');await flush();c.page('ledger',true);await flush();assert.match(calls.at(-1),/cursor=ledger-page-2/);
 c.page('trial',true);await flush();assert.match(calls.at(-1),/cursor=page2/);c.account('b');await flush();assert.doesNotMatch(calls.at(-1),/cursor/);assert.match(calls.at(-1),/accountId=b/);
});

test('chart direct ledger is independently authorized when the financial Trial Balance is denied',async()=>{
 const pending=[],seen=[],calls=[];
 const c=createReportController({request:(url,opts)=>{calls.push({url,opts});return new Promise((resolve,reject)=>pending.push({url,...opts,resolve,reject}));},onChange:s=>seen.push(s)});
 c.context({session:'reader',active:true,period:{id:'p'}});
 c.directAccount('group-account');
 assert.equal(pending.length,2);assert.match(pending[1].url,/^\/api\/general-ledger\?/);
 const q=new URL(pending[1].url,'http://local');assert.equal(q.searchParams.get('accountId'),'group-account');assert.equal(q.searchParams.get('periodId'),'p');assert.equal(q.searchParams.get('limit'),'25');
 pending[0].reject(Object.assign(Error('financial statements denied'),{statusCode:403}));await flush();
 assert.equal(seen.at(-1).trial.phase,'forbidden');assert.equal(seen.at(-1).accountId,'group-account');assert.equal(seen.at(-1).directLedger,true);assert.equal(pending[1].signal.aborted,false);
 const direct={...ledger('group-account'),periodDebit:'9007199254740993.001',nextCursor:'direct-page-2'};
 pending[1].resolve(direct);await flush();assert.equal(seen.at(-1).ledger.phase,'ready');assert.equal(seen.at(-1).ledger.data.periodDebit,'9007199254740993.001');
 c.page('ledger',true);assert.match(pending[2].url,/cursor=direct-page-2/);pending[2].resolve(direct);await flush();
 c.directAccount('group-account');assert.doesNotMatch(pending[3].url,/cursor/);assert.equal(seen.at(-1).ledger.data,undefined);
 c.context({session:'other',active:true,period:{id:'p'}});assert.equal(pending[3].signal.aborted,true);assert.equal(seen.at(-1).accountId,'');assert.equal(seen.at(-1).directLedger,false);assert.equal(seen.at(-1).ledger.data,undefined);
 assert.ok(calls.every(({opts})=>opts.signal&&!opts.method&&!opts.body));
});
test('direct ledger denial stays denied and missing period never causes a request',async()=>{
 const calls=[],seen=[];const c=createReportController({request:async(url,opts)=>{calls.push({url,opts});throw Object.assign(Error('denied'),{statusCode:403});},onChange:s=>seen.push(s)});
 c.directAccount('a');assert.equal(calls.length,0);
 c.context({session:'reader',active:true,period:null});c.directAccount('a');assert.equal(calls.length,0);
 c.context({session:'reader',active:true,period:{id:'p'}});await flush();c.directAccount('a');await flush();
 assert.equal(seen.at(-1).trial.phase,'forbidden');assert.equal(seen.at(-1).ledger.phase,'forbidden');assert.equal(seen.at(-1).ledger.data,undefined);assert.equal(seen.at(-1).directLedger,true);
});
test('Trial Balance denial still clears a ledger selected through the Trial Balance',async()=>{
 const pending=[],seen=[];const c=createReportController({request:(url,opts)=>new Promise((resolve,reject)=>pending.push({url,...opts,resolve,reject})),onChange:s=>seen.push(s)});
 c.context({session:'reader',active:true,period:{id:'p'}});pending[0].resolve(trial());await flush();c.account('a');pending[1].resolve(ledger());await flush();
 c.retry('trial');pending[2].reject(Object.assign(Error('denied'),{statusCode:403}));await flush();
 assert.equal(seen.at(-1).accountId,'');assert.equal(seen.at(-1).ledger.phase,'idle');assert.equal(seen.at(-1).ledger.data,undefined);
});

test('chart direct GL mount displays denied Trial Balance separately and retains paging, locale and journal navigation in Chrome',async t=>{
 const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');if(!chromeAvailable){t.skip('Requires local Chrome');return;}
 const http=require('node:http'),fs=require('node:fs'),path=require('node:path');let browser;
 const scripts=['localization-catalog.js','localization.js','accounting-workspace.js','accounting-posted-reports.js'];
 const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<div id="posted"></div>'+scripts.map(src=>'<script src="/'+src+'"></script>').join(''));}else if(scripts.includes(req.url.slice(1))){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(fs.readFileSync(path.join(__dirname,'../public',req.url.slice(1))));}else{res.writeHead(404);res.end();}});
 t.after(async()=>{try{await browser?.close();}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await startChrome();await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await browser.wait('Boolean(window.AccountingPostedReports)');
 const direct={...ledger('group'),generatedAt:'2026-11-12T23:59:58.000Z',account:{id:'group',code:'001.00',name:'Cash',active:false},periodDebit:'9007199254740993.001',nextCursor:'direct-next',lineCount:'1',lines:[{id:'line',date:'2026-11-12',journalHref:'/api/journals/journal-1',journalId:'journal-1',journalNumber:'FY-J000001',source:null,description:'Stored description',debit:'9007199254740993.001',credit:'0.000',runningBalance:balance}]};
 await browser.evaluate(`window.calls=[];window.opened=[];window.trialReject=null;window.ledgerReplies=[];window.reports=AccountingPostedReports.mount({element:document.getElementById('posted'),onJournalOpen:(id,trigger)=>opened.push({id,trigger:trigger.id}),request:(url,opts)=>{calls.push({url,method:opts.method||'GET'});return new Promise((resolve,reject)=>{if(url.includes('financial-statements'))trialReject=reject;else ledgerReplies.push(resolve);});}});reports.context({session:'reader',active:true,period:{id:'p',code:'P',startDate:'2026-01-01',endDate:'2026-01-31',status:'locked'},language:'en'});reports.openAccount('group');trialReject(Object.assign(Error('denied'),{statusCode:403}));ledgerReplies.shift()(${JSON.stringify(direct)});`);
 await browser.wait("!document.getElementById('postedLedgerSummary').hidden");
 assert.equal(await browser.evaluate("document.getElementById('postedReportContent').hidden"),false);assert.equal(await browser.evaluate("document.getElementById('postedAccount').disabled"),true);
 assert.match(await browser.evaluate("document.getElementById('postedTrialStatus').textContent"),/permission/);assert.match(await browser.evaluate("document.getElementById('postedLedgerSummary').textContent"),/9,007,199,254,740,993\.001/);
 assert.equal(await browser.evaluate("document.getElementById('postedAccount').value"),'group');
 assert.equal(await browser.evaluate("document.querySelector('label[for=postedAccount]').textContent"),'Account');
 assert.match(await browser.evaluate("document.getElementById('postedAccountHint').textContent"),/Opened from Chart of Accounts.*Return to the chart/);
 assert.match(await browser.evaluate("document.querySelector('.accounting-ledger-account').textContent"),/Selected account: 001\.00 — Cash/);
 assert.match(await browser.evaluate("document.querySelector('.accounting-ledger-scope').textContent"),/Accounting period: P/);
 assert.deepEqual(await browser.evaluate("Array.from(document.querySelectorAll('.accounting-ledger-balances > div')).map(node=>node.className)"),['accounting-balance-card accounting-balance-card--opening','accounting-balance-card accounting-balance-card--closing','accounting-balance-card accounting-balance-card--debit','accounting-balance-card accounting-balance-card--credit']);
 assert.equal(await browser.evaluate("document.querySelector('#postedLedgerRows time').dateTime"),'2026-11-12');
 assert.equal(await browser.evaluate("document.querySelector('.accounting-snapshot time').dateTime"),'2026-11-12T23:59:58.000Z');
 assert.equal(await browser.evaluate("document.querySelector('.accounting-snapshot time').textContent"),require('../public/accounting-posted-reports').formatReportDate('2026-11-12T23:59:58.000Z','en',true));
 assert.equal(await browser.evaluate("document.querySelector('#postedLedgerRows time').textContent"),require('../public/accounting-posted-reports').formatReportDate('2026-11-12','en'));
 await browser.evaluate("window.rowDate=document.querySelector('#postedLedgerRows time');reports.language('ar')");
 assert.equal(await browser.evaluate("document.querySelector('#postedLedgerRows time').textContent"),require('../public/accounting-posted-reports').formatReportDate('2026-11-12','ar'));
 assert.equal(await browser.evaluate("rowDate===document.querySelector('#postedLedgerRows time')&&rowDate.dateTime==='2026-11-12'"),true);
 await browser.evaluate("reports.language('en')");
 await browser.evaluate("window.link=document.getElementById('postedJournal-line');window.accountOption=document.getElementById('postedAccount').options[1];window.beforeCalls=calls.length;link.focus();reports.language('ar');reports.language('en')");
 assert.deepEqual(await browser.evaluate("({sameLink:link===document.getElementById('postedJournal-line'),sameOption:accountOption===document.getElementById('postedAccount').options[1],focus:document.activeElement.id,requests:calls.length-beforeCalls})"),{sameLink:true,sameOption:true,focus:'postedJournal-line',requests:0});
 await browser.evaluate("document.getElementById('postedJournal-line').click()");assert.deepEqual(await browser.evaluate('opened'),[{id:'journal-1',trigger:'postedJournal-line'}]);
 await browser.evaluate("document.getElementById('postedLedgerNext').click()");assert.match(await browser.evaluate('calls.at(-1).url'),/cursor=direct-next/);
 await browser.evaluate(`ledgerReplies.shift()(${JSON.stringify({...direct,nextCursor:null})})`);await browser.wait("!document.getElementById('postedLedgerPrevious').disabled");
 assert.ok((await browser.evaluate('calls')).every(call=>call.method==='GET'));
});

test('report date display uses the selected locale with a Gregorian UTC date and keeps unknown values honest',()=>{
 const {formatReportDate}=require('../public/accounting-posted-reports');
 const date='2026-11-12',stamp='2026-11-12T23:59:58.000Z';
 for(const [locale,code] of [['en','en-GB'],['ar','ar-LY']]){
  assert.equal(formatReportDate(date,locale),new Intl.DateTimeFormat(code,{calendar:'gregory',timeZone:'UTC',year:'numeric',month:'short',day:'numeric'}).format(new Date(date+'T00:00:00Z')));
  assert.equal(formatReportDate(stamp,locale,true),new Intl.DateTimeFormat(code,{calendar:'gregory',timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(stamp)));
 }
 assert.notEqual(formatReportDate(date,'en'),formatReportDate(date,'ar'));
 assert.equal(formatReportDate('not-a-date','ar'),'not-a-date');assert.equal(formatReportDate('2026-02-31','en'),'2026-02-31');
});
