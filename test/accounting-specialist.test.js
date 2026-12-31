'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../public/accounting-specialist-contracts');

test('inventory reads send only batch, dates and the untouched ledger cursor',()=>{
  const filters={medicineId:'batch-1',from:'2026-01-01',to:'2026-01-31',cursor:'a+b/= ?',id:'ignored',source:'nope'};
  assert.equal(C.readPath('inventory','ledger',filters),'/api/inventory-accounting/ledger?medicineId=batch-1&from=2026-01-01&to=2026-01-31&cursor=a%2Bb%2F%3D+%3F');
  assert.equal(C.readPath('inventory','valuation',{asOf:'2026-02-30'}),null);
  assert.equal(C.readPath('inventory','ledger',{...filters,medicineId:'../sales'}),null);
  assert.equal(C.readPath('assets','depreciationSchedule',{id:'asset-1',asOf:'2026-01-31',cursor:'x'}),'/api/fixed-assets/assets/asset-1/schedule?asOf=2026-01-31&cursor=x');
  assert.equal(C.readPath('expenses','recognitionSchedule',{id:'doc-1',asOf:'2026-01-31'}),'/api/expenses-revenue/documents/doc-1/schedule?asOf=2026-01-31');
  assert.equal(C.readPath('tax','documentEvents',{id:'t-1',asOf:'2026-01-31'}),'/api/tax-currencies/documents/t-1/events');
});
test('inventory actions use existing source identities, opening control and return quantities',()=>{
  const postingDate=new Date().toISOString().slice(0,10), common={postingDate,evidenceReason:'Recorded quantity and valuation reviewed'};
  assert.deepEqual(C.writeRequest('inventory','opening',{...common,medicineId:'m-1',amount:'12.005',journalId:'j-2'}).body,
    {...common,kind:'opening',medicineId:'m-1',amount:'12.005',journalId:'j-2'});
  assert.equal(C.writeRequest('inventory','opening',{...common,postingDate:'2001-01-01',medicineId:'m-1',amount:'12.005'}),null);
  assert.deepEqual(C.writeRequest('inventory','issue',{...common,saleId:'sale-1',amount:'900.000'}).body,
    {...common,kind:'issue',saleId:'sale-1'});
  assert.equal(C.writeRequest('inventory','issue',{...common,saleId:'other-sale'},{sourceId:'sale-1'}),null);
  assert.equal(C.writeRequest('inventory','purchase-return',{...common,returns:'move-1 2'}),null);
  assert.deepEqual(C.writeRequest('inventory','purchase-return',{...common,reference:'R-1',returns:'move-1 2'}).body.returns,[{movementId:'move-1',quantity:2}]);
  assert.equal(C.writeRequest('inventory','sales-return',{...common,noteWorkflowId:'note-1',disposition:'restock',returns:'move-1 2\nmove-1 1'}),null);
  const policy={registry:{'inventory.opening':['Admin','Accountant'],'inventory.draft':['Admin','Accountant']},activePolicy:{denials:[{role:'Accountant',permission:'inventory.opening'}]}};
  assert.equal(C.canWrite('inventory','opening','Accountant',policy),false);
  assert.equal(C.canWrite('inventory','issue','Accountant',policy),true);
  assert.equal(C.canWrite('inventory','opening','Admin',policy),true);
});

test('asset workflows send exact approval revision and require source-owned transitions',()=>{
  const request=C.writeRequest('assets','depreciation',{postingDate:'2026-01-31',number:'10',reference:'DEPR-10',amount:'1.000'},{id:'asset-1'});
  assert.deepEqual(request,{method:'POST',path:'/api/fixed-assets/workflows',body:{postingDate:'2026-01-31',number:10,reference:'DEPR-10',kind:'depreciation',assetId:'asset-1'}});
  assert.equal(C.writeRequest('assets','post',{}, {id:'work-1',revision:0}),null);
  assert.deepEqual(C.writeRequest('assets','reverse',{postingDate:'2026-02-01',reason:'Reviewed'},{id:'work-1',revision:7}),{
    method:'POST',path:'/api/fixed-assets/workflows/work-1/reverse',body:{postingDate:'2026-02-01',reason:'Reviewed',expectedRevision:7},
  });
  assert.equal(C.canWrite('assets','post','Accountant',null),false);
});

test('expense and revenue context supplies canonical source kinds and exact allocations',()=>{
  const sourceFields={classificationId:'class-1',sourceDate:'2026-01-03',sourceReference:'new-1',partyReference:'Party',
    description:'Existing agreement',evidence:'Reviewed evidence',amount:'20.001',allocations:'period-1 10.000\nperiod-2 10.001'};
  const request=C.writeRequest('expenses','deferred',sourceFields,{sourceKind:'revenue'});
  assert.deepEqual(request.body.source,{type:'external-revenue',date:'2026-01-03',reference:'NEW-1',partyReference:'Party',description:'Existing agreement'});
  assert.deepEqual(request.body.allocations,[{periodId:'period-1',amount:'10.000'},{periodId:'period-2',amount:'10.001'}]);
  assert.equal(C.writeRequest('expenses','deferred',sourceFields,{sourceKind:'expense'}),null);
  assert.equal(C.writeRequest('expenses','recognize',{postingDate:'2026-01-31',reference:'R1'},{id:'doc-1',mode:'recurring'}),null);
  assert.equal(C.writeRequest('expenses','paid-expense',{classificationId:'class-1',expenseId:'op-1',evidence:'Reviewed'},{}).body.expenseId,'op-1');
});

test('tax uses a read-only dated server quote and scoped original corrections',()=>{
  const quote={currencyCode:'USD',exchangeRateId:'usd-1',taxRateId:'tax-4',date:'2026-11-09',taxMode:'exclusive',recoverablePpm:'750000',amount:'21.030001'};
  assert.equal(C.readPath('tax','quote',quote),'/api/tax-currencies/quote?currencyCode=USD&exchangeRateId=usd-1&taxRateId=tax-4&date=2026-11-09&taxMode=exclusive&recoverablePpm=750000&amount=21.030001');
  assert.equal(C.readPath('tax','quote',{...quote,exchangeRateId:''}),null);
  assert.equal(C.readPath('tax','quote',{...quote,currencyCode:'LYD'}),null);
  assert.equal(C.readPath('tax','quote',{...quote,recoverablePpm:'1000001'}),null);
  assert.deepEqual(C.writeRequest('tax','taxAdopt',{kind:'sale',approvedSourceId:'sale-workflow',taxRateId:'tax-4',recoverablePpm:'0',evidence:'Reviewed'}).body.source,
    {type:'sale',id:'sale-workflow'});
  assert.equal(C.writeRequest('tax','taxReturnAdopt',{approvedSourceId:'note-1',evidence:'Reviewed'},{id:'orig-1',kind:'sale',mode:'external'}),null);
  assert.deepEqual(C.writeRequest('tax','cancelDocument',{reason:'Reviewed'},{id:'doc-1',revision:0}).body,{reason:'Reviewed',expectedVersion:0});
});
