'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');

test('period controls browser confirms consequences, retries exactly and refreshes conflicts', {skip:!chromeAvailable}, async t=>{
  const files=['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals','accounting-chart','accounting-period-controls'].map(name=>name+'.js');
  const html=fs.readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')+
    files.map(name=>'<script src="/'+name+'"></script>').join('');
  const server=http.createServer((req,res)=>{
    const name=new URL(req.url ?? "/", "http://127.0.0.1").pathname.slice(1);
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');
    if(!name)res.end(html);
    else if(files.includes(name)||name==='styles.css')res.end(fs.readFileSync(path.join('public',name)));
    else {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const browser=await startChrome();
  t.after(()=>browser.close());
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await browser.wait('Boolean(window.AccountingPeriodControls)');
  await browser.evaluate(`
    window.period={id:'p1',code:'FY-01',status:'open',startDate:'2026-01-01',endDate:'2026-01-31'};
    window.rows=[]; window.events=[]; window.writes=[]; window.actor='a'; window.n=0; window.errorCode=503;
    window.horizon=null; window.policy={denials:[]};
    const year={id:'y1',code:'FY-26',startDate:'2026-01-01',endDate:'2026-12-31'};
    const registry=Object.fromEntries(['settings.lock','settings.reopen','controls.configure','controls.approve','controls.reopen','controls.void'].map(key=>[key,['Admin']]));
    const settings={cutoverDate:'2026-01-01',baseCurrency:'LYD',precision:3};
    window.el=id=>document.getElementById(id);
    window.workspace=AccountingWorkspace.mount({element:el('accountingView'),newKey:()=>String(++n),
      async request(url,options) {
        if(url.includes('/calendar?')) return {status:'configured',settings,selectedFiscalYear:year,fiscalYears:{items:[year]},periods:{items:[{...period}]}};
        if(options.method){
          writes.push({url,options});
          if(errorCode){const statusCode=errorCode;errorCode=0;throw Object.assign(Error('synthetic'),{statusCode});}
          const {body}=options;
          if(url.endsWith('/lock')){period.status='locked';events.push({sequence:'1',action:'lock',reason:body.reason,actorName:'Admin A',at:'2026-01-02T10:00:00Z'});}
          else if(url.endsWith('/reopenings'))rows=[{id:'r1',periodId:'p1',status:'draft',revision:1,createdById:actor,createdByName:'Admin A',createdAt:'2026-01-02T10:30:00Z',updatedById:actor,reason:body.reason}];
          else if(url.endsWith('/approve')) rows=[{...rows[0],status:'approved',revision:2,approvedById:actor,approvedByName:'Admin B',approvedAt:'2026-01-02T12:00:00Z',approvalReason:body.reason}];
          else if(url.endsWith('/apply')) {period.status='open';rows=[{...rows[0],status:'applied',revision:rows[0].revision+1,appliedAt:'2026-01-03T10:00:00Z'}];}
          return {};
        }
        if(url.includes('kind=status'))return {registry,activePolicy:policy};
        if(url.includes('kind=reopenings'))return {records:rows.map(row=>({...row}))};
        if(url.includes('financial-statements/closes'))return {period:{...period},sealedThrough:horizon};
        if(url.includes('kind=audit')) {
          const query=new URL(url,location.origin).searchParams;
          if(query.get('entityType')!=='AccountingPeriod'||query.get('entityId')!=='p1') throw Error('Audit scope changed');
          if(query.get('cursor')==='1') return {events:[{sequence:'2',action:'lock',actorName:'Previous admin',reason:'Older fixture event'}],nextCursor:null};
          return {events:[...events],nextCursor:events.length?'1':null};
        }
        throw Object.assign(Error('denied'),{statusCode:403});
      }});
    el('loginScreen').remove();
    el('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(el=>el.classList.remove('active'));
    el('accountingView').classList.add('active');
    window.openFor=(id,role='Admin')=>{
      actor=id;
      workspace.context({userId:id,role,visible:true,language:'en'});
      el('accountingPostedTab').click();
      el('accountingSettingsButton').click();
    };
    window.choosePeriod=()=>{el('accountingPeriod').value='p1';el('accountingPeriod').dispatchEvent(new Event('change'));};
    window.findAction=text=>Array.from(el('periodControlDetails').querySelectorAll('button')).find(button=>button.textContent===text);
    openFor('a');
  `);
  const pickPeriod=async()=>{
    await browser.wait("el('accountingPeriod').options.length===2");
    await browser.evaluate('choosePeriod()');
  };
  await pickPeriod();
  const waitAction=text=>browser.wait('Boolean(findAction('+JSON.stringify(text)+'))');
  const clickAction=text=>browser.evaluate('findAction('+JSON.stringify(text)+').click()');
  const submit=value=>browser.evaluate("el('periodActionReason').value="+JSON.stringify(value)+";el('periodActionForm').requestSubmit()");
  await waitAction('Lock period');
  await browser.evaluate("findAction('Lock period').focus()");
  for(const type of ['keyDown','keyUp'])await browser.call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
  await browser.wait("el('periodActionDialog').open");
  assert.match(await browser.evaluate("el('periodActionDescription').textContent"),/Posting dates.*blocked/);
  assert.equal(await browser.evaluate('document.activeElement.id'),'periodActionReason');
  await browser.evaluate("el('periodActionCancel').click()");
  await browser.wait("!el('periodActionDialog').open && document.activeElement===findAction('Lock period')");
  assert.equal(await browser.evaluate('writes.length'),0);
  await clickAction('Lock period');
  await submit('   ');
  await browser.wait("el('periodActionFeedback').textContent.includes('Enter a reason')");
  assert.equal(await browser.evaluate('writes.length'),0);
  await submit('Synthetic lock');
  await browser.wait("el('periodActionReason').readOnly");
  await browser.evaluate("el('periodActionForm').requestSubmit()");
  try {
    await waitAction('Request reopening');
  } catch(error) {
    const snapshot=await browser.evaluate("({writes, period, feedback:el('periodControlFeedback').textContent, selection:el('periodControlSelection').textContent, dialog:el('periodActionDialog').open, form:el('periodActionFeedback').textContent, hint:el('periodControlHint').textContent})");
    throw Error(JSON.stringify(snapshot),{cause:error});
  }
  assert.deepEqual(await browser.evaluate('writes[0]'),await browser.evaluate('writes[1]'));
  assert.match(await browser.evaluate("el('periodAuditHistory').textContent"),/Synthetic lock/);
  await browser.evaluate("el('periodAuditMore').closest('details').open=true;el('periodAuditMore').click()");
  await browser.wait("el('periodAuditHistory').textContent.includes('Older fixture event')");
  assert.equal(await browser.evaluate("el('periodAuditMore').hidden"),true);

  await browser.evaluate('horizon="2026-01-31";el("periodControlReload").click()');
  await browser.wait("el('periodControlSelection').textContent.includes('sealed')");
  assert.equal(await browser.evaluate("Boolean(findAction('Request reopening'))"),false);
  await browser.evaluate('horizon=null;el("periodControlReload").click()');
  await waitAction('Request reopening');
  await clickAction('Request reopening');
  await submit('Synthetic request');
  await waitAction('Void request');
  assert.equal(await browser.evaluate("Boolean(findAction('Approve request'))"),false);

  await browser.evaluate("openFor('b')");
  await pickPeriod();
  await waitAction('Approve request');
  await clickAction('Approve request');
  assert.match(await browser.evaluate("el('periodActionDescription').textContent"),/different administrator/);
  await submit('Synthetic approval');
  await browser.wait("el('periodRequestHistory').textContent.includes('Approved')");
  assert.equal(await browser.evaluate("Boolean(findAction('Apply approved reopening'))"),false);
  await browser.evaluate("openFor('a')");
  await pickPeriod();
  await waitAction('Apply approved reopening');
  await clickAction('Apply approved reopening');
  await browser.evaluate('rows[0].revision=3;errorCode=409');
  await submit('Synthetic apply');
  await browser.wait("!el('periodActionDialog').open && el('periodRequestHistory').textContent.includes('Revision · 3')");
  assert.match(await browser.evaluate("el('periodControlFeedback').textContent"),/changed/);
  assert.equal(await browser.evaluate('writes.at(-1).options.body.expectedRevision'),2);
  await clickAction('Apply approved reopening');
  await browser.evaluate("errorCode=403");
  await submit('Synthetic apply');
  await browser.wait("el('periodControlFeedback').textContent.includes('permission')");
  assert.equal(await browser.evaluate("Boolean(findAction('Apply approved reopening'))"),false);
  await browser.evaluate("el('periodControlReload').click()");
  await waitAction('Apply approved reopening');
  await clickAction('Apply approved reopening');
  const shots=process.env.ALNAWAA_PHASE2_SCREENSHOTS;
  const capture=async name=>{
    if(!shots)return;
    const result=await browser.call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(shots,name),Buffer.from(result.data,'base64'));
  };
  for(const width of [1440,768,390]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:880,deviceScaleFactor:1,mobile:false});
    for(const lang of ['en','ar']) for(const dark of [false,true]){
      await browser.evaluate(`document.documentElement.dir='${lang==='ar'?'rtl':'ltr'}';document.documentElement.lang='${lang}';document.body.classList.toggle('theme-dark',${dark});workspace.context({userId:'a',role:'Admin',visible:true,language:'${lang}'})`);
      assert.match(await browser.evaluate("el('periodActionDescription').textContent"),lang==='ar'?/تنفيذ/:/Apply reopening/);
      assert.equal(await browser.evaluate("getComputedStyle(el('periodActionDialog')).direction"),lang==='ar'?'rtl':'ltr');
      assert.ok(await browser.evaluate("el('periodActionDialog').getBoundingClientRect().width<innerWidth"));
      if(width===1440&&lang==='en'&&!dark)await capture('period-confirmation-en-light.png');
      if(width===390&&lang==='ar'&&dark)await capture('period-confirmation-ar-dark.png');
    }
  }
  await submit('Synthetic apply');
  await browser.wait("el('periodControlSelection').textContent.includes('مفتوحة') || el('periodControlSelection').textContent.includes('Open')");
  assert.equal(await browser.evaluate('writes.at(-1).options.body.expectedRevision'),3);
  await browser.evaluate("openFor('reader','Accountant')");
  await pickPeriod();
  await browser.wait("el('periodRequestHistory').textContent.includes('Applied')");
  assert.equal(await browser.evaluate("el('periodControlActions').childElementCount"),0);
});
