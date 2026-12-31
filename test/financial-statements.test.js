"use strict";
const{test}=require("node:test"),assert=require("node:assert/strict"),{statementTotals,validateAllocations}=require("../lib/financial-statements");
const row=(type,opening,debit,credit,prior="0")=>({type,opening,debit,credit,prior});
test("AC14 P&L and BS retain untransferred prior/current earnings without counting retained equity twice",()=>{
 const result=statementTotals([row("asset","120","50","10"),row("equity","-100","0","0"),row("income","-30","0","50","-20"),row("expense","10","10","0")]);assert.equal(result.profit.netProfit,"40.000");assert.equal(result.balanceSheet.periodMovement.assets,"40.000");assert.equal(result.balanceSheet.closing.assets,"160.000");assert.equal(result.balanceSheet.closing.postedEquity,"100.000");assert.equal(result.balanceSheet.closing.priorUntransferredEarnings,"20.000");assert.equal(result.balanceSheet.closing.currentUntransferredEarnings,"40.000");assert.equal(result.balanceSheet.closing.difference,"0.000");assert.equal(result.trialBalance.balanced,true);
});
test("AC14 exact aggregates support losses, contra balances and values exceeding journal limits",()=>{
 const result=statementTotals([row("asset","900000000000.001","0","3.123"),row("equity","-900000000000.001","0","0"),row("expense","0","3.123","0")]);assert.equal(result.profit.netProfit,"-3.123");assert.equal(result.balanceSheet.closing.difference,"0.000");assert.equal(result.balanceSheet.closing.assets,"899999999996.878");
});
test("AC14 cash classification conserves gross inflow/outflow and internal exclusions net zero",()=>{
 const rows=[{category:"operating",amount:"20"},{category:"internal",amount:"80"},{category:"internal",amount:"-80"}];assert.equal(validateAllocations(rows,"100","80")[0].amount,"20.000");assert.throws(()=>validateAllocations([{category:"operating",amount:"20"}],"100","80"));assert.throws(()=>validateAllocations([{category:"internal",amount:"100"},{category:"financing",amount:"-80"}],"100","80"));assert.throws(()=>validateAllocations([{category:"operating",amount:1}],"1","0"));assert.throws(()=>validateAllocations([{category:"unknown",amount:"1"}],"1","0"));
});
