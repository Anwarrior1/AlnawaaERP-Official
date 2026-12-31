"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { taxQuote, convert, returnQuote, carryingPortion } = require("../lib/tax-currencies");
test("inclusive and exclusive tax use exact foreign minor units and preserve gross",()=>{
 assert.deepEqual(taxQuote({amount:"115.00",precision:2,rate:"4.000000000000",ratePpm:150000,mode:"inclusive",recoverablePpm:1000000}),taxQuote({amount:"100.00",precision:2,rate:"4",ratePpm:150000,mode:"exclusive",recoverablePpm:1000000}));
 const q=taxQuote({amount:"115",precision:2,rate:"4",ratePpm:150000,mode:"inclusive",recoverablePpm:500000});assert.equal(q.foreignNet,"100.00");assert.equal(q.foreignTax,"15.00");assert.equal(q.baseGross,"460.000");assert.equal(q.baseTax,"60.000");assert.equal(q.recoverableTax,"30.000");
});
test("currency precision, rate scale and half-up rounding never use floating money",()=>{
 assert.equal(convert("1",0,"0.0005"),"0.001");assert.equal(convert("1.234567",6,"4.987654321123"),"6.158");assert.equal(convert("100",2,"4.123456789012"),"412.346");
 for(const args of[["1.001",2,"1"],[1,2,"1"],["1",7,"1"],["1",2,"0"],["1",2,4],["1",2,"1.0000000000001"]])assert.throws(()=>convert(...args));
});
test("tax zero values and conversion residuals preserve exact three-decimal totals",()=>{
 const zero=taxQuote({amount:"1.00",precision:2,rate:"1",ratePpm:0,mode:"exclusive",recoverablePpm:0});assert.equal(zero.baseTax,"0.000");
 const q=taxQuote({amount:"0.03",precision:2,rate:"0.333333333333",ratePpm:200000,mode:"inclusive",recoverablePpm:1000000});assert.equal(q.baseGross,"0.010");assert.equal(q.baseTax,"0.003");assert.equal(q.baseNet,"0.007");assert.equal(q.roundingResidual,"0.000");
 for(const patch of[{ratePpm:-1},{ratePpm:1000001},{ratePpm:1.1},{recoverablePpm:1000001},{mode:"guess"},{amount:"0"}])assert.throws(()=>taxQuote({amount:"1",precision:3,rate:"1",ratePpm:100000,mode:"inclusive",recoverablePpm:0,...patch}));
});
test("partial historical returns and settlements conserve final remaining value",()=>{
 const original=taxQuote({amount:"1.00",precision:2,rate:"1.001",ratePpm:150000,mode:"inclusive",recoverablePpm:1000000});
 const one=returnQuote(original,"0.33",[]),two=returnQuote(original,"0.33",[one]),last=returnQuote(original,"0.34",[one,two]);
 for(const key of["baseGross","baseTax","recoverableTax"])assert.equal([one,two,last].reduce((n,r)=>n+BigInt(r[key].replace(".","")),0n),BigInt(original[key].replace(".","")));
 assert.equal(carryingPortion("1.001","1.00","0.33",2),"0.330");assert.equal(carryingPortion("0.671","0.67","0.67",2),"0.671");assert.throws(()=>returnQuote(original,"0.35",[one,two]));
});
test("tiny partial returns never allocate tax above gross or recovery above tax",()=>{
 for(const input of[{amount:"0.010",rate:"1",piece:"0.001"},{amount:"0.100",rate:"0.1",piece:"0.010"}]){
  const original=taxQuote({amount:input.amount,precision:3,rate:input.rate,ratePpm:1000000,mode:"inclusive",recoverablePpm:1000000}),used=[];
  for(let n=0;n<10;n++){const q=returnQuote(original,input.piece,used);for(const[key,parent]of[["foreignTax","foreignGross"],["baseTax","baseGross"],["recoverableTax","baseTax"]])assert.ok(BigInt(q[key].replace(".",""))<=BigInt(q[parent].replace(".","")));used.push(q);}
  for(const key of["foreignGross","foreignTax","baseGross","baseTax","recoverableTax"])assert.equal(used.reduce((n,q)=>n+BigInt(q[key].replace(".","")),0n),BigInt(original[key].replace(".","")));
 }
});
