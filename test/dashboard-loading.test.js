"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {readDashboard}=require("../lib/dashboard-read");
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class Element {
  constructor(){this.children=[];this.dataset={};this.attributes={};this.listeners={};this.hidden=false;this.value="";}
  querySelector(selector){return this.selectors?.[selector]||null;}
  querySelectorAll(){return this.tabs||[];}
  getAttribute(key){return this.attributes[key];}
  setAttribute(key,value){this.attributes[key]=value;}
  addEventListener(key,fn){this.listeners[key]=fn;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  click(){this.listeners.click?.();}
}
const ids={operations:"ops.sales-total",executive:"posted.income-summary"};
const payload=(view,amount="10.000")=>({view,widgets:[{id:ids[view],status:"ready",amount}]});
function harness(){
  const panels={operations:new Element(),executive:new Element()},tabs=Object.keys(panels).map(view=>{
    const e=new Element();e.dataset.dashboardTab=view;e.attributes["aria-controls"]=view;return e;
  });
  const tablist=new Element();tablist.tabs=tabs;
  const banner=new Element(),range=new Element();range.selectors={select:new Element(),"[data-dashboard-range-text]":new Element()};
  const element=new Element();element.selectors={'[role="tablist"]':tablist,"[data-dashboard-status]":banner,"[data-dashboard-title]":new Element(),"[data-dashboard-range]":range};
  const calls=[];
  const request=(url,options)=>new Promise((resolve,reject)=>calls.push({url,...options,resolve,reject}));
  const sandbox={AbortController,URLSearchParams,document:{createElement:()=>new Element(),getElementById:id=>panels[id],documentElement:{dir:"ltr"}},
    AlnawaaDashboardView:{layouts:{operations:[],executive:[]},render(panel,data){panel.replaceChildren(data);}}};
  vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require.resolve("../public/dashboard"),"utf8"),sandbox);
  const api=sandbox.AlnawaaDashboard.mount({element,request,translate:x=>x,formatAmount:String,navigate:()=>{}});
  const layout={defaultView:"operations",views:Object.keys(panels).map(id=>({id,widgets:[{id:ids[id]}]}))};
  async function load(){api.context("user",true,"en","Admin");calls.at(-1).resolve(layout);await flush();calls.at(-1).resolve(payload("operations"));await flush();}
  return {api,calls,panels,tabs,banner,layout,load};
}
test("initial Dashboard load and fresh-page refresh produce populated Operations",async()=>{
  for(let i=0;i<2;i++){const h=harness();await h.load();assert.equal(h.calls.length,2);assert.equal(h.panels.operations.children[0].widgets[0].amount,"10.000");}
});
test("Operations/Executive switching keeps independent last-good payloads",async()=>{
  const h=harness();await h.load();h.tabs[1].click();h.calls.at(-1).resolve(payload("executive","20.000"));await flush();
  h.tabs[0].click();assert.equal(h.panels.operations.children[0].widgets[0].amount,"10.000");
  h.calls.at(-1).reject(Error("network"));await flush();assert.equal(h.panels.operations.children[0].widgets[0].amount,"10.000");
  h.tabs[1].click();assert.equal(h.panels.executive.children[0].widgets[0].amount,"20.000");
});
test("Inventory navigation preserves Executive and shows cached data on return",async()=>{
  const h=harness();await h.load();h.tabs[1].click();h.calls.at(-1).resolve(payload("executive"));await flush();
  h.api.context("user",false,"en","Admin");h.api.context("user",true,"en","Admin");
  assert.equal(h.panels.executive.children[0].view,"executive");h.calls.at(-1).reject(Error("layout unavailable"));await flush();
  assert.equal(h.panels.executive.children[0].widgets.length,1);assert.equal(h.banner.hidden,false);
});
test("initial failures and empty responses show explicit states; retry recovers",async()=>{
  const h=harness();h.api.context("user",true,"en","Admin");h.calls[0].reject(Error("offline"));await flush();
  assert.equal(h.banner.hidden,false);assert.equal(h.banner.children.length,2);
  h.banner.children[1].click();h.calls.at(-1).resolve(h.layout);await flush();h.calls.at(-1).resolve({view:"operations",widgets:[]});await flush();
  assert.equal(h.banner.children[0].textContent,"No dashboard widgets are available for this view.");
  h.api.invalidate();h.calls.at(-1).resolve(h.layout);await flush();h.calls.at(-1).resolve(payload("operations"));await flush();
  assert.equal(h.panels.operations.children[0].widgets.length,1);
});
test("duplicates coalesce and aborted late responses cannot overwrite another tab",async()=>{
  const h=harness();await h.load();h.api.invalidate();const count=h.calls.length;h.api.invalidate();assert.equal(h.calls.length,count);
  h.calls.at(-1).resolve(h.layout);await flush();const old=h.calls.at(-1);h.tabs[1].click();const current=h.calls.at(-1);
  current.resolve(payload("executive","22.000"));await flush();old.resolve(payload("operations","999.000"));await flush();
  assert.equal(h.panels.executive.children[0].widgets[0].amount,"22.000");assert.equal(h.panels.executive.children[0].view,"executive");
});
test("logout and authorization failures discard cached sensitive data",async()=>{
  const h=harness();await h.load();h.api.invalidate();h.calls.at(-1).reject(Object.assign(Error("denied"),{statusCode:403}));await flush();
  assert.equal(h.panels.operations.children.length,0);h.api.reset();assert.equal(h.panels.executive.children.length,0);
});
function context(){return {user:{id:"user"},now:new Date("2026-09-01"),organizationWide:true,canUseFeature:()=>true,hasPermission:()=>true,canReadPosted:async()=>true,
  source:{sales:[{id:"s",date:"2026-08-01",total:10}],purchases:[],medicines:[]}};}
