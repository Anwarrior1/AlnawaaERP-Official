'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readPath, writeRequest, allowed, linkedSettlement } = require('../public/accounting-subledger-contracts');

test('posted reads are scoped to their module, selected record, dates and opaque cursor', () => {
  assert.equal(readPath('ar','statement',{subject:'customer-1',from:'2026-01-01',to:'2026-01-31'}),'/api/receivables/customers/customer-1/statement?from=2026-01-01&to=2026-01-31');
  assert.equal(readPath('cash','ledger',{subject:'mapping-1',from:'2026-01-01',to:'2026-01-31',cursor:'next'}),'/api/cash-bank/accounts/mapping-1/ledger?from=2026-01-01&to=2026-01-31&cursor=next');
  assert.equal(readPath('purchase','invoice',{subject:'p1'}),'/api/purchase-accounting/invoices/p1');
  assert.equal(readPath('ar','statement',{subject:'customer-1',from:'2026-02-01',to:'2026-01-01'}),null);
  assert.equal(readPath('cash','ledger',{subject:'../settings'}),null);
});
test('mutations preserve exact amounts, workflow revisions and source ownership', () => {
  assert.deepEqual(writeRequest('sale','post',{id:'s1',revision:3}),{method:'POST',path:'/api/sales-accounting/workflows/s1/post',body:{expectedRevision:3}});
  assert.equal(writeRequest('ar','post',{id:'a1',revision:1,kind:'payment'}),null);
  assert.equal(writeRequest('cash','complete',{id:'r1',revision:0,reason:'Reviewed'}),null);
  assert.deepEqual(writeRequest('ap','allocate',{paymentDocumentId:'a1',date:'2026-01-01',reference:'ref',reason:'Reviewed',allocations:[{invoiceId:'a2',amount:'99999999999.001'}]}).body.allocations,[{invoiceId:'a2',amount:'99999999999.001'}]);
  assert.equal(writeRequest('ar','allocate',{creditDocumentId:'a1',date:'2026-01-01',reference:'ref',reason:'Reviewed',allocations:[{invoiceId:'a2',amount:1.1}]}),null);
});
test('advisory permissions respect combined scope and active denials',()=>{
  const registry={'sales.post':['Admin','Accountant'],'receivables.post':['Admin','Accountant'],'cash-bank.post':['Admin','Accountant']};
  const requirements=Object.keys(registry);
  assert.equal(allowed('Accountant',{registry,activePolicy:null},requirements,false),true);
  assert.equal(allowed('Accountant',{registry,activePolicy:{denials:[{role:'Accountant',permission:'cash-bank.post'}]}},requirements,false),false);
  assert.equal(allowed('Admin',null,requirements,true),false);
  assert.equal(linkedSettlement({kind:'payment',allocations:[{invoiceId:'d1'}]},'sale','s1',{arDocumentId:'d1'}),true);
  assert.equal(linkedSettlement({kind:'payment',snapshot:{operationalFingerprint:{saleId:'other'}}},'sale','s1',{arDocumentId:'d1'}),false);
});

test('bank statement inputs and state changes preserve exact evidence and revision', () => {
  const line = {externalId:'line-1',date:'2026-01-02',amount:'-15.125',reference:'Bank debit'};
  const draft = {mappingId:'mapping-1',code:'JAN',statementReference:'January bank statement',reason:'Month-end review',
    startDate:'2026-01-01',endDate:'2026-01-31',openingBalance:'100.000',closingBalance:'84.875',lines:[line]};
  assert.deepEqual(writeRequest('cash','reconcile',draft).body.lines,[line]);
  assert.equal(writeRequest('cash','reconcile',{...draft,lines:[line,{...line,externalId:'LINE-1'}]}),null);
  assert.equal(writeRequest('cash','reconcile',{...draft,lines:[{...line,date:'2026-02-01'}]}),null);
  assert.deepEqual(writeRequest('cash','complete',{id:'r1',revision:4,reason:'Matched balances',duplicateReviewReason:'Compared two deposits'}),{
    method:'POST',path:'/api/cash-bank/reconciliations/r1/complete',
    body:{expectedRevision:4,reason:'Matched balances',duplicateReviewReason:'Compared two deposits'},
  });
  assert.equal(writeRequest('cash','settlementTransition',{id:'r1',transition:'reverse',reason:'Correction',postingDate:'2026-01-02'}),null);
});
