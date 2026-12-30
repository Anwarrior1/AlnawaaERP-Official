/* global module */
(() => {
  "use strict";

  // Integer thousandths of LYD. The closed sample year ends in November 2026.
  const months = ["Dec","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov"];
  const sales = [39780250,43216075,41180600,49188000,51860300,47590550,42800125,48410450,45900175,57290875,55130725,62949300];
  const purchases = [19103150,22000700,21380200,29461150,28470550,26890600,21400500,28970810,27600065,34110750,32840000,41318250];
  const revenue = [38400375,42162500,39517125,48102325,49947500,46375025,38370125,45150750,43720350,54620670,52960450,60940650];
  const expenses = [30900425,33240750,31920125,36570000,37795825,35248025,30229675,34670125,34289475,40870170,40040450,45480300];
  const orders = [31,36,34,43,45,41,38,42,39,54,51,62];
  const stockGroups = [
    {label:"Healthy stock", status:"healthy", count:132, name:"Medicines", expiry:"2027-09-30"},
    {label:"Low stock", status:"low-stock", count:24, name:"Sample item A", expiry:"2027-03-12"},
    {label:"Near expiry", status:"near-expiry", count:13, name:"Sample item B", expiry:"2026-12-15"},
    {label:"Expired", status:"expired", count:4, name:"Sample item C", expiry:"2026-11-19"},
  ];
  const batches = stockGroups.flatMap(({status,count,name,expiry}, group) => Array.from({length:count}, (_,i)=>({
    name, expiry, status, batch:`DEMO-${group+1}-${String(i+1).padStart(3,"0")}`,
    quantity:[45+i%41,5+i%3,18+i%12,4+i%6][group],
  })));
  const activities = ["fs.operating","fs.investing","fs.financing"];
  const inflows = [[48400000,900000,7100000],[51940300,1300000,4500000],[48600300,0,2900000],
    [55700025,1000000,7000000],[61400320,1500000,1000000],[54600250,900000,1800000],
    [44400250,1200000,2000000],[47410100,400000,0],[48100800,1100000,2500000],[59680150,0,6300000],[54920050,970000,1000000],[55640125,2100500,10980375]];
  const outflows = [[-35500910,-7200000,-3900000],[-38560000,-3100000,-7500000],[-36770000,-4400000,-3300000],
    [-41605000,-12500000,-5020000],[-43800630,-10000000,-3800000],[-39700000,-2400000,-6000000],
    [-35245000,-5600000,-3100000],[-38750000,-3700000,-5600000],[-38660000,-2900000,-4940000],
    [-44200000,-11400000,-8700000],[-41248000,-3940000,-7620000],[-38370650,-14880000,-6640250]];
  const ar = [[18450600,9800450,4400250,1940150],[14080300,6480125,2140400,720000]];
  const ap = [[15700300,7800250,3600000,1650400],[9790550,4410125,1380600,380250]];
  const ranges = [
    {id:"year",title:"Last 12 demo months",pointCount:12},
    {id:"half",title:"Last 6 demo months",pointCount:6},
    {id:"quarter",title:"Last 3 demo months",pointCount:3},
  ];
  const sum = values => values.reduce((a,b) => a+b, 0);
  const money = n => (n<0 ? "-" : "") + Math.floor(Math.abs(n)/1000) + "." + String(Math.abs(n)%1000).padStart(3,"0");
  const makeChart = (id,title,kind,dimension,labels,series,{unit="money",orientation,rangeable=false}={}) => ({
    id,title,type:"chart",rangeable,chart:{kind,dimension,unit,orientation,points:labels.map(label=>({label})),
      series:series.map(([label,values])=>({label,values:values.map(v=>unit==="money"?money(v):String(v))}))},
  });
  const aging = (id,title,rows) => ({ ...makeChart(id,title,"stacked","Age bucket",["Current","1–30","31–60","61+"],
    [["Group A",rows[0]],["Group B",rows[1]]]),asOf:"2026-11-30" });
  function read(view, rangeId) {
    const range = ranges.find(item => item.id === rangeId) ?? ranges[0];
    const count=range.pointCount, n=months.length-count;
    const start=n===0 ? "2025-12-01" : `2026-${String(n).padStart(2,"0")}-01`;
    const end="2026-11-30";
    const sampleSales=sum(sales.slice(n));
    const categoryTotals=[58,18,14].map(weight=>Math.floor(sampleSales*weight/100));
    categoryTotals.push(sampleSales-sum(categoryTotals));
    const net=revenue.map((value,i)=>value-expenses[i]);
    const income=sum(revenue.slice(n)), expense=sum(expenses.slice(n)), profit=income-expense;
    const flowByActivity=rows=>activities.map((_,i)=>sum(rows.slice(n).map(row=>row[i])));
    const cashIn=flowByActivity(inflows), cashOut=flowByActivity(outflows);
    const ratio=(a,b)=>(a/b).toFixed(2)+"×";
    const stockRows = stockGroups.slice(1).map(({status}) => batches.find(batch=>batch.status===status));
    const widgets = view === "operations" ? [
      {id:"ops.sales-total",title:"Sales — All time",type:"money",amount:money(sum(sales)),sparkline:sales.slice(n).map(money),through:end},
      {id:"ops.purchase-total",title:"Purchases — All time",type:"money",amount:money(sum(purchases)),sparkline:purchases.slice(n).map(money),through:end},
      makeChart("ops.sales-purchases-trend","Sales vs Purchases Trend","line","Month",months,[["Sales",sales],["Purchases",purchases]],{rangeable:true}),
      {...makeChart("ops.inventory-health","Inventory Health","donut","Status",stockGroups.map(({label})=>label),
        [["Batch count",stockGroups.map(({status})=>batches.filter(batch=>batch.status===status).length)]],{unit:"count"}),asOf:end},
      {...makeChart("ops.sales-by-category","Sales by Category","bar","Category",["Medicines","Supplements","Equipment","Personal care"],
        [["Sales",categoryTotals]],{orientation:"horizontal"}),scope:{from:start,to:end}},
      makeChart("ops.purchasing-activity","Purchasing Activity","area","Month",months,[["Purchase orders",orders]],{unit:"count",rangeable:true}),
      {id:"ops.stock-alerts",title:"Stock Alerts",type:"stock",asOf:end,rows:stockRows},
      {id:"ops.recent-sales",title:"Recent Sales",type:"sales",rows:[
        {invoiceNumber:"DEMO-108",date:"2026-11-30",amount:"1240.500"},
        {invoiceNumber:"DEMO-107",date:"2026-11-29",amount:"880.250"},
      ]},
    ] : [
      {id:"posted.income-summary",title:"Posted income summary",type:"statement",scope:{from:start,to:end},
        amounts:{income:money(income),expenses:money(expense),netProfit:money(profit)}},
      makeChart("posted.revenue-profit-trend","Posted Revenue and Profit Trend","line","Month",months,
        [["Revenue",revenue],["Expenses",expenses],["Posted net result",net]],{rangeable:true}),
      {...makeChart("posted.cash-flow","Posted Cash Flow","bar","Activity",activities,[["Cash inflows",cashIn],["Cash outflows",cashOut]]),
        scope:{from:start,to:end}, netMovement:money(sum(cashIn)+sum(cashOut))},
      aging("posted.receivables-aging","Receivables Aging",ar),
      aging("posted.payables-aging","Payables Aging",ap),
      {id:"posted.financial-health",title:"Financial Health Indicators",type:"indicators",indicators:[
        {label:"Current ratio",value:ratio(184210000,101200000)},
        {label:"Operating cash coverage",value:ratio(cashIn[0],-cashOut[0])},
        {label:"Posted net margin",value:(profit/income*100).toFixed(2)+"%"},
      ]},
      {id:"posted.coverage-warnings",title:"Accounting Coverage Warnings",type:"warnings",
        warnings:["incomplete-accounting-period-coverage","cash-flow-purpose-unclassified-or-stale"]},
    ];
    return {chartRanges:ranges,widgets:widgets.map(widget=>({...widget,illustrative:true,status:"ready",
      basis:view==="operations"?"operational":"posted-general-ledger"}))};
  }

  const demo = {read, allowed: (loc, role) => role==="Admin" && loc.protocol==="http:" &&
    ["localhost","127.0.0.1","[::1]","phase5.localhost"].includes(loc.hostname) && loc.port==="4282"};
  if (typeof module === "object" && module.exports) module.exports = demo;
  else globalThis.AlnawaaDashboardDemo = demo;
})();
