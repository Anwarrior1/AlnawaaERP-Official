'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { startDashboardVisualPreview } = require('./fixtures/dashboard-visual');
const { chromeAvailable, startChrome } = require('./helpers/headless-chrome');

test('immersive preview keeps exact values, signed scales, keyboard interaction and fixture isolation', {skip:!chromeAvailable}, async t=>{
  const preview=await startDashboardVisualPreview({phase:'2d'});
  t.after(()=>preview.close());
  const browser=await startChrome();
  t.after(()=>browser.close());
  const errors=[];
  browser.events(e=>{
    if(e.method==='Runtime.exceptionThrown') errors.push(e.params.exceptionDetails.text);
    if(e.method==='Network.requestWillBeSent' && !e.params.request.url.startsWith(preview.url+'/')) errors.push(e.params.request.url);
  });
  const read=browser.evaluate;
  const click=s=>read(`document.querySelector(${JSON.stringify(s)}).click()`);
  const content=s=>read(`document.querySelector(${JSON.stringify(s)}).textContent`);
  const arrow=async()=>{
    for(const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  };
  await browser.call('Page.navigate',{url:preview.url});
  await browser.wait("document.querySelector('.im-share')");
  assert.match((await fetch(preview.url)).headers.get('content-security-policy'),/connect-src 'none'/);
  assert.equal((await fetch(preview.url+'/api/dashboard/metrics')).status,404);
  await click('.nx-rank-item:nth-child(2)');
  assert.match(await content('.im-share'),/Supplements.*17.5%/);
  await click('.nx-ring-item:nth-child(3)');
  assert.match(await content('.nx-ring-center'),/7.5%Near expiry/);
  await read("document.querySelector('[data-area=hero] .nx-plot-point').focus()");
  await arrow();
  assert.match(await content('[data-area=hero] .nx-tooltip'),/48,410.450/);
  await click('[data-area=hero] .nx-legend-toggle:last-child');
  assert.equal(await read("document.querySelector('[data-area=hero] .nx-context-value:last-child').hidden"),true);
  await read("const sel=document.querySelector('#nx-range');sel.value='three';sel.dispatchEvent(new Event('change'))");
  assert.equal(await read("document.querySelectorAll('[data-area=hero] .nx-plot-point').length"),3);
  assert.match(await content('.im-share'),/Supplements/);
  assert.equal(await read("document.querySelector('[data-area=hero] .nx-legend-toggle:last-child').getAttribute('aria-pressed')"),"false");
  await click('[data-nx-view=executive]');
  assert.match(await content('.im-aging-readouts'),/32,530.900.*25,481.375/);
  assert.equal(await read(`globalThis.AlNawaaImmersive.aging(
    globalThis.AlNawaaPreviewData.views.executive.map(w=>w.id.includes('payables')?{...w,status:'unavailable'}:w),
    {t:k=>k,money:v=>v,language:'en'}).querySelectorAll('.im-switch button').length`),1);
  assert.equal(await read(`globalThis.AlNawaaImmersive.aging([],{t:k=>k,money:v=>v,language:'en'}).textContent`),'Data source unavailable');
  await click('.im-switch button:last-child');
  await read("document.querySelector('.im-age-bucket').focus()");
  await arrow();
  assert.match(await content('.im-aging-inspect'),/Payables.*1–30.*12,210.375.*7,800.250.*4,410.125/);
  await click('.im-lane:nth-child(2)');
  assert.match(await content('.im-flow-readouts'),/2,100.500.*-14,880.000/);
  const lengths=await read("[...document.querySelectorAll('.im-ray')].map(e=>[e.dataset.sign,parseFloat(e.style.inlineSize)])");
  assert.deepEqual(lengths.map(x=>x[0]),['plus','minus','plus','minus','plus','minus']);
  assert.equal(lengths[0][1],50);
  assert.ok(Math.abs(lengths[3][1]/50 - 14880/55640.125)<.00001);
  assert.match(await content('[data-area=coverage]'),/cash movements/i);
  for(const width of [320,390,820,1440]){
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<700});
    for(const lang of ['en','ar']) for(const dark of [false,true]){
      await read(`if(document.documentElement.lang!=='${lang}')document.querySelector('#nx-language').click();
        if(document.body.classList.contains('theme-dark')!==${dark})document.querySelector('#nx-theme').click(); document.fonts.ready.then(()=>true)`);
      for(const view of ['operations','executive']){
        await click(`[data-nx-view="${view}"]`);
        assert.ok(await read("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"));
        assert.equal(await read("document.documentElement.dir"),lang==='ar'?'rtl':'ltr');
        assert.equal(await read("document.querySelectorAll('.nx-card').length"),view==='executive'?6:8);
        if(lang==='ar') assert.match(await read("getComputedStyle(document.querySelector('main')).fontFamily"),/Cairo/);
      }
    }
  }
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await click('[data-nx-view=operations]');
  await click('.nx-rank-item');
  assert.equal(await read("document.querySelector('main').getAnimations({subtree:true}).length"),0);
  await browser.call('Page.navigate',{url:preview.url});
  await browser.wait("document.querySelector('.nx-card')");
  async function key(key,code,number){
    for (const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:number,...(type==='keyDown' && key==='Enter' ? {text:"\r",unmodifiedText:"\r"} : {})});
  }
  await key('Tab','Tab',9); await key('Tab','Tab',9); await key('Enter','Enter',13);
  assert.equal(await read("document.querySelector('#nx-dashboard').dataset.view"),'executive');
  assert.equal(await read("getComputedStyle(document.activeElement).outlineStyle"),'solid');
  await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const point=await read(`(()=>{const el=document.querySelector('.im-switch button:last-child');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await browser.wait("document.querySelector('.im-switch button:last-child').getAttribute('aria-pressed')==='true'");
  assert.deepEqual(errors,[]);
});
