'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),net=require('node:net'),{spawn}=require('node:child_process');
const {startChrome,chromeAvailable}=require('./helpers/headless-chrome');
const {startDashboardVisualPreview}=require('./fixtures/dashboard-visual');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function fixture(){
 const port=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync('/private/tmp/alnawaa-l10n-browser-');
 let logs='';const child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:'',ALNAWAA_DATA_DIR:dir,ALNAWAA_ALLOW_JSON_FALLBACK:'false',ALNAWAA_SECURE_COOKIES:'false',ALNAWAA_BOOTSTRAP_ADMIN_EMAIL:'localization@example.org',ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD:'Synthetic!Browser2026',ALNAWAA_SESSION_SIGNING_KEY:'localization-browser-fixture-session-0123456789',ALNAWAA_BACKUP_SIGNING_KEY:'localization-browser-fixture-backup-0123456789'},stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const close=async()=>{if(child.exitCode===null){const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await ended;}fs.rmSync(dir,{recursive:true,force:true});};
 try{for(let n=0;n<200;n++){if(child.exitCode!==null)throw Error('Isolated localization server exited: '+logs);try{if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok)return {url:`http://127.0.0.1:${port}`,close};}catch{}await sleep(50);}throw Error('Fixture health timed out');}catch(e){await close();throw e;}
}