test("one widget failure retains successful widgets and never leaks exception details",async()=>{
  const c=context();Object.defineProperty(c.source,"purchases",{get(){throw Error("secret database failure");}});
  const r=await readDashboard("metrics",new URLSearchParams({view:"operations"}),c);
  assert.equal(r.widgets.length,8);assert.equal(r.widgets.find(w=>w.id==="ops.purchase-total").status,"unavailable");
  assert.equal(r.widgets.find(w=>w.id==="ops.sales-total").amount,"10.000");assert.ok(!JSON.stringify(r).includes("secret"));
});
test("all widget failures return stable metadata and unavailable widget entries",async()=>{
  const c=context();for(const key of ["sales","purchases","medicines"])Object.defineProperty(c.source,key,{get(){throw Error("offline");}});
  const r=await readDashboard("metrics",new URLSearchParams({view:"operations"}),c);
  assert.equal(r.view,"operations");assert.equal(r.currency,"LYD");assert.equal(r.precision,3);assert.equal(r.widgets.length,8);
  assert.ok(r.widgets.every(w=>w.status==="unavailable"&&w.drillLabel===null));
});
test("unposted Executive returns an explicit unavailable statement, never fabricated zero totals",async()=>{
  const r=await readDashboard("metrics",new URLSearchParams({view:"executive"}),context());
  assert.equal(r.widgets[0].status,"unavailable");assert.equal(r.widgets[0].type,"statement");assert.equal(r.widgets[0].amounts,undefined);
});
test("initial metrics request failure leaves a visible error and retry recovers without reloading layout",async()=>{
  const h=harness();h.api.context("user",true,"en","Admin");h.calls[0].resolve(h.layout);await flush();
  h.calls.at(-1).reject(Error("503"));await flush();
  assert.equal(h.panels.operations.children[0].textContent,"Dashboard could not be loaded.");assert.equal(h.banner.hidden,false);
  const layouts=h.calls.filter(c=>c.url.endsWith("/layout")).length;h.banner.children[1].click();
  h.calls.at(-1).resolve(payload("operations"));await flush();
  assert.equal(h.calls.filter(c=>c.url.endsWith("/layout")).length,layouts);assert.equal(h.panels.operations.children[0].widgets.length,1);
});
test("partial and entirely unavailable metric payloads still render per-widget states",async()=>{
  const h=harness();await h.load();
  for(const widgets of [[{id:ids.operations,status:"unavailable"}],[{id:ids.operations,status:"ready",amount:"3.000"}]]){
    h.api.invalidate();h.calls.at(-1).resolve(h.layout);await flush();h.calls.at(-1).resolve({view:"operations",widgets});await flush();
    assert.equal(h.panels.operations.children[0].widgets.length,1);assert.equal(h.panels.operations.children[0].widgets[0].status,widgets[0].status);
  }
});
test("Operations does not expose chart widgets outside the authorized layout",async()=>{
  const h=harness();await h.load();h.api.invalidate();h.calls.at(-1).resolve(h.layout);await flush();
  h.calls.at(-1).resolve({view:"operations",widgets:[...payload("operations").widgets,{id:"ops.sales-by-category",status:"ready",amount:"999.000"}]});await flush();
  assert.equal(h.panels.operations.children[0].widgets.length,1);
  assert.equal(h.panels.operations.children[0].widgets[0].id,ids.operations);
});
