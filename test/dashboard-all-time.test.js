"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readDashboard } = require("../lib/dashboard-read");

const query = (params) => new URLSearchParams(params);
function context(options = {}) {
  return {
    user: { id: "owner" }, now: new Date("2026-09-15T12:00:00Z"), organizationWide: false,
    canUseFeature: () => true, hasPermission: () => true, canReadPosted: async () => true,
    source: { sales: [], purchases: [], medicines: [] }, ...options,
  };
}

test("operational Dashboard totals preserve the UTC month cutoff, ownership, and exact thousandths beyond the browser cap", async () => {
  const sales = Array.from({length: 6000}, (_,index) => ({ id: `sale-${index}`, date: "2026-08-01", createdBy: "owner", total: 0.001 }));
  sales.push({id:"month-end", date:"2026-09-30", createdBy:"owner", total:0.002},
    {id:"future", date:"2026-10-01", createdBy:"owner", total:12},
    {id:"other-owner", date:"2026-09-30", createdBy:"other", total:1000});
  const input = context({ source: {sales, purchases: [], medicines: []} });
  const metrics = await readDashboard("metrics", query({view:"operations",widget:"ops.sales-total"}), input);
  assert.equal(metrics.widgets[0].amount, "6.002");
  assert.equal(metrics.widgets[0].through, "2026-09-30");
  const organization = await readDashboard("metrics", query({view:"operations",widget:"ops.sales-total"}), {...input, organizationWide:true});
  assert.equal(organization.widgets[0].amount, "1006.002");
});

test("aggregate money remains exact beyond safe JS integer precision and PostgreSQL gets the owner and date predicates", async () => {
  const prisma = { sale: { async aggregate(options) {
    assert.deepEqual(options, {where:{createdById:"owner",date:{lte:new Date("2026-09-30")}},_sum:{total:true}});
    return {_sum:{total:{toFixed(places){ assert.equal(places,3); return "9007199254740993.001"; }}}};
  }}};
  const result = await readDashboard("metrics", query({view:"operations",widget:"ops.sales-total"}), context({prisma}));
  assert.equal(result.widgets[0].amount, "9007199254740993.001");
});

test("Executive must pass both static and effective posted grants for layout, metrics and drill-down", async () => {
  const denied = context({canReadPosted: async () => false, readStatement(){assert.fail("unauthorized reader called");}});
  const layout = await readDashboard("layout", query(), denied);
  assert.deepEqual(layout.views.map((view) => view.id), ["operations"]);
  for (const action of ["metrics", "drill-down"]) {
    await assert.rejects(readDashboard(action, query({view:"executive",widget:"posted.income-summary"}), denied), {statusCode:403});
  }
  await assert.rejects(readDashboard("metrics", query({view:"executive"}), denied), {statusCode:403});
  const hidden = context({canUseFeature: (feature) => feature === "sales", hasPermission: (permission) => permission === "inventory"});
  assert.deepEqual((await readDashboard("metrics", query({view:"operations"}), hidden)).widgets, []);
  await assert.rejects(readDashboard("drill-down", query({view:"operations",widget:"ops.sales-total"}), hidden), {statusCode:403});
  await assert.rejects(readDashboard("metrics", query("view=operations&view=executive"), denied), {statusCode:400});
  await assert.rejects(readDashboard("metrics", query({view:"operations",widget:"posted.income-summary"}), denied), {statusCode:400});
});

test("Executive projects only canonical posted totals and coverage, with no operational fallback", async () => {
  const parameters = query({view:"executive"});
  const empty = await readDashboard("metrics", parameters, context());
  assert.equal(empty.widgets[0].status, "unavailable");
  assert.equal(Object.hasOwn(empty.widgets[0], "amounts"), false);
  const prisma = { accountingPeriod: { async findFirst({where}) {
    assert.equal(where.fiscalYear.companyId, "default");
    assert.equal(where.startDate.lte.toISOString(), "2026-09-15T00:00:00.000Z");
    return {id:"period-1"};
  }}};
  const input = context({prisma, async readStatement(client, action, params, id, user) {
    assert.equal(client, prisma);
    assert.deepEqual([action,params,id,user.id], ["income-statement",{periodId:"period-1",limit:"1"},undefined,"owner"]);
    return { settings: {internal: true}, period: {id:"period-1",code:"SEP",startDate:"2026-09-01",endDate:"2026-09-30"},
      warnings:["incomplete-accounting-period-coverage"], totals:{profit:{income:"5.020",expenses:"0.019",netProfit:"5.001"}}, rows:[{private:true}] };
  }});
  const [widget] = (await readDashboard("metrics", parameters, input)).widgets;
  assert.equal(widget.basis, "posted-general-ledger");
  assert.equal(widget.status, "ready");
  assert.deepEqual(widget.amounts, {income:"5.020",expenses:"0.019",netProfit:"5.001"});
  assert.deepEqual(widget.warnings, ["incomplete-accounting-period-coverage"]);
  for (const field of ["rows","settings","cost","cogs"]) assert.equal(Object.hasOwn(widget,field), false);
});
