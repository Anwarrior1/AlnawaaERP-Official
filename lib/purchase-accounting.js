"use strict";
const {moneyUnits}=require("./journal-entries");
const {formatUnits}=require("./accounting-reports");
const {fail}=require("./cash-bank");
function amounts(gross,discount="0"){
 const face=moneyUnits(gross),concession=moneyUnits(discount);
 if(face<=0n||concession>face)throw fail("Purchase face value must be positive and discount cannot exceed it");
 return{grossAmount:formatUnits(face),discountAmount:formatUnits(concession),amount:formatUnits(face-concession)};
}
function purchaseEntries(row,settings,mapping){
 const value=amounts(row.grossAmount,row.discountAmount);
 if(value.amount!==formatUnits(moneyUnits(row.amount)))throw fail("Purchase net amount differs from its face and discount");
 if(!["invoice","return","debit-note"].includes(row.kind)||!["credit","cash"].includes(row.mode))throw fail("Invalid purchase accounting kind or settlement");
 if(row.kind!=="invoice"){
  if(row.mode!=="credit"||moneyUnits(value.discountAmount)!==0n)throw fail("Purchase concessions debit AP with one explicit net amount");
  return{primary:[{accountId:settings.payableAccountId,debit:value.amount},{accountId:settings.returnsAccountId,credit:value.amount}],discount:[]};
 }
 if(row.mode==="cash"){
  if(!mapping||moneyUnits(value.amount)===0n)throw fail("Cash purchase requires mapped positive cash");
  return{primary:[{accountId:settings.acquisitionAccountId,debit:value.grossAmount},{accountId:mapping.ledgerAccountId,credit:value.amount},...(moneyUnits(value.discountAmount)>0n?[{accountId:settings.discountAccountId,credit:value.discountAmount}]:[])],discount:[]};
 }
 return{primary:[{accountId:settings.acquisitionAccountId,debit:value.grossAmount},{accountId:settings.payableAccountId,credit:value.grossAmount}],discount:moneyUnits(value.discountAmount)>0n?[{accountId:settings.payableAccountId,debit:value.discountAmount},{accountId:settings.discountAccountId,credit:value.discountAmount}]:[]};
}
module.exports={amounts,purchaseEntries};
