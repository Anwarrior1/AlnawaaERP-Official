'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const {reportPath,executionEvidence}=require('../public/accounting-automatic-posting');

test('automatic posting workspace uses canonical, bounded report reads',()=>{
  const base='/api/automatic-posting';
  assert.equal(reportPath({view:'status'}),base);
  assert.equal(reportPath({view:'operations',source:'sale',cursor:'next'}),base+'/operations?sourceType=sale&limit=25&cursor=next');
  assert.equal(reportPath({view:'exceptions'}),base+'/operations?limit=25');
  assert.equal(reportPath({view:'detail',id:'operation-a'}),base+'/operations/operation-a?limit=25');
  assert.equal(reportPath({view:'detail',id:'../policies'}),null);
  assert.equal(reportPath({view:'legacy',source:'sale'}),base+'/legacy-review?sourceType=sale&limit=25');
  assert.equal(reportPath({view:'legacy',source:'sales'}),null);
  assert.equal(reportPath({view:'policies'}),base+'/policies?limit=26');
  assert.equal(reportPath({view:'reconciliation',periodId:'period-a'}),base+'/reconciliation?periodId=period-a');
  assert.equal(reportPath({view:'reconciliation'}),null);
  assert.equal(reportPath({view:'execute'}),null);
});

test('an execution request or an attempt never replaces the authoritative plan status',()=>{
  const approved={id:'plan-a',status:'approved'};
  const attempt={planId:'plan-a',action:'attempt-failed'};
  const request={planId:'plan-a',action:'execution-requested'};
  const unrelated={planId:'plan-b',action:'attempt-failed'};
  assert.equal(executionEvidence(approved,[unrelated,request,attempt]),'execution-requested');
  assert.equal(executionEvidence(approved,[unrelated,attempt,request]),'attempt-failed');
  assert.equal(executionEvidence(approved,[unrelated]),'awaitingService');
  assert.equal(executionEvidence({...approved,status:'posted'},[attempt,request]),'posted');
  assert.equal(executionEvidence({...approved,status:'voided'},[request]),'');
});

