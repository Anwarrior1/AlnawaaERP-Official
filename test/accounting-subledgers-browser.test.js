'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');

test('posted subledgers show scoped balances, reconciliation and source workflows', {skip:!chromeAvailable}, async t=>{
  const scripts=['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals','accounting-subledger-contracts','accounting-subledgers'].map(name=>name+'.js');
  const html=fs.readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')+scripts.map(name=>'<script src="/'+name+'"></script>').join('');
  const server=http.createServer((req,res)=>{
    const name=req.url.slice(1);
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');
    if(!name)res.end(html);
    else if(scripts.includes(name)||name==='styles.css')res.end(fs.readFileSync(path.join('public',name)));
    else {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const browser=await startChrome();
  t.after(()=>browser.close());
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await browser.wait('Boolean(window.AccountingSubledgers)');
  await browser.evaluate(`
    window.el=id=>document.getElementById(id);
    window.writes=[];window.reads=[];window.n=0;window.problem=0;window.denied=false;
    const scope=['receivables','payables','sales','purchases','cash-bank'];
    const cabinet={customers:[{id:'c1',name:'Example Customer'}],suppliers:[{id:'s1',name:'Example Supplier'}],sales:[{id:'s2',label:'SALE-001'}],purchases:[{id:'p1',label:'PUR-001'}]};
    const registry=Object.fromEntries(scope.flatMap(key=>['configure','draft','approve','post','void','reverse','reconcile','allocate'].map(action=>[key+'.'+action,['Admin','Accountant']])));
    const mappings=[{id:'m1',bankAccountId:'b1',ledgerAccountId:'l1',accountName:'Example Bank',balance:'100.000'}];
    const documents={openItems:[{id:'i1',customerId:'c1',sourceType:'sale',sourceId:'s2',outstanding:'85.000',amount:'85.000',kind:'invoice',journalEntryId:'j1',description:'<img src=x>'}],
      credits:[{id:'c2',customerId:'c1',sourceId:'credit-1',outstanding:'15.000',amount:'15.000',kind:'credit-note'}]};
    const rec={id:'r1',mappingId:'m1',code:'BANK-01',status:'draft',revision:2,lines:[{id:'st1',date:'2026-01-02',amount:'15.000',reference:'Deposit'}],matches:[]};
    window.workspace=AccountingWorkspace.mount({
      element:el('accountingView'),getDirectory:key=>cabinet[key]??[],newKey:()=>String(++n),
      request:async(path,opts={})=>{
        const url=new URL(path,location.origin);reads.push(path);
        if(opts.method){writes.push({path,method:opts.method,body:opts.body,idempotencyKey:opts.idempotencyKey});if(problem){const statusCode=problem;problem=0;throw Object.assign(Error('fixture'),{statusCode});}return {};}
        if(url.pathname.endsWith('/calendar'))return {status:'unconfigured',settings:null,fiscalYears:{items:[]},periods:{items:[]}};
        if(url.pathname==='/api/accounting-controls')return {registry,activePolicy:{denials:[]}};
        if(url.pathname.endsWith('/aging')){
          if(denied)throw Object.assign(Error('denied'),{statusCode:403});
          return {configured:true,balance:'70.000',aging:{current:'85.000'},legacyCoverage:{unlinkedInvoiceCount:2},...documents};
        }
        if(url.pathname.endsWith('/statement'))return {openingBalance:'5.000',closingBalance:'70.000',transactions:documents.openItems};
        if(url.pathname.endsWith('/mappings'))return {mappings};
        if(url.pathname.endsWith('/ledger'))return {openingBalance:'5.000',closingBalance:'100.000',entries:documents.openItems};
        if(url.pathname.endsWith('/reconciliations/r1'))return {reconciliation:rec,state:{statementDifference:'0.000',bookDifference:'0.000'},outstanding:[{id:'jl1',date:'2026-01-02',amount:'15.000',journalNumber:'J-001'}],duplicateCandidates:[]};
        if(url.pathname.endsWith('/reconciliations'))return {reconciliations:[rec]};
        if(url.pathname.includes('sales-accounting/invoices'))return {source:{basis:'current-operational-invoice',record:{invoiceNumber:'SALE-001',total:'85.000'}},original:null,workflows:[]};
        if(url.pathname.includes('purchase-accounting/invoices'))return {source:{basis:'current-operational-invoice',record:{invoiceNumber:'PUR-001',total:'12.000'}},original:null,workflows:[]};
        if(url.pathname.endsWith('/workflows'))return {workflows:[],nextCursor:null};
        throw Object.assign(Error('denied'),{statusCode:403});
      }
    });
    el('loginScreen').remove();el('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(node=>node.classList.remove('active'));
    el('accountingView').classList.add('active');
    window.openFor=(user,role,lang='en')=>workspace.context({userId:user,role,language:lang,visible:true});
    window.findButton=(selector,text)=>Array.from(document.querySelectorAll(selector+' button')).find(button=>button.textContent===text);
    window.switchValue=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('change'));};
    openFor('u1','Accountant');el('accountingPostedTab').click();el('accountingSubledgerButton').click();
  `);
  const waitText=(id,text)=>browser.wait('el('+JSON.stringify(id)+').textContent.includes('+JSON.stringify(text)+')');
  const click=async(selector,text)=>{
    const query='findButton('+JSON.stringify(selector)+','+JSON.stringify(text)+')';
    await browser.wait('Boolean('+query+')');
    await browser.evaluate(query+'.click()');
  };
  const fill=values=>browser.evaluate('Object.entries('+JSON.stringify(values)+').forEach(([name,value])=>el("subledgerMutation").elements.namedItem(name).value=value)');
  const submit=()=>browser.evaluate("el('subledgerMutation').requestSubmit()");
  await waitText('subledgerResult','LYD 70.000');
  assert.equal(await browser.evaluate("el('subledgerResult').querySelectorAll('img').length"),0);
  assert.match(await browser.evaluate("el('subledgerResult').textContent"),/<img src=x>/);
  await click('#subledgerActions','Allocate posted credit');
  await browser.evaluate("el('subledgerMutation').elements.creditDocumentId.value='c2';el('subledgerMutation').elements.creditDocumentId.dispatchEvent(new Event('change',{bubbles:true}))");
  await click('#subledgerMutation','Add allocation');
  await fill({invoiceId:'i1',amount:'15.000',reference:'ALLOC-01',reason:'Reviewed allocation'});
  await browser.evaluate('problem=503');
  await submit();await waitText('subledgerModalStatus','exact request');
  await submit();await waitText('subledgerStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes[0]'),await browser.evaluate('writes[1]'));
  assert.deepEqual(await browser.evaluate('writes[1].body.allocations'),[{invoiceId:'i1',amount:'15.000'}]);

  await browser.evaluate("workspace.openSubledger('ap','statement','s1')");
  await waitText('subledgerResult','LYD 70.000');
  assert.equal(await browser.evaluate("reads.some(path=>path.startsWith('/api/payables/suppliers/s1/statement?'))"),true);
  await browser.evaluate("workspace.openSubledger('cash','mappings','b1')");
  await waitText('subledgerResult','LYD 100.000');
  await browser.wait("el('subledgerView').value==='ledger'");
  await browser.evaluate("switchValue('subledgerView','reconciliations')");
  await click('#subledgerResult','View details');
  await waitText('subledgerResult','Statement difference');
  await click('#subledgerActions','Match statement and journal lines');
  await fill({statementLineId:'st1',journalLineId:'jl1',reason:'Matched against bank statement'});
  await submit();await waitText('subledgerStatus','recorded');
  assert.equal(await browser.evaluate('writes.at(-1).path'),'/api/cash-bank/reconciliations/r1/matches');
  await click('#subledgerActions','Match statement and journal lines');
  await fill({statementLineId:'st1',journalLineId:'jl1',reason:'Concurrent fixture match'});
  await browser.evaluate('problem=409');
  await submit();await waitText('subledgerStatus','Review the refreshed evidence');
  assert.equal(await browser.evaluate("el('subledgerDialog').open"),false);

  await browser.evaluate("workspace.openSubledger('sale','invoice','s2')");
  await waitText('subledgerResult','SALE-001');
  await click('#subledgerActions','Prepare invoice recognition or correction');
  await fill({kind:'invoice',mode:'credit',description:'Existing operational invoice'});
  await browser.evaluate("el('subledgerMutation').elements.mode.dispatchEvent(new Event('change',{bubbles:true}))");
  await submit();await waitText('subledgerStatus','recorded');
  assert.equal(await browser.evaluate('writes.at(-1).body.saleId'),'s2');
  await browser.evaluate("workspace.openSubledger('purchase','invoice','p1')");
  await waitText('subledgerResult','PUR-001');
  await browser.wait("Boolean(findButton('#subledgerActions','Prepare invoice recognition or correction'))");
  const purchaseAction="findButton('#subledgerActions','Prepare invoice recognition or correction')";
  const pressKey=async(key,virtualKey)=>{
    for(const type of ['keyDown','keyUp'])await browser.call('Input.dispatchKeyEvent',{
      type,key,code:key,windowsVirtualKeyCode:virtualKey,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{}),
    });
  };
  await browser.evaluate(purchaseAction+'.focus()');
  await pressKey('Enter',13);
  await browser.wait("el('subledgerDialog').open && document.activeElement.name==='kind'");
  await pressKey('Escape',27);
  await browser.wait("!el('subledgerDialog').open && document.activeElement==="+purchaseAction);
  const shots=process.env.ALNAWAA_PHASE3_SCREENSHOTS;
  for(const width of [1440,768,390]) {
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    for(const lang of ['en','ar']) for(const dark of [false,true]) {
      await browser.evaluate(`document.documentElement.lang='${lang}';document.documentElement.dir='${lang==='ar'?'rtl':'ltr'}';document.body.classList.toggle('theme-dark',${dark});openFor('u1','Accountant','${lang}')`);
      const layout=await browser.evaluate("({dir:getComputedStyle(el('accountingSubledgerSurface')).direction,w:el('subledgerFilters').clientWidth,scroll:el('subledgerFilters').scrollWidth})");
      assert.equal(layout.dir,lang==='ar'?'rtl':'ltr');
      await waitText('subledgerResult',lang==='ar'?'الفاتورة التشغيلية الحالية':'Current operational invoice');
      assert.ok(layout.w>=280&&layout.scroll<=layout.w+1,JSON.stringify(layout));
      if(shots&&((width===1440&&lang==='en'&&!dark)||(width===390&&lang==='ar'&&dark))){
        if(dark)await browser.wait("getComputedStyle(el('subledgerActions').querySelector('button')).backgroundColor==='rgb(16, 25, 27)'");
        const clip=await browser.evaluate("(()=>{const rect=el('accountingSubledgerSurface').getBoundingClientRect();return{x:rect.x+scrollX,y:rect.y+scrollY,width:rect.width,height:Math.min(rect.height,innerHeight),scale:1};})()");
        const out=await browser.call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
        fs.writeFileSync(path.join(shots,'posted-subledger-'+lang+'-'+width+'.png'),Buffer.from(out.data,'base64'));
      }
    }
  }
  await browser.evaluate("openFor('manager','Manager');el('accountingSubledgerButton').click()");
  await waitText('subledgerResult','LYD 70.000');
  assert.equal(await browser.evaluate("Boolean(findButton('#subledgerActions','Allocate posted credit'))"),false);
  await browser.evaluate("denied=true;el('subledgerFilters').requestSubmit()");
  await waitText('subledgerStatus','permissions');
  assert.equal(await browser.evaluate("el('subledgerResult').textContent"),'');
});
