"use strict";
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {formatAccountingAmount,createRequestScope,createPaginationState}=require('../public/accounting-workspace');
test('UI01A formatter preserves exact three-place LYD strings beyond Number safe range',()=>{
  assert.equal(formatAccountingAmount('9007199254740993.001'),'LYD 9,007,199,254,740,993.001');
  assert.equal(formatAccountingAmount('-0.001'),'LYD -0.001');
  assert.equal(formatAccountingAmount('12.1'),'LYD 12.100');
  assert.equal(formatAccountingAmount('-0.000'),'LYD 0.000');
  assert.equal(formatAccountingAmount(null),'Not available');
  assert.equal(formatAccountingAmount(undefined,'ar'),'غير متاح');
  assert.match(formatAccountingAmount('1000.001','ar'),/1,000.001/);
  for(const value of [1,NaN,'1e3','0.0001','1,000.000','',{},'--1']) assert.throws(()=>formatAccountingAmount(value));
});
test('UI01A abort plus generation guards reject stale replies even if transport ignores abort',()=>{
  const scope=createRequestScope();
  const a=scope.begin('alice:2026:p1');
  const b=scope.begin('alice:2026:p2');
  assert.equal(a.signal.aborted,true);assert.equal(a.current(),false);assert.equal(b.current(),true);
  scope.cancel();assert.equal(b.current(),false);assert.equal(b.signal.aborted,true);
  const c=scope.begin('bob:2026:p1');assert.equal(c.current(),true);assert.equal(a.current(),false);
});
test('UI01A report pagination resets on session, report, fiscal year or period scope changes',()=>{
  const pages=createPaginationState();
  const scope={session:'alice',report:'ledger',year:'y',period:'p'};
  pages.use(scope);pages.next('cursor');assert.equal(pages.cursor(),'cursor');pages.previous();assert.equal(pages.cursor(),null);
  for(const change of [{session:'bob'},{report:'trial-balance'},{year:'z'},{period:'q'}]){
    pages.use(scope);pages.next('old');pages.use({...scope,...change});assert.equal(pages.cursor(),null);
  }
  pages.next('old');pages.clear();assert.equal(pages.cursor(),null);
});
const {createCalendarController}=require('../public/accounting-workspace');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const calendar=(id='y')=>({status:'configured',settings:{},selectedFiscalYear:{id},fiscalYears:{items:[{id}],nextCursor:null},periods:{items:[{id:'p'}],nextCursor:null}});
test('UI01A controller loads lazily, cancels on hide, ignores stale sessions and clears prior data on error',async()=>{
  const pending=[],seen=[];
  const c=createCalendarController({request:(url,options)=>new Promise((resolve,reject)=>pending.push({url,...options,resolve,reject})),onChange:s=>seen.push(s)});
  c.context('alice',false);assert.equal(pending.length,0);
  c.context('alice',true);assert.equal(pending.length,1);
  c.context('alice',true);assert.equal(pending.length,1);
  c.year('new');assert.equal(pending[0].signal.aborted,true);
  pending[1].resolve(calendar('new'));await flush();assert.equal(seen.at(-1).data.selectedFiscalYear.id,'new');
  pending[0].resolve(calendar('old'));await flush();assert.equal(seen.at(-1).data.selectedFiscalYear.id,'new');
  c.context('alice',false);assert.equal(seen.at(-1).data,undefined);
  c.context('bob',true);pending[2].reject(Object.assign(Error('denied'),{statusCode:403}));await flush();assert.equal(seen.at(-1).phase,'forbidden');assert.equal(seen.at(-1).data,undefined);
  c.retry();c.reset();pending[3].resolve(calendar());await flush();assert.equal(seen.at(-1).phase,'idle');assert.equal(seen.at(-1).data,undefined);
});
test('UI01A controller distinguishes 503, network failure and unconfigured calendar without creating writes',async()=>{
  const replies=[Object.assign(Error(),{statusCode:503}),Error('network'),{...calendar(),status:'unconfigured'}],seen=[],calls=[];
  const c=createCalendarController({request:async(url,options)=>{calls.push({url,options});const result=replies.shift();if(result instanceof Error)throw result;return result;},onChange:s=>seen.push(s)});
  c.context('a',true);await flush();assert.equal(seen.at(-1).phase,'unavailable');
  c.retry();await flush();assert.equal(seen.at(-1).phase,'error');
  c.retry();await flush();assert.equal(seen.at(-1).phase,'unconfigured');
  assert.ok(calls.every(r=>r.url.startsWith('/api/accounting-settings/calendar?') && r.options.signal && !r.options.method && !r.options.body));
});

