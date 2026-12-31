'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { startDashboardVisualPreview } = require('./fixtures/dashboard-visual');
const { startChrome, chromeAvailable } = require('./helpers/headless-chrome');

test('Phase 2C keeps the redesign on the isolated origin and renders the two bento compositions', { skip: !chromeAvailable }, async t => {
  const preview = await startDashboardVisualPreview({ phase:'2c' });
  t.after(() => preview.close());
  const browser = await startChrome();
  t.after(() => browser.close());
  const errors = [];
  browser.events(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.text);
    if (method === 'Network.requestWillBeSent' && !params.request.url.startsWith(preview.url + '/')) errors.push(params.request.url);
  });
  const click = selector => browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const read = expression => browser.evaluate(expression);
  const pick = view => click(`[data-nx-view="${view}"]`);
  const capture = async name => {
    const folder = process.env.ALNAWAA_PHASE2C_SCREENSHOTS;
    if (!folder) return;
    fs.mkdirSync(folder, { recursive:true, mode:0o700 });
    const { cssContentSize:{width,height} } = await browser.call('Page.getLayoutMetrics');
    const { data } = await browser.call('Page.captureScreenshot', { format:'png', captureBeyondViewport:true, clip:{x:0,y:0,width,height,scale:1} });
    fs.writeFileSync(`${folder}/${name}.png`,Buffer.from(data,'base64'));
  };
  await browser.call('Page.navigate', { url:preview.url });
  await browser.wait(`document.querySelectorAll('.nx-card').length === 8`);
  for (const route of ['/api/dashboard/layout','/api/dashboard/metrics','/preview.js']) {
    assert.equal((await fetch(preview.url + route)).status,404);
  }
  const { headers } = await fetch(preview.url);
  assert.match(headers.get('content-security-policy'),/connect-src 'none'/);
  for (const width of [320,390,820,1440]) {
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:930,deviceScaleFactor:1,mobile:width<760});
    for (const lang of ['en','ar']) for (const theme of ['light','dark']) {
      await read(`(async()=>{
        if(document.documentElement.lang !== '${lang}')document.querySelector('#nx-language').click();
        if(document.body.classList.contains('theme-dark') !== ${theme === 'dark'})document.querySelector('#nx-theme').click();
        await document.fonts.ready;
      })()`);
      for (const view of ['operations','executive']) {
        await pick(view);
        const state = await read(`(()=>{
          const box=document.querySelector('#nx-dashboard');
          return {view:box.dataset.view, rtl:document.documentElement.dir==='rtl',
            large:document.documentElement.clientWidth, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            dark:document.body.classList.contains('theme-dark'),
            font:getComputedStyle(box).fontFamily,
            cairo:document.fonts.check('400 14px Cairo'),
            cards:box.querySelectorAll('.nx-card').length, demo:[...box.querySelectorAll('.nx-demo')].map(x=>x.textContent),
            kinds:[...box.querySelectorAll('[data-chart-kind]')].map(x=>x.dataset.chartKind),
            hero:box.firstElementChild.dataset.widgetId, links:box.querySelectorAll('a').length,
            names:[...box.querySelectorAll('.nx-card')].every(x=>!!document.getElementById(x.getAttribute('aria-labelledby'))),
            layout:getComputedStyle(box).gridTemplateAreas};
        })()`);
        assert.equal(state.view,view);
        assert.equal(state.rtl,lang === 'ar');
        assert.equal(state.large,width);
        assert.ok(state.overflow <= 1,JSON.stringify(state));
        assert.equal(state.dark,theme === 'dark');
        if (lang === 'ar') { assert.match(state.font,/^Cairo/); assert.ok(state.cairo); }
        assert.equal(state.cards,view === 'operations' ? 8 : 7);
        assert.equal(state.cards,state.demo.length);
        assert.ok(state.demo.every(x => x === (lang === 'ar' ? 'بيانات توضيحية' : 'Illustrative data')));
        assert.deepEqual(state.kinds,view === 'operations' ? ['line','donut','bar','area'] : ['line','bar','stacked','stacked']);
        assert.equal(state.hero,view === 'operations' ? 'ops.sales-purchases-trend' : 'posted.revenue-profit-trend');
        assert.equal(state.links,0);
        assert.ok(state.names);
        if (width === 1440) assert.match(state.layout,view === 'operations' ? /purchase-kpi/ : /receivables/);
        if (width === 1440 || (width === 390 && lang === 'ar' && theme === 'dark')) {
          await capture(`${view}-${lang}-${theme}-${width}`);
        }
      }
    }
  }
  await click('#nx-language');
  await pick('operations');
  await read(`document.querySelectorAll('[data-area="hero"] .nx-plot-point')[3].focus()`);
  await capture('operations-en-dark-tooltip-1440');
  assert.deepEqual(errors,[]);
});

