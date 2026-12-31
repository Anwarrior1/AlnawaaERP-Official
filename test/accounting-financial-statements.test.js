'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readPath,matches,allowed,writeRequest}=require('../public/accounting-financial-statements');
const period={id:'p1',code:'JAN',startDate:'2026-01-01',endDate:'2026-01-31',status:'open'};

test('financial statement paths and responses keep explicit calendar and cursor scope',()=>{
  assert.equal(readPath({view:'income-statement'},{periodId:'p1'},'cursor_2'),'/api/financial-statements/income-statement?periodId=p1&cursor=cursor_2');
  assert.equal(readPath({view:'cash-flow'},{fiscalYearId:'f1'}),'/api/financial-statements/cash-flow?fiscalYearId=f1');
  assert.equal(readPath({view:'cash-flow'},{periodId:'p1',fiscalYearId:'f1'}),null);
  assert.equal(readPath({view:'close',id:'../journals'},{periodId:'p1'}),null);
  assert.equal(readPath({view:'reconciliation'},{periodId:'p1'},'unexpected'),null);
  assert.equal(matches({view:'income-statement'},{periodId:'p1'},{currency:'LYD',precision:3,period:{id:'p2'},rows:[]}),false);
  assert.equal(matches({view:'cash-flow'},{fiscalYearId:'f1'},{currency:'LYD',precision:3,period:{id:'FY:f1'},rows:[]}),true);
  assert.equal(matches({view:'close',id:'close-1'}, {},{close:{id:'close-2'}}),false);
});

test('cash classification accepts explicit exact signed entries from an original unclassified journal',()=>{
  const action={name:'classify',row:{journalId:'j1',classification:'unclassified',originalJournalId:null},period};
  const values={reason:'Reviewed cash evidence',allocations:[{category:'investing',amount:'999999999999.001'},{category:'fx',amount:'-0.001'}]};
  assert.deepEqual(writeRequest(action,values),{path:'/api/financial-statements/cash-classifications',method:'POST',
    body:{journalEntryId:'j1',reason:values.reason,allocations:values.allocations}});
  for(const row of [{...action.row,originalJournalId:'j0'},{...action.row,classification:'stale'},{...action.row,internal:true}])
    assert.equal(writeRequest({...action,row},values),null);
  for(const amount of [1.125,'0.000','1.0001','1e2'])
    assert.equal(writeRequest(action,{...values,allocations:[{category:'investing',amount}]}),null);
});

test('financial workflow scope uses existing permissions, revisions and sealed-state gates',()=>{
  const registry={'financial-statements.draft':['Admin','Accountant'],'financial-statements.approve':['Admin'],'financial-statements.lock':['Admin']};
  assert.equal(allowed('createClose','Accountant',{registry,activePolicy:null}),true);
  assert.equal(allowed('approve','Accountant',{registry,activePolicy:null}),false);
  assert.equal(allowed('seal','Admin',{registry,activePolicy:{denials:[{role:'Admin',permission:'financial-statements.lock'}]}}),false);
  assert.equal(allowed('createClose','Accountant',{registry,activePolicy:undefined}),false);
  assert.equal(writeRequest({name:'createClose',period,row:{}},{reason:'Review'}),null);
  assert.equal(writeRequest({name:'createClose',period,row:{}},{reason:'Review',acknowledgeIncomplete:false}).body.acknowledgeIncomplete,false);
  assert.deepEqual(writeRequest({name:'seal',row:{id:'c1',periodId:'p1',status:'approved',revision:7},period},{reason:'Checked'}),{
    path:'/api/financial-statements/closes/c1/seal',method:'POST',body:{expectedRevision:7,reason:'Checked'},
  });
  assert.equal(writeRequest({name:'void',row:{id:'c1',periodId:'p1',status:'sealed',revision:8},period},{reason:'Checked'}),null);
  assert.equal(writeRequest({name:'seal',row:{id:'c1',status:'approved',revision:8},period},{reason:'Checked'}),null);
});