test('real Chrome: shared Dashboard renderer on the isolated fixture in both views, themes and languages', {skip:!chromeAvailable}, async t => {
  const preview=await startDashboardVisualPreview();
  t.after(()=>preview.close());
  const browser=await startChrome();
  t.after(()=>browser.close());
  const unexpected=[];
  browser.events(({method,params})=>{
    if(method==='Runtime.exceptionThrown')unexpected.push(params.exceptionDetails.text);
    if(method==='Network.requestWillBeSent'&&params.request.url.includes('/api/'))unexpected.push(params.request.url);
  });
  const capture=async name=>{
    const dir=process.env.ALNAWAA_PHASE2A_SCREENSHOTS;
    if(!dir)return;
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const {cssContentSize:{width,height}}=await browser.call('Page.getLayoutMetrics');
    const {data}=await browser.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height,scale:1}});
    fs.writeFileSync(`${dir}/${name}.png`,Buffer.from(data,'base64'));
  };
  const show=async(view)=>{
    await browser.evaluate(`document.querySelector('[data-dashboard-tab="${view}"]').click()`);
    await browser.wait(`document.querySelector('[data-dashboard-tab="${view}"]').getAttribute('aria-selected')==='true' && document.querySelector('.dashboard-widgets:not([hidden]) [data-chart-kind]')`);
  };
  await browser.call('Page.navigate',{url:preview.url});
  await browser.wait('document.querySelector("[data-chart-kind=line]")');
  assert.equal((await fetch(preview.url+'/api/dashboard/layout')).status,404);

  for(const width of [320,390,820,1440]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:930,deviceScaleFactor:1,mobile:width<760});
    for(const language of ['en','ar']) for(const theme of ['light','dark']){
      await browser.evaluate(`(async()=>{
        if(document.documentElement.lang!=='${language}') document.querySelector('#previewLanguage').click();
        if(document.body.classList.contains('theme-dark')!==${theme==='dark'}) document.querySelector('#previewTheme').click();
        await document.fonts.ready;
      })()`);
      for(const view of ['operations','executive']){
        await show(view);
        const actual=await browser.evaluate(`(()=>{
          const panel=document.querySelector('.dashboard-widgets:not([hidden])');
          return {
            width:document.documentElement.clientWidth, excess:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            rtl:document.documentElement.dir==='rtl', dark:document.body.classList.contains('theme-dark'),
            cairo:document.fonts.check('400 14px Cairo')&&getComputedStyle(panel).fontFamily.startsWith('Cairo'),
            cards:panel.querySelectorAll('article').length, badges:panel.querySelectorAll('.nx-demo').length,
            details:panel.querySelectorAll('details').length, drills:panel.querySelectorAll('.dashboard-drill, a').length,
            localized:panel.querySelector('.nx-demo').textContent,
            kinds:[...panel.querySelectorAll('[data-chart-kind]')].map(x=>x.dataset.chartKind),
            clippedAxis:[...panel.querySelectorAll('.nx-x-axis span')].filter(tick=>{
              const box=tick.getBoundingClientRect(), chart=tick.closest('.nx-card').getBoundingClientRect();
              return box.width>0 && (box.left<chart.left-1 || box.right>chart.right+1);
            }).map(tick=>tick.textContent),
          };
        })()`);
        assert.equal(actual.width,width);
        assert.ok(actual.excess<=1,JSON.stringify(actual));
        assert.equal(actual.rtl,language==='ar');
        assert.equal(actual.dark,theme==='dark');
        if(language==='ar')assert.ok(actual.cairo);
        assert.equal(actual.localized,language==='ar'?'بيانات توضيحية':'Illustrative data');
        assert.equal(actual.cards,view==='operations'?8:7);
        assert.equal(actual.cards,actual.badges);
        assert.equal(actual.details,4);
        assert.equal(actual.drills,0);
        assert.deepEqual(actual.clippedAxis,[]);
        assert.deepEqual(actual.kinds,view==='operations'?['line','donut','bar','area']:['line','bar','stacked','stacked']);
        if(width===1440||(width===390&&language==='ar'&&theme==='dark')) await capture(`${view}-${language}-${theme}-${width}`);
      }
    }
  }

  const point='[data-dashboard-widget="ops.sales-purchases-trend"] .nx-plot-point';
  await show('operations');
  const range=await browser.evaluate(`(()=>{
    const input=document.querySelector('[data-dashboard-range] select');
    input.value='three';input.dispatchEvent(new Event('change'));
    return document.querySelectorAll('${point}').length;
  })()`);
  assert.equal(range,3);
  await browser.evaluate(`(()=>{
    const input=document.querySelector('[data-dashboard-range] select');
    input.value='six';input.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await browser.evaluate(`document.querySelectorAll('.nx-spark path').length`),2);
  assert.match(await browser.evaluate(`getComputedStyle(document.querySelector('.nx-ribbon')).fill`),/url\(/);
  await browser.evaluate(`document.querySelector('${point}').focus()`);
  const tooltip='[data-dashboard-widget="ops.sales-purchases-trend"] .nx-tooltip';
  assert.match(await browser.evaluate(`document.querySelector('${tooltip}').textContent`),/42,800\.125/);
  const key=async(key,code,number)=>{
    await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:number});
    await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:number});
  };
  await key('ArrowLeft','ArrowLeft',37);
  assert.match(await browser.evaluate(`document.querySelector('${tooltip}').textContent`),/48,410\.450/);
  await key('Escape','Escape',27);
  assert.equal(await browser.evaluate(`document.querySelector('${tooltip}').hidden`),true);
  await browser.evaluate(`document.querySelector('${point}').blur()`);
  const pointer=await browser.evaluate(`(()=>{
    const rect=document.querySelectorAll('${point}')[2].getBoundingClientRect();
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  })()`);
  await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',...pointer});
  assert.match(await browser.evaluate(`document.querySelector('${tooltip}').textContent`),/45,900\.175/);
  await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
  await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true});
  await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pointer]});
  await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.match(await browser.evaluate(`document.querySelector('${tooltip}').textContent`),/45,900\.175/);
  await browser.evaluate(`document.querySelector('[data-dashboard-widget="ops.sales-purchases-trend"] summary').click()`);
  assert.match(await browser.evaluate(`document.querySelector('[data-dashboard-widget="ops.sales-purchases-trend"] details[open] tbody').textContent`),/62,949\.300/);
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await browser.evaluate(`document.querySelector('[data-chart-kind]').getAnimations({subtree:true}).length`),0);
  assert.deepEqual(await browser.evaluate(`(()=>{
    const model={kind:'line',unit:'money',dimension:'Month',points:[{label:'<img src=x>'},{label:'Nov'}],
      series:[{label:'Sales',values:['9007199254740993.001', null]}]};
    const options={locale:'en',rtl:false,format:value=>value,
      label:key=>({'No value':'None','No chart data available.':'Unavailable'}[key]??key)};
    const chart=globalThis.AlnawaaDashboardCharts.render(model,options);
    const invalid=globalThis.AlnawaaDashboardCharts.render({...model,series:[{label:'Sales',values:[101]}]},options);
    return {value:chart.querySelector('td').textContent,missing:chart.querySelectorAll('td')[1].textContent,
      images:chart.querySelectorAll('img').length,invalid:invalid.textContent};
  })()`),{value:'9007199254740993.001',missing:'None',images:0,invalid:'Unavailable'});
  assert.deepEqual(unexpected,[]);
});

test('real Chrome: Hybrid Dashboard permissions, direct reads, states and bilingual layouts', {skip:!chromeAvailable}, async t => {
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  const errors=[];
  browser.events(({method,params})=>{if(method==='Runtime.exceptionThrown')errors.push(params.exceptionDetails.text);});
  const login=async(email,password)=>{
    await browser.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(email)};document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit()`);
    await browser.wait(`state!==null && currentUser.email===${JSON.stringify(email)}`);
    await browser.evaluate(`setView('dashboard')`);
  };
  const logout=async()=>{await browser.evaluate('logout()');await browser.wait('state===null');};
  const operations=()=>browser.wait(`document.getElementById('dashboardOperationsTab').getAttribute('aria-selected')==='true' && document.getElementById('dashboardOperationsPanel').getAttribute('aria-busy')==='false'`);
  const click=selector=>browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const status=route=>browser.evaluate(`fetch(${JSON.stringify(route)}).then(response=>response.status)`);
  const capture=async name=>{
    const directory=process.env.ALNAWAA_DASHBOARD_SCREENSHOTS;
    if(!directory)return;
    fs.mkdirSync(directory,{recursive:true});
    const {data}=await browser.call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(`${directory}/${name}.png`,Buffer.from(data,'base64'));
  };
  const roles=['Manager','Accountant','Pharmacist','Sales'];
  const emails=roles.map(role=>`${role.toLowerCase()}@dashboard.example.org`);
  const password='Synthetic!Dashboard2026';

  await browser.call('Page.navigate',{url:server.url});
  await browser.wait(`document.readyState==='complete'`);
  assert.equal(await status('/api/dashboard/layout'),401);
  await login('localization@example.org','Synthetic!Browser2026');
  await operations();
  const switchGeometry=await browser.evaluate(`(async()=>{
    const control=document.querySelector('.dashboard-view-switch');
    const [operations,executive]=control.querySelectorAll('[role=tab]');
    const lens=()=>getComputedStyle(control,'::before');
    const start=control.getBoundingClientRect();
    lens().translate;
    executive.click();
    lens().translate;
    const motion=control.getAnimations({subtree:true}).find(animation=>animation.transitionProperty==='translate');
    if (!motion) throw Error('Dashboard lens transition is missing');
    motion.pause();
    await motion.ready;
    motion.currentTime=motion.effect.getComputedTiming().duration/4;
    const moving=parseFloat(lens().translate);
    operations.click();
    const reversed=parseFloat(lens().translate);
    await Promise.all(control.getAnimations({subtree:true}).map(animation=>animation.finished));
    return {height:start.height, lane:operations.getBoundingClientRect().width,
      lensWidth:parseFloat(lens().width), moving, reversed, end:parseFloat(lens().translate),
      unchanged:control.getBoundingClientRect().width===start.width};
  })()`);
  assert.ok(switchGeometry.height>=40&&switchGeometry.height<=44,JSON.stringify(switchGeometry));
  assert.ok(switchGeometry.moving>0&&switchGeometry.moving<=switchGeometry.lane*1.04);
  assert.ok(Math.abs(switchGeometry.moving-switchGeometry.reversed)<2);
  assert.ok(Math.abs(switchGeometry.lane-switchGeometry.lensWidth)<1);
  assert.equal(switchGeometry.end,0);
  assert.ok(switchGeometry.unchanged);
  await operations();
  assert.equal(await browser.evaluate("document.querySelector('[data-dashboard-mode]').hidden"),true);
  // Exercise the controller in this test server without claiming it is the authorized 4282 origin.
  await browser.call('Fetch.enable',{patterns:[{urlPattern:'*/dashboard-demo.local.json'}]});
  browser.events(({method,params})=>{
    if(method!=='Fetch.requestPaused')return;
    const body=Buffer.from('{"enableDashboardDemo":true}').toString('base64');
    void browser.call('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:200,
      responseHeaders:[{name:'Content-Type',value:'application/json'}],body});
  });
  await browser.evaluate(`window.savedDemoOriginRule=AlnawaaDashboardDemo.allowed; AlnawaaDashboardDemo.allowed=(_,role)=>role==='Admin'; dashboardWorkspace.reset();
    dashboardWorkspace.context(currentUser.id,true,currentLanguage,currentUser.role)`);
  await browser.wait("!document.querySelector('[data-dashboard-mode]').hidden && document.querySelector('[data-dashboard-widget]')");
  const demoWrites=[];
  let trackDemo=true;
  browser.events(({method,params})=>{
    if(trackDemo && method==='Network.requestWillBeSent' && params.request.method!=='GET') demoWrites.push(params.request.method);
  });
  await click('[data-dashboard-source=demo]');
  assert.equal(await browser.evaluate("document.querySelector('#dashboardOperationsPanel .nx-chart').dataset.chartKind"),'line');
  assert.equal(await browser.evaluate("document.querySelectorAll('.dashboard-drill').length"),0);
  assert.equal(await browser.evaluate("document.querySelector('[data-dashboard-demo-notice]').hidden"),false);
  await click('#dashboardExecutiveTab');
  assert.equal(await browser.evaluate("document.querySelectorAll('.im-lane').length"),3);
  await click('[data-dashboard-source=live]');
  await browser.wait("document.querySelector('[data-dashboard-demo-notice]').hidden && document.querySelector('#dashboardExecutivePanel [data-dashboard-widget]')");
  assert.equal(await browser.evaluate("document.querySelectorAll('.im-lane').length"),0);
  assert.deepEqual(demoWrites,[]);
  trackDemo=false;
  await browser.evaluate('AlnawaaDashboardDemo.allowed=window.savedDemoOriginRule');
  await browser.call('Fetch.disable');
  await click('#dashboardOperationsTab');
  await operations();
  const previewAsset=await browser.evaluate(`fetch('/preview.js').then(async r => ({
    type:r.headers.get('content-type'), found:(await r.text()).includes('Illustrative data only. No ERP database is connected.')
  }))`);
  assert.match(previewAsset.type,/^text\/html/);
  assert.equal(previewAsset.found,false);
  assert.equal(await browser.evaluate(`document.querySelectorAll('.dashboard-fixture-label, [data-chart-type]').length`),0);
  assert.equal(await browser.evaluate(`document.querySelector('[data-dashboard-range]').hidden`),true);
  assert.equal(await browser.evaluate(`document.querySelectorAll('[data-dashboard-unavailable] a, [data-dashboard-unavailable] button').length`),0);
  await browser.evaluate(`(async()=>{
    const roles=${JSON.stringify(roles)}, emails=${JSON.stringify(emails)};
    for(let i=0;i<roles.length;i++) await api('/api/users',{method:'POST',body:{name:roles[i],role:roles[i],email:emails[i],password:${JSON.stringify(password)}}});
    const {supplier}=await api('/api/suppliers',{method:'POST',body:{name:'Dashboard Supply',phone:'555-0100'}});
    const {medicine}=await api('/api/medicines',{method:'POST',body:{name:'Dashboard Medicine',sku:'DASH-001',category:'Analgesic',batch:'DASH-BATCH',supplierId:supplier.id,stock:8,reorderLevel:20,cost:0.789,price:1.111,expiry:'2099-01-01'}});
    const {customer}=await api('/api/customers',{method:'POST',body:{name:'Dashboard Customer',phone:'555-0101'}});
    window.dashboardSaleFixture={customerId:customer.id,date:currentDateOnly(),dueDate:currentDateOnly(),paymentMethod:'Cash',items:[{medicineId:medicine.id,quantity:1,unitPrice:1.111}],bonusItems:[],deliveryStatus:'Ready'};
    await api('/api/sales',{method:'POST',body:dashboardSaleFixture});
    await reloadData();
  })()`);
  await operations();
  assert.equal(await status('/api/dashboard/metrics?view=operations&widget=posted.income-summary'),400);
  assert.equal(await status('/api/dashboard/metrics?view=operations&ownerId=other'),400);
  assert.equal(await status('/api/dashboard/metrics?view=operations&view=executive'),400);
  assert.deepEqual(await browser.evaluate(`api('/api/dashboard/drill-down?view=operations&widget=ops.sales-total')`),{target:'sales'});

  for(const width of [320,390,1440]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile:width<760});
    for(const language of ['en','ar']) for(const theme of ['light','dark']){
      await browser.evaluate(`currentLanguage='${language}';currentTheme='${theme}';applyLanguage();applyTheme();document.fonts.ready`);
      await operations();
      const visual=await browser.evaluate(`(()=>{
        const body=document.body;
        const workspace=document.querySelector('#dashboardView .nx-workspace'), topbar=document.querySelector('.topbar'), hero=workspace.querySelector('[data-area=hero]');
        const canvas=workspace.getBoundingClientRect(), head=topbar.getBoundingClientRect();
        const shape=getComputedStyle(hero);
        return {dir:document.documentElement.dir,theme:body.classList.contains('theme-dark'),font:getComputedStyle(body).fontFamily,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          visible:document.querySelectorAll('#dashboardOperationsPanel [data-dashboard-widget]').length,
          gutters:[canvas.left-head.left,canvas.right-head.right,canvas.top-head.bottom],
          decorativeClip:[workspace,hero].every(node=>getComputedStyle(node.querySelector(':scope > .im-optics')).overflow==='hidden'),
          contentsVisible:[workspace,hero].every(node=>getComputedStyle(node).overflow==='visible'),
          heroCorners:[shape.borderTopLeftRadius,shape.borderTopRightRadius,shape.borderBottomLeftRadius,shape.borderBottomRightRadius]};
      })()`);
      assert.equal(visual.dir,language==='ar'?'rtl':'ltr');
      assert.equal(visual.theme,theme==='dark');
      if(language==='ar')assert.match(visual.font,/^Cairo/);
      assert.ok(visual.overflow<=1,JSON.stringify(visual));
      assert.equal(visual.visible,4);
      assert.deepEqual(visual.gutters,[0,0,12]);
      assert.ok(visual.decorativeClip && visual.contentsVisible);
      assert.equal(new Set(visual.heroCorners).size,1);
      if(width!==320)await capture(`${width}-${language}-${theme}`);
    }
  }
  await browser.evaluate(`document.getElementById('dashboardOperationsTab').focus()`);
  await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35});
  await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35});
  assert.equal(await browser.evaluate(`document.activeElement.id`),'dashboardExecutiveTab');
  await click('#dashboardExecutiveTab');
  await browser.wait(`document.getElementById('dashboardExecutivePanel').textContent.includes('غير متاحة')`);
  assert.equal(await browser.evaluate(`document.querySelector('#dashboardExecutivePanel .dashboard-amount')`),null);
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.deepEqual(await browser.evaluate(`(()=>{
    const lens=getComputedStyle(document.querySelector('.dashboard-view-switch'),'::before');
    return [lens.transitionDuration,lens.translate];
  })()`),['0s','-100%']);
  await capture('1440-ar-dark-executive-unavailable');
  await browser.call('Network.setBlockedURLs',{urls:['*/api/dashboard/metrics*']});
  await click('#dashboardOperationsTab');
  await browser.wait(`document.querySelector('[data-dashboard-status] button')`);
  await browser.call('Network.setBlockedURLs',{urls:[]});
  await click('[data-dashboard-status] button');
  await operations();
  await click('[data-dashboard-widget="ops.stock-alerts"] button');
  await browser.wait(`document.getElementById('inventoryView').classList.contains('active')`);
  await logout();

  for(let i=0;i<roles.length;i++){
    await login(emails[i],password);
    await operations();
    const role=roles[i];
    const posted=role==='Accountant';
    assert.equal(await browser.evaluate(`document.getElementById('dashboardExecutiveTab').hidden`),!posted);
    if(!posted) assert.ok(await browser.evaluate(`(()=>{
      const control=document.querySelector('.dashboard-view-switch');
      const tab=control.querySelector('[aria-selected="true"]');
      return Math.abs(tab.getBoundingClientRect().width-parseFloat(getComputedStyle(control,'::before').width))<1;
    })()`));
    assert.equal(await status('/api/dashboard/metrics?view=executive'),posted?200:403);
    assert.equal(await status('/api/dashboard/drill-down?view=executive&widget=posted.income-summary'),posted?503:403);
    assert.equal(await status('/api/dashboard/metrics?view=operations&widget=ops.stock-alerts'),['Manager','Pharmacist'].includes(role)?200:403);
    assert.equal(await status('/api/dashboard/metrics?view=operations&widget=ops.purchase-total'),['Manager','Accountant'].includes(role)?200:403);
    if(role==='Sales'){
      assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('[data-dashboard-unavailable]')].map(x=>x.dataset.dashboardUnavailable)`),['ops.sales-by-category']);
      const before=await browser.evaluate(`api('/api/dashboard/metrics?view=operations&widget=ops.sales-total')`);
      assert.equal(before.widgets[0].amount,'0.000');
      await browser.evaluate(`api('/api/sales',{method:'POST',body:{...dashboardSaleFixture,items:[{...dashboardSaleFixture.items[0],quantity:2}]}})`);
      const own=await browser.evaluate(`api('/api/dashboard/metrics?view=operations&widget=ops.sales-total')`);
      assert.equal(own.widgets[0].amount,'2.222');
      assert.deepEqual(await browser.evaluate(`(async()=>{const {dashboardPeriodTotals}=await api('/api/bootstrap');return ['cogs','netProfit','expenses','salaries','withdrawals','supplierPayments'].filter(key=>Object.hasOwn(dashboardPeriodTotals,key));})()`),[]);
    }
    await logout();
  }
  await login('localization@example.org','Synthetic!Browser2026');
  await browser.evaluate(`api('/api/feature-visibility',{method:'PATCH',body:{role:'Sales',hiddenFeatures:['sales']}})`);
  await logout();
  await login(emails.at(-1),password);
  await operations();
  assert.equal(await status('/api/dashboard/metrics?view=operations&widget=ops.sales-total'),403);
  assert.equal(await status('/api/dashboard/drill-down?view=operations&widget=ops.sales-total'),403);
  assert.equal(await browser.evaluate(`document.querySelectorAll('#dashboardOperationsPanel [data-dashboard-widget]').length`),0);
  assert.match(await browser.evaluate(`document.querySelector('[data-dashboard-status]').textContent`),/لا توجد عناصر/);
  assert.deepEqual(errors,[]);
});

test('real Chrome: kinetic login remains usable during reveal and through authentication retries', {skip:!chromeAvailable}, async t => {
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  await browser.call('Emulation.setDeviceMetricsOverride',{width:320,height:740,deviceScaleFactor:1,mobile:true});
  await browser.call('Page.navigate',{url:server.url});
  await browser.wait("typeof loadApp==='function' && document.getElementById('loginScreen').dataset.loginIdentity==='revealing'");
  assert.deepEqual(await browser.evaluate(`(()=>{
    const pieces=[...document.querySelectorAll('.login-logo-assembly [data-logo-part]')];
    return {teal:pieces.filter(p=>p.dataset.logoPart.startsWith('teal-')).length,
      coral:pieces.filter(p=>p.dataset.logoPart.startsWith('coral-')).length,
      trajectories:new Set(pieces.map(p=>p.style.getPropertyValue('--piece-x')+p.style.getPropertyValue('--piece-y'))).size,
      animated:pieces.every(p=>p.getAnimations().some(a=>a.animationName==='alnawaa-login-piece'))};
  })()`),{teal:12,coral:12,trajectories:24,animated:true});
  assert.deepEqual(await browser.evaluate(`(()=>{
    const form=document.getElementById('loginForm');
    return {enabled:[...form.elements].every(el=>!el.disabled), autofill:[...form.querySelectorAll('input')].map(el=>el.autocomplete),
      animated:form.getAnimations().some(a=>a.animationName==='alnawaa-login-form')};
  })()`),{enabled:true,autofill:['username','current-password'],animated:true});
  const requestFeedback=await browser.evaluate(`document.getElementById('loginEmail').focus();
    document.getElementById('loginEmail').value='localization@example.org';
    document.getElementById('loginPassword').value='invalid-test-password';
    document.getElementById('loginForm').requestSubmit();
    ({busy: document.getElementById('loginForm').getAttribute('aria-busy'),
      label:document.getElementById('loginEmail').labels[0].textContent.trim(),
      spinner:getComputedStyle(document.querySelector('#loginForm [type=submit]'),'::after').visibility})`);
  assert.deepEqual(requestFeedback,{busy:'true',label:'Email',spinner:'visible'});
  await browser.wait("document.getElementById('loginError').textContent.trim()");
  assert.equal(await browser.evaluate("document.getElementById('loginForm').hasAttribute('aria-busy')"),false);
  assert.equal(await browser.evaluate("document.getElementById('loginScreen').dataset.loginIdentity"),'settled');
  assert.equal(await browser.evaluate("document.getElementById('loginScreen').getAnimations({subtree:true}).filter(a=>a.animationName?.startsWith('alnawaa-login')).length"),0);
  await browser.evaluate(`document.getElementById('loginPassword').value='Synthetic!Browser2026';document.getElementById('loginForm').requestSubmit()`);
  await browser.wait("state!==null");
  await browser.evaluate('logout()');
  await browser.wait("!document.getElementById('loginScreen').classList.contains('hidden') && state===null");
  assert.equal(await browser.evaluate("document.getElementById('loginScreen').dataset.loginIdentity"),'settled');
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await browser.call('Page.navigate',{url:server.url+'/?reduced=1'});
  await browser.wait("location.search==='?reduced=1' && document.readyState==='complete' && document.getElementById('loginScreen')?.dataset.loginIdentity==='settled'");
  assert.equal(await browser.evaluate("document.getElementById('loginScreen').getAnimations({subtree:true}).length"),0);
});

test('real Chrome: login logo follows mouse and touch with interruptible inertia and accessible keys', {skip:!chromeAvailable}, async t => {
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  const loginRequests=[];
  browser.events(({method,params})=>{
    if(method==='Network.requestWillBeSent'&&params.request.url.endsWith('/api/login')) loginRequests.push(params.request.method);
  });
  await browser.call('Emulation.setDeviceMetricsOverride',{width:1200,height:850,deviceScaleFactor:1,mobile:false});
  await browser.call('Page.navigate',{url:server.url});
  await browser.wait(`document.readyState==='complete' && typeof state!=='undefined' && !document.getElementById('loginScreen').classList.contains('hidden')`);
  const angle=()=>browser.evaluate(`Number.parseFloat(document.querySelector('.login-logo-rotor').style.transform.slice(7))||0`);
  const pivot=()=>browser.evaluate(`(()=>{
    const wheel=document.getElementById('loginLogoWheel'), rect=wheel.getBoundingClientRect();
    const [x,y]=getComputedStyle(wheel.querySelector(".login-logo-rotor")).transformOrigin.split(' ').map(parseFloat);
    return {x:rect.x+x,y:rect.y+y,ratioX:x/rect.width,ratioY:y/rect.height};
  })()`);
  const geometry=()=>browser.evaluate(`['.login-logo-frame','.login-brand h1','.login-brand p','#loginForm'].map(selector=>{
    const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();return [x,y,width,height];
  })`);
  const point=(center,theta)=>({x:center.x+40*Math.cos(theta),y:center.y+40*Math.sin(theta)});
  const mouse=(type,position,buttons)=>browser.call('Input.dispatchMouseEvent',{type,...position,buttons,
    ...(type!=='mouseMoved'?{button:'left',clickCount:1}:{})});
  const moveArc=async(center,direction)=>{
    for(const fraction of [1,2,3]){
      await sleep(18);
      await mouse('mouseMoved',point(center,direction*fraction*Math.PI/6),1);
    }
  };
  const press=async(key,code)=>{
    for(const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,
      ...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
  };

  await browser.wait("document.getElementById('loginScreen').dataset.loginIdentity==='settled'");
  const center=await pivot();
  assert.ok(Math.abs(center.ratioX-.5)<.0001 && Math.abs(center.ratioY-.5)<.0001);
  const layout=await geometry();
  assert.equal(layout[0][2],112);
  await mouse('mousePressed',point(center,0),1);
  await moveArc(center,1);
  await browser.wait(`Math.abs(Number.parseFloat(document.querySelector('.login-logo-rotor').style.transform.slice(7))-Math.PI/2)<.04`);
  await mouse('mouseReleased',point(center,Math.PI/2),0);
  const samples=[];
  for(let i=0;i<4;i++){await sleep(75);samples.push(await angle());}
  assert.ok(samples[0]>1.6 && samples[3]>samples[2] && samples[1]-samples[0]>samples[3]-samples[2],JSON.stringify(samples));
  await mouse('mousePressed',point(center,0),1);
  const grabbed=await angle();
  await sleep(150);
  assert.equal(await angle(),grabbed);
  await mouse('mouseReleased',point(center,0),0);
  assert.deepEqual(await geometry(),layout);
  assert.deepEqual(await pivot(),center);

  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await browser.evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`),true);
  await mouse('mousePressed',point(center,0),1);
  await moveArc(center,-1);
  await mouse('mouseReleased',point(center,-Math.PI/2),0);
  await sleep(60);
  const reduced=await angle();
  assert.ok(Math.abs(reduced-(grabbed-Math.PI/2))<.04, JSON.stringify({reduced,grabbed}));
  await sleep(130);
  assert.equal(await angle(),reduced);
  await browser.evaluate(`document.getElementById('loginLogoWheel').focus()`);
  await press('ArrowRight',39);
  await sleep(50);
  assert.ok(Math.abs(await angle()-reduced-Math.PI/12)<.001);
  await press('ArrowLeft',37);
  await sleep(50);
  assert.ok(Math.abs(await angle()-reduced)<.001);
  await press('Enter',13);
  await sleep(50);
  assert.ok(Math.abs(await angle()-reduced-Math.PI/12)<.001);
  await press('Tab',9);
  assert.equal(await browser.evaluate('document.activeElement.id'),'loginEmail');

  await browser.call('Emulation.setDeviceMetricsOverride',{width:390,height:850,deviceScaleFactor:1,mobile:true});
  await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const touchCenter=await pivot(),beforeTouch=await angle();
  await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(touchCenter,0)]});
  for(const turn of [Math.PI/6,Math.PI/3,Math.PI/2]){
    await browser.call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(touchCenter,turn)]});
  }
  await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await sleep(70);
  assert.ok(Math.abs(await angle()-beforeTouch-Math.PI/2)<.04);
  assert.deepEqual(loginRequests,[]);

  await browser.evaluate(`if(currentLanguage!=='ar')toggleLanguage();if(currentTheme!=='dark')toggleTheme()`);
  assert.deepEqual(await browser.evaluate(`(()=>{const wheel=document.getElementById('loginLogoWheel');return [document.documentElement.dir,wheel.getAttribute('aria-label'),document.getElementById(wheel.getAttribute('aria-describedby')).textContent,getComputedStyle(wheel.querySelector('.login-logo-tm')).display];})()`),
    ['rtl','تدوير شعار النوى','اسحب لتدوير الشعار، أو استخدم مفتاحَي السهم الأيسر والأيمن.','block']);
  await browser.evaluate(`document.getElementById('loginEmail').value='localization@example.org';document.getElementById('loginPassword').value='Synthetic!Browser2026';document.getElementById('loginForm').requestSubmit()`);
  await browser.wait(`state!==null && document.querySelector('.login-logo-rotor').style.transform===''`);
  assert.deepEqual(loginRequests,['POST']);
  await browser.evaluate('logout()');
  await browser.wait(`state===null && !document.getElementById('loginScreen').classList.contains('hidden')`);
  await browser.evaluate(`document.getElementById('loginLogoWheel').click()`);
  await browser.wait(`document.querySelector('.login-logo-rotor').style.transform!==''`);
  assert.ok(Math.abs(await angle()-Math.PI/12)<.001);
});