test('Phase 2C supports keyboard, pointer and touch inspection with exact values and stable scales', { skip: !chromeAvailable }, async t => {
  const preview = await startDashboardVisualPreview({ phase:'2c' });
  t.after(() => preview.close());
  const browser = await startChrome();
  t.after(() => browser.close());
  const read = value => browser.evaluate(value);
  const select = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const click = selector => read(select(selector)+'.click()');
  const key = async (key,code,number) => {
    await browser.call('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:number});
    await browser.call('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:number});
  };
  await browser.call('Emulation.setDeviceMetricsOverride',{width:1440,height:930,deviceScaleFactor:1,mobile:false});
  await browser.call('Page.navigate',{url:preview.url});
  await browser.wait(`document.querySelector('.nx-trace')`);
  const hero = '[data-area="hero"]';
  const tip = hero+' .nx-tooltip';
  const points = hero+' .nx-plot-point';
  const crosshair = hero+' .nx-crosshair';
  assert.equal(await read(`document.querySelectorAll('${points}').length`),6);
  assert.equal(await read(select(hero+' .nx-trace')+'.getAttribute("d").split("C").length'),6);
  await read(select(points)+'.focus()');
  assert.match(await read(select(tip)+'.textContent'),/42,800\.125/);
  const first = await read(select(crosshair)+'.getAttribute("x1")');
  await key('ArrowRight','ArrowRight',39);
  assert.match(await read(select(tip)+'.textContent'),/48,410\.450/);
  assert.notEqual(await read(select(crosshair)+'.getAttribute("x1")'),first);
  assert.equal(await read(`getComputedStyle(document.activeElement).outlineStyle`),'solid');
  await key('Escape','Escape',27);
  assert.ok(await read(select(tip)+'.hidden'));
  await click('#nx-language');
  await read(select(points)+'.focus()');
  await key('ArrowLeft','ArrowLeft',37);
  assert.match(await read(select(tip)+'.textContent'),/48,410\.450/);
  await read('document.activeElement.blur()');
  const coord=await read(`(()=>{
    const rect=document.querySelectorAll('${points}')[2].getBoundingClientRect();
    return {x:rect.x + rect.width/2,y:rect.y + rect.height*.7};
  })()`);
  await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',...coord});
  assert.match(await read(select(tip)+'.textContent'),/45,900\.175/);
  await browser.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});
  await browser.call('Emulation.setTouchEmulationEnabled',{enabled:true});
  await browser.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[coord]});
  await browser.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.match(await read(select(tip)+'.textContent'),/45,900\.175/);
  const extent = await read(select(hero+' [data-chart-kind]')+'.dataset.domainMax');
  await click(hero+' .nx-legend-toggle:last-child');
  assert.equal(await read(select(hero+' .nx-legend-toggle:last-child')+'.getAttribute("aria-pressed")'),'false');
  assert.equal(await read(select(hero+' [data-chart-kind]')+'.dataset.domainMax'),extent);
  assert.equal(await read(select(hero+' [data-chart-kind] [data-series="1"]')+'.classList.contains("is-muted")'),true);
  await click(hero+' .nx-chart-data summary');
  assert.match(await read(select(hero+' .nx-chart-data[open] tbody')+'.textContent'),/62,949\.300/);
  const ring = '[data-area="inventory"]';
  assert.match(await read(select(ring+' .nx-ring-center')+'.textContent'),/173/);
  assert.equal(await read(select(ring+' [data-weight="132"]')+'.getAttribute("stroke-dasharray").split(" ").map(Number).reduce((part,total)=>part/total)'),132/173);
  await click(ring+' .nx-ring-item:first-child');
  assert.match(await read(select(ring+' .nx-ring-center')+'.textContent'),/76,3/);
  await click('[data-area="categories"] .nx-rank-item:first-child');
  assert.equal(await read(select('[data-area="categories"] .nx-rank-item:first-child')+'.getAttribute("aria-pressed")'),'true');
  await read(`const date=document.querySelector('#nx-range');date.value='three';date.dispatchEvent(new Event('change'))`);
  assert.equal(await read(`document.querySelectorAll('${points}').length`),3);
  await click('[data-nx-view="executive"]');
  const bars=await read(`[...document.querySelectorAll('[data-area="cash"] .nx-capsule')].map(x=>[Number(x.dataset.barBase),Number(x.dataset.barValue)])`);
  assert.ok(bars.some(([base,value]) => base === 0 && value < 0));
  assert.ok(bars.some(([base,value]) => base === 0 && value > 0));
  assert.ok(await read(`[...document.querySelectorAll('[data-area="cash"] stop')].every(x=>getComputedStyle(x).stopColor!=='rgb(0, 0, 0)')`));
  const stacked=await read(`[...document.querySelectorAll('[data-area="receivables"] .nx-capsule')].some(x=>Number(x.dataset.barBase)===18450.6)`);
  assert.ok(stacked);
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await click('[data-nx-view="operations"]');
  await click(ring+' .nx-ring-item:last-child');
  assert.equal(await read(`document.querySelector('${ring}').getAnimations({subtree:true}).length`),0);
  assert.deepEqual(await read(`(()=>{
    const model={kind:'line',unit:'money',dimension:'Month',points:[{label:'<img src=x>'},{label:'Nov'}],
      series:[{label:'Sales',values:['9007199254740993.001', null]}]};
    const options={locale:'en',rtl:false,format:value=>value,label:key=>key};
    const chart=globalThis.AlNawaaPreviewCharts.render(model,options);
    const empty=globalThis.AlNawaaPreviewCharts.render({...model,series:[{label:'Sales',values:[null,null]}]},options);
    return {value:chart.querySelector('td').textContent,missing:chart.querySelectorAll('td')[1].textContent,
      images:chart.querySelectorAll('img').length,empty:empty.textContent};
  })()`),{value:'9007199254740993.001',missing:'No value',images:0,empty:'No chart data available.'});
});
