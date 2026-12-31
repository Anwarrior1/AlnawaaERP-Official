"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const demo = require("../public/dashboard-demo");

const units = decimal => BigInt(decimal.replace(".", ""));
const sum = decimals => decimals.reduce((total, value) => total + units(value), 0n);
const byId = (payload, id) => payload.widgets.find(widget => widget.id === id);

test("Demo data requires a local preview origin and the Admin role", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]", "phase5.localhost"]) {
    const url = new URL("http://" + host + ":4282/");
    assert.equal(demo.allowed(url, "Admin"), true);
    for (const role of [undefined, "Sales", "Manager", "Accountant"]) assert.equal(demo.allowed(url, role), false);
  }
  for (const url of ["https://localhost:4282/", "http://localhost:4280/", "http://example.org:4282/", "https://erp.example.org/"]) {
    assert.equal(demo.allowed(new URL(url), "Admin"), false);
  }
});

test("Demo operations reconcile category totals, periods and inventory counts", () => {
  for (const [id,count] of [["year",12],["half",6],["quarter",3]]) {
    const operations = demo.read("operations", id);
    const trend = byId(operations, "ops.sales-purchases-trend");
    const [sales,purchases] = trend.chart.series.map(series => series.values);
    const categories = byId(operations, "ops.sales-by-category").chart.series[0].values;
    const stock = byId(operations, "ops.inventory-health").chart.series[0].values;
    assert.equal(sales.length, 12);
    assert.equal(sum(sales.slice(-count)), sum(categories));
    assert.equal(sum(sales), units(byId(operations, "ops.sales-total").amount));
    assert.equal(sum(purchases), units(byId(operations, "ops.purchase-total").amount));
    assert.deepEqual(byId(operations, "ops.sales-total").sparkline, sales.slice(-count));
    assert.equal(stock.map(Number).reduce((a,b)=>a+b,0), 173);
    assert.ok(operations.widgets.every(widget => widget.illustrative && widget.basis==="operational" && !widget.drillLabel));
  }
  assert.deepEqual(demo.read("operations","year"),demo.read("operations","year"));
});

test("Demo posted trends, cash flow and aging reconcile to integer thousandths", () => {
  for (const [id,count] of [["year",12],["half",6],["quarter",3]]) {
    const executive = demo.read("executive", id);
    const trend = byId(executive, "posted.revenue-profit-trend");
    const [revenue,expenses,net] = trend.chart.series.map(series => series.values);
    for (let i=0;i<12;i++) assert.equal(units(revenue[i])-units(expenses[i]),units(net[i]));
    const totals = byId(executive, "posted.income-summary").amounts;
    assert.equal(sum(revenue.slice(-count)),units(totals.income));
    assert.equal(sum(expenses.slice(-count)),units(totals.expenses));
    assert.equal(sum(net.slice(-count)),units(totals.netProfit));
    const flow = byId(executive, "posted.cash-flow");
    assert.ok(flow.chart.series[0].values.every(amount=>units(amount)>=0n));
    assert.ok(flow.chart.series[1].values.every(amount=>units(amount)<=0n));
    assert.equal(sum(flow.chart.series.flatMap(series=>series.values)),units(flow.netMovement));
    const balances = ["receivables","payables"].map(name=>byId(executive,"posted."+name+"-aging").chart);
    for (const [chart,total,current] of [[balances[0],58012275n,32530900n],[balances[1],44712475n,25490850n]]) {
      assert.equal(sum(chart.series.flatMap(series=>series.values)),total);
      assert.equal(sum(chart.series.map(series=>series.values[0])),current);
    }
    assert.ok(executive.widgets.every(widget => widget.illustrative && widget.basis==="posted-general-ledger" && !widget.drillLabel));
  }
});
