'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { startChrome, chromeAvailable } = require('./helpers/headless-chrome');

test('Calendar and Settings browser: setup, exact retry, conflict, permissions and navigation', { skip: !chromeAvailable }, async t => {
  const modules = ['localization-catalog','localization','accounting-workspace','accounting-posted-reports','accounting-journals','accounting-chart','accounting-settings'];
  const html = fs.readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'') +
    modules.map(name => '<script src="/'+name+'.js"></script>').join('');
  const server = http.createServer((req,res) => {
    const name = new URL(req.url ?? "/", "http://127.0.0.1").pathname.slice(1);
    const allowed = modules.some(module => name === module + '.js') || name === 'styles.css';
    res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html');
    if (!name) res.end(html);
    else if (allowed && fs.existsSync(path.join('public',name))) res.end(fs.readFileSync(path.join('public',name)));
    else { res.statusCode = 404; res.end(); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const browser = await startChrome();
  t.after(() => browser.close());
  await browser.call('Page.navigate',{ url: 'http://127.0.0.1:' + server.address().port });
  await browser.wait('Boolean(window.AccountingWorkspace && window.AccountingSettings && window.AccountingPostedReports)');
  await browser.evaluate(`
    window.settingsFixture = { settings:null, fiscalYears:[], periods:[], policyVersions:[], changes:[] };
    window.calls = []; window.n = 0; window.problem = 503;
    window.workspace = AccountingWorkspace.mount({element:document.getElementById('accountingView'),newKey:()=>String(++n),
      async request(url,options) {
        if(url.includes('/calendar?')) return { status:settingsFixture.settings?'configured':'unconfigured', settings:settingsFixture.settings,
          selectedFiscalYear:settingsFixture.fiscalYears[0]||null,fiscalYears:{items:settingsFixture.fiscalYears},periods:{items:settingsFixture.periods} };
        if (url.includes('/api/accounting-settings')) {
          if (!options.method) { if(window.readProblem) throw Object.assign(Error('denied'),{statusCode:readProblem}); return settingsFixture; }
          calls.push({url,options});
          if (window.problem) {const statusCode=window.problem; window.problem=0; throw Object.assign(Error('fixture failure'),{statusCode});}
          const record={...options.body,id:'f'+calls.length};
          if(url.endsWith('fiscal-years')) settingsFixture.fiscalYears.push(record);
          else if(url.endsWith('periods')) settingsFixture.periods.push({...record,status:'open'});
          else {
            settingsFixture.policyVersions.push({...record,authorName:'Synthetic Admin',baseCurrency:'LYD',precision:3});
            if(options.method==='PUT') {
              settingsFixture.settings={...record,baseCurrency:'LYD',precision:3,updatedAt:'2026-01-01T10:00:00Z',updatedByName:'Synthetic Admin',changeReason:'Initial accounting setup'};
              settingsFixture.changes.push({...record,changedAt:'2026-01-01T10:00:00Z',authorName:'Synthetic Admin'});
            }
          }
          return {record};
        }
        throw Object.assign(Error('denied'),{statusCode:403});
      }
    });
    document.getElementById('loginScreen').remove();
    document.getElementById('appShell').classList.remove('hidden');
    document.querySelectorAll('.view').forEach(el=>el.classList.remove('active'));
    document.getElementById('accountingView').classList.add('active');
    window.el = id => document.getElementById(id);
    el('accountingSidebarDestinations').hidden=false;
    window.openSettings = () => {el('accountingPostedTab').click();el('accountingSettingsButton').click();};
    workspace.context({userId:'admin',role:'Admin',visible:true,language:'en'});
  `);
  await browser.evaluate('openSettings()');
  const ready = () => browser.wait("!el('accountingSetup').hidden && !el('accountingSetupAction').disabled");
  await ready();
  const fill = fields => browser.evaluate('Object.entries('+JSON.stringify(fields)+').forEach(([id,value])=>el(id).value=value)');
  const submit = () => browser.evaluate("el('accountingSetup').requestSubmit()");
  const choose = action => browser.evaluate("el('accountingSetupAction').value="+JSON.stringify(action)+";el('accountingSetupAction').dispatchEvent(new Event('change'))");
  await fill({accountingSetupCutover:'2026-01-01',accountingSetupEffective:'2027-01-01',accountingSetupReason:'<img src=x>'});
  await submit();
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('on or before')");
  assert.equal(await browser.evaluate('calls.length'),0);
  await fill({accountingSetupEffective:'2026-01-01'});
  await submit();
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('retry')");
  await submit();
  await ready();
  assert.deepEqual(await browser.evaluate('calls[0]'),await browser.evaluate('calls[1]'));
  assert.deepEqual(await browser.evaluate('calls[1].options.body'),{cutoverDate:'2026-01-01',effectiveDate:'2026-01-01',reason:'<img src=x>'});
  await browser.wait("el('accountingPolicyHistory').textContent.includes('Synthetic Admin')");
  assert.equal(await browser.evaluate("el('accountingPolicyHistory').querySelector('img')===null"),true);
  await choose('fiscal-years');
  await fill({accountingSetupCode:'FY26',accountingSetupStart:'2026-01-01',accountingSetupEnd:'2026-12-31'});
  await submit();
  await ready();
  await choose('periods');
  await fill({accountingSetupYear:'f3',accountingSetupCode:'P01',accountingSetupStart:'2026-01-01',accountingSetupEnd:'2027-01-31'});
  await submit();
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('within')");
  assert.equal(await browser.evaluate('calls.length'),3);
  await fill({accountingSetupEnd:'2026-01-31'});
  await submit();
  await ready();
  await browser.wait("Array.from(el('accountingPeriod').options).some(option=>option.textContent==='P01')");
  await choose('policy-versions');
  await fill({accountingSetupEffective:'2026-02-01',accountingSetupReason:'Review'});
  await browser.evaluate('window.problem=409');
  await submit();
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('conflicts')");
  assert.equal(await browser.evaluate("el('accountingSetupReason').value"),'Review');
  await submit();
  await ready();
  assert.notEqual(await browser.evaluate('calls[4].options.idempotencyKey'),await browser.evaluate('calls[5].options.idempotencyKey'));
  assert.equal(await browser.evaluate("calls.some(call=>/lock|reopen/.test(call.url))"),false);

  for (const width of [390,768,1440]) for (const lang of ['en','ar']) {
    await browser.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await browser.evaluate(`document.documentElement.lang='${lang}';document.documentElement.dir='${lang==='ar'?'rtl':'ltr'}';
      document.body.classList.toggle('rtl',${lang==='ar'});workspace.context({userId:'admin',role:'Admin',visible:true,language:'${lang}'});`);
    const surfaces = [];
    for (const dark of [false,true]) {
      await browser.evaluate(`document.body.classList.toggle('theme-dark',${dark});`);
      const evidence = await browser.evaluate(`({dir:getComputedStyle(el('accountingSettingsSurface')).direction,
        formWidth:el('accountingSetup').clientWidth,scrollWidth:el('accountingSetup').scrollWidth,
        surface:getComputedStyle(el('accountingSetup')).backgroundColor,
        colorScheme:getComputedStyle(el('accountingSetupStart')).colorScheme,
        label:el('accountingSettingsButton').textContent})`);
      assert.equal(evidence.dir,lang==='ar'?'rtl':'ltr');
      assert.ok(evidence.formWidth >= 280 && evidence.scrollWidth <= evidence.formWidth + 1,JSON.stringify(evidence));
      assert.match(evidence.label,lang==='ar'?/التقويم/:/Calendar/);
      assert.equal(evidence.colorScheme,dark?'dark':'normal');
      surfaces.push(evidence.surface);
      const screenshotDir = process.env.ALNAWAA_PHASE1_SCREENSHOTS;
      if (screenshotDir && ((width===1440 && lang==='en' && !dark) || (width===390 && lang==='ar' && dark))) {
        const clip = await browser.evaluate(`(() => {
          const rect = el('accountingSettingsSurface').getBoundingClientRect();
          return { x:rect.x+scrollX, y:rect.y+scrollY, width:rect.width, height:Math.min(rect.height,innerHeight), scale:1 };
        })()`);
        const { data } = await browser.call('Page.captureScreenshot',{ format:'png', clip, captureBeyondViewport:true });
        fs.writeFileSync(path.join(screenshotDir, `calendar-settings-${lang}-${dark?'dark':'light'}-${width}.png`),Buffer.from(data,'base64'));
      }
    }
    assert.notEqual(surfaces[0],surfaces[1]);
  }
  await choose('policy-versions');
  await fill({accountingSetupEffective:'2026-03-01',accountingSetupReason:'Do not retain this draft'});
  await browser.evaluate('window.problem=403');
  await submit();
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('ليس لديك إذن')");
  assert.equal(await browser.evaluate("el('accountingSetup').hidden && !el('accountingSetupReason').value"),true);

  await browser.evaluate(`workspace.context({userId:'reader',role:'Accountant',visible:true,language:'en'});openSettings();`);
  await browser.wait("el('accountingPolicyHistory').textContent.includes('Synthetic Admin')");
  assert.equal(await browser.evaluate("el('accountingSetup').hidden"),true);
  await browser.evaluate("el('accountingChartButton').click();");
  assert.equal(await browser.evaluate("el('accountingChartSurface').hidden"),false);
  await browser.evaluate("el('accountingJournalsButton').click();");
  assert.equal(await browser.evaluate("el('accountingJournalSurface').hidden"),false);
  await browser.evaluate("el('accountingReportsButton').click();");
  assert.equal(await browser.evaluate("el('accountingReportsSurface').hidden"),false);
  await browser.evaluate("window.readProblem=403; el('accountingSettingsButton').focus()");
  for (const type of ['keyDown','keyUp']) await browser.call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
  await browser.wait("el('accountingSettingsFeedback').textContent.includes('permission')");
  assert.equal(await browser.evaluate("el('accountingPolicyHistory').textContent.includes('Synthetic Admin')"),false);
});