test('real Chrome: locale persistence, all form identities, files, caret, composition, dialogs, validation, fonts and both themes',{skip:!chromeAvailable},async()=>{
 const server=await fixture();let b;
 try{
 b=await startChrome();const errors=[],requests=[];
 b.events(m=>{if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Network.requestWillBeSent'&&m.params.request.url.includes('/api/'))requests.push({url:m.params.request.url,method:m.params.request.method});});
 await b.call('Page.navigate',{url:server.url});await b.wait('document.readyState==="complete"');
 // Logged-out switching must work when the application state is null.
 await b.evaluate('document.getElementById("loginLanguageToggle").click()');assert.equal(await b.evaluate('document.documentElement.dir'),'rtl');
 await b.call('Page.reload');await b.wait('performance.getEntriesByType("navigation")[0]?.type==="reload" && document.readyState==="complete"');assert.equal(await b.evaluate('document.documentElement.lang'),'ar');
 await b.evaluate(`document.getElementById('loginEmail').value='localization@example.org';document.getElementById('loginPassword').value='Synthetic!Browser2026';document.getElementById('loginForm').requestSubmit()`);
 await b.wait('state!==null');await sleep(100);
 assert.equal(await b.evaluate('document.getElementById("salePaymentMethod").options[0].value'),'Cash');
 await b.evaluate(`state.customers.push({id:'l10n-customer',name:'Save',creditLimit:100,phone:'',email:'',address:''});hydrateSelects();document.getElementById('saleCustomer').value='l10n-customer';updateSaleCreditSummary(1);selectedDebtCustomerId='l10n-customer';renderCustomerDebtDetail()`);
 assert.doesNotMatch(await b.evaluate('document.getElementById("saleCreditSummary").textContent'),/Limit |No credit limit/);
 assert.doesNotMatch(await b.evaluate('elements.customerDebtDetail.textContent'),/No email|No address|Medical Rep|Unassigned/);
 await b.evaluate(`window.__originalApi=api;api=()=>new Promise((resolve,reject)=>window.__rejectStatement=reject);selectedStatementCustomerId='l10n-customer';window.__statementLoad=fetchCustomerStatement('');toggleLanguage();__rejectStatement(Error('Synthetic diagnostic 000.001'));`);
 await b.wait('selectedCustomerStatement===null&&elements.customerStatementPreview.textContent.includes("Synthetic diagnostic")');
 assert.match(await b.evaluate('elements.customerStatementPreview.textContent'),/The request could not be completed/);
 await b.evaluate(`api=__originalApi;toggleLanguage()`);
 assert.match(await b.evaluate('elements.customerStatementPreview.textContent'),/[\u0600-\u06ff]/);
 assert.match(await b.evaluate('elements.customerStatementPreview.textContent'),/Synthetic diagnostic 000.001/);

 // The fixtures are only in this disposable browser DOM. No financial endpoint is called.
 await b.evaluate(`
 window.__data=document.createElement('div');__data.id='localizationDataFixture';__data.innerHTML=AlnawaaI18n.html\`<p>Edit \${'Save'}</p><p>Delete</p>\`+ui(AlnawaaI18n.msg\`Edit \${'Delete <img src=x onerror=alert(1)>'}\`);document.body.append(__data);AlnawaaI18n.localize(document);
 document.querySelector('[data-view="sales"]').click();
 document.getElementById('newSaleButton').click();
 window.__events=[];for(const type of ['input','change','submit'])document.addEventListener(type,e=>__events.push(type));
 const file=new File(['synthetic pending upload'],'pending-test.txt',{type:'text/plain'});const transfer=new DataTransfer();transfer.items.add(file);for(const input of document.querySelectorAll('input[type=file]'))input.files=transfer.files;
 document.getElementById('saleBarcode').value='Save العربية 000.001';document.getElementById('saleBarcode').focus();document.getElementById('saleBarcode').setSelectionRange(2,6,'backward');
 window.__snap=[...document.querySelectorAll('input,textarea,select,[contenteditable],.nav-label,.accounting-account-link')].map(node=>({node,value:node.value,checked:node.checked,options:node.options?[...node.options]:null,selected:node.options?[...node.options].map(o=>o.selected):null,file:node.files?.[0],html:node.isContentEditable?node.innerHTML:null}));
 window.__focus=document.activeElement;window.__caret=[__focus.selectionStart,__focus.selectionEnd,__focus.selectionDirection];
 __focus.dispatchEvent(new CompositionEvent('compositionstart',{data:'ع'}));
 `);
 const before=requests.length;
 await b.evaluate('for(let n=0;n<6;n++)toggleLanguage()');
 assert.deepEqual(await b.evaluate(`__snap.filter(s=>!s.node.isConnected||s.node.value!==s.value||s.node.checked!==s.checked||(s.file&&s.node.files[0]!==s.file)||(s.html!==null&&s.node.innerHTML!==s.html)||(s.options&&s.options.some((o,i)=>s.node.options[i]!==o||o.selected!==s.selected[i]))).map(s=>({id:s.node.id,html:s.node.outerHTML,value:s.value,now:s.node.value,connected:s.node.isConnected}))`),[]);
 assert.equal(await b.evaluate('document.activeElement===__focus'),true);
 assert.deepEqual(await b.evaluate('[__focus.selectionStart,__focus.selectionEnd,__focus.selectionDirection]'),[2,6,'backward']);
 assert.deepEqual(await b.evaluate('__events'),[]);assert.equal(requests.length,before);
 assert.equal(await b.evaluate('__data.querySelector("p").textContent.includes("Save")'),true,await b.evaluate('__data.innerHTML'));
 assert.equal(await b.evaluate('__data.querySelector("img")===null'),true);
 assert.match(await b.evaluate('document.getElementById("dashboardOperationsTab").textContent'),/[\u0600-\u06ff]/);
 await b.evaluate('saleEditor.close(false)');
 // Dialog reason and keyboard semantics survive switching; Escape cancels.
 await b.evaluate(`window.__answer='pending';localizedDialogs.prompt('Void reason (required for the financial audit trail):').then(v=>__answer=v);document.getElementById('localizedActionInput').value='Save سبب';document.getElementById('localizedActionInput').focus();window.__prompt=document.getElementById('localizedActionInput');toggleLanguage()`);
 assert.equal(await b.evaluate('document.activeElement===__prompt&&__prompt.value==="Save سبب"&&document.getElementById("localizedActionDialog").open'),true);
 for(const shift of [false,true]){await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:shift?8:0});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:shift?8:0});assert.equal(await b.evaluate('document.getElementById("localizedActionDialog").contains(document.activeElement)'),true);}

 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});assert.equal(await b.evaluate('__answer'),'pending');
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.wait('__answer===null');assert.equal(requests.length,before);
 await b.evaluate(`if(currentLanguage!=='ar')toggleLanguage();document.querySelector('[data-view="inventory"]').click();document.getElementById('addMedicineButton').click();document.getElementById('medicineForm').requestSubmit()`);
 assert.match(await b.evaluate('document.querySelector(".field-validation-error").textContent'),/[\u0600-\u06ff]/);assert.equal(requests.length,before);
 await b.evaluate(`Promise.all([document.fonts.load('400 16px Cairo'),document.fonts.load('600 16px Cairo')])`);
 assert.equal(await b.evaluate(`document.fonts.check('400 16px Cairo')&&document.fonts.check('600 16px Cairo')`),true);
 for(const width of [1440,390])for(const lang of ['ar','en'])for(const theme of ['light','dark']){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
  await b.evaluate(`if(currentLanguage!==${JSON.stringify(lang)})toggleLanguage();if(currentTheme!==${JSON.stringify(theme)})toggleTheme()`);
  const layout=await b.evaluate(`(()=>{const s=document.querySelector('.sidebar').getBoundingClientRect();return {left:s.left,right:s.right,width:document.documentElement.clientWidth,font:getComputedStyle(document.body).fontFamily,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};})()`);
  assert.ok(lang==='ar'?Math.abs(layout.right-layout.width+10)<2:Math.abs(layout.left-10)<2,JSON.stringify(layout));
  assert.ok(lang==='ar'?layout.font.startsWith('Cairo'):layout.font.startsWith('Inter'));
  assert.ok(layout.overflow<=2,'page overflow '+JSON.stringify(layout));
  if(process.env.ALNAWAA_LOCALIZATION_SCREENSHOTS){fs.mkdirSync(process.env.ALNAWAA_LOCALIZATION_SCREENSHOTS,{recursive:true});const shot=await b.call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(`${process.env.ALNAWAA_LOCALIZATION_SCREENSHOTS}/${width}-${lang}-${theme}.png`,Buffer.from(shot.data,'base64'));}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(await b.evaluate('AlnawaaI18n.missing()'),[]);
 }finally{await b?.close();await server.close();}
});

