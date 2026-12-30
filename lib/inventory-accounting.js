"use strict";
const{moneyUnits}=require("./journal-entries"),{decimalUnits,formatUnits}=require("./accounting-reports"),{fail}=require("./cash-bank");
function quantity(value){if(!Number.isInteger(value)||value<1||value>2147483647)throw fail("Use a positive integer stock quantity");return value;}
function recordedCost(cost,count){return formatUnits(moneyUnits(cost)*BigInt(quantity(count)));}
function returnCost(value,totalQuantity,usedQuantity,usedValue,count){
 const total=moneyUnits(value),used=moneyUnits(usedValue);quantity(totalQuantity);quantity(count);
 if(!Number.isInteger(usedQuantity)||usedQuantity<0||usedQuantity+count>totalQuantity||used>total)throw fail("Return exceeds original quantity or cost");
 return formatUnits(usedQuantity+count===totalQuantity?total-used:total*BigInt(count)/BigInt(totalQuantity));
}
function inventoryLines(components){
 const totals=new Map();for(const row of components)totals.set(row.accountId,(totals.get(row.accountId)||0n)+decimalUnits(row.signed));
 if([...totals.values()].reduce((a,b)=>a+b,0n)!==0n)throw fail("Inventory journal must balance");
 return[...totals].sort(([a],[b])=>a.localeCompare(b)).filter(([,v])=>v!==0n).map(([accountId,v])=>({accountId,...(v>0n?{debit:formatUnits(v)}:{credit:formatUnits(-v)})}));
}
module.exports={quantity,recordedCost,returnCost,inventoryLines};
