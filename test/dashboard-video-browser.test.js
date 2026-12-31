"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {readDashboard}=require("../lib/dashboard-read");
const {startChrome}=require("./helpers/headless-chrome");
const root=path.resolve(__dirname,"..");

test("real-browser video reproduction and fixed navigation/partial/empty lifecycle",async t=>{
  let legacy=true,partial=false,offline=false;
  const requests=[];
  const html=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const start=html.indexOf('<section class="view active ui-kit" id="dashboardView">');
  const end=html.indexOf('<section class="view',start+20);
  const section=html.slice(start,end);
  const app=fs.readFileSync(path.join(root,"public/app.js"),"utf8");
  const visibility=app.slice(app.indexOf("function applyFeatureVisibility()"),app.indexOf("function bindBarcodeInput("));
  const navigation=app.slice(app.indexOf("function setView("),app.indexOf("function render()"));
  const context=()=>{
    const source={sales:[{id:"sale",date:"2026-09-01",createdBy:"fixture",total:10,items:[{medicineId:"medicine",lineTotal:10}]}],purchases:[{date:"2026-09-01",total:2}],medicines:[{id:"medicine",name:"Fixture",batch:"Test",category:"Test",stock:4,reorderLevel:1,expiry:"2027-01-01"}]};
    if(partial)Object.defineProperty(source,"purchases",{get(){throw Error("Simulated isolated purchase read failure");}});
    return {source,user:{id:"fixture"},organizationWide:true,now:new Date("2026-09-15"),canUseFeature:()=>true,hasPermission:()=>true,canReadPosted:async()=>true};
  };
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,"http://localhost");
    try{
      if(u.pathname.startsWith('/api/dashboard/')){
        requests.push(u.pathname+u.search);
        if(offline&&u.pathname.endsWith('/metrics')){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"fixture unavailable"}');return;}
        const data=await readDashboard(u.pathname.split('/').at(-1),u.searchParams,context());
        res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(data));return;
      }
      if(u.pathname==='/'){
        res.writeHead(200,{'Content-Type':'text/html'});res.end(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="/dashboard-glass.css"><link rel="stylesheet" href="/dashboard-motion.css"><style>.hidden,[hidden]{display:none!important}.view:not(.active){display:none}body{margin:0;font:14px sans-serif}.sidebar{display:flex}.nx-workspace{max-width:1100px;margin:auto}</style></head><body><nav class="sidebar"><button data-view="dashboard">Dashboard</button><button data-view="inventory">Inventory</button></nav><h2 id="viewTitle"></h2><label class="search-field"><input id="globalSearch"></label>${section}<section class="view" id="inventoryView">Inventory fixture</section><script src="/dashboard-motion.js"></script><script src="/dashboard-charts.js"></script><script src="/dashboard.js"></script><script src="/fixture.js"></script></body></html>`);return;
      }
      if(u.pathname==='/fixture.js'){
        res.writeHead(200,{'Content-Type':'application/javascript'});res.end(`let activeView="dashboard";const accountingWorkspace=null;const state={};const elements={search:document.getElementById('globalSearch'),viewTitle:document.getElementById('viewTitle')};const AlnawaaI18n={setText:(e,v)=>e.textContent=v};const featureLabel=v=>v;const canUseFeature=v=>['dashboard','inventory','sales','purchases','accounting'].includes(v);const firstAvailableFeature=()=>"dashboard";const syncSidebarSelection=()=>{};const finishSidebarNavigation=()=>{};${legacy?visibility.replace('button[data-view]','[data-view]'):visibility}${navigation}const workspace=AlnawaaDashboard.mount({element:document.getElementById('dashboardView'),request:async url=>{const r=await fetch(url);if(!r.ok)throw Object.assign(Error('fixture HTTP failure'),{statusCode:r.status});return r.json()},translate:v=>v,formatAmount:String,navigate:v=>setView(v)});function render(){applyFeatureVisibility();workspace.context('fixture',activeView==='dashboard','en','Admin')}document.querySelectorAll('button[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));render();`);return;
      }
      const files={'/dashboard-glass.css':'text/css','/dashboard-motion.css':'text/css','/dashboard.js':'application/javascript','/dashboard-charts.js':'application/javascript','/dashboard-motion.js':'application/javascript'};
      if(files[u.pathname]){res.writeHead(200,{'Content-Type':files[u.pathname]});res.end(fs.readFileSync(path.join(root,'public',u.pathname.slice(1))));return;}
      res.writeHead(204);res.end();
    }catch(e){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await startChrome();t.after(()=>browser.close());
  const url=`http://127.0.0.1:${server.address().port}`;
  const errors=[];browser.events(e=>{if(e.method==='Runtime.exceptionThrown')errors.push(e.params.exceptionDetails.text)});
  const click=selector=>browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const panel=view=>`document.getElementById('dashboard${view==='operations'?'Operations':'Executive'}Panel')`;
  const visible=view=>`getComputedStyle(${panel(view)}).display!=='none'&&${panel(view)}.querySelectorAll('.nx-card').length>0`;
  await browser.call('Page.navigate',{url});await browser.wait(`${panel('operations')}.querySelectorAll('.nx-card').length===8`);
  await click('button[data-view="inventory"]');await click('button[data-view="dashboard"]');
  await browser.wait(`${panel('operations')}.classList.contains('hidden')`);
  assert.equal(await browser.evaluate(visible('operations')),false,'Legacy code reproduces the video despite populated cards');
  legacy=false;await browser.call('Page.reload',{ignoreCache:true});await browser.wait(visible('operations'));
  assert.equal(await browser.evaluate(`${panel('operations')}.querySelectorAll('[data-chart-kind]').length`),4);
  await click('[data-dashboard-tab="executive"]');await browser.wait(visible('executive'));
  assert.match(await browser.evaluate(`${panel('executive')}.textContent`),/Posted results are unavailable/);
  await click('[data-dashboard-tab="operations"]');await browser.wait(visible('operations'));
  for(let i=0;i<3;i++){await click('button[data-view="inventory"]');await click('button[data-view="dashboard"]');await browser.wait(visible('operations'));}
  partial=true;await browser.call('Page.reload',{ignoreCache:true});await browser.wait(visible('operations'));
  await browser.wait(`${panel('operations')}.querySelectorAll('[role=status]').length>0`);
  assert.ok(await browser.evaluate(`${panel('operations')}.querySelectorAll('.nx-big-number').length>0`));
  offline=true;await click('[data-dashboard-tab="executive"]');await browser.wait(`document.querySelector('[data-dashboard-status]').textContent.includes('Dashboard could not be loaded.')`);
  assert.equal(await browser.evaluate(`getComputedStyle(${panel('executive')}).display!=='none'`),true);
  offline=false;await click('[data-dashboard-status] button');await browser.wait(visible('executive'));
  assert.deepEqual(errors,[]);assert.ok(requests.some(r=>r.includes('view=executive')));
});
