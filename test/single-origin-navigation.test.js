'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
const tree=ts.createSourceFile('app.js',app,ts.ScriptTarget.Latest,true);
const code=name=>{const n=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name.text===name);assert.ok(n,name);return n.getText(tree);};
const sections=['dashboard','salesAnalytics','sales','inventory','accounting','reports'];
test('major section entries are local SPA buttons with matching panels',()=>{
 for(const section of sections){
  const tag=html.match(new RegExp('<button\\b[^>]*data-view="'+section+'"[^>]*>'))?.[0];
  assert.ok(tag,section);assert.doesNotMatch(tag,/\b(?:href|onclick|formaction|target)=/);
  assert.ok(html.includes('id="'+section+'View"'),section+' panel');
 }
});
test('actual setView switches all major sections without touching origin, path or browser history',()=>{
 const active=new Set(),events=[],location=Object.freeze({href:'http://localhost:4280/',origin:'http://localhost:4280',port:'4280'});
 const panels=sections.map(id=>({id:id+'View',classList:{remove:()=>active.delete(id),add:()=>active.add(id)}}));
 const ctx={activeView:'dashboard',accountingWorkspace:null,canUseFeature:s=>sections.includes(s),firstAvailableFeature:()=> 'dashboard',
 document:{querySelectorAll:s=>s==='.view'?panels:[],getElementById:id=>panels.find(p=>p.id===id)||{classList:{toggle(){}}}},
 elements:{search:{closest:()=>({classList:{toggle(){}}})},viewTitle:{}},
 AlnawaaI18n:{setText(){}},featureLabel:s=>s,render:()=>events.push('render'),finishSidebarNavigation(){},syncSidebarSelection(){},
 location,window:{location},history:new Proxy({},{get:()=>()=>assert.fail('Section navigation must not change history')})};
 vm.runInNewContext(code('setView'),ctx);
 for(const section of sections){ctx.setView(section,true);assert.equal(ctx.activeView,section);assert.deepEqual([...active],[section]);assert.equal(ctx.location.href,'http://localhost:4280/');}
 ctx.canUseFeature=()=>false;ctx.setView('salesAnalytics');assert.equal(ctx.activeView,'dashboard');
 assert.equal(events.length,7);
});
test('actual sidebar bindings send major section clicks to setView rather than feature URLs',()=>{
 const calls=[],buttons=sections.map(s=>({dataset:{view:s},addEventListener(event,cb){if(event==='click')this.click=cb;}}));
 const stub=new Proxy(function(){return stub;},{get:()=>stub}),ctx={};
 const node=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name.text==='bindBaseEvents');
 function visit(n){if(ts.isIdentifier(n))ctx[n.text]=stub;ts.forEachChild(n,visit);}visit(node);
 ctx.document={addEventListener(){},getElementById:()=>({addEventListener(){}}),querySelectorAll:s=>s==='[data-view]'?buttons:[]};
 ctx.elements=new Proxy({},{get:()=>({addEventListener(){}})});
 ctx.setView=(...args)=>calls.push(args);
 vm.runInNewContext(code('bindBaseEvents')+';bindBaseEvents();',ctx);
 for(const button of buttons)button.click();
 assert.deepEqual(calls,sections.map(s=>[s,true]));
});
test('analytics uses shared authenticated relative API transport and the ERP server defaults to 4280',()=>{
 const analytics=fs.readFileSync(require.resolve('../public/sales-analytics.js'),'utf8');
 const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
 assert.match(app,/request: api, t, today:/);
 assert.match(app,/fetch\(path, request\)/);
 assert.match(app,/credentials: "same-origin"/);
 assert.ok(app.includes('headers["X-CSRF-Token"] = csrfToken'));
 assert.ok(analytics.includes('request('+String.fromCharCode(96)+'/api/sales-analytics?'));
 assert.ok(analytics.includes('download('+String.fromCharCode(96)+'/api/sales-analytics/export?'));
 assert.doesNotMatch(analytics,/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/);
 assert.match(server,/const PORT = Number\(process\.env\.PORT \|\| 4280\)/);
 assert.match(server,/serveStatic\(url\.pathname, response\)/);
});

test('actual server advertises analytics only with enabled PostgreSQL and eligible feature/role scope',()=>{
 const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
 const start=server.indexOf('  const access = operationalAccess(source, user);',server.indexOf('function sanitizeDatabase('));
 const end=server.indexOf('  const scopedSales =',start);assert.ok(start>=0&&end>start);
 const fragment=server.slice(start,end)+'return availableFeatures;';
 for(const flag of [false,true])for(const kind of ['json','postgres'])for(const role of ['Admin','Manager','Sales','Accountant'])for(const denied of [null,'sales','reports','accounting']){
  const features=['dashboard','sales','reports','accounting'];
  const result=vm.runInNewContext('(function(){'+fragment+'})()',{
   SALES_ANALYTICS_ENABLED:flag,activeStorage:{kind},user:{role},source:{},
   operationalAccess:()=>({}),canAccessFeature:(_,key)=>key!==denied,
   featureCatalog:features.map(key=>({key}))});
  assert.equal(result.includes('salesAnalytics'),flag&&kind==='postgres'&&['Admin','Manager'].includes(role)&&!denied);
 }
});
test('actual visibility renderer reveals the registered analytics entry only when advertised',()=>{
 const makeButton=key=>{
  const classes=new Set(key==='salesAnalytics'?['hidden']:[]);
  return {dataset:{view:key},disabled:false,classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),contains:name=>classes.has(name)}};
 };
 const buttons=['sales','salesAnalytics','invoices'].map(makeButton);
 const group={querySelectorAll:()=>buttons,toggleAttribute(){}};
 const ctx={state:{availableFeatures:['sales','invoices']},document:{querySelectorAll:s=>s==='[data-view]'?buttons:s==='.sidebar-group'?[group]:[]},syncSidebarSelection(){}};
 vm.runInNewContext(code('canUseFeature')+';'+code('applyFeatureVisibility'),ctx);
 ctx.applyFeatureVisibility();assert.equal(buttons[1].disabled,true);assert.ok(buttons[1].classList.contains('hidden'));
 ctx.state.availableFeatures.push('salesAnalytics');ctx.applyFeatureVisibility();
 assert.equal(buttons[1].disabled,false);assert.ok(!buttons[1].classList.contains('hidden'));
 assert.match(html,/id="sidebar-sales-links"[\s\S]*?data-view="sales"[\s\S]*?data-view="salesAnalytics"[\s\S]*?data-view="invoices"/);
 const catalog=fs.readFileSync(require.resolve('../public/localization-catalog.js'),'utf8');
 assert.ok(catalog.includes('"ar": "تحليلات المبيعات"'));
});