test('real Chrome: Inventory pilot preserves workflows, responsive layout and component contrast', {skip:!chromeAvailable}, async t => {
  const server=await fixture();
  t.after(()=>server.close());
  const browser=await startChrome();
  t.after(()=>browser.close());
  const exceptions=[];
  const medicineWrites=[];
  browser.events(({method,params})=>{
    if(method==='Runtime.exceptionThrown') exceptions.push(params.exceptionDetails.text);
    if(method==='Network.requestWillBeSent' && params.request.url.includes('/api/medicines') && params.request.method!=='GET') {
      medicineWrites.push(params.request.method);
    }
  });
  const click=selector=>browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const press=async (key,code,modifiers=0)=>{
    for(const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,modifiers});
  };
  const search=term=>browser.evaluate(`elements.search.value=${JSON.stringify(term)};elements.search.dispatchEvent(new Event('input',{bubbles:true}))`);
  const selected=()=>browser.evaluate(`[...document.querySelectorAll('[data-inventory-filter]')].map(button=>[button.classList.contains('active'),button.getAttribute('aria-pressed')])`);
  const rows=()=>browser.evaluate(`elements.inventoryTable.querySelectorAll('[data-edit-medicine]').length`);
  const shot=async (name,fullPage=false)=>{
    const directory=process.env.ALNAWAA_INVENTORY_SCREENSHOTS;
    if(!directory) return;
    fs.mkdirSync(directory,{recursive:true});
    const params={format:'png'};
    if(fullPage){
      const {cssContentSize:{width,height}}=await browser.call('Page.getLayoutMetrics');
      Object.assign(params,{captureBeyondViewport:true,clip:{x:0,y:0,width,height,scale:1}});
    }
    const {data}=await browser.call('Page.captureScreenshot',params);
    fs.writeFileSync(`${directory}/${name}.png`,Buffer.from(data,'base64'));
  };

  await browser.call('Page.navigate',{url:server.url});
  await browser.wait("document.readyState==='complete'");
  await browser.evaluate(`document.getElementById('loginEmail').value='localization@example.org';document.getElementById('loginPassword').value='Synthetic!Browser2026';document.getElementById('loginForm').requestSubmit()`);
  await browser.wait('state!==null');
  await browser.evaluate(`(async()=>{
    const {supplier}=await api('/api/suppliers',{method:'POST',body:{name:'North Pharmacy Supply',phone:'5550100'}});
    const expiry=days=>{const date=new Date();date.setDate(date.getDate()+days);return date.toISOString().slice(0,10);};
    const base={category:'Analgesic',supplierId:supplier.id,reorderLevel:5,cost:2.5,price:4.75};
    for(const [name,sku,batch,stock,days] of [
      ['Cetirizine 10 mg','MED-101','CT-8402',36,280],['Ibuprofen 200 mg','MED-102','IB-6734',3,280],
      ['Vitamin D3','MED-103','VD-9152',28,30],['Paracetamol 500 mg','MED-104','PA-7021',12,105],
    ]) await api('/api/medicines',{method:'POST',body:{...base,name,sku,batch,stock,expiry:expiry(days)}});
    await reloadData();
    setView('inventory');
  })()`);
  assert.deepEqual(await selected(),[[true,'true'],[false,'false'],[false,'false']]);
  assert.equal(await rows(),4);
  await click('[data-inventory-filter=low]');
  assert.deepEqual(await selected(),[[false,'false'],[true,'true'],[false,'false']]);
  assert.equal(await rows(),1);
  await click('[data-alert-target=inventory][data-alert-filter=expiry]');
  assert.deepEqual(await selected(),[[false,'false'],[false,'false'],[true,'true']]);
  assert.equal(await rows(),2,'The 120-day filter retains the available batch outside the 90-day status threshold');
  await click('[data-inventory-filter=all]');
  await search('IB-6734');
  assert.equal(await rows(),1);
  assert.match(await browser.evaluate('elements.inventoryTable.textContent'),/Ibuprofen/);
  await search('North Pharmacy');
  assert.equal(await rows(),4);
  await search('');

  assert.equal(await browser.evaluate(`document.getElementById('medicineForm').getClientRects().length`),0);
  await browser.evaluate(`(()=>{const permissions=state.permissions;state.permissions=['inventory'];renderInventory();window.inventoryWriteVisibility={add:!elements.addMedicine.hidden,edit:Boolean(elements.inventoryTable.querySelector('[data-edit-medicine]')),remove:Boolean(elements.inventoryTable.querySelector('[data-delete-medicine]'))};state.permissions=permissions;renderInventory();})()`);
  assert.deepEqual(await browser.evaluate('inventoryWriteVisibility'),{add:false,edit:true,remove:true});
  await click('#addMedicineButton');
  assert.equal(await browser.evaluate(`document.activeElement.id`),'medicineName');
  assert.equal(await browser.evaluate(`elements.medicineDialog.matches(':modal')`),true);
  assert.equal(await browser.evaluate(`document.getElementById('medicineCategory').value`),'Analgesic');
  await press('Tab',9,8);
  assert.equal(await browser.evaluate('document.activeElement.id'),'saveMedicineButton');
  await press('Tab',9);
  assert.equal(await browser.evaluate('document.activeElement.id'),'medicineName');
  await press('Escape',27);
  await browser.wait(`!elements.medicineDialog.open`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'addMedicineButton');

  await click('#addMedicineButton');
  await browser.evaluate(`(()=>{const field=document.getElementById('medicineSku');field.value='MED-102';field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await browser.wait(`document.getElementById('medicineName').value==='Ibuprofen 200 mg'`);
  assert.equal(await browser.evaluate(`document.getElementById('medicineFormTitle').textContent`),'Edit Medicine Batch');
  await press('Escape',27);
  await browser.wait(`!elements.medicineDialog.open`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'addMedicineButton');

  await click('#addMedicineButton');
  await browser.evaluate(`document.getElementById('medicineName').value='Unsaved draft'`);
  await press('Escape',27);
  await browser.wait(`document.getElementById('localizedActionDialog').open`);
  assert.equal(await browser.evaluate(`document.activeElement.classList.contains('ghost')`),true);
  await press('Escape',27);
  await browser.wait(`!document.getElementById('localizedActionDialog').open`);
  assert.deepEqual(await browser.evaluate(`[elements.medicineDialog.open,document.getElementById('medicineName').value,document.activeElement.id]`),[true,'Unsaved draft','medicineName']);
  await click('#cancelMedicineEdit');
  await click('#localizedActionDialog .button.danger');
  await browser.wait(`!elements.medicineDialog.open`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'addMedicineButton');
  await click('#addMedicineButton');
  await browser.evaluate('document.getElementById("medicineForm").requestSubmit()');
  assert.equal(await browser.evaluate('document.activeElement.id'),'medicineName');
  assert.equal(await browser.evaluate('document.activeElement.getAttribute("aria-invalid")'),'true');
  assert.deepEqual(medicineWrites,['POST','POST','POST','POST']);
  // The form and all writes operate on the disposable fixture server.
  await browser.evaluate(`(()=>{
    const date=new Date(); date.setDate(date.getDate()+300);
    const fields={medicineName:' ',medicineSku:'FORM-1',medicineCategory:'Vitamins',medicineBatch:'FORM-1',medicineSupplier:state.suppliers[0].id,medicineStock:'20',medicineReorder:'2',medicineCost:'3',medicinePrice:'6',medicineExpiry:date.toISOString().slice(0,10)};
    for(const [id,value] of Object.entries(fields)){
      const field=document.getElementById(id);
      field.value=value;
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    document.getElementById('medicineForm').requestSubmit();
  })()`);
  await browser.wait(`!document.getElementById('medicineFormError').hidden`);
  assert.deepEqual(await browser.evaluate(`[elements.medicineDialog.open,document.getElementById('medicineSku').value,document.activeElement.id]`),[true,'FORM-1','medicineFormError']);
  await browser.evaluate(`document.getElementById('medicineName').value='Pilot form batch';elements.medicineForm.requestSubmit()`);
  await browser.wait(`state.medicines.some(medicine=>medicine.sku==='FORM-1')`);
  await browser.wait(`!elements.medicineDialog.open`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'addMedicineButton');
  const batch=await browser.evaluate(`state.medicines.find(medicine=>medicine.sku==='FORM-1').id`);
  await click(`[data-edit-medicine="${batch}"]`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'medicineName');
  assert.equal(await browser.evaluate('document.getElementById("medicineSku").value'),'FORM-1');
  await click('#cancelMedicineEdit');
  assert.equal(await browser.evaluate('document.getElementById("medicineId").value'),'');
  assert.equal(await browser.evaluate('document.activeElement.dataset.editMedicine'),batch);
  await click(`[data-edit-medicine="${batch}"]`);
  await browser.evaluate(`document.getElementById('medicineLocation').value='Shelf 2';document.getElementById('medicineForm').requestSubmit()`);
  await browser.wait(`state.medicines.some(medicine=>medicine.location==='Shelf 2')`);
  await browser.wait(`!elements.medicineDialog.open`);
  assert.equal(await browser.evaluate('document.activeElement.dataset.editMedicine'),batch);
  const deleteSelector=`[data-delete-medicine="${batch}"]`;
  await browser.evaluate(`document.querySelector(${JSON.stringify(deleteSelector)}).focus()`);
  await click(deleteSelector);
  assert.equal(await browser.evaluate(`document.activeElement.classList.contains('ghost')`),true);
  await press('Escape',27);
  assert.equal(await browser.evaluate(`document.activeElement.matches(${JSON.stringify(deleteSelector)})`),true);
  assert.deepEqual(medicineWrites,['POST','POST','POST','POST','POST','POST','PUT']);
  await click(deleteSelector);
  await click('#localizedActionDialog .button.danger');
  await browser.wait(`!state.medicines.some(medicine=>medicine.sku==='FORM-1')`);
  assert.equal(medicineWrites.at(-1),'DELETE');

  for(const width of [1440,390,320]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
    for(const lang of ['en','ar']) for(const theme of ['light','dark']){
      await browser.evaluate(`if(currentLanguage!=='${lang}')toggleLanguage();if(currentTheme!=='${theme}')toggleTheme();
        document.querySelector('.ui-kit .table-wrap').scrollLeft=0;window.scrollTo(0,0);`);
      await browser.evaluate('document.fonts.ready.then(()=>true)');
      const layout=await browser.evaluate(`(()=>{
        const table=document.querySelector('.ui-kit .table-wrap');
        return {direction:getComputedStyle(table).direction,font:getComputedStyle(table).fontFamily,tableSize:table.clientWidth,
          tableScrollWidth:table.scrollWidth,pageOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
      })()`);
      assert.equal(layout.direction,lang==='ar'?'rtl':'ltr');
      if(lang==='ar') assert.match(layout.font,/^Cairo/);
      assert.ok(layout.pageOverflow<=1,JSON.stringify(layout));
      if(width<760){
        assert.ok(layout.tableScrollWidth>layout.tableSize);
        assert.equal(await browser.evaluate(`new Set([...document.querySelectorAll('[data-inventory-filter]')].map(button=>button.getBoundingClientRect().top)).size`),1);
      }
      if(width!==320){
        await browser.evaluate(`elements.toast.classList.remove('show')`);
        await shot(`inventory-${width}-${lang}-${theme}`,true);
      }

      await click('#addMedicineButton');
      const editor=await browser.evaluate(`(()=>{
        const dialog=elements.medicineDialog, box=dialog.getBoundingClientRect();
        const save=document.getElementById('saveMedicineButton').getBoundingClientRect();
        return {modal:dialog.matches(':modal'),title:dialog.querySelector('h3').textContent.trim(),dir:getComputedStyle(dialog).direction,
          fields:dialog.querySelectorAll('fieldset label').length,fit:box.width<=innerWidth-28 && box.height<=innerHeight-28,
          saveVisible:save.bottom<innerHeight && save.top>=0,formScroll:elements.medicineForm.scrollHeight>elements.medicineForm.clientHeight};
      })()`);
      assert.ok(editor.modal && editor.fit && editor.saveVisible,JSON.stringify(editor));
      assert.equal(editor.title,lang==='ar'?'إضافة دواء':'Add Medicine');
      assert.equal(editor.dir,lang==='ar'?'rtl':'ltr');
      assert.equal(editor.fields,12);
      if(width<760) assert.ok(editor.formScroll,JSON.stringify(editor));
      if(width!==320) await shot(`inventory-editor-${width}-${lang}-${theme}`);
      await press('Escape',27);
      await browser.wait(`!elements.medicineDialog.open`);

      assert.equal(await browser.evaluate(`(()=>{const table=document.querySelector('#inventoryView .table-wrap');table.focus();table.scrollLeft=0;return document.activeElement===table;})()`),true);
      if(width<760){
        await press(lang==='ar'?'ArrowLeft':'ArrowRight',lang==='ar'?37:39);
        await browser.wait(`document.querySelector('#inventoryView .table-wrap').scrollLeft!==0`);
      }
      await press('Tab',9);
      assert.equal(await browser.evaluate(`document.activeElement.hasAttribute('data-posted-area')`),true);
      const ratios=await browser.evaluate(`(()=>{
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const rgb=color=>{ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3);};
        const luminance=color=>rgb(color).reduce((sum,channel,i)=>{
          const s=channel/255;
          return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
        },0);
        const contrast=(a,b)=>{const l1=luminance(a),l2=luminance(b);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);};
        const style=selector=>getComputedStyle(document.querySelector(selector));
        const input=style('#medicineName'), search=style('#globalSearch'), table=style('.ui-kit .table-wrap');
        const row=style('#inventoryTable tr:focus-within'), label=style('.ui-kit .form-grid label'), focus=getComputedStyle(document.activeElement);
        const pairs=['th','.segment[aria-pressed=true]','.button.primary','.mini-button','.mini-button.danger','.pill.warning','.pill.success','.pill.danger']
          .map(selector=>{const s=style('.ui-kit '+selector);return [selector,contrast(s.color,s.backgroundColor)];});
        return {statusColors:new Set(['warning','success','danger'].map(name=>style('.ui-kit .pill.'+name).backgroundColor)).size,
          text:[...pairs,['form label',contrast(label.color,input.backgroundColor)],['input',contrast(input.color,input.backgroundColor)],
          ['placeholder',contrast(getComputedStyle(elements.search,'::placeholder').color,search.backgroundColor)],
          ['hover row text',contrast(style('#inventoryTable td').color,row.backgroundColor)],
          ['row details',contrast(style('#inventoryTable .subtle').color,row.backgroundColor)]],
          inputEdge:contrast(input.borderColor,input.backgroundColor),focus:contrast(focus.outlineColor,row.backgroundColor),
          outline:focus.outlineStyle,hover:row.backgroundColor!==table.backgroundColor};
      })()`);
      assert.ok(ratios.hover,JSON.stringify(ratios));
      assert.equal(ratios.outline,'solid');
      assert.equal(ratios.statusColors,3);
      for(const [component,ratio] of ratios.text) assert.ok(ratio>=4.5,`${lang}/${theme} ${component} ${ratio}`);
      assert.ok(ratios.inputEdge>=3 && ratios.focus>=3,JSON.stringify(ratios));
      await search('no matching batch');
      assert.equal(await rows(),0);
      assert.equal(await browser.evaluate(`(()=>{
        const empty=document.querySelector('#inventoryTable td[colspan="8"] .empty-state');
        const table=empty.closest('.table-wrap').getBoundingClientRect(), box=empty.getBoundingClientRect();
        return Boolean(empty.textContent.trim()) && box.left>=table.left-1 && box.right<=table.right+1;
      })()`),true);
      await search('');
      await click('[data-delete-medicine]');
      const dialog=await browser.evaluate(`(()=>{
        const dialog=document.getElementById('localizedActionDialog'), rect=dialog.getBoundingClientRect();
        return {open:dialog.open,padding:parseFloat(getComputedStyle(dialog).paddingInlineStart),fit:rect.width<=innerWidth-28,text:dialog.querySelector('p').textContent};
      })()`);
      assert.ok(dialog.open && dialog.fit && dialog.padding>=12,JSON.stringify(dialog));
      if(lang==='ar') assert.match(dialog.text,/[\u0600-\u06ff]/);
      if(width===1440) await shot(`inventory-dialog-${lang}-${theme}`);
      await press('Escape',27);
    }
  }
  await browser.evaluate(`setView('sales')`);
  assert.equal(await browser.evaluate(`getComputedStyle(elements.search).getPropertyValue('--ui-control-size').trim()`),'44px');
  assert.deepEqual(exceptions,[]);
});

test('real Chrome: Purchases and Suppliers modal workflows preserve stock, payments and permissions', {skip:!chromeAvailable}, async t=>{
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  const errors=[];
  browser.events(({method,params})=>{if(method==='Runtime.exceptionThrown') errors.push(params.exceptionDetails.text);});
  const click=selector=>browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const key=async (name,code,modifiers=0)=>{
    for(const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code,modifiers});
  };
  const fill=fields=>browser.evaluate(`(()=>{for(const [id,value] of Object.entries(${JSON.stringify(fields)})){
    const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
  }})()`);
  const login=async (email,password)=>{
    await fill({loginEmail:email,loginPassword:password});
    await browser.evaluate(`document.getElementById('loginForm').requestSubmit()`);
    await browser.wait('state!==null');
  };
  const capture=async name=>{
    const directory=process.env.ALNAWAA_PROCUREMENT_SCREENSHOTS;
    if(!directory) return;
    fs.mkdirSync(directory,{recursive:true});
    const {data}=await browser.call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(`${directory}/${name}.png`,Buffer.from(data,'base64'));
  };
  await browser.call('Page.navigate',{url:server.url});
  await browser.wait(`document.readyState==='complete'`);
  await login('localization@example.org','Synthetic!Browser2026');
  await browser.evaluate(`setView('suppliers')`);
  assert.equal(await browser.evaluate(`document.getElementById('supplierForm').getClientRects().length`),0);
  await click('#addSupplierButton');
  assert.equal(await browser.evaluate('document.activeElement.id'),'supplierName');
  await fill({supplierName:'North Clinic Supply',supplierPhone:'+218 555 0100',supplierEmail:'invalid',supplierAddress:'Tripoli'});
  await browser.evaluate(`document.getElementById('supplierForm').requestSubmit()`);
  assert.equal(await browser.evaluate(`document.activeElement.id`),'supplierEmail');
  assert.equal(await browser.evaluate('state.suppliers.length'),0);
  await key('Escape',27);
  await browser.wait(`document.getElementById('localizedActionDialog').open`);
  await key('Escape',27);
  assert.deepEqual(await browser.evaluate(`[document.getElementById('supplierDialog').open,document.getElementById('supplierAddress').value]`),[true,'Tripoli']);
  await fill({supplierEmail:'supply@example.org'});
  await browser.evaluate(`document.getElementById('supplierForm').requestSubmit()`);
  await browser.wait(`state.suppliers.length===1 && !document.getElementById('supplierDialog').open`);
  assert.equal(await browser.evaluate('document.activeElement.id'),'addSupplierButton');
  assert.match(await browser.evaluate('elements.supplierTable.textContent'),/North Clinic Supply[\s\S]*supply@example.org[\s\S]*Tripoli/);
  await browser.evaluate(`(async()=>{
    const {medicine}=await api('/api/medicines',{method:'POST',body:{name:'Purchase Fixture',sku:'RX-8496',category:'Analgesic',batch:'PUR-1',supplierId:state.suppliers[0].id,stock:11,reorderLevel:3,cost:5,price:10,expiry:'2030-01-01'}});
    const {account}=await api('/api/bank-accounts',{method:'POST',body:{name:'Fixture Purchase Cashbox',type:'Cashbox',openingBalance:100}});
    window.procurementFixture={medicineId:medicine.id,supplierId:state.suppliers[0].id,accountId:account.id};
    await reloadData();setView('purchases');
  })()`);
  assert.equal(await browser.evaluate(`document.getElementById('purchaseForm').getClientRects().length`),0);
  await click('#recordPurchaseButton');
  assert.equal(await browser.evaluate('document.activeElement.id'),'purchaseBarcode');
  assert.equal(await browser.evaluate(`document.getElementById('purchaseDate').value===currentDateOnly()`),true);
  await key('Tab',9,8);
  assert.equal(await browser.evaluate(`document.activeElement.matches('#purchaseDialog button[type=submit]')`),true);
  await key('Tab',9);
  assert.equal(await browser.evaluate(`document.activeElement.id`),'purchaseBarcode');
  await fill({purchaseBarcode:'RX-8496'});
  await browser.wait(`document.activeElement.id==='purchaseQuantity'`);
  assert.deepEqual(await browser.evaluate(`[document.getElementById('purchaseMedicine').value===procurementFixture.medicineId,document.getElementById('purchaseCost').value]`),[true,'5']);
  const account=await browser.evaluate('procurementFixture.accountId');
  await fill({purchaseQuantity:'3',purchasePaidAmount:'40',purchasePaymentAccount:account});
  await browser.evaluate(`document.getElementById('purchaseForm').requestSubmit()`);
  await browser.wait(`!document.querySelector('#purchaseForm [role=alert]').hidden`);
  assert.deepEqual(await browser.evaluate(`[state.purchases.length,state.medicines[0].stock,document.getElementById('purchasePaidAmount').value]`),[0,11,'40']);
  await fill({purchasePaidAmount:'6'});
  await browser.evaluate(`document.getElementById('purchaseForm').requestSubmit()`);
  await browser.wait(`state.purchases.length===1 && !document.getElementById('purchaseDialog').open`);
  assert.equal(await browser.evaluate(`document.activeElement.id`),'recordPurchaseButton');
  assert.deepEqual(await browser.evaluate(`(()=>{
    const purchase=state.purchases[0], payment=state.supplierPayments.find(payment=>payment.purchaseId===purchase.id);
    const transaction=state.accountTransactions.find(transaction=>transaction.id===payment.accountTransactionId);
    return [state.medicines[0].stock,state.medicines[0].cost,purchase.total,purchase.paidAmount,purchase.remainingBalance,
      purchase.supplierId===procurementFixture.supplierId,payment.amount,payment.method,transaction.amount,
      transaction.accountId===procurementFixture.accountId,state.bankAccounts.find(account=>account.id===procurementFixture.accountId).currentBalance];
  })()`),[14,5,15,6,9,true,6,'Cash',-6,true,94]);
  assert.equal(await browser.evaluate(`Boolean(elements.purchaseTable.querySelector('[data-add-supplier-payment]'))&&Boolean(elements.purchaseTable.querySelector('[data-posted-area="purchase"]'))`),true);
  await click('#recordPurchaseButton');
  await fill({purchaseQuantity:'17'});
  await click('#purchaseDialog .button.ghost');
  await click('#localizedActionDialog .button.danger');
  assert.deepEqual(await browser.evaluate(`[document.getElementById('purchaseDialog').open,state.purchases.length,state.medicines[0].stock]`),[false,1,14]);
  await browser.evaluate(`setView('suppliers')`);
  assert.match(await browser.evaluate('elements.supplierTable.textContent'),/9\.000/);
  assert.equal(await browser.evaluate(`Boolean(elements.supplierTable.querySelector('[data-posted-area="ap"]'))`),true);
  await browser.evaluate(`elements.toast.classList.remove('show');Promise.allSettled(elements.toast.getAnimations().map(animation=>animation.finished))`);

  for(const width of [320,390,900,1440]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
    for(const lang of ['en','ar']) for(const theme of ['light','dark']){
      await browser.evaluate(`currentLanguage='${lang}';currentTheme='${theme}';applyLanguage();applyTheme();document.fonts.ready`);
      for(const [view,opener,dialog,columns] of [['purchases','recordPurchaseButton','purchaseDialog',8],['suppliers','addSupplierButton','supplierDialog',7]]){
        await browser.evaluate(`setView('${view}');window.scrollTo(0,0)`);
        const layout=await browser.evaluate(`(()=>{
          const active=document.querySelector('.ui-kit.view.active'), table=active.querySelector('.table-wrap');
          return {dir:getComputedStyle(active).direction,font:getComputedStyle(active).fontFamily,width:table.clientWidth,scroll:table.scrollWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,headers:table.querySelectorAll('th').length};
        })()`);
        assert.equal(layout.dir,lang==='ar'?'rtl':'ltr');
        if(lang==='ar') assert.match(layout.font,/^Cairo/);
        assert.equal(layout.headers,columns);
        assert.ok(layout.overflow<=1 && (width>=760 || layout.scroll>layout.width),JSON.stringify(layout));
        if(width===390||width===1440) await capture(`${view}-${width}-${lang}-${theme}`);
        await click(`#${opener}`);
        const editor=await browser.evaluate(`(()=>{
          const dialog=document.getElementById('${dialog}'), box=dialog.getBoundingClientRect();
          const submit=dialog.querySelector('button[type=submit]').getBoundingClientRect();
          return {open:dialog.matches(':modal'),fits:box.width<=innerWidth-28 && box.height<=innerHeight-28,submitVisible:submit.bottom<innerHeight,dir:getComputedStyle(dialog).direction};
        })()`);
        assert.deepEqual(editor,{open:true,fits:true,submitVisible:true,dir:layout.dir});
        if(width===390||width===1440) await capture(`${view}-modal-${width}-${lang}-${theme}`);
        await key('Escape',27);
        assert.equal(await browser.evaluate('document.activeElement.id'),opener);
      }
    }
  }

  await browser.evaluate(`(async()=>{await api('/api/users',{method:'POST',body:{name:'Fixture Sales',role:'Sales',email:'procurement-sales@example.org',password:'Synthetic!Sales2026'}});await logout();})()`);
  await login('procurement-sales@example.org','Synthetic!Sales2026');
  assert.deepEqual(await browser.evaluate(`(async()=>{
    const statuses=[];
    for(const path of ['/api/purchases','/api/suppliers']){
      try{await api(path,{method:'POST',body:{}});statuses.push(200);}catch(error){statuses.push(error.statusCode);}
    }
    return [canUseFeature('purchases'),canUseFeature('suppliers'),document.getElementById('recordPurchaseButton').hidden,document.getElementById('addSupplierButton').hidden,...statuses];
  })()`),[false,false,true,true,403,403]);
  assert.deepEqual(errors,[]);
});

