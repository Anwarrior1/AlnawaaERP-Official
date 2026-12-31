'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const {registry}=require('../lib/accounting-control-permissions');

test('Chrome uses posted statement evidence, distinct permissions and controlled classification and close', {skip:!chromeAvailable},async t=>{
  const scripts=['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals','accounting-financial-statements'].map(name=>name+'.js');
  const html=fs.readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')+scripts.map(name=>'<script src="/'+name+'"></script>').join('');
  const server=http.createServer((req,res)=>{
    const name=req.url.slice(1);
    if(!name){res.setHeader('Content-Type','text/html');res.end(html);}
    else if(scripts.includes(name)||name==='styles.css'){
      res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(path.join('public',name)));
    }else{res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const browser=await startChrome();t.after(()=>browser.close());
  const exceptions=[];
  browser.events(event=>{if(event.method==='Runtime.exceptionThrown')exceptions.push(event.params.exceptionDetails.exception?.description);});
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await browser.wait('Boolean(window.AccountingFinancialStatements)');
  await browser.evaluate(`
    window.el=id=>document.getElementById(id);
    window.calls=[];window.writes=[];window.serial=0;window.problem=0;window.blockRead=false;window.denyAction=false;window.controlUnavailable=false;window.policyConfigured=false;window.evidenceMode=false;
    window.sealed=false;window.closeStatus='approved';window.closeRevision=2;window.classStatus='draft';window.delayed=null;window.delayIncome=false;
    const registry=${JSON.stringify(registry)};
    const zero={signed:'0.000',credit:'0.000',debit:'0.000',side:'zero',normalSide:'debit'};
    const period={id:'p1',code:'JAN',startDate:'2026-01-01',endDate:'2026-01-31',status:'open'};
    const year={id:'y1',code:'2026',startDate:'2026-01-01',endDate:'2026-12-31'};
    const settings={retainedEarningsAccountId:'retained1',reason:'Reviewed retained equity'};
    const gaps={unconfiguredAccountingDays:0,operationalReferencesWithoutJournals:2,periodEarningsReviewCount:1,earningsReviewCount:1};
    const trial={openingDebit:'0.000',openingCredit:'0.000',periodDebit:'900.005',periodCredit:'900.005',closingDebit:'900.005',closingCredit:'900.005',
      balanced:true,differences:{opening:'0.000',movement:'0.000',closing:'0.000'}};
    const bs={assets:'100.007',liabilities:'11.003',postedEquity:'70.000',untransferredEarnings:'19.004',
      currentUntransferredEarnings:null,liabilitiesAndEquity:'100.007',difference:'0.000'};
    const totals={profit:{income:null,expenses:null,netProfit:null,status:'earnings-reclassification-review-required',
      postedMovements:{income:'900.005',expenses:'12.000',netProfit:'888.005'}},
      trialBalance:trial,balanceSheet:{opening:bs,periodMovement:bs,closing:bs}};
    const cash={opening:'1.000',operating:'0.000',investing:'0.000',financing:'0.000',unclassified:'8.001',netMovement:'8.001',closing:'9.001',
      gross:{debit:'10.001',credit:'2.000',unclassifiedDebit:'10.001',unclassifiedCredit:'2.000'},difference:'0.000',classificationComplete:false};
    const cashJournal={journalId:'j1',journalNumber:'J-001',date:'2026-01-14',classification:'unclassified',
      debit:'10.001',credit:'2.000',net:'8.001',originalJournalId:null,internal:false};
    const account={id:'income1',name:'<img src=x> Posted income',code:'4000',type:'income',active:true};
    const accountRow={account,openingBalance:zero,closingBalance:zero,periodDebit:'0.000',periodCredit:'900.005',periodMovement:'900.005',
      generalLedgerHref:'/api/general-ledger?accountId=income1&periodId=p1',generalLedgerPeriods:[{periodId:'p1',code:'JAN'}]};
    const described=()=>({...period,status:sealed?'locked':'open'});
    const warnings=['operational-source-references-without-posted-journals','cash-flow-purpose-unclassified-or-stale'];
    const context=search=>({currency:'LYD',precision:3,generatedAt:'2026-02-01T10:00:00Z',basis:'posted-general-ledger',settings,
      period:search.has('fiscalYearId')?{...year,id:'FY:y1',status:'partially-configured'}:described(),
      gaps,warnings,totals,sealedThrough:sealed?'2026-01-31':null,
      untransferredEarningsTreatment:'derived-from-posted-income-expense-balances-not-posted-equity'});
    const close=()=>({id:'close1',periodId:'p1',status:sealed?'sealed':closeStatus,revision:sealed?closeRevision+1:closeRevision,createdById:'maker',approvedById:'reviewer',
      reason:'Reviewed scope and coverage',acknowledgeIncomplete:true,snapshot:{period,cash,cashBalances:cash,gaps,incomplete:true,journalFingerprint:'HASH-J',cashFingerprint:'HASH-C'},
      events:[{action:'draft',actorName:'Maker',reason:'Documented limitations'},{action:sealed?'sealed':'approved',actorName:'Reviewer',reason:'Reviewed evidence'}]});
    const classification=()=>({id:'c1',journalEntryId:'j1',status:classStatus,revision:classStatus==='approved'?2:1,
      createdById:'maker',reason:'Reviewed bank receipt',snapshot:cashJournal,allocations:[{category:'operating',amount:'10.001'},{category:'investing',amount:'-2.000'}]});
    window.workspace=AccountingWorkspace.mount({
      element:el('accountingView'),newKey:()=>String(++serial),
      request:async(path,opts={})=>{
        const {pathname,searchParams}=new URL(path,location.origin);calls.push(path);
        if(opts.method){
          writes.push({path,body:opts.body,idempotencyKey:opts.idempotencyKey});
          if(problem){const code=problem;problem=0;throw Object.assign(Error('fixture change'),{statusCode:code});}
          if(path.endsWith('/configuration')){policyConfigured=true;return {settings};}
          if(path.endsWith('/cash-classifications'))return {classification:classification()};
          if(path.endsWith('/cash-classifications/c1/approve')){classStatus='approved';return {classification:classification()};}
          if(path.endsWith('/closes/close1/approve')){closeStatus='approved';closeRevision++;return {close:close()};}
          if(path.endsWith('/closes/close1/seal')){sealed=true;return {close:close()};}
          if(path.endsWith('/closes')){closeStatus='draft';return {close:close()};}
          return {};
        }
        if(pathname.endsWith('/calendar'))return {status:'configured',settings:{baseCurrency:'LYD',precision:3,cutoverDate:'2026-01-01'},
          selectedFiscalYear:year,fiscalYears:{items:[year]},periods:{items:[described()]}};
        if(pathname==='/api/ledger-accounts')return {accounts:[{id:'retained1',code:'302',name:'Retained earnings',type:'equity',active:true,isPosting:true}]};
        if(pathname==='/api/accounting-controls'){
          if(controlUnavailable)throw Object.assign(Error('unavailable'),{statusCode:503});
          return {registry,activePolicy:{denials:denyAction?[{role:'Admin',permission:'financial-statements.approve'}]:[]}};
        }
        if(pathname.endsWith('/trial-balance'))return {...context(searchParams),rows:[]};
        if(pathname==='/api/general-ledger/options'){
          if(window.denyLedger)throw Object.assign(Error('denied'),{statusCode:403});
          return {accounts:[account]};
        }
        if(pathname==='/api/general-ledger')return {...context(searchParams),account,openingBalance:zero,closingBalance:zero,periodDebit:'0.000',periodCredit:'900.005',lineCount:'0',lines:[]};
        if(pathname.startsWith('/api/journals/'))return {journal:{id:'j1',status:'posted',journalNumber:'J-001',postingDate:'2026-01-14',description:'Posted source',totals:{debit:'10.001',credit:'10.001',balanced:true}},lines:[]};
        if(pathname.endsWith('/income-statement')){
          if(blockRead)throw Object.assign(Error('denied'),{statusCode:403});
          const report={...context(searchParams),rows:[evidenceMode?{...accountRow,account:{...account,name:'Posted sales income'}}:accountRow],nextCursor:searchParams.has('cursor')?null:'inc2'};
          if(delayIncome)return new Promise(resolve=>{delayed=()=>resolve(report);delayIncome=false;});
          return report;
        }
        if(pathname.endsWith('/balance-sheet'))return {...context(searchParams),rows:[accountRow]};
        if(pathname.endsWith('/cash-flow'))return {...context(searchParams),cash,rows:[cashJournal,{...cashJournal,journalId:'j2',journalNumber:'J-002',originalJournalId:'j1'}]};
        if(pathname.endsWith('/earnings-review'))return {...context(searchParams),rows:[{id:'j1',date:'2026-01-14',netPnL:'12.000',status:'transfer-or-correction-purpose-unverified'}]};
        if(pathname.endsWith('/reconciliation'))return {...context(searchParams),cash,ledgerReconciled:true,fullyReconciled:false,
          subledgers:{receivables:{status:'reconciled',postedScopeReconciled:true,fullyReconciled:false},fixedAssets:{status:'unconfigured',fullyReconciled:null}}};
        if(pathname.endsWith('/configuration'))return {settings:policyConfigured?settings:null,closingTreatment:'snapshot-and-lock-no-earnings-transfer',cashFlowMethod:'direct-explicit'};
        if(pathname.endsWith('/cash-classifications'))return {...context(searchParams),rows:[classification()]};
        if(pathname.endsWith('/cash-classifications/c1'))return {classification:classification()};
        if(pathname.endsWith('/closes'))return {...context(searchParams),rows:closeStatus==='none'?[]:[close()]};
        if(pathname.endsWith('/closes/close1'))return {close:close(),totals};
        return {};
      },
    });
    el('loginScreen').remove();el('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(node=>node.classList.remove('active'));
    el('accountingView').classList.add('active');
    window.openFor=(userId,role,language='en')=>{AlnawaaI18n.setLocale(language);workspace.context({userId,role,language,visible:true});};
    window.choose=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('change',{bubbles:true}));};
    window.findButton=(selector,text)=>Array.from(document.querySelectorAll(selector+' button')).find(button=>button.textContent===text);
    openFor('maker','Accountant');el('accountingPostedTab').click();el('accountingFinancialButton').click();
  `);
  const waitText=(id,text)=>browser.wait('el('+JSON.stringify(id)+').textContent.includes('+JSON.stringify(text)+')');
  const find=(selector,text)=>'findButton('+JSON.stringify(selector)+','+JSON.stringify(text)+')';
  const click=async (selector,text)=>{
    const expr=find(selector,text);await browser.wait('Boolean('+expr+')');await browser.evaluate(expr+'.click()');
  };
  const clickOutput=text=>click('#financialOutput',text);
  const select=view=>browser.evaluate('choose("financialStatementReport",'+JSON.stringify(view)+')');
  const outcome=()=>browser.wait("el('accountingFinancialSurface').getAttribute('aria-busy')==='false'");
  const submit=()=>browser.evaluate("el('financialMutation').requestSubmit()");
  const reason=value=>browser.evaluate('el("financialMutation").elements.reason.value='+JSON.stringify(value));
  const key=async(name,virtual)=>{
    for(const type of ['keyDown','keyUp'])await browser.call('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:virtual,...(name==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
  };
  const choosePeriod=async()=>{
    await browser.wait("Array.from(el('accountingPeriod').options).some(option=>option.value==='p1')");
    await browser.evaluate("choose('accountingPeriod','p1');el('accountingFinancialButton').click()");
  };

  await waitText('financialStatus','Select an accounting period');
  await choosePeriod();
  await waitText('financialOutput','LYD 900.005');
  await waitText('financialOutput','Requires review');
  await waitText('financialOutput','Some operational sources');
  assert.equal(await browser.evaluate("el('financialOutput').querySelectorAll('img').length"),0);
  await browser.evaluate("el('financialNext').click()");
  await browser.wait("calls.some(path=>path.endsWith('periodId=p1&cursor=inc2'))");
  await clickOutput('4000 · <img src=x> Posted income');
  await browser.wait("calls.some(path=>path.startsWith('/api/general-ledger?')&&path.includes('accountId=income1'))");
  await browser.evaluate("el('accountingFinancialBack').click()");
  await browser.evaluate("choose('financialScope','year')");
  await browser.wait("calls.some(path=>path.endsWith('income-statement?fiscalYearId=y1'))");
  await waitText('financialOutput','Partially configured');
  await browser.evaluate("choose('financialScope','period')");
  await select('balance-sheet');await waitText('financialOutput','LYD 100.007');
  await select('earnings-review');await waitText('financialOutput','Transfer or correction purpose requires review');
  await clickOutput('View journal · j1');
  await browser.wait("!el('accountingJournalSurface').hidden");
  await click('#accountingJournalSurface','Back to financial statements');

  await select('reconciliation');
  await waitText('financialOutput','Trial Balance totals');
  await waitText('financialOutput','Full coverage reconciled');
  await waitText('financialOutput','LYD 900.005');

  await browser.evaluate("controlUnavailable=true");
  await select('cash-flow');await outcome();
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Prepare cash classification')+')'),false);
  await browser.evaluate("controlUnavailable=false;el('financialReload').click()");
  await waitText('financialOutput','LYD 10.001');await outcome();
  assert.equal(await browser.evaluate("Array.from(el('financialOutput').querySelectorAll('button')).filter(b=>b.textContent==='Prepare cash classification').length"),1);
  const opener=find('#financialOutput','Prepare cash classification');
  await browser.evaluate(opener+'.focus()');await key('Enter',13);
  await browser.wait("el('financialDialog').open&&document.activeElement.name==='category'");
  await key('Escape',27);
  await browser.wait("!el('financialDialog').open&&document.activeElement==="+opener);
  await clickOutput('Prepare cash classification');
  await browser.evaluate(`
    el('financialAddAllocation').click();
    const fields=el('financialFields');
    const [first,second]=fields.querySelectorAll('.subledger-line');
    first.querySelector('select').value='operating';first.querySelector('input').value='10.001';
    second.querySelector('select').value='investing';second.querySelector('input').value='-2.000';
  `);
  await reason('Reviewed signed allocations');
  await browser.evaluate('problem=503');
  await submit();await waitText('financialFeedback','exact request');
  await submit();await waitText('financialStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes[0]'),await browser.evaluate('writes[1]'));
  assert.deepEqual(await browser.evaluate("writes[1].body.allocations"),[{category:'operating',amount:'10.001'},{category:'investing',amount:'-2.000'}]);
  await outcome();
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Approve')+')'),false);

  await select('configuration');await outcome();
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Set financial statement policy')+')'),false);
  await browser.evaluate("openFor('reviewer','Admin');denyAction=true");
  await choosePeriod();
  await select('configuration');
  await clickOutput('Set financial statement policy');
  await browser.wait("Array.from(el('financialMutation').elements.retainedEarningsAccountId?.options??[]).some(option=>option.value==='retained1')");
  await browser.evaluate("el('financialMutation').elements.retainedEarningsAccountId.value='retained1'");
  await reason('Reviewed retained earnings policy');await submit();await waitText('financialStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes.at(-1).body'),{retainedEarningsAccountId:'retained1',reason:'Reviewed retained earnings policy'});
  await select('cash-classifications');await clickOutput('Cash classification');await outcome();
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Approve')+')'),false);
  await browser.evaluate("denyAction=false;el('financialReload').click()");
  await clickOutput('Approve');await reason('Independent source review');
  await browser.evaluate('problem=409');
  await submit();await waitText('financialStatus','Review the refreshed evidence');
  assert.equal(await browser.evaluate("el('financialDialog').open"),false);
  await clickOutput('Approve');await reason('Independent source review after reload');
  await submit();await waitText('financialStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes.at(-1).body'),{expectedRevision:1,reason:'Independent source review after reload'});
  await browser.evaluate("openFor('maker','Accountant');closeStatus='none'");
  await choosePeriod();
  await select('closes');
  await clickOutput('Prepare period close');await reason('Document outstanding evidence');
  await browser.evaluate("el('financialMutation').elements.acknowledgeIncomplete.checked=true");
  await submit();await waitText('financialStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes.at(-1).body'),{periodId:'p1',reason:'Document outstanding evidence',acknowledgeIncomplete:true});
  await outcome();
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Approve')+')'),false);
  await browser.evaluate("openFor('reviewer','Admin')");
  await choosePeriod();
  await select('closes');await clickOutput('Period close evidence');
  await clickOutput('Approve');await reason('Independent close review');await submit();
  await waitText('financialStatus','recorded');
  assert.equal(await browser.evaluate('writes.at(-1).path'),'/api/financial-statements/closes/close1/approve');
  await clickOutput('Seal accounting period');await reason('Seal reviewed period');
  await waitText('financialConsequence','cannot reopen');
  await submit();await waitText('financialOutput','Sealed');
  await outcome();
  assert.equal(await browser.evaluate('writes.at(-1).path'),'/api/financial-statements/closes/close1/seal');
  assert.equal(await browser.evaluate('writes.at(-1).body.expectedRevision'),3);
  assert.equal(await browser.evaluate('Boolean('+find('#financialOutput','Void')+')'),false);
  assert.equal(await browser.evaluate("calls.filter(path=>path.includes('/calendar?')).length>=3"),true);
  assert.equal(await browser.evaluate("writes.some(r=>r.path.includes('/journals')||r.path.includes('/reopen'))"),false);

  const shots=process.env.ALNAWAA_PHASE5_SCREENSHOTS;
  await browser.evaluate('evidenceMode=true');
  for(const [view,marker] of [['income-statement','900.005'],['balance-sheet','100.007'],['cash-flow','9.001'],['reconciliation','900.005'],['closes','HASH-J']]){
    await browser.evaluate("openFor('reviewer','Admin','en')");
    await select(view);
    if(view==='closes')await clickOutput('Period close evidence');
    await waitText('financialOutput',marker);
    for(const width of [1440,768,390]){
      await browser.call('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:false});
      for(const lang of ['en','ar'])for(const dark of [false,true]){
        await browser.evaluate(`document.documentElement.lang='${lang}';document.documentElement.dir='${lang==='ar'?'rtl':'ltr'}';document.body.classList.toggle('theme-dark',${dark});openFor('reviewer','Admin','${lang}')`);
        const layout=await browser.evaluate("({dir:getComputedStyle(el('accountingFinancialSurface')).direction,w:el('financialOutput').clientWidth,scroll:el('financialOutput').scrollWidth})");
        assert.equal(layout.dir,lang==='ar'?'rtl':'ltr');
        assert.ok(layout.w>=280&&layout.scroll<=layout.w+1,JSON.stringify(layout));
        if(shots&&((width===1440&&lang==='en'&&!dark)||(width===390&&lang==='ar'&&dark))){
          const surface=dark?'rgb(16, 25, 27)':'rgb(255, 255, 255)';
          await browser.wait("getComputedStyle(el('financialReload')).backgroundColor==="+JSON.stringify(surface));
          const clip=await browser.evaluate("(()=>{const r=el('accountingFinancialSurface').getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:Math.min(r.height,innerWidth<=390?1400:innerHeight),scale:1};})()");
          const out=await browser.call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
          fs.writeFileSync(path.join(shots,view+'-'+lang+'-'+width+'.png'),Buffer.from(out.data,'base64'));
        }
      }
    }
  }
  await browser.evaluate("openFor('reviewer','Admin','en');delayIncome=true");
  await select('income-statement');await browser.wait('Boolean(delayed)');
  await select('balance-sheet');await waitText('financialOutput','LYD 100.007');
  await browser.evaluate('delayed()');await waitText('financialOutput','LYD 100.007');
  await browser.evaluate('blockRead=true');
  await select('income-statement');await waitText('financialStatus','permissions');
  assert.equal(await browser.evaluate("el('financialOutput').textContent"),'');
  await browser.evaluate("blockRead=false;window.denyLedger=true;openFor('statements-only','Accountant');el('accountingFinancialButton').click()");
  await choosePeriod();
  await select('income-statement');
  await waitText('financialOutput','LYD 900.005');
  assert.equal(await browser.evaluate("el('accountingLedgerButton').hidden"),true);
  assert.equal(await browser.evaluate(find('#financialOutput','4000 · <img src=x> Posted income')+' === undefined'),true);
  assert.deepEqual(exceptions,[]);
});