test('accounting locale refresh preserves controls, option/link identity, focus and in-flight report reads in Chrome',async t=>{
  const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
  if(!chromeAvailable){t.skip('Requires local Chrome');return;}
  const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
  const fixture=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')+
    '<script src="/localization-catalog.js"></script><script src="/localization.js"></script><script src="/accounting-workspace.js"></script><script src="/accounting-posted-reports.js"></script>';
  const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);}else if(['/localization-catalog.js','/localization.js','/accounting-workspace.js','/accounting-posted-reports.js'].includes(req.url)){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(__dirname,'../public',req.url)));}else{res.writeHead(404);res.end();}});
  let browser;
  t.after(async()=>{try{await browser?.close();}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await startChrome();
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await browser.wait('Boolean(window.AccountingPostedReports)');
  await browser.evaluate(`window.calls=[];window.pending=[];window.workspace=AccountingWorkspace.mount({element:document.getElementById('accountingView'),request:(url,options)=>{calls.push({url,options});if(window.denyLedger&&url.startsWith('/api/general-ledger?'))return Promise.reject(Object.assign(Error('denied'),{statusCode:403}));if(url==='/api/general-ledger/options')return Promise.resolve({accounts:[{id:'a',code:'100',name:'Cash',active:false}]});if(url.includes('calendar'))return Promise.resolve({status:'configured',settings:{baseCurrency:'LYD',precision:3,cutoverDate:'2026-01-01'},selectedFiscalYear:{id:'y',code:'2026'},fiscalYears:{items:[{id:'y',code:'2026'}]},periods:{items:[{id:'p',code:'2026-01',startDate:'2026-01-01',endDate:'2026-01-31',status:'open'}]}});return new Promise(resolve=>pending.push(resolve));}});workspace.context({userId:'fixture',visible:true,language:'en'});document.getElementById('accountingPostedTab').click();`);
  await browser.wait("document.getElementById('accountingPeriod').options.length===2");
  await browser.evaluate(`window.yearOption=document.getElementById('accountingFiscalYear').options[0];window.periodOption=document.getElementById('accountingPeriod').options[1];document.getElementById('accountingPeriod').value='p';document.getElementById('accountingPeriod').dispatchEvent(new Event('change'));window.yearOption=document.getElementById('accountingFiscalYear').options[0];window.periodOption=document.getElementById('accountingPeriod').options[1];document.getElementById('accountingPeriod').focus();window.beforeCalls=calls.length;workspace.context({userId:'fixture',visible:true,language:'ar'});`);
  assert.deepEqual(await browser.evaluate(`({sameYear:yearOption===document.getElementById('accountingFiscalYear').options[0],samePeriod:periodOption===document.getElementById('accountingPeriod').options[1],selected:document.getElementById('accountingPeriod').value,focused:document.activeElement.id,requests:calls.length-beforeCalls,aborted:calls.at(-1).options.signal.aborted,placeholder:document.getElementById('accountingPeriod').options[0].textContent})`),{sameYear:true,samePeriod:true,selected:'p',focused:'accountingPeriod',requests:0,aborted:false,placeholder:'اختر فترة'});
  const balance={signed:'0.000',debit:'0.000',credit:'0.000',side:'zero',normalSide:'debit'};
  const exact='9007199254740993.001';
  const totals={openingDebit:exact,openingCredit:exact,periodDebit:'0.000',periodCredit:'0.000',closingDebit:exact,closingCredit:exact,differences:{opening:'0.000',movement:'0.000',closing:'0.000'},balanced:true};
  await browser.evaluate(`pending.shift()(${JSON.stringify({currency:'LYD',precision:3,period:{id:'p'},generatedAt:'2026-11-11T00:00:00Z',rows:[{account:{id:'a',code:'100',name:'Cash',active:false},openingBalance:balance,closingBalance:balance,periodDebit:'0.000',periodCredit:'0.000'}],totals:{trialBalance:totals},warnings:['financial-statement-policy-unconfigured']})})`);
  await browser.wait("Boolean(document.getElementById('postedAccountLink-a'))");
  assert.match(await browser.evaluate("document.getElementById('postedOverview').textContent"),/9,007,199,254,740,993\.001/);
  assert.equal(await browser.evaluate("document.getElementById('postedAccountLink-a').textContent"),'Cash');
  await browser.evaluate(`window.accountOption=document.getElementById('postedAccount').options[1];window.accountLink=document.getElementById('postedAccountLink-a');document.getElementById('postedAccount').value='a';document.getElementById('postedAccount').dispatchEvent(new Event('change'));window.accountOption=document.getElementById('postedAccount').options[1];window.accountLink=document.getElementById('postedAccountLink-a');document.getElementById('postedAccount').focus();window.beforeCalls=calls.length;workspace.context({userId:'fixture',visible:true,language:'en'});workspace.context({userId:'fixture',visible:true,language:'ar'});`);
  assert.deepEqual(await browser.evaluate(`({sameOption:accountOption===document.getElementById('postedAccount').options[1],sameLink:accountLink===document.getElementById('postedAccountLink-a'),selected:document.getElementById('postedAccount').value,focused:document.activeElement.id,requests:calls.length-beforeCalls,aborted:calls.at(-1).options.signal.aborted})`),{sameOption:true,sameLink:true,selected:'a',focused:'postedAccount',requests:0,aborted:false});
  await browser.evaluate(`pending.shift()(${JSON.stringify({currency:'LYD',precision:3,period:{id:'p'},generatedAt:'2026-11-11T00:00:00Z',account:{id:'a',code:'100',name:'Cash'},openingBalance:balance,closingBalance:balance,periodDebit:'0.000',periodCredit:'0.000',lines:[],lineCount:'0'})})`);
  await browser.wait("document.getElementById('postedLedgerRows').textContent.includes('لا توجد')");
  await browser.evaluate("workspace.context({userId:'fixture',visible:true,language:'en'})");
  assert.ok((await browser.evaluate("document.getElementById('postedLedgerSummary').textContent")).includes(require('../public/accounting-posted-reports').formatReportDate('2026-11-11T00:00:00Z','en',true)));
  assert.equal(await browser.evaluate("document.querySelector('#postedLedgerSummary time').dateTime"),'2026-01-01');
  assert.match(await browser.evaluate("document.getElementById('postedLedgerRows').textContent"),/No posted journal movements/);

  // Clear the period and enter the standalone ledger before choosing it again.
  await browser.evaluate(`const period=document.getElementById('accountingPeriod');period.value='';period.dispatchEvent(new Event('change'));window.beforeLedger=calls.length;document.getElementById('accountingLedgerButton').click();period.value='p';period.dispatchEvent(new Event('change'));`);
  await browser.wait("!document.getElementById('postedAccount').disabled");
  assert.equal(await browser.evaluate("document.getElementById('postedTrialSection').hidden"),true);
  assert.deepEqual(await browser.evaluate("[...document.getElementById('postedAccount').options].map(option=>option.value)"),['','a']);
  await browser.evaluate(`const account=document.getElementById('postedAccount');account.value='a';account.dispatchEvent(new Event('change'));`);
  assert.deepEqual(await browser.evaluate('calls.slice(beforeLedger).map(call=>call.url)'),['/api/general-ledger?periodId=p&limit=25&accountId=a']);
  await browser.evaluate(`pending.shift()(${JSON.stringify({currency:'LYD',precision:3,period:{id:'p'},generatedAt:'2026-11-11T00:00:00Z',account:{id:'a',code:'100',name:'Cash'},openingBalance:balance,closingBalance:balance,periodDebit:'0.000',periodCredit:'0.000',lines:[],lineCount:'0'})})`);
  await browser.wait("!document.getElementById('postedLedgerSummary').hidden");
  await browser.evaluate(`window.denyLedger=true;document.getElementById('postedAccount').dispatchEvent(new Event('change'));`);
  await browser.wait("document.getElementById('accountingLedgerButton').hidden");
  assert.equal(await browser.evaluate("document.getElementById('postedLedgerSummary').hidden"),true);
  assert.equal(await browser.evaluate("document.getElementById('postedAccount').options.length"),1);
  assert.ok(await browser.evaluate("calls.every(({options})=>!options.method&&!options.body)"));
});