test('real Chrome: grouped sidebar preserves view access, accounting routes and keyboard focus',{skip:!chromeAvailable},async t=>{
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  const errors=[];
  browser.events(event=>{if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);});
  await browser.call('Page.navigate',{url:server.url});
  await browser.wait("document.readyState==='complete'");
  await browser.evaluate(`document.getElementById('loginEmail').value='localization@example.org';document.getElementById('loginPassword').value='Synthetic!Browser2026';document.getElementById('loginForm').requestSubmit()`);
  await browser.wait("document.querySelector('.sidebar [data-view=dashboard]').getAttribute('aria-current')==='page' && state!==null");
  const click=selector=>browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const press=async(key,code)=>{
    for(const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
  };
  const pointerPosition=selector=>browser.evaluate(`(()=>{
      const target=document.querySelector(${JSON.stringify(selector)});
      target.scrollIntoView({block:'nearest'});
      const rect=target.getBoundingClientRect();
      return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  })()`);
  const pointerClick=async selector=>{
    const point=await pointerPosition(selector);
    for(const type of ['mousePressed','mouseReleased']){
      await browser.call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    }
  };
  const railMatches=()=>browser.wait(`(()=>{
    const nav=document.getElementById('primarySidebarNavigation'), rail=document.querySelector('.sidebar-brand-rail');
    const leaf=nav.querySelector('[aria-current=page]');
    const destination=leaf?.getClientRects().length?leaf:nav.querySelector('[aria-current=location]');
    if (!destination || !rail.hasAttribute('data-active')) return false;
    const marker=rail.firstElementChild.getBoundingClientRect(), item=destination.getBoundingClientRect();
    return Math.abs(marker.top+marker.height/2-item.top-item.height/2)<=1;
  })()`);
  const expanded=()=>browser.evaluate("[...document.querySelectorAll('.sidebar-group-toggle[aria-expanded=true]')].map(button=>button.getAttribute('aria-controls'))");
  const contrast=(foreground,background)=>{
    const luminance=color=>color.match(/\d+/g).slice(0,3).map(Number).reduce((sum,channel,index)=>{
      const value=channel/255;
      return sum+[.2126,.7152,.0722][index]*(value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
    },0);
    const a=luminance(foreground), b=luminance(background);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  };
  const group='[aria-controls=accountingSidebarDestinations]';
  const salesGroup='[aria-controls=sidebar-sales-links]';
  const headerColors=()=>browser.evaluate(`(()=>{
    const headers=[...document.querySelectorAll('.sidebar-group-toggle')];
    const header=headers.find(button=>button.getAttribute('aria-controls')==='accountingSidebarDestinations');
    const style=getComputedStyle(header);
    const source=style.getPropertyValue(document.body.classList.contains('theme-dark')?'--accent':'--primary').trim();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const pixel=color=>{
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle=color;
      ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data];
    };
    const [sheen,base]=style.backgroundImage.split(', linear-gradient(');
    const colors=layer=>layer?.match(/(?:rgba?|color)\\([^)]*\\)|transparent/g)?.map(pixel)||[];
    // The brightest and darkest possible combinations bound contrast over the gradient.
    const backgrounds=colors(base).flatMap(stop=>colors(sheen).map(overlay=>{
      const opacity=overlay[3]/255;
      const channels=stop.slice(0,3).map((channel,index)=>Math.round(channel*(1-opacity)+overlay[index]*opacity));
      return 'rgb('+channels.join(', ')+')';
    }));
    return {image:style.backgroundImage,backgrounds,text:style.color,weight:style.fontWeight,
      sourceMatches:headers.every(button=>getComputedStyle(button).getPropertyValue('--sidebar-group-from').trim()===source),
      gradients:headers.map(button=>getComputedStyle(button).backgroundImage),
      icon:getComputedStyle(header.querySelector('.nav-icon')).color,
      chevron:getComputedStyle(header.querySelector('.sidebar-chevron')).borderInlineEndColor,
      marker:pixel(style.borderInlineStartColor).slice(0,3).join(', ')};
  })()`);
  const checkHeaderContrast=header=>{
    assert.equal(header.backgrounds.length,4,header.image);
    assert.equal(header.icon,header.text);
    assert.equal(header.chevron,header.text);
    for(const background of header.backgrounds){
      assert.ok(contrast(header.text,background)>=4.5,`${header.text} on ${background}`);
      assert.ok(contrast(`rgb(${header.marker})`,background)>=3,`${header.marker} on ${background}`);
    }
  };
  const chevronTransform=selector=>browser.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector+' .sidebar-chevron')})).transform`);
  assert.equal(await browser.evaluate("document.querySelectorAll('.sidebar').length"),1);
  assert.equal(await browser.evaluate("document.querySelectorAll('.sidebar-group').length"),6);
  assert.equal(await browser.evaluate("document.getElementById('accountingSidebarDestinations').hidden"),true);
  await browser.evaluate(`document.querySelector(${JSON.stringify(group)}).focus()`);
  await press('Enter',13);
  assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(group)}).getAttribute('aria-expanded')`),'true');
  assert.equal(await browser.evaluate('activeView'),'dashboard');
  await press('Tab',9);
  assert.equal(await browser.evaluate('document.activeElement.id'),'sidebarAccountingOverview');
  await press('Escape',27);
  assert.equal(await browser.evaluate(`document.activeElement===document.querySelector(${JSON.stringify(group)})`),true);
  assert.deepEqual(await expanded(),[]);
  await railMatches();
  const closedChevron=await chevronTransform(salesGroup);
  await pointerClick(group+' .nav-label');
  assert.deepEqual(await expanded(),['accountingSidebarDestinations']);
  await pointerClick(salesGroup+' .sidebar-chevron');
  assert.deepEqual(await expanded(),['sidebar-sales-links']);
  assert.equal(await browser.evaluate("document.getElementById('accountingSidebarDestinations').hidden"),true);
  assert.notEqual(await chevronTransform(salesGroup),closedChevron);
  await pointerClick(salesGroup+' .sidebar-chevron');
  assert.deepEqual(await expanded(),[]);
  assert.equal(await chevronTransform(salesGroup),closedChevron);
  await browser.evaluate(`document.querySelector(${JSON.stringify(group)}).focus()`);
  await press('Enter',13);
  await click('#accountingSettingsButton');
  await browser.wait("document.querySelector('#accountingSettingsButton').getAttribute('aria-current')==='page'");
  assert.equal(await browser.evaluate("document.activeElement.id"),'viewTitle');
  assert.equal(await browser.evaluate("document.getElementById('accountingPostedPanel').hidden"),false);
  assert.equal(await browser.evaluate("document.querySelectorAll('.sidebar [aria-current=page]').length"),1);
  assert.equal(await browser.evaluate("document.getElementById('accountingLedgerButton').hidden"),true);
  await pointerClick(group+' .sidebar-chevron');
  assert.deepEqual(await expanded(),[]);
  await browser.evaluate("render();toggleLanguage();toggleLanguage();render()");
  assert.deepEqual(await expanded(),[]);
  assert.equal(await browser.evaluate("document.getElementById('accountingSettingsButton').getAttribute('aria-current')"),'page');
  assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(group)}).getAttribute('aria-current')`),'location');
  await railMatches();
  await click('#accountingOperationalTab');
  assert.deepEqual(await expanded(),['accountingSidebarDestinations']);
  assert.equal(await browser.evaluate("document.getElementById('sidebarAccountingOverview').getAttribute('aria-current')"),'page');
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('#accountingSidebarDestinations [role=group]')].map(node=>document.getElementById(node.getAttribute('aria-labelledby')).textContent)"),
    ['Books and reporting','Subledgers and integration','Setup and controls']);


  await click('#sidebarAccountingOverview');
  assert.equal(await browser.evaluate("document.getElementById('accountingPostedPanel').hidden"),true);
  await browser.evaluate(`setView('purchases');document.getElementById('purchasesView').insertAdjacentHTML('beforeend',postedAccountingLink('purchase','invoice','sample-source','Posted accounting details'))`);
  await click('#purchasesView [data-posted-id=sample-source]');
  await browser.wait("document.getElementById('accountingSubledgerButton').getAttribute('aria-current')==='page'");
  assert.equal(await browser.evaluate("document.getElementById('accountingSidebarDestinations').hidden"),false);
  await click('[data-view=dashboard]');
  await click(group);
  assert.deepEqual(await expanded(),[]);
  await browser.evaluate("setView('accounting')");
  assert.equal(await browser.evaluate("document.getElementById('accountingSidebarDestinations').hidden"),false);
  assert.equal(await browser.evaluate("document.getElementById('accountingSubledgerButton').getAttribute('aria-current')"),'page');

  // A visible child keeps its group reachable when other child features are denied.
  await browser.evaluate("window.originalFeatures=state.availableFeatures;state.availableFeatures=['dashboard','invoices'];setView('dashboard')");
  assert.equal(await browser.evaluate("document.getElementById('accountingSidebarDestinations').closest('.sidebar-group').hidden"),true);
  assert.equal(await browser.evaluate("document.getElementById('sidebar-sales-links').closest('.sidebar-group').hidden"),false);
  await click(salesGroup);
  assert.equal(await browser.evaluate("document.querySelector('[data-view=sales]').disabled"),true);
  await click('[data-view=invoices]');
  assert.equal(await browser.evaluate("document.querySelector('[data-view=invoices]').getAttribute('aria-current')"),'page');

  await browser.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await browser.evaluate("state.availableFeatures=originalFeatures;render();if(currentLanguage!=='ar')toggleLanguage();if(currentTheme!=='dark')toggleTheme()");
  await browser.wait("document.getElementById('sidebarMenuToggle').offsetWidth>0");
  assert.deepEqual(await browser.evaluate("({dir:document.documentElement.dir,dark:document.body.classList.contains('theme-dark'),menu:document.getElementById('sidebarMenuToggle').getAttribute('aria-label')})"),{dir:'rtl',dark:true,menu:'التنقل'});
  await click('#sidebarMenuToggle');
  assert.equal(await browser.evaluate("document.getElementById('primarySidebarNavigation').offsetWidth>0"),true);
  await click('[data-view=dashboard]');
  assert.equal(await browser.evaluate("document.getElementById('sidebarMenuToggle').getAttribute('aria-expanded')"),'false');
  assert.equal(await browser.evaluate('document.activeElement.id'),'viewTitle');
  assert.ok(await browser.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+2'));

  const widths=[];
  for(const width of [1440, 900, 780, 390, 320]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:width===780?650:844,deviceScaleFactor:1,mobile:width<=390});
    await browser.wait('window.innerWidth==='+width);
    for(const lang of ['en','ar'])for(const theme of ['light','dark']){
      await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:width/2,y:2});
      await browser.evaluate(`
        if(currentLanguage!==${JSON.stringify(lang)})toggleLanguage();
        if(currentTheme!==${JSON.stringify(theme)})toggleTheme();
        if(document.getElementById('sidebarMenuToggle').offsetWidth&&document.getElementById('sidebarMenuToggle').getAttribute('aria-expanded')==='false')document.getElementById('sidebarMenuToggle').click();
        setView('accounting');
        document.getElementById('accountingReportsButton').focus();
      `);
      await press('Tab',9);
      const sidebar=await browser.evaluate(`(()=>{
        const sidebar=document.querySelector('.sidebar'), nav=document.getElementById('primarySidebarNavigation');
        const rect=sidebar.getBoundingClientRect(), focus=getComputedStyle(document.activeElement);
        const current=getComputedStyle(nav.querySelector('[aria-current=page]'));
        return {childWeight:focus.fontWeight,activeText:current.color,activeBackground:current.backgroundColor,activeMarker:current.borderInlineStartColor,left:rect.left,right:rect.right,width:rect.width,viewport:document.documentElement.clientWidth,direction:getComputedStyle(sidebar).direction,
          background:getComputedStyle(sidebar).backgroundImage,navOverflow:nav.scrollWidth-nav.clientWidth,
          focusedId:document.activeElement.id,outline:focus.outlineWidth,outlineStyle:focus.outlineStyle,outlineColor:focus.outlineColor,focusBackground:focus.backgroundColor,current:nav.querySelectorAll('[aria-current=page]').length,
          section:document.getElementById('accountingBooksNavLabel').textContent,
          font:getComputedStyle(document.getElementById('accountingChartButton')).fontFamily};
      })()`);
      assert.equal(sidebar.direction,lang==='ar'?'rtl':'ltr');
      assert.equal(sidebar.section,lang==='ar'?'الدفاتر والتقارير':'Books and reporting');
      if(lang==='ar')assert.match(sidebar.font,/^Cairo/);
      assert.equal(sidebar.background,'none');
      assert.equal(sidebar.current,1);
      const header=await headerColors();
      assert.equal(header.text,theme==='light'?'rgb(255, 255, 255)':'rgb(7, 17, 18)');
      assert.equal(header.weight,'600');
      assert.equal(header.sourceMatches,true);
      assert.deepEqual(header.gradients,Array(6).fill(header.image));
      checkHeaderContrast(header);
      assert.equal(sidebar.childWeight,'400');
      assert.ok(contrast(sidebar.activeText,sidebar.activeBackground)>=4.5);
      assert.ok(contrast(sidebar.activeMarker,sidebar.activeBackground)>=3);
      assert.equal(sidebar.focusedId,'accountingChartButton');
      assert.ok(parseFloat(sidebar.outline)>=2&&sidebar.outlineStyle!=='none',JSON.stringify(sidebar));
      assert.ok(contrast(sidebar.outlineColor,sidebar.focusBackground)>=3,JSON.stringify(sidebar));
      assert.ok(sidebar.navOverflow<=1,JSON.stringify(sidebar));
      assert.ok(lang==='ar'?Math.abs(sidebar.right-sidebar.viewport+10)<2:Math.abs(sidebar.left-10)<2,JSON.stringify(sidebar));
      if(width===1440){
        await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',...await pointerPosition(group)});
        const hovered=await headerColors();
        assert.notEqual(hovered.image,header.image);
        checkHeaderContrast(hovered);
      }
      const spacing=await browser.evaluate(`(()=>{
        const nav=document.getElementById('primarySidebarNavigation');
        const headers=[...nav.querySelectorAll('.sidebar-group-toggle')].filter(button=>button.getClientRects().length);
        const original=headers.find(button=>button.getAttribute('aria-expanded')==='true');
        const scroll=nav.scrollTop;
        const rect=node=>node.getBoundingClientRect();
        original?.click();
        const collapsed=headers.slice(1).map((button,index)=>rect(button).top-rect(headers[index]).bottom);
        const expanded=headers.map((button,index)=>{
          button.click();
          const list=document.getElementById(button.getAttribute('aria-controls'));
          const leaves=[...list.querySelectorAll('.sidebar-leaf')].filter(leaf=>leaf.getClientRects().length);
          const last=leaves.at(-1);
          const top=rect(leaves[0]).top-rect(button).bottom;
          const bottom=headers[index+1]?rect(headers[index+1]).top-rect(last).bottom:null;
          const childGaps=leaves.slice(1).map((leaf,i)=>rect(leaf).top-rect(leaves[i]).bottom);
          last.scrollIntoView({block:'nearest',inline:'nearest'});
          const navTop=rect(nav).top+nav.clientTop;
          const lastVisible=rect(last).top>=navTop-1&&rect(last).bottom<=navTop+nav.clientHeight+1;
          const result={top,bottom,childGaps,minHeight:Math.min(...leaves.map(leaf=>rect(leaf).height)),lastVisible,overflow:nav.scrollWidth-nav.clientWidth};
          button.click();
          return result;
        });
        original?.click();
        nav.scrollTop=scroll;
        return {collapsed,expanded};
      })()`);
      assert.equal(spacing.expanded.length,6);
      assert.ok(spacing.collapsed.every(gap=>gap>=8&&gap<=10),JSON.stringify(spacing));
      for(const groupSpacing of spacing.expanded){
        assert.ok(groupSpacing.top>=12&&groupSpacing.top<=16,JSON.stringify(groupSpacing));
        assert.ok(groupSpacing.bottom===null||(groupSpacing.bottom>=12&&groupSpacing.bottom<=16),JSON.stringify(groupSpacing));
        assert.ok(groupSpacing.childGaps.every(gap=>gap>=4),JSON.stringify(groupSpacing));
        assert.ok(groupSpacing.minHeight>=(width<=390?44:36),JSON.stringify(groupSpacing));
        assert.ok(groupSpacing.lastVisible&&groupSpacing.overflow<=1,JSON.stringify(groupSpacing));
      }
      if(width===780&&process.env.ALNAWAA_SIDEBAR_SCREENSHOTS){
        const directory=process.env.ALNAWAA_SIDEBAR_SCREENSHOTS;
        fs.mkdirSync(directory,{recursive:true});
        const {data}=await browser.call('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(`${directory}/780-${lang}-${theme}.png`,Buffer.from(data,'base64'));
      }
      if(lang==='en'&&theme==='light')widths.push(sidebar.width);
    }
  }
  assert.ok(widths[0]>widths[1]&&widths[1]>=194&&widths[0]<=242,JSON.stringify(widths));
  await browser.evaluate("document.getElementById('accountingChartButton').focus()");
  await press('Escape',27);
  assert.deepEqual(await expanded(),[]);
  assert.equal(await browser.evaluate(`document.activeElement===document.querySelector(${JSON.stringify(group)})`),true);
  await press('Escape',27);
  assert.equal(await browser.evaluate("document.getElementById('sidebarMenuToggle').getAttribute('aria-expanded')"),'false');
  assert.equal(await browser.evaluate('document.activeElement.id'),'sidebarMenuToggle');
  assert.deepEqual(errors,[]);
});

test('real Chrome: compact sidebar reuses permitted destinations and keeps its local preference', {skip:!chromeAvailable}, async t => {
  const server = await fixture();
  t.after(() => server.close());
  const browser = await startChrome();
  t.after(() => browser.close());
  const e = browser.evaluate;
  await browser.call('Emulation.setDeviceMetricsOverride', {width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await browser.call('Page.navigate', {url:server.url});
  await browser.wait("typeof loadApp==='function'");
  await e(`document.getElementById('loginEmail').value='localization@example.org';
    document.getElementById('loginPassword').value='Synthetic!Browser2026';
    document.getElementById('loginForm').requestSubmit()`);
  await browser.wait("state!==null && !document.querySelector('#appShell').classList.contains('hidden')");
  const company = await e(`(async()=>{
    await document.fonts.ready;
    const name = document.getElementById('dashboardCompanyName');
    const x = () => name.getBoundingClientRect().x;
    const start = x();
    document.getElementById('sidebarGlassGrip').click();
    const first = x();
    const animating = name.getAnimations();
    await Promise.all(animating.map(animation => animation.finished));
    const glyph = document.querySelector('.sidebar-panel-glyph').getBoundingClientRect();
    const lens = document.querySelector('.sidebar-grip-lens').getBoundingClientRect();
    const brand = document.querySelector('.sidebar-brand-glass').getBoundingClientRect();
    const hit = document.getElementById('sidebarGlassGrip').getBoundingClientRect();
    const sidebar = getComputedStyle(document.getElementById('appSidebar'));
    return {gap:lens.left-brand.right, centered:Math.abs(lens.top+lens.height/2-brand.top-brand.height/2)<1,
      clear:hit.right<document.querySelector('.topbar').getBoundingClientRect().left,
      border:sidebar.borderLeftWidth, background:sidebar.backgroundColor,
      initialJump:Math.abs(first-start), travel:Math.abs(x()-start), count:animating.length,
      stable:name.parentElement.classList.contains('topbar'),
      glyphWidth:glyph.width,lensWidth:lens.width,
      clearance:Math.min(glyph.left-lens.left,lens.right-glyph.right)};
  })()`);
  assert.ok(company.initialJump<1 && company.travel>60 && company.count===1 && company.stable,JSON.stringify(company));
  assert.equal(company.glyphWidth,20);
  assert.equal(company.lensWidth,28);
  assert.ok(Math.abs(company.gap-9)<1 && company.centered && company.clear, JSON.stringify(company));
  assert.equal(company.border,'0px');
  assert.equal(company.background,'rgba(0, 0, 0, 0)');
  assert.ok(company.clearance>=3.9);
  await browser.call('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await e("document.getElementById('sidebarGlassGrip').getAttribute('aria-expanded')"),'false');
  assert.equal(await e("document.getElementById('appSidebar').getBoundingClientRect().width"),88);
  assert.equal(await e("new DOMMatrix(getComputedStyle(document.querySelector('.sidebar-panel-glyph-segment')).transform).a"),.43);

  const group = '[aria-controls="sidebar-sales-links"]';
  await e(`document.querySelector('${group}').focus()`);
  assert.equal(await e("document.querySelector('.sidebar-compact-tooltip').hidden"),false);
  await e(`document.querySelector('${group}').click()`);
  await browser.wait("document.getElementById('sidebar-sales-links').matches(':popover-open')");
  assert.deepEqual(await e(`(()=>{
    const flyout = document.getElementById('sidebar-sales-links');
    const rows = [...flyout.querySelectorAll('button')].map(button => button.offsetHeight);
    return {width:flyout.offsetWidth, fitted:flyout.offsetHeight>=250&&flyout.offsetHeight<=290, rows};
  })()`),{width:240,fitted:true,rows:[38,38,38,38,38]});
  assert.match(await e("document.activeElement.id || document.activeElement.dataset.view"),/sales/);
  assert.ok(await e("document.querySelector('#sidebar-sales-links button .nav-icon svg')"));
  await browser.call('Input.dispatchKeyEvent', {type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
  assert.equal(await e("document.activeElement.dataset.view"),'invoices');
  await browser.call('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await browser.wait("!document.getElementById('sidebar-sales-links').matches(':popover-open')");
  assert.equal(await e("document.activeElement.getAttribute('aria-controls')"),'sidebar-sales-links');

  await e(`document.querySelector('${group}').click(); document.querySelector('#sidebar-sales-links [data-view=customers]').click()`);
  await browser.wait("activeView==='customers' && !document.getElementById('sidebar-sales-links').matches(':popover-open')");
  assert.equal(await e(`document.querySelector('${group}').getAttribute('aria-current')`),'location');
  await e(`state.availableFeatures=['dashboard']; currentUser.role='Employee'; applyFeatureVisibility();
    document.querySelector('${group}').click()`);
  assert.equal(await e(`document.querySelector('${group}').closest('.sidebar-group').hidden`),true);
  assert.equal(await e("document.getElementById('sidebar-sales-links').matches(':popover-open')"),false);
  const previousDocument = await e("performance.timeOrigin");
  await browser.call('Page.reload');
  await browser.wait(`performance.timeOrigin!==${previousDocument} && typeof state!=='undefined' && state!==null && !document.querySelector('#appShell').classList.contains('hidden')`);
  assert.equal(await e("document.getElementById('sidebarGlassGrip').getAttribute('aria-expanded')"),'false');
});

test('real Chrome: debt glass lens tracks every filter across themes and directions', {skip:!chromeAvailable}, async t => {
  const server=await fixture();t.after(()=>server.close());
  const browser=await startChrome();t.after(()=>browser.close());
  const e=browser.evaluate;
  const capture=async name=>{
    const directory=process.env.ALNAWAA_DEBT_FILTER_SCREENSHOTS;
    if(!directory)return;
    fs.mkdirSync(directory,{recursive:true});
    const {data}=await browser.call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(`${directory}/${name}.png`,Buffer.from(data,'base64'));
  };
  await browser.call('Page.navigate',{url:server.url});
  await browser.wait("typeof loadApp==='function'");
  await e(`document.getElementById('loginEmail').value='localization@example.org';
    document.getElementById('loginPassword').value='Synthetic!Browser2026';
    document.getElementById('loginForm').requestSubmit()`);
  await browser.wait("state!==null && !document.querySelector('#appShell').classList.contains('hidden')");
  await e("setView('customerDebts')");
  await browser.wait("document.querySelector('.debt-view-switch').hasAttribute('data-lens-ready')");
  const status=['all','due','overdue','dueSoon','paid'];
  const choose=id=>e(`document.querySelector('[data-debt-filter=${id}]').click()`);
  for(const width of [320,1440]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<761});
    for(const locale of ['en','ar'])for(const theme of ['light','dark']){
      await e(`currentLanguage='${locale}';currentTheme='${theme}';applyLanguage();applyTheme();document.fonts.ready.then(()=>true)`);
      const tints=new Set();
      for(const id of status) {
        await choose(id);
        await browser.wait(`(()=>{
          const group=document.querySelector('.debt-view-switch'), tab=group.querySelector('[aria-pressed=true]');
          const lens=getComputedStyle(group,'::before'), [x,y]=lens.translate.split(' ').map(parseFloat);
          return Math.abs(tab.offsetLeft-x)<1&&Math.abs(tab.offsetTop-y)<1&&
            Math.abs(tab.offsetWidth-parseFloat(lens.width))<1 && group.getAnimations({subtree:true}).length===0;
        })()`);
        const box=await e(`(()=>{
          const group=document.querySelector('.debt-view-switch'), button=group.querySelector('[aria-pressed=true]');
          const lens=getComputedStyle(group,'::before'), [x,y]=lens.translate.split(' ').map(parseFloat);
          return {active:debtFilter,selected:button.dataset.debtFilter,tint:lens.backgroundColor,
            fits:Math.abs(button.offsetLeft-x)<1&&Math.abs(button.offsetTop-y)<1&&
              Math.abs(button.offsetWidth-parseFloat(lens.width))<1,
            overflow:document.documentElement.scrollWidth-innerWidth, icons:group.querySelectorAll('svg[aria-hidden=true]').length};
        })()`);
        assert.ok(box.fits&&box.overflow<=1&&box.icons===5,JSON.stringify({width,locale,theme,id,box}));
        assert.equal(box.active,id);
        assert.equal(box.selected,id);
        tints.add(box.tint);
        if(width===1440&&locale==='en'&&process.env.ALNAWAA_DEBT_FILTER_SCREENSHOTS){
          await e("document.querySelector('.debt-view-switch').scrollIntoView({block:'center',behavior:'instant'})");
          await capture(`${width}-${locale}-${theme}-${id}`);
        }
      }
      assert.equal(tints.size,status.length);
      if(width===320&&locale==='ar'&&process.env.ALNAWAA_DEBT_FILTER_SCREENSHOTS){
        await e("document.querySelector('.debt-view-switch').scrollIntoView({block:'center'})");
        await capture(`${width}-${locale}-${theme}-paid`);
      }
    }
  }
  await choose('all');
  await e("Promise.all(document.querySelector('.debt-view-switch').getAnimations({subtree:true}).map(animation=>animation.finished))");
  await browser.wait("document.querySelector('.debt-view-switch').matches('[data-lens-ready]:not([data-lens-layout])')");
  const reversal=await e(`(async()=>{
    const group=document.querySelector('.debt-view-switch');
    const lens=()=>getComputedStyle(group,'::before').translate;
    const x=()=>parseFloat(lens());
    x();
    group.querySelector('[data-debt-filter=paid]').click();
    await new Promise(queueMicrotask);
    x();
    const motion=group.getAnimations({subtree:true}).find(animation=>animation.transitionProperty==='translate');
    if (!motion) throw Error('Debt filter lens transition is missing');
    motion.pause();
    await motion.ready;
    motion.currentTime=motion.effect.getComputedTiming().duration/4;
    const before=x();
    group.querySelector('[data-debt-filter=all]').click();
    await new Promise(queueMicrotask);
    return {before,after:x()};
  })()`);
  assert.ok(Math.abs(reversal.before-reversal.after)<2,JSON.stringify(reversal));
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await e("document.querySelector('[data-debt-filter=due]').focus()");
  await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
  await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
  assert.equal(await e('debtFilter'),'due');
  assert.equal(await e("getComputedStyle(document.querySelector('.debt-view-switch'),'::before').transitionDuration"),'0s');
});
