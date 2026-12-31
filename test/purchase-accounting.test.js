"use strict";
const{test}=require("node:test");const assert=require("node:assert/strict");const{amounts,purchaseEntries}=require("../lib/purchase-accounting");
const settings={acquisitionAccountId:"acquisition",discountAccountId:"discount",returnsAccountId:"returns",payableAccountId:"ap"};
test("credit purchase debits acquisition and creates one separate discount debit note",()=>{
 const result=purchaseEntries({kind:"invoice",mode:"credit",...amounts("100.125","10.125")},settings);
 assert.deepEqual(result.primary,[{accountId:"acquisition",debit:"100.125"},{accountId:"ap",credit:"100.125"}]);assert.deepEqual(result.discount,[{accountId:"ap",debit:"10.125"},{accountId:"discount",credit:"10.125"}]);
});
test("cash purchase credits net cash and contra-purchase discount with no AP",()=>{
 const result=purchaseEntries({kind:"invoice",mode:"cash",...amounts("100.125","10.125")},settings,{ledgerAccountId:"bank"});assert.deepEqual(result.primary,[{accountId:"acquisition",debit:"100.125"},{accountId:"bank",credit:"90.000"},{accountId:"discount",credit:"10.125"}]);assert.deepEqual(result.discount,[]);
});
test("purchase returns and debit notes always debit AP and credit returns",()=>{
 for(const kind of["return","debit-note"]){const row={kind,mode:"credit",...amounts("20.001")};assert.deepEqual(purchaseEntries(row,settings).primary,[{accountId:"ap",debit:"20.001"},{accountId:"returns",credit:"20.001"}]);assert.throws(()=>purchaseEntries({...row,mode:"cash"},settings,{ledgerAccountId:"bank"}));}
});
test("purchase money rejects negative excessive imprecise and numeric discounts",()=>{
 for(const value of["-1","100.126","1.0001",10])assert.throws(()=>amounts("100.125",value));assert.equal(amounts("100","100").amount,"0.000");assert.throws(()=>purchaseEntries({kind:"invoice",mode:"cash",...amounts("100","100")},settings,{ledgerAccountId:"bank"}));
});
test("purchase monetary arithmetic preserves exact thousandths at the storage limit",()=>{
 assert.deepEqual(amounts("99999999999.999","0.001"),{grossAmount:"99999999999.999",discountAmount:"0.001",amount:"99999999999.998"});assert.throws(()=>amounts("0"));assert.throws(()=>purchaseEntries({kind:"invoice",mode:"credit",grossAmount:"100",discountAmount:"1",amount:"100"},settings));
});
