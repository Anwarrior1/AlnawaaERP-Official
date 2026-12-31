"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { sourceKey, sourceOwner, semanticLines, payrollPlan } = require("../lib/automatic-posting");
test("AC16 canonical identities distinguish recognition and settlement and safely join explicit aliases", () => {
 const salary={type:"salary-payment",id:"salary-1"},expense={type:"expense",id:"expense-1"},bank={type:"account-transaction",id:"bank-1"};
 const links=[{alias:expense,owner:salary},{alias:bank,owner:expense}];
 assert.deepEqual(sourceOwner(bank,links),salary);assert.deepEqual(sourceOwner(expense,links),salary);
 assert.notEqual(sourceKey({type:"sale",id:"same"}),sourceKey({type:"customer-payment",id:"same"}));
 assert.notEqual(sourceKey({type:"sale",id:"a:b"}),sourceKey({type:"sale:a",id:"b"}));
 assert.throws(()=>sourceOwner(bank,[...links,{alias:bank,owner:{type:"expense",id:"other"}}]),/Ambiguous/);
 assert.throws(()=>sourceOwner(bank,[{alias:bank,owner:expense},{alias:expense,owner:bank}]),/Cycle/);
});
test("AC16 semantic role vectors balance exact thousandths without binary floating point",()=>{
 assert.deepEqual(semanticLines([{accountId:"A",debit:"99999999999.999"},{accountId:"B",credit:"99999999999.999"}]),[{accountId:"A",debit:"99999999999.999",credit:"0.000"},{accountId:"B",debit:"0.000",credit:"99999999999.999"}]);
 assert.throws(()=>semanticLines([{accountId:"A",debit:"0.001"},{accountId:"B",credit:"0.002"}]),/balanced/);
 assert.throws(()=>semanticLines([{accountId:"A",debit:0.001},{accountId:"B",credit:"0.001"}]));
 assert.throws(()=>semanticLines([]),/non-zero/);
});
test("AC16 payroll separates gross recognition, deductions, advance recovery, liability and payment",()=>{
 const input={baseSalary:"1000.001",bonuses:"100.002",deductions:"50.001",advances:"100.001",netPaidAmount:"950.001"};const accounts={expense:"EXP",payable:"PAY",deductions:"DED",advance:"ADV",cash:"CASH"};
 const result=payrollPlan(input,accounts,"100.001");assert.equal(result.gross,"1100.003");assert.equal(result.net,"950.001");assert.deepEqual(result.recognition.find(r=>r.accountId==="PAY"),{accountId:"PAY",debit:"0.000",credit:"950.001"});assert.deepEqual(result.settlement,[{accountId:"CASH",debit:"0.000",credit:"950.001"},{accountId:"PAY",debit:"950.001",credit:"0.000"}]);
 assert.throws(()=>payrollPlan(input,accounts,"100.000"),/advance/);assert.throws(()=>payrollPlan({...input,netPaidAmount:"950.002"},accounts,"100.001"),/net/);
});
