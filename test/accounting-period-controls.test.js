'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {availableActions, mutation}=require('../public/accounting-period-controls');

const period={id:'p1',code:'FY-01',status:'locked',startDate:'2026-01-01'};
const registry=Object.fromEntries(['settings.lock','settings.reopen','controls.configure','controls.approve','controls.reopen','controls.void'].map(key=>[key,['Admin']]));
const status={registry,activePolicy:{denials:[]}};
const record={id:'r1',periodId:'p1',status:'draft',revision:1,createdById:'a',updatedById:'a'};

test('period actions require matching period evidence, effective permissions and independent actors',()=>{
  const actions=(overrides={})=>availableActions({period,role:'Admin',session:'a',status,records:[],close:{period:{id:'p1',status:'locked'},sealedThrough:null},...overrides});
  assert.deepEqual(actions(),[{kind:'request'}]);
  assert.deepEqual(actions({records:[record]}),[{kind:'void',record}]);
  assert.deepEqual(actions({session:'b',records:[record]}),[{kind:'approve',record},{kind:'void',record}]);
  const approved={...record,status:'approved',revision:2,approvedById:'b'};
  assert.deepEqual(actions({session:'b',records:[approved]}),[{kind:'void',record:approved}]);
  assert.deepEqual(actions({records:[approved]}),[{kind:'apply',record:approved},{kind:'void',record:approved}]);
  assert.deepEqual(actions({records:[{...record,periodId:'other'}]}),[{kind:'request'}]);
  assert.deepEqual(actions({role:'Accountant'}),[]);
  assert.deepEqual(actions({close:{period:{id:'wrong',status:'locked'},sealedThrough:null}}),[]);
  assert.deepEqual(actions({close:{period:{id:'p1',status:'open'},sealedThrough:null}}),[]);
  assert.deepEqual(actions({close:null}),[]);
  assert.deepEqual(actions({records:null}),[]);
  assert.deepEqual(actions({close:{period:{id:'p1',status:'locked'},sealedThrough:'2026-02-01'}}),[]);
  assert.deepEqual(actions({status:{registry,activePolicy:null}}),[]);
  assert.deepEqual(actions({records:[approved],status:{registry,activePolicy:{denials:[{role:'Admin',permission:'settings.reopen'}]}}}),[{kind:'void',record:approved}]);
  assert.deepEqual(actions({period:{...period,status:'open'}}),[{kind:'lock'}]);
  assert.deepEqual(actions({period:{...period,status:'open'},status:{registry,activePolicy:{denials:[{role:'Admin',permission:'settings.lock'}]}}}),[]);
});

test('lock and reopening submit only supported API fields with exact revisions and a trimmed reason',()=>{
  assert.deepEqual(mutation({kind:'lock'},period,' Lock reviewed '),{path:'/api/accounting-settings/lock',body:{id:'p1',reason:'Lock reviewed'}});
  assert.deepEqual(mutation({kind:'request'},period,'Review'),{path:'/api/accounting-controls/reopenings',body:{periodId:'p1',reason:'Review'}});
  for(const kind of ['approve','apply','void']) {
    assert.deepEqual(mutation({kind,record},period,'Review'),{path:'/api/accounting-controls/reopenings/r1/'+kind,body:{expectedRevision:1,reason:'Review'}});
  }
  assert.equal(mutation({kind:'approve',record:{...record,revision:0}},period,'Review'),null);
  assert.equal(mutation({kind:'lock'},period,'  '),null);
  assert.equal(mutation({kind:'request'},period,'a'.repeat(2001)),null);
});
