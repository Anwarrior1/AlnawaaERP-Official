"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {readDashboard}=require("../lib/dashboard-read");
const make=()=>({user:{id:"owner"},organizationWide:false,now:new Date("2026-09-15T12:00:00Z"),canUseFeature:()=>true,hasPermission:()=>true,canReadPosted:async()=>true,
  source:{sales:[{id:"a",date:"2026-09-01",createdBy:"owner",total:"0.300",items:[{medicineId:"a",lineTotal:"0.100"},{medicineId:"b",lineTotal:"0.200"}]},
    {id:"other",date:"2026-09-01",createdBy:"other",total:"100.000",items:[{medicineId:"a",lineTotal:"100.000"}]}],
  purchases:[{date:"2026-09-03",total:"0.020"}],medicines:[{id:"a",category:"A",stock:20,reorderLevel:2,expiry:"2027-09-01"},{id:"b",category:"B",stock:0,reorderLevel:2,expiry:"2026-09-01"}]}});
const metrics=c=>readDashboard("metrics",new URLSearchParams({view:"operations"}),c);
test("all four Operations chart IDs advertised by layout have real, compatible chart models",async()=>{
  const c=make(),layout=await readDashboard("layout",new URLSearchParams(),c),r=await metrics(c);
  const ids=layout.views.find(v=>v.id==="operations").widgets.filter(w=>w.type==="chart").map(w=>w.id);
  assert.equal(ids.length,4);
  for(const id of ids){const w=r.widgets.find(w=>w.id===id);assert.equal(w.status,"ready");assert.ok(w.chart.points.length);assert.ok(w.chart.series.every(s=>s.values.length===w.chart.points.length));}
});
test("monthly and category charts reconcile exact thousandths and respect sales ownership",async()=>{
  const r=await metrics(make()),get=id=>r.widgets.find(w=>w.id===id);
  assert.deepEqual(get("ops.sales-purchases-trend").chart.series.map(s=>s.values.at(-1)),["0.300","0.020"]);
  assert.deepEqual(get("ops.sales-by-category").chart.series[0].values,["0.200","0.100"]);
  assert.deepEqual(get("ops.inventory-health").chart.series[0].values,["1","0","0","1"]);
  assert.equal(get("ops.sales-purchases-trend").scope.from,"2025-10-01");
  assert.equal(get("ops.sales-purchases-trend").scope.to,"2026-09-30");
});
test("chart authorization requires every underlying feature and permission",async()=>{
  const c=make();c.canUseFeature=f=>f!=="purchases"&&f!=="inventory";
  const r=await metrics(c);assert.deepEqual(r.widgets.map(w=>w.id),["ops.sales-total","ops.recent-sales"]);
  await assert.rejects(readDashboard("metrics",new URLSearchParams({view:"operations",widget:"ops.sales-purchases-trend"}),c),{statusCode:403});
});
test("empty operational chart sources have an explicit empty state",async()=>{
  const c=make();c.source={sales:[],purchases:[],medicines:[]};const r=await metrics(c);
  assert.ok(r.widgets.filter(w=>w.type==="chart").every(w=>w.status==="empty"));
});
test("chart reads do not write or mutate source records",async()=>{
  const c=make(),before=JSON.stringify(c.source);Object.freeze(c.source.sales);Object.freeze(c.source.purchases);Object.freeze(c.source.medicines);
  await metrics(c);assert.equal(JSON.stringify(c.source),before);
});
test("missing category line evidence is unavailable rather than a fabricated empty chart",async()=>{
  const c=make();c.source.sales[0].items=[];
  const r=await metrics(c);assert.equal(r.widgets.find(w=>w.id==="ops.sales-by-category").status,"unavailable");
  assert.equal(r.widgets.find(w=>w.id==="ops.sales-total").status,"ready");
});
test("chart totals preserve exact monetary strings beyond safe numeric integer precision",async()=>{
  const c=make();c.source.sales[0].total="9007199254740993.001";c.source.sales[0].items=[{medicineId:"a",lineTotal:"9007199254740993.001"}];
  const r=await metrics(c);assert.equal(r.widgets.find(w=>w.id==="ops.sales-purchases-trend").chart.series[0].values.at(-1),"9007199254740993.001");
  assert.deepEqual(r.widgets.find(w=>w.id==="ops.sales-by-category").chart.series[0].values,["9007199254740993.001"]);
});