test('Chrome verifies automatic status, trace, exceptions, policy scope, reconciliation and permission changes',{skip:!chromeAvailable},async t=>{
  const scripts=['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals','accounting-automatic-posting'].map(name=>name+'.js');
  const html=fs.readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')+scripts.map(name=>'<script src="/'+name+'"></script>').join('');
  const server=http.createServer((req,res)=>{
    const name=req.url.slice(1);
    if (!name) {res.setHeader('Content-Type','text/html');res.end(html);}
    else if (scripts.includes(name)||name==='styles.css') {
      res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'text/css');
      res.end(fs.readFileSync(path.join('public',name)));
    } else {res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const browser=await startChrome();
  t.after(()=>browser.close());
  const exceptions=[];
  browser.events(event=>{if(event.method==='Runtime.exceptionThrown')exceptions.push(event.params.exceptionDetails.exception?.description);});
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await browser.wait('Boolean(window.AccountingAutomaticPosting)');
  await browser.evaluate(`
    window.el=id=>document.getElementById(id);
    window.calls=[];window.operational=[];window.fixtureStatus='disabled';
    const period={id:'p1',code:'APR 2027',startDate:'2027-04-01',endDate:'2027-04-30',status:'locked'};
    const secondPeriod={...period,id:'p2',code:'MAY 2027',startDate:'2027-05-01',endDate:'2027-05-31'};
    const year={id:'y1',code:'2027'};
    const policies=Array.from({length:26},(_,index)=>({id:'policy-'+String(index+1).padStart(2,'0'),sequence:index+1,status:index===25?'active':'voided',cutoverDate:'2027-04-01',serviceActorId:'posting-service',configuration:{scopes:['sale','purchase']}}));
    const failure={id:'failure-1',action:'attempt-failed',actorName:'Accounting service',at:'2027-04-05T12:00:00Z',reason:'Review the captured source and period.',planId:null,snapshot:{stage:'prepare',factId:'fact-1',policyId:'policy-26',requestId:'automatic'}};
    const operation={id:'op-1',sourceType:'sale',sourceId:'sale-original',event:'recognition',eligible:true,origin:'operational',policyId:'policy-26'};
    window.reconcile=(id,amount)=>({period:{id},canonical:{postedPlans:2,expectedRoles:'3',actualRoles:'3',complete:true,pendingEligibleOperations:1},
      payroll:{accounts:[{accountId:'payroll-account',registeredPayrollBalance:amount,generalLedgerBalance:'5.125'}],reconciled:false},
      subledgers:{inventory:{postedScopeReconciled:true,fullyReconciled:false}},fullyReconciled:false});
    window.workspace=AccountingWorkspace.mount({
      element:el('accountingView'),
      canOpenOperational:()=>true,
      onOperational:(view,id)=>operational.push([view,id]),
      request:async(url,opts)=>{
        calls.push({url,signal:opts.signal,method:opts.method||'GET',body:opts.body});
        const {pathname,searchParams:query}=new URL(url,location.origin);
        if(pathname.endsWith('/calendar'))return {status:'configured',settings:{baseCurrency:'LYD',precision:3,cutoverDate:'2027-04-01'},selectedFiscalYear:year,fiscalYears:{items:[year]},periods:{items:[period,secondPeriod]}};
        if(pathname==='/api/general-ledger/options')throw Object.assign(Error('denied'),{statusCode:403});
        if(pathname==='/api/automatic-posting'){
          if(window.statusCode)throw Object.assign(Error('fixture'),{statusCode:window.statusCode});
          return {state:fixtureStatus,policy:fixtureStatus==='enabled'?policies.at(-1):null,currency:'LYD',precision:3,historicalBackfill:false};
        }
        if(pathname.endsWith('/operations'))return query.has('cursor')
          ?{operations:[{...operation,id:'op-2',sourceId:'sale-secondary'}],nextCursor:null}
          :{operations:[{...operation,plans:[{id:'plan-1',status:'posted'}],review:failure}],nextCursor:'op-1'};
        if(pathname.endsWith('/operations/op-1'))return {
          operation,aliases:[{sourceType:'sale',sourceId:'sale-alias',event:'recognition'}],
          facts:[{id:'fact-1',version:1,snapshot:{amount:'9007199254740993.125',text:'<img src=x onerror=alert(1)>'},sourceHash:'SOURCE-HASH'}],
          plans:[
            {id:'plan-1',status:'posted',revision:3,postingDate:'2027-04-05',fingerprint:'PLAN-HASH',roles:[
              {role:'primary',module:'sales',journalEntryId:'journal-a',journalHref:'/api/journals/journal-a'},
              {role:'unknown',journalEntryId:'journal-b',journalHref:'https://example.org/untrusted'}]},
            {id:'plan-2',status:'approved',originalPlanId:'plan-1',revision:2,roles:[]},
          ],
          events:[{planId:'plan-2',action:'execution-requested',actorName:'Reviewer'},failure],
        };
        if(pathname.endsWith('/policies'))return {policies:query.has('cursor')?policies.slice(25):policies};
        if(pathname.endsWith('/legacy-review'))return {records:[{id:'legacy-source',date:'2026-12-01'}],status:'registration-unverified'};
        if(pathname.endsWith('/reconciliation')){
          const id=query.get('periodId');
          if(window.holdReconcile&&id==='p1')return new Promise(resolve=>window.lateReconcile=resolve);
          return reconcile(id,'9007199254740993.125');
        }
        if(pathname==='/api/journals/journal-a')return {journal:{id:'journal-a',journalNumber:'J-APR-A',status:'posted',state:'posted',postingDate:'2027-04-05',totals:{debit:'5.125',credit:'5.125',balanced:true},lines:[]},events:[]};
        throw Object.assign(Error('denied'),{statusCode:403});
      },
    });
    el('loginScreen').remove();
    el('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(node=>node.classList.remove('active'));
    el('accountingView').classList.add('active');
    window.openFor=(userId,role,language='en',dark=false)=>{
      AlnawaaI18n.setLocale(language);
      document.documentElement.lang=language;
      document.documentElement.dir=language==='ar'?'rtl':'ltr';
      document.body.classList.toggle('theme-dark',dark);
      workspace.context({userId,role,language,visible:true});
    };
    window.choose=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('change',{bubbles:true}));};
    openFor('reviewer','Admin');
    el('accountingPostedTab').click();
    el('accountingSidebarDestinations').hidden=false;
    el('accountingAutomaticButton').focus();
  `);
  for(const type of ['keyDown','keyUp']) {
    await browser.call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
  }
  const waitText=(id,text)=>browser.wait('el('+JSON.stringify(id)+').textContent.includes('+JSON.stringify(text)+')');
  const select=async view=>browser.evaluate('choose("automaticReport",'+JSON.stringify(view)+')');
  const click=async id=>browser.evaluate('el('+JSON.stringify(id)+').click()');
  const outputButton=async label=>browser.evaluate("[...el('automaticOutput').querySelectorAll('button')].find(button=>button.textContent==="+JSON.stringify(label)+").click()");
  await waitText('automaticOutput','Integration policy inactive');
  assert.equal(await browser.evaluate('document.activeElement.id'),'automaticHeading');
  assert.equal(await browser.evaluate("el('accountingLedgerButton').hidden"),true);
  await browser.evaluate("fixtureStatus='enabled';el('automaticReload').click()");
  await waitText('automaticOutput','posting-service');

  await select('exceptions');
  await waitText('automaticOutput','Last recorded failure');
  await click('automaticNext');
  await waitText('automaticOutput','No recorded failures on this page');
  await click('automaticPrevious');
  await waitText('automaticOutput','Last recorded failure');
  await outputButton('Open source trace');
  await waitText('automaticOutput','Execution requested');
  assert.match(await browser.evaluate("el('automaticOutput').textContent"),/Original plan IDplan-1/);
  assert.match(await browser.evaluate("el('automaticOutput').textContent"),/9007199254740993\.125/);
  assert.equal(await browser.evaluate("el('automaticOutput').querySelectorAll('img').length"),0);
  assert.equal(await browser.evaluate("[...el('automaticOutput').querySelectorAll('button')].filter(node=>node.textContent==='Open posted journal').length"),1);
  await outputButton('Open operational source');
  assert.deepEqual(await browser.evaluate('operational'),[['invoices','sale-original']]);
  await outputButton('Open posted journal');
  await waitText('journalDetailContent','J-APR-A');
  await waitText('journalBack','Back to automatic posting');
  await click('journalBack');
  await waitText('automaticOutput','SOURCE-HASH');

  const shots=process.env.ALNAWAA_PHASE6_SCREENSHOTS;
  for (const width of [390,768,1440]) {
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:false});
    for (const language of ['en','ar']) for (const dark of [false,true]) {
      await browser.evaluate(`openFor('reviewer','Admin',${JSON.stringify(language)},${dark})`);
      const state=await browser.evaluate(`({direction:getComputedStyle(el('automaticOutput')).direction,width:el('automaticOutput').clientWidth,
        scroll:el('automaticOutput').scrollWidth,dark:document.body.classList.contains('theme-dark')})`);
      assert.equal(state.direction,language==='ar'?'rtl':'ltr');
      assert.equal(state.dark,dark);
      assert.ok(state.width>=260&&state.scroll<=state.width+1,JSON.stringify(state));
      if (shots&&((width===1440&&language==='en'&&!dark)||(width===390&&language==='ar'&&dark))) {
        const background=dark?'rgb(16, 25, 27)':'rgb(255, 255, 255)';
        await browser.wait("getComputedStyle(el('automaticReload')).backgroundColor==="+JSON.stringify(background));
        const clip=await browser.evaluate(`(()=>{const r=el('accountingAutomaticSurface').getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:Math.min(r.height,1250),scale:1};})()`);
        const shot=await browser.call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
        fs.writeFileSync(path.join(shots,'automatic-trace-'+language+'-'+width+'.png'),Buffer.from(shot.data,'base64'));
      }
    }
  }
  await browser.evaluate("openFor('reviewer','Admin')");
  await select('policies');
  await waitText('automaticOutput','policy-25');
  assert.doesNotMatch(await browser.evaluate("el('automaticOutput').textContent"),/policy-26/);
  await click('automaticNext');
  await waitText('automaticOutput','policy-26');
  await select('legacy');
  await waitText('automaticStatus','Select a source type');
  await browser.evaluate("choose('automaticSource','sale')");
  await waitText('automaticOutput','legacy-source');
  await select('reconciliation');
  await waitText('automaticStatus','Select an accounting period');
  await browser.evaluate("holdReconcile=true;choose('accountingPeriod','p1')");
  await browser.wait('Boolean(window.lateReconcile)');
  await browser.evaluate("choose('accountingPeriod','p2');lateReconcile(reconcile('p1','999999.111'))");
  await waitText('automaticOutput','MAY 2027');
  assert.match(await browser.evaluate("el('automaticOutput').textContent"),/9,007,199,254,740,993\.125/);
  assert.doesNotMatch(await browser.evaluate("el('automaticOutput').textContent"),/999,999\.111/);
  assert.equal(await browser.evaluate("calls.find(call=>call.url.includes('reconciliation?periodId=p1')).signal.aborted"),true);

  if (shots) {
    const clip=await browser.evaluate(`(()=>{const r=el('accountingAutomaticSurface').getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1};})()`);
    const shot=await browser.call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
    fs.writeFileSync(path.join(shots,'automatic-reconciliation-en-1440.png'),Buffer.from(shot.data,'base64'));
  }
  await select('status');
  await waitText('automaticOutput','posting-service');
  await browser.evaluate("fixtureStatus='unknown';el('automaticReload').click()");
  await waitText('automaticStatus','Could not load automatic posting evidence');
  assert.equal(await browser.evaluate("el('automaticOutput').textContent"),'');
  await browser.evaluate("statusCode=403;el('automaticReload').click()");
  await waitText('automaticStatus','permission');
  assert.equal(await browser.evaluate("el('automaticOutput').textContent"),'');
  await browser.evaluate("statusCode=503;el('automaticReload').click()");
  await waitText('automaticStatus','PostgreSQL');
  await browser.evaluate("openFor('reader','Accountant')");
  assert.equal(await browser.evaluate("el('automaticReport').querySelector('[value=policies]').disabled"),true);
  await browser.evaluate("openFor('reader','Manager')");
  assert.equal(await browser.evaluate("el('accountingAutomaticButton').hidden&&el('accountingAutomaticSurface').hidden"),true);
  assert.equal(await browser.evaluate("calls.every(call=>call.method==='GET'&&!call.body)"),true);
  assert.deepEqual(exceptions,[]);
});
