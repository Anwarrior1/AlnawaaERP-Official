'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const {registry}=require('../lib/accounting-control-permissions');

test('Phase 4 browser renders authoritative inventory, schedules and tax evidence and guards writes', {skip:!chromeAvailable}, async t=>{
  const scripts=['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals',
    'accounting-subledger-contracts','accounting-subledgers','accounting-specialist-contracts','accounting-specialist'].map(name=>name+'.js');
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
  const browser=await startChrome();
  t.after(()=>browser.close());
  const exceptions=[];
  browser.events(event=>{if(event.method==='Runtime.exceptionThrown')exceptions.push(event.params.exceptionDetails.exception?.description);});
  await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await browser.wait('Boolean(window.AccountingSpecialist)');
  await browser.evaluate(`
    window.el=id=>document.getElementById(id);
    window.writes=[];window.reads=[];window.serial=0;window.problem=0;window.denied=false;window.denials=[];window.refreshed=0;
    const registry=${JSON.stringify(registry)};
    const zero={signed:'0.000',credit:'0.000',debit:'0.000',side:'zero',normalSide:'debit'};
    const trialBalance={openingDebit:'0.000',openingCredit:'0.000',periodDebit:'0.000',periodCredit:'0.000',closingDebit:'0.000',closingCredit:'0.000',
      balanced:true,differences:{opening:'0.000',movement:'0.000',closing:'0.000'}};
    const period={id:'period1',code:'JAN',startDate:'2026-01-01T00:00:00.000Z',endDate:'2026-01-31T00:00:00.000Z',status:'open'};
    const year={id:'year1',code:'2026',startDate:'2026-01-01',endDate:'2026-12-31'};
    const calendar={status:'configured',settings:{baseCurrency:'LYD',precision:3,cutoverDate:'2026-01-01'},selectedFiscalYear:year,fiscalYears:{items:[year]},periods:{items:[period]}};
    const stock={medicineId:'m1',product:{name:'<img src=fixture> Test medicine',sku:'F-01',batch:'BN-01'},quantity:9,value:'444.005',physicalQuantity:null};
    const inv={configured:true,settings:{method:'recorded-transaction-cost',cogsAccountId:'cogs1',inventoryAccountId:'inv1'},basis:'approved-recorded-transaction-cost'};
    const posted={id:'w1',kind:'issue',postingDate:'2026-01-20',status:'posted',state:'posted',revision:3,journalEntryId:'j1',payload:{saleId:'sale1'},
      journalEntry:{status:'posted',lines:[{accountId:'cogs1',debit:'3.125',credit:'0.000'},{accountId:'inv1',debit:'0.000',credit:'3.125'}]}};
    const draft={id:'w2',kind:'issue',status:'draft',state:'draft',revision:2,createdById:'u1',updatedById:'u1',payload:{saleId:'sale1'}};
    const asset={id:'a1',name:'Dispensing equipment',code:'ASSET-01',purchaseWorkflow:{id:'pw1',purchaseId:'purchase1',journalEntryId:'j2'}};
    const installment={id:'installment1',number:2,dueDate:'2026-01-31',amount:'23.125',closingValue:'88.375'};
    const exp={id:'e1',mode:'recurring',sourceReference:'RENT-01',amount:'999.999',sourceSnapshot:{expenseId:'op1'}};
    const doc={id:'tx1',kind:'sale',mode:'external',currencyCode:'USD',sourceReference:'USD-SALE-01',lockVersion:2,
      calculation:{foreignGross:'18.125001',baseGross:'84.010',baseTax:'4.012'}};
    const rate={id:'rate1',reference:'TAX-V2',effectiveDate:'2026-01-01',ratePpm:100000,treatment:'standard'};
    const quote={currency:{code:'USD',precision:6},taxRate:rate,exchangeRate:{id:'fx1',rate:'4.625000000000'},
      calculation:{precision:6,foreignGross:'18.125001',baseGross:'84.010',baseTax:'4.012'},baseCurrency:'LYD',basePrecision:3};
    const cabinet={medicines:[{id:'m1',name:'Test medicine'}],expenses:[{id:'op1',label:'OP-01'}]};
    window.workspace=AccountingWorkspace.mount({
      element:el('accountingView'),getDirectory:key=>cabinet[key]??[],newKey:()=>String(++serial),refreshInventory:async()=>{refreshed++;},
      request:async(path,opts={})=>{
        const {pathname,searchParams}=new URL(path,location.origin);reads.push(path);
        if(opts.method){
          writes.push({path,body:opts.body,idempotencyKey:opts.idempotencyKey});
          if(problem){const code=problem;problem=0;throw Object.assign(Error('fixture rejection'),{statusCode:code});}
          return {};
        }
        if(pathname.endsWith('/calendar'))return calendar;
        if(pathname==='/api/accounting-controls')return {registry,activePolicy:{denials}};
        if(pathname==='/api/ledger-accounts')return {accounts:[{id:'cogs1',code:'501',name:'COGS',active:true,isPosting:true}]};
        if(pathname==='/api/trial-balance')return {period,generatedAt:'2026-01-31T00:00:00Z',rows:[],totals:{trialBalance},warnings:[]};
        if(pathname==='/api/general-ledger/options')return {accounts:[{id:'cogs1',code:'501',name:'COGS',active:true}]};
        if(pathname==='/api/general-ledger')return {period,generatedAt:'2026-01-31T00:00:00Z',account:{id:'cogs1',code:'501',name:'COGS',active:true},openingBalance:zero,closingBalance:zero,periodDebit:'0.000',periodCredit:'0.000',lineCount:'0',lines:[]};
        if(pathname==='/api/journals/j1')return {journal:{id:'j1',status:'posted',journalNumber:'J-01',lines:[]}};
        if(pathname==='/api/cash-bank/mappings')return {mappings:[]};
        if(pathname.includes('/invoices/')&&pathname.includes('-accounting'))return {source:{basis:'current-operational-invoice',record:{invoiceNumber:'EXISTING-01',total:'23.125'}},workflows:[]};
        if(pathname==='/api/sales-accounting/reconciliation')return {taxSourceAdjustments:[{documentId:'tx1',sourceType:'sale',sourceId:'postedSaleWorkflow'}]};
        if(pathname==='/api/receivables/workflows')return {workflows:[]};
        if(pathname.endsWith('/valuation')){
          if(denied)throw Object.assign(Error('denied'),{statusCode:403});
          return {...inv,batches:[stock],pendingSources:[{type:'purchase',id:'purchase1'}],unreviewedBatches:[{medicineId:'m1',stock:1}],totalValue:'444.005',generalLedgerValue:'444.005',difference:'0.000',physicalQuantityBasis:'not-inferred-for-historical-date',postedScopeReconciled:true,fullyReconciled:false};
        }
        if(pathname==='/api/inventory-accounting/ledger')return {...inv,openingValue:'1.000',closingValue:'444.005',entries:[{id:'entry-1',kind:'issue',quantity:-1,value:'-3.125',journalEntryId:'j1'}],nextCursor:searchParams.has('cursor')?null:'opaque-2'};
        if(pathname==='/api/inventory-accounting/workflows')return {...inv,workflows:[posted,draft,{...draft,id:'w3',payload:{saleId:'other'}}]};
        if(pathname.endsWith('/workflows/w1'))return {workflow:{...posted,status:'approved',state:'approved'}};
        if(pathname.endsWith('/workflows/w2'))return {workflow:draft};
        if(pathname==='/api/fixed-assets/assets')return {rows:[{...asset,state:{capitalized:true,cost:'111.500'}}],totals:{carryingValue:'88.375'}};
        if(pathname==='/api/fixed-assets/assets/a1')return {asset,state:{capitalized:true,carryingValue:'88.375',nextNumber:2},schedule:[installment]};
        if(pathname.endsWith('/assets/a1/schedule'))return {rows:[installment]};
        if(pathname==='/api/fixed-assets/categories')return {rows:[]};
        if(pathname==='/api/expenses-revenue/documents')return {rows:[exp],totalsByKind:{expense:{recognized:'1.125'}}};
        if(pathname==='/api/expenses-revenue/documents/e1')return {document:exp,state:{recognized:'1.125',nextNumber:2}};
        if(pathname.endsWith('/documents/e1/schedule'))return {rows:[{...installment,periodId:'period1',amount:'333.333'}]};
        if(pathname.endsWith('/classifications'))return {rows:[{id:'class1',code:'ER-1',name:'Rent',kind:'expense'}]};
        if(pathname==='/api/tax-currencies/documents')return {rows:[doc]};
        if(pathname==='/api/tax-currencies/documents/tx1')return {document:doc,state:{recognized:true,foreignOutstanding:'18.125001',realizedFX:'0.012'}};
        if(pathname==='/api/tax-currencies/quote')return quote;
        if(pathname==='/api/tax-currencies/currencies')return {currencies:[{code:'LYD',precision:3},{code:'USD',precision:6}]};
        if(pathname==='/api/tax-currencies/tax-rates')return {rows:[rate]};
        if(pathname==='/api/tax-currencies/exchange-rates')return {rows:[{id:'fx1',rate:'4.625000000000',currencyCode:'USD'}]};
        if(pathname==='/api/tax-currencies/tax-report')return {rows:[{id:'tr1',documentId:'tx1',outputTax:'4.012'}],totals:{netTaxLiability:'4.012'}};
        if(pathname==='/api/tax-currencies/fx-report')return {rows:[doc],totals:{realizedFX:'0.012',unrealizedFX:'0.034'}};
        return {rows:[]};
      },
    });
    el('loginScreen').remove();el('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(node=>node.classList.remove('active'));
    el('accountingView').classList.add('active');
    window.openFor=(userId,role,language='en')=>{AlnawaaI18n.setLocale(language);workspace.context({userId,role,language,visible:true});};
    window.findButton=(selector,text)=>Array.from(document.querySelectorAll(selector+' button')).find(button=>button.textContent===text);
    window.choose=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('change',{bubbles:true}));};
    openFor('u1','Accountant');el('accountingPostedTab').click();el('accountingSpecialistButton').click();
  `);
  const waitText=(id,text)=>browser.wait('el('+JSON.stringify(id)+').textContent.includes('+JSON.stringify(text)+')');
  const find=(selector,text)=>'findButton('+JSON.stringify(selector)+','+JSON.stringify(text)+')';
  const click=async(selector,text)=>{
    const expression=find(selector,text);await browser.wait('Boolean('+expression+')');await browser.evaluate(expression+'.click()');
  };
  const open=target=>browser.evaluate('workspace.openSpecialist('+JSON.stringify(target)+')');
  const fill=(id,values)=>browser.evaluate('Object.entries('+JSON.stringify(values)+').forEach(([name,value])=>{const input=el('+JSON.stringify(id)+').elements.namedItem(name);input.value=value;input.dispatchEvent(new Event("change",{bubbles:true}));})');
  const press=async(key,virtualKey)=>{
    for(const type of ['keyDown','keyUp'])await browser.call('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:virtualKey,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
  };

  await waitText('specialistResult','LYD 444.005');
  await waitText('specialistResult','Historical physical stock is unavailable');
  assert.equal(await browser.evaluate("el('specialistResult').querySelectorAll('img').length"),0);
  assert.match(await browser.evaluate("el('specialistResult').textContent"),/<img src=fixture>/);
  assert.equal(await browser.evaluate('writes.length'),0);
  await browser.wait("Array.from(el('accountingPeriod').options).some(option=>option.value==='period1')");
  await browser.evaluate("choose('accountingPeriod','period1')");
  await click('#specialistResult','Open posted cost of goods sold');
  await browser.wait("reads.some(path=>path.startsWith('/api/general-ledger?')&&path.includes('accountId=cogs1')&&path.includes('periodId=period1'))");
  await browser.evaluate("el('accountingSpecialistBack').click()");
  await click('#specialistResult','Inventory ledger');
  await waitText('specialistResult','-3.125');
  await browser.evaluate("el('specialistMore').click()");
  await browser.wait("reads.some(path=>path.startsWith('/api/inventory-accounting/ledger?medicineId=m1')&&path.endsWith('cursor=opaque-2'))");
  await click('#specialistResult','View journal');
  await browser.wait("!el('accountingJournalSurface').hidden");
  await click('#accountingJournalSurface','Back to inventory and specialist reports');
  await waitText('specialistResult','LYD 444.005');
  await browser.evaluate("el('specialistBack').click()");
  await click('#specialistResult','Open posted purchase accounting');
  await waitText('subledgerResult','EXISTING-01');
  await click('#subledgerActions','Inventory movements for this source');
  await waitText('specialistResult','Open posted purchase accounting');
  assert.equal(await browser.evaluate("el('specialistResult').textContent.includes('w3')"),false);
  await open({area:'inventory',view:'workflows',source:{kind:'sale',id:'sale1'}});
  await waitText('specialistResult','Posted COGS journal lines');
  await waitText('specialistResult','LYD 3.125');
  assert.equal(await browser.evaluate("el('specialistResult').textContent.includes('w3')"),false);
  await open({area:'inventory',view:'workflow',id:'w1'});
  await click('#specialistActions','Post');
  await browser.evaluate("problem=503;el('specialistMutation').requestSubmit()");
  await waitText('specialistFeedback','exact request');
  await browser.evaluate("el('specialistMutation').requestSubmit()");
  await waitText('specialistStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes[0]'),await browser.evaluate('writes[1]'));
  assert.deepEqual(await browser.evaluate('writes[1].body'),{expectedRevision:3});
  assert.equal(await browser.evaluate('refreshed'),1);
  await open({area:'inventory',view:'workflow',id:'w2'});
  await waitText('specialistResult','w2');
  assert.equal(await browser.evaluate('Boolean('+find('#specialistActions','Approve')+')'),false);

  await open({area:'assets',view:'register'});
  await waitText('specialistResult','Dispensing equipment');
  await click('#specialistResult','Asset detail');
  await waitText('specialistResult','LYD 88.375');
  await click('#specialistActions','Depreciation schedule');
  await waitText('specialistResult','LYD 23.125');
  const depreciation=find('#specialistResult','Prepare depreciation');
  await browser.wait('Boolean('+depreciation+')');
  await browser.evaluate(depreciation+'.focus()');
  await press('Enter',13);
  await browser.wait("el('specialistDialog').open&&document.activeElement.name==='postingDate'");
  assert.equal(await browser.evaluate("el('specialistMutation').elements.number.value"),'2');
  await press('Escape',27);
  await browser.wait("!el('specialistDialog').open&&document.activeElement==="+depreciation);
  await click('#specialistResult','Prepare depreciation');
  await fill('specialistMutation',{reference:'DEP-02'});
  await browser.evaluate("problem=409;el('specialistMutation').requestSubmit()");
  await waitText('specialistStatus','Review the refreshed evidence');
  assert.equal(await browser.evaluate("el('specialistDialog').open"),false);
  assert.deepEqual(await browser.evaluate('writes.at(-1).body'),{postingDate:'2026-01-31',reference:'DEP-02',number:2,kind:'depreciation',assetId:'a1'});

  await open({area:'expenses',view:'documents',filters:{expenseId:'op1'}});
  await click('#specialistActions','Register a posted operational expense');
  await browser.wait("el('specialistMutation').elements.expenseId?.value==='op1'&&el('specialistMutation').elements.expenseId.readOnly");
  await fill('specialistMutation',{classificationId:'class1',evidence:'Existing posted source reviewed'});
  await browser.evaluate("el('specialistMutation').requestSubmit()");
  await waitText('specialistStatus','recorded');
  assert.deepEqual(await browser.evaluate('writes.at(-1).body'),{expenseId:'op1',classificationId:'class1',evidence:'Existing posted source reviewed',mode:'paid-expense'});
  await click('#specialistResult','Accounting document');
  await waitText('specialistResult','RENT-01');
  await click('#specialistActions','Recognition schedule');
  await waitText('specialistResult','LYD 333.333');

  await browser.evaluate("workspace.openSubledger('sale','reconciliation')");
  await click('#subledgerResult','Open tax accounting evidence');
  await waitText('specialistResult','USD-SALE-01');
  await open({area:'tax',view:'quote'});
  const writesBeforeQuote=await browser.evaluate('writes.length');
  await waitText('specialistStatus','server calculates');
  await fill('specialistFilters',{currencyCode:'USD',exchangeRateId:'fx1',taxRateId:'rate1',date:'2026-01-31',taxMode:'inclusive',recoverablePpm:'550000',amount:'18.125001'});
  await browser.evaluate("el('specialistFilters').requestSubmit()");
  await waitText('specialistResult','18.125001');
  assert.match(await browser.evaluate("reads.findLast(path=>path.includes('/quote?'))"),/currencyCode=USD.*taxMode=inclusive.*amount=18.125001/);
  assert.equal(await browser.evaluate('writes.length'),writesBeforeQuote);
  await open({area:'tax',view:'taxReport'});
  await waitText('specialistResult','LYD 4.012');
  await click('#specialistResult','Accounting document');
  await waitText('specialistResult','USD-SALE-01');
  await open({area:'tax',view:'fxReport'});
  await waitText('specialistResult','LYD 0.034');

  const shots=process.env.ALNAWAA_PHASE4_SCREENSHOTS;
  for(const [area,view,marker] of [['inventory','valuation','444.005'],['assets','register','88.375'],['expenses','documents','1.125'],['tax','fxReport','0.034']]){
    await open({area,view});
    await waitText('specialistResult',marker);
    for(const width of [1440,768,390]){
      await browser.call('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
      for(const lang of ['en','ar'])for(const dark of [false,true]){
        await browser.evaluate(`document.documentElement.lang='${lang}';document.documentElement.dir='${lang==='ar'?'rtl':'ltr'}';document.body.classList.toggle('theme-dark',${dark});openFor('u1','Accountant','${lang}')`);
        const layout=await browser.evaluate("({dir:getComputedStyle(el('accountingSpecialistSurface')).direction,w:el('specialistFilters').clientWidth,scroll:el('specialistFilters').scrollWidth})");
        assert.equal(layout.dir,lang==='ar'?'rtl':'ltr');
        assert.ok(layout.w>=280&&layout.scroll<=layout.w+1,JSON.stringify(layout));
        if(shots&&((width===1440&&lang==='en'&&!dark)||(width===390&&lang==='ar'&&dark))){
          await waitText('specialistHeading',lang==='ar'?'المخزون والمحاسبة المتخصصة':'Inventory and specialist accounting');
          if(dark)await browser.wait("(()=>{const b=el('accountingSpecialistSurface').querySelector('#specialistActions button, #specialistResult button');return !b||getComputedStyle(b).backgroundColor==='rgb(16, 25, 27)';})()");
          const clip=await browser.evaluate("(()=>{const rect=el('accountingSpecialistSurface').getBoundingClientRect();return{x:rect.x+scrollX,y:rect.y+scrollY,width:rect.width,height:Math.min(rect.height,innerHeight),scale:1};})()");
          const out=await browser.call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
          fs.writeFileSync(path.join(shots,area+'-'+lang+'-'+width+'.png'),Buffer.from(out.data,'base64'));
        }
      }
    }
  }
  await browser.evaluate("openFor('u2','Accountant');denials=[{role:'Accountant',permission:'inventory.post'}]");
  await open({area:'inventory',view:'workflow',id:'w1'});
  await waitText('specialistResult','w1');
  await browser.wait("el('accountingSpecialistSurface').getAttribute('aria-busy')==='false'");
  assert.equal(await browser.evaluate('Boolean('+find('#specialistActions','Post')+')'),false);
  assert.equal(await browser.evaluate("writes.some(write=>write.path.startsWith('/api/journals'))"),false);
  await open({area:'inventory',view:'valuation'});
  await waitText('specialistResult','444.005');
  await browser.evaluate("denied=true;el('specialistFilters').requestSubmit()");
  await waitText('specialistStatus','permissions');
  assert.equal(await browser.evaluate("el('specialistResult').textContent"),'');
  assert.deepEqual(exceptions,[]);
});
