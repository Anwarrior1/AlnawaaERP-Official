"use strict";
const{decimalUnits:units,formatUnits:money,accountSummary,trialTotals}=require("./accounting-reports"),{fail,fields}=require("./cash-bank");
function statementTotals(rows){
 const sums=Object.fromEntries(["asset","liability","equity","income","expense"].map(t=>[t,{opening:0n,debit:0n,credit:0n,prior:0n}]));
 for(const r of rows){if(!sums[r.type])throw fail("Unknown statement account type",500);for(const k of["opening","debit","credit","prior"])sums[r.type][k]+=units(r[k]);}
 const signed=(t,end)=>sums[t].opening+(end?sums[t].debit-sums[t].credit:0n),normal=(t,end)=>(["asset","expense"].includes(t)?1n:-1n)*signed(t,end);
 const balance=end=>{const assets=normal("asset",end),liabilities=normal("liability",end),postedEquity=normal("equity",end),prior=-sums.income.prior-sums.expense.prior,current=-signed("income",end)-signed("expense",end)-prior;return Object.fromEntries(Object.entries({assets,liabilities,postedEquity,untransferredEarnings:prior+current,priorUntransferredEarnings:prior,currentUntransferredEarnings:current,totalEquity:postedEquity+prior+current,liabilitiesAndEquity:liabilities+postedEquity+prior+current,difference:assets-liabilities-postedEquity-prior-current}).map(([k,v])=>[k,money(v)]));};
 const opening=balance(false),closing=balance(true),periodMovement=Object.fromEntries(Object.keys(opening).map(k=>[k,money(units(closing[k])-units(opening[k]))]));
 const income=sums.income.credit-sums.income.debit,expenses=sums.expense.debit-sums.expense.credit;
 return{profit:{income:money(income),expenses:money(expenses),netProfit:money(income-expenses)},balanceSheet:{opening,periodMovement,closing},trialBalance:trialTotals(rows.map(accountSummary))};
}
function validateAllocations(rows,debit,credit){
 if(!Array.isArray(rows)||rows.length<1||rows.length>100)throw fail("Use 1–100 explicit cash-flow allocations");let positive=0n,negative=0n,internal=0n;
 const result=rows.map(r=>{fields(r,["category","amount"]);if(!["operating","investing","financing","fx","internal"].includes(r.category)||typeof r.amount!=="string"||!/^(-?)(\d{1,12})(\.\d{1,3})?$/.test(r.amount))throw fail("Exact nonzero signed cash-flow amount and category required");const amount=units(r.amount);if(amount===0n)throw fail("Zero cash-flow allocations are not allowed");if(amount>0n)positive+=amount;else negative-=amount;if(r.category==="internal")internal+=amount;return{category:r.category,amount:money(amount)};});
 if(positive!==units(debit)||negative!==units(credit)||internal!==0n)throw fail("Classify complete gross receipts/payments; internal transfers must net zero");return result;
}
function cashTotals(rows){
 const totals={operating:0n,investing:0n,financing:0n,fx:0n,internal:0n,unclassified:0n},gross={debit:0n,credit:0n,unclassifiedDebit:0n,unclassifiedCredit:0n};let incomplete=0;
 for(const r of rows){gross.debit+=units(r.debit);gross.credit+=units(r.credit);if(r.classification==="internal")continue;if(r.classification!=="approved"){incomplete++;totals.unclassified+=units(r.net);gross.unclassifiedDebit+=units(r.debit);gross.unclassifiedCredit+=units(r.credit);}else for(const a of r.allocations)totals[a.category]+=units(a.amount);}
 return{...Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,money(v)])),gross:Object.fromEntries(Object.entries(gross).map(([k,v])=>[k,money(v)])),incompleteJournalCount:incomplete,classificationComplete:incomplete===0};
}
function earningsPresentation(totals,gaps){
 const result=structuredClone(totals);if(gaps.earningsReviewCount>0)for(const side of["opening","periodMovement","closing"]){result.balanceSheet[side].priorUntransferredEarnings=null;result.balanceSheet[side].currentUntransferredEarnings=null;}
 if(gaps.periodEarningsReviewCount>0){result.profit={postedMovements:result.profit,income:null,expenses:null,netProfit:null,status:"earnings-reclassification-review-required"};}return result;
}
module.exports={statementTotals,validateAllocations,cashTotals,earningsPresentation};
