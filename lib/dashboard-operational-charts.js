"use strict";
const {decimalUnits,formatUnits}=require("./accounting-reports");
const day=value=>value instanceof Date?value.toISOString().slice(0,10):value;

// These charts read the existing request snapshot, never posted-accounting totals.
function operationalChart(id,context,dates) {
  const {source,user,organizationWide}=context;
  const end=dates.monthEnd;
  const first=new Date(end+"T00:00:00Z");first.setUTCDate(1);first.setUTCMonth(first.getUTCMonth()-11);
  const start=first.toISOString().slice(0,10);
  const inRange=row=>day(row.date)>=start&&day(row.date)<=end;
  const sales=()=>source.sales.filter(row=>inRange(row)&&(organizationWide||row.createdBy===user.id));
  const scope={from:start,to:end};
  const model=(kind,unit,dimension,labels,series)=>({kind,unit,dimension,points:labels.map(label=>({label})),series});
  if(id==="ops.inventory-health") {
    if(!source.medicines.length)return {status:"empty"};
    const labels=["Available","Low stock","Near expiry","Expired"],counts=[0,0,0,0];
    for(const row of source.medicines) {
      const expiry=day(row.expiry);
      const bucket=expiry&&expiry<dates.today?3:expiry&&expiry<=dates.near?2:row.stock<=row.reorderLevel?1:0;
      counts[bucket]++;
    }
    return {asOf:dates.today,chart:model("donut","count","Products",labels,[{label:"Products",values:counts.map(String)}])};
  }
  if(id==="ops.sales-by-category") {
    const medicines=new Map(source.medicines.map(row=>[row.id,row]));const categories=new Map();
    const rowsInScope=sales();
    let invoiceTotal=0n,lineTotal=0n;
    for(const sale of rowsInScope) {
      invoiceTotal+=decimalUnits(String(sale.total));
      for(const item of sale.items||[]) {
      const category=medicines.get(item.medicineId)?.category||"Uncategorized";
      const amount=decimalUnits(String(item.lineTotal));lineTotal+=amount;
      categories.set(category,(categories.get(category)||0n)+amount);
      }
    }
    if(invoiceTotal!==lineTotal)return {status:"unavailable",scope};
    const rows=[...categories].sort((a,b)=>a[1]===b[1]?a[0].localeCompare(b[0]):a[1]>b[1]?-1:1);
    if(!rows.length)return {status:"empty",scope};
    const top=rows.slice(0,3);
    if(rows.length>3)top.push(["Other",rows.slice(3).reduce((sum,row)=>sum+row[1],0n)]);
    return {scope,chart:model("donut","money","Category",top.map(row=>row[0]),[{label:"Sales",values:top.map(row=>formatUnits(row[1]))}])};
  }
  const months=Array.from({length:12},(_,i)=>new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+i,1)).toISOString().slice(0,7));
  const total=rows=>{
    const sums=new Map(months.map(m=>[m,0n]));
    for(const row of rows){const month=day(row.date).slice(0,7);sums.set(month,sums.get(month)+decimalUnits(String(row.total)));}
    return months.map(month=>formatUnits(sums.get(month)));
  };
  const purchases=source.purchases.filter(inRange);
  if(!purchases.length&&(id==="ops.purchasing-activity"||!sales().length))return {status:"empty",scope};
  const series=[{label:"Purchases",values:total(purchases)}];
  if(id==="ops.sales-purchases-trend")series.unshift({label:"Sales",values:total(sales())});
  return {scope,chart:model(id==="ops.purchasing-activity"?"bar":"line","money","Month",months,series)};
}
module.exports={operationalChart};
