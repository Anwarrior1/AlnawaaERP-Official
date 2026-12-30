"use strict";
const { moneyUnits } = require("./journal-entries");
const { formatUnits } = require("./accounting-reports");
const { fail } = require("./cash-bank");
function amounts(gross, discount = "0") {
 const face=moneyUnits(gross),concession=moneyUnits(discount);
 if(face<=0n||concession>face)throw fail("Sales face value must be positive and discount cannot exceed it");
 return {grossAmount:formatUnits(face),discountAmount:formatUnits(concession),amount:formatUnits(face-concession)};
}
function salesEntries(row,settings,mapping) {
 const value=amounts(row.grossAmount,row.discountAmount);
 if(value.amount!==formatUnits(moneyUnits(row.amount)))throw fail("Sales net amount does not match its face and discount");
 if(!["invoice","return","credit-note"].includes(row.kind)||!["credit","cash"].includes(row.mode))throw fail("Invalid sales accounting kind or settlement");
 if(row.mode==="cash"&&(!mapping||moneyUnits(value.amount)===0n))throw fail("Cash recognition requires mapped positive cash");
 if(row.kind!=="invoice") {
  if(moneyUnits(value.discountAmount)!==0n)throw fail("Returns and credit notes use an explicit net concession amount");
  return {primary:[{accountId:settings.returnsAccountId,debit:value.amount},{accountId:row.mode==="cash"?mapping.ledgerAccountId:settings.receivableAccountId,credit:value.amount}],discount:[]};
 }
 if(row.mode==="cash")return {primary:[{accountId:mapping.ledgerAccountId,debit:value.amount},...(moneyUnits(value.discountAmount)>0n?[{accountId:settings.discountAccountId,debit:value.discountAmount}]:[]),{accountId:settings.revenueAccountId,credit:value.grossAmount}],discount:[]};
 return {primary:[{accountId:settings.receivableAccountId,debit:value.grossAmount},{accountId:settings.revenueAccountId,credit:value.grossAmount}],discount:moneyUnits(value.discountAmount)>0n?[{accountId:settings.discountAccountId,debit:value.discountAmount},{accountId:settings.receivableAccountId,credit:value.discountAmount}]:[]};
}
function costReference(items,net) {
 if(!items.length)return {status:"unavailable",basis:"stored-line-cost-no-COGS",recordedCost:null,marginReference:null};
 const cost=items.reduce((sum,item)=>{if(!Number.isSafeInteger(item.quantity)||item.quantity<=0)throw fail("Invalid recorded sale quantity");return sum+BigInt(item.quantity)*moneyUnits(item.unitCost);},0n);
 return {status:"recorded",basis:"stored-line-cost-no-COGS",recordedCost:formatUnits(cost),marginReference:formatUnits(moneyUnits(net)-cost)};
}
module.exports={amounts,salesEntries,costReference};
