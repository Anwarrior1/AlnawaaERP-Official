"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { salesEntries, amounts, costReference } = require("../lib/sales-accounting");
const settings = { revenueAccountId: "revenue", discountAccountId: "discount", returnsAccountId: "returns", receivableAccountId: "ar" };
test("sales credit recognition preserves face value and records a separate discount concession", () => {
 const result = salesEntries({ kind:"invoice", mode:"credit", grossAmount:"100.125", discountAmount:"10.125", amount:"90.000" },settings);
 assert.deepEqual(result.primary,[{accountId:"ar",debit:"100.125"},{accountId:"revenue",credit:"100.125"}]);
 assert.deepEqual(result.discount,[{accountId:"discount",debit:"10.125"},{accountId:"ar",credit:"10.125"}]);
});
test("sales cash recognition debits net cash plus discounts without an AR movement", () => {
 const result=salesEntries({kind:"invoice",mode:"cash",grossAmount:"100.125",discountAmount:"10.125",amount:"90.000"},settings,{ledgerAccountId:"bank"});
 assert.deepEqual(result.primary,[{accountId:"bank",debit:"90.000"},{accountId:"discount",debit:"10.125"},{accountId:"revenue",credit:"100.125"}]);assert.equal(result.discount.length,0);
});
test("sales returns and credit notes debit returns and explicitly credit AR or cash", () => {
 for(const kind of["return","credit-note"])for(const mode of["credit","cash"]){const result=salesEntries({kind,mode,grossAmount:"20.001",discountAmount:"0",amount:"20.001"},settings,{ledgerAccountId:"bank"});assert.deepEqual(result.primary,[{accountId:"returns",debit:"20.001"},{accountId:mode==="cash"?"bank":"ar",credit:"20.001"}]);}
});
test("sales discounts reject negative, excessive and fractional values and support full credit concessions",()=>{
 assert.deepEqual(amounts("100.125","10.125"),{grossAmount:"100.125",discountAmount:"10.125",amount:"90.000"});
 assert.equal(amounts("100","100").amount,"0.000");
 for(const value of["100.126","-1","1.0001",10])assert.throws(()=>amounts("100.125",value));
 assert.throws(()=>salesEntries({kind:"invoice",mode:"cash",grossAmount:"100",discountAmount:"100",amount:"0"},settings,{ledgerAccountId:"bank"}));
});
test("sales cost and margin references use stored costs including bonus goods without posting valuation",()=>{
 const result=costReference([{quantity:2,unitCost:"10.125"},{quantity:1,unitCost:"2.001"}],"90.000");assert.equal(result.recordedCost,"22.251");assert.equal(result.marginReference,"67.749");assert.equal(result.basis,"stored-line-cost-no-COGS");
 assert.equal(costReference([],"100").status,"unavailable");
});
