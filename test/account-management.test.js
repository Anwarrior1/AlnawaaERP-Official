'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {parentOptions,mutationBody,createController}=require('../public/accounting-account-management');
const account={id:'a',companyId:'default',code:'001',name:'Stored',type:'asset',parentId:null,active:true,isPosting:false,revision:2};
const caps=(id=null)=>({advisory:true,scope:{userId:'u',companyId:'default',accountId:id,accountRevision:id?2:null},actions:Object.fromEntries(['create','edit','activate','deactivate','delete'].map(k=>[k,{authorized:true,eligible:true,available:true,restrictionCodes:[],authorizationCodes:[]}])),fields:Object.fromEntries(['code','name','type','parentId','active','isPosting'].map(k=>[k,{authorized:true,eligible:true,available:true,restrictionCodes:[]}]))});
const tick=()=>new Promise(setImmediate);
function fixture(overrides={}){let state;const calls=[];const request=async(url,opts={})=>{calls.push({url,opts});if(opts.method)return {account:{...account,...opts.body,revision:3}};if(url==='/api/ledger-accounts')return {accounts:[account]};if(url.endsWith('capabilities'))return caps(url==='/api/ledger-accounts/capabilities'?null:'a');return {account:{...account,references:[]},history:[]};};const c=createController({request:overrides.request||request,newKey:()=> 'synthetic_exact_key_123',confirm:overrides.confirm||(()=>Promise.resolve(false)),onChange:s=>state=s,onSaved:()=>{},...overrides});c.context({session:'u',active:true,account,accounts:[account]});return {c,calls,get state(){return state;}};}
test('parent choices exclude self, descendants, posting/wrong-type/wrong-company accounts at arbitrary depth',()=>{
 const rows=[account,{...account,id:'child',parentId:'a'},{...account,id:'deep',parentId:'child'},{...account,id:'valid',active:false},{...account,id:'posting',isPosting:true},{...account,id:'income',type:'income'},{...account,id:'other',companyId:'other'}];assert.deepEqual(parentOptions(rows,account,{type:'asset'}).map(a=>a.id),['valid']);
});
test('PATCH submits changed eligible fields only with original revision/reason and explicit root null',()=>{
 const cap=caps('a');cap.fields.code.available=false;
 assert.deepEqual(mutationBody({action:'edit',baseline:{...account,parentId:'parent'},values:{...account,code:'forbidden',name:'Proposed',reason:'Required'},cap}),{expectedRevision:2,reason:'Required',name:'Proposed',parentId:null});
});
test('dirty dismissal is guarded and cancellation preserves every proposed value',async()=>{
 const f=fixture();await tick();await f.c.open('edit');f.c.update('name','Unsaved العربية');f.c.update('reason','Reason');assert.equal(await f.c.guard(),false);assert.equal(f.state.form.values.name,'Unsaved العربية');
});
test('network-uncertain writes freeze their exact body and idempotency key for retry',async()=>{
 const f=fixture();await tick();await f.c.open('edit');f.c.update('name','Proposal');f.c.update('reason','Reason');
 const writes=[];// A separate controller exercises the same injected production transport contract.
 let state,fail=true;const request=async(url,opts={})=>{if(opts.method){writes.push(opts);if(fail){fail=false;throw TypeError('network');}return {account:{...account,revision:3}};}if(url.endsWith('capabilities'))return caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(url==='/api/ledger-accounts')return {accounts:[account]};return {account,history:[]};};
 const c=createController({request,newKey:()=> 'fixed_synthetic_key',confirm:async()=>false,onChange:s=>state=s,onSaved:()=>{}});c.context({session:'u',active:true,account,accounts:[account]});await tick();await c.open('edit');c.update('name','Proposal');c.update('reason','Reason');await c.submit();assert.equal(state.form.uncertain,true);c.update('name','Ignored during uncertain outcome');await c.submit();assert.deepEqual(writes[1],writes[0]);assert.equal(writes[0].idempotencyKey,'fixed_synthetic_key');
});
test('409 keeps original/proposed/current values and requires explicit reconciliation before a new revision',async()=>{
 let state,revision=2;const writes=[];const request=async(url,opts={})=>{if(opts.method){writes.push(opts.body);revision=3;throw Object.assign(Error('Stale'),{statusCode:409,code:'ACCOUNT_REVISION_CONFLICT'});}if(url.endsWith('capabilities')){const c=caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(c.scope.accountId)c.scope.accountRevision=revision;return c;}if(url==='/api/ledger-accounts')return {accounts:[account]};return {account:{...account,name:revision===3?'Concurrent':'Stored',revision},history:[]};};
 const c=createController({request,newKey:()=> 'fixed_synthetic_key',confirm:async()=>false,onChange:s=>state=s,onSaved:()=>{}});c.context({session:'u',active:true,account,accounts:[account]});await tick();await c.open('edit');c.update('name','Proposed');c.update('reason','Reason');await c.submit();assert.equal(state.form.baseline.revision,2);assert.equal(state.form.values.name,'Proposed');assert.equal(state.form.conflict.current.revision,3);await c.submit();assert.equal(writes.length,1);c.reconcile();assert.equal(state.form.baseline.revision,3);assert.equal(state.form.values.name,'Proposed');
});
test('session invalidation rejects late replies and discards protected form/capability state',async()=>{
 let resolve,state;const c=createController({request:()=>new Promise(r=>resolve=r),newKey:()=> 'fixed',confirm:async()=>false,onChange:s=>state=s,onSaved:()=>{}});c.context({session:'u',active:true,account,accounts:[account]});c.context({session:null,active:false});resolve(caps());await tick();assert.equal(state.form,null);assert.equal(state.global,null);assert.equal(state.selected,null);
});
test('fresh configuration denial clears draft state and cannot dispatch a write',async()=>{
 let state,deny=false,writes=0;const request=async(url,opts={})=>{if(opts.method){writes++;return {};}if(url.endsWith('capabilities')){const c=caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(deny)for(const a of Object.values(c.actions)){a.authorized=false;a.available=false;}return c;}if(url==='/api/ledger-accounts')return {accounts:[account]};return {account,history:[]};};
 const c=createController({request,newKey:()=> 'synthetic',onChange:s=>state=s});c.context({session:'u',active:true,account,accounts:[account]});await tick();await c.open('edit');c.update('name','Private draft');c.update('reason','Reason');deny=true;await c.submit();assert.equal(writes,0);assert.equal(state.form,null);assert.equal(state.selected,null);assert.equal(state.phase,'denied');
});
test('parent type changes never silently reparent and missing reasons cannot dispatch mutations',async()=>{
 const f=fixture();await tick();await f.c.open('create');f.c.update('code','VALID');f.c.update('name','Name');f.c.update('parentId','a');f.c.update('type','income');f.c.update('reason','Reason');await f.c.submit();assert.equal(f.state.form.values.parentId,'a');assert.equal(f.state.form.error,'am.invalidParent');assert.ok(f.calls.every(c=>!c.opts.method));f.c.update('parentId',null);f.c.update('reason',' ');await f.c.submit();assert.equal(f.state.form.error,'am.reasonRequired');
});
test('a late successful mutation cannot restore confidential data or receipt into a changed session',async()=>{
 let state,resolveWrite;const request=async(url,opts={})=>{if(opts.method)return new Promise(r=>resolveWrite=r);if(url.endsWith('capabilities'))return caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(url==='/api/ledger-accounts')return {accounts:[account]};return {account,history:[]};};
 const c=createController({request,newKey:()=> 'synthetic',onChange:s=>state=s});c.context({session:'u',active:true,account,accounts:[account]});await tick();await c.open('edit');c.update('name','Proposal');c.update('reason','Reason');const done=c.submit();await tick();c.context({session:null,active:false});resolveWrite({account:{...account,revision:3}});await done;assert.equal(state.form,null);assert.equal(state.receipt,null);assert.equal(state.global,null);
});
test('loading an unopened form can be cancelled without restoring a late account response',async()=>{
 let state,resolveDetail;const request=async url=>{if(url.endsWith('capabilities'))return caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(url==='/api/ledger-accounts')return {accounts:[account]};return new Promise(r=>resolveDetail=r);};
 const c=createController({request,newKey:()=> 'synthetic',onChange:s=>state=s});c.context({session:'u',active:true,account});await tick();const opening=c.open('edit');await tick();assert.equal(state.phase,'opening');assert.equal(await c.guard(),true);resolveDetail({account,history:[]});await opening;assert.equal(state.form,null);
});
test('field restrictions that change without the account revision require explicit review instead of silently dropping changes',async()=>{
 let state,restrict=false,writes=0;const request=async(url,opts={})=>{if(opts.method){writes++;return {};}if(url.endsWith('capabilities')){const cap=caps(url==='/api/ledger-accounts/capabilities'?null:'a');if(restrict){cap.fields.isPosting.available=false;cap.fields.isPosting.eligible=false;}return cap;}if(url==='/api/ledger-accounts')return {accounts:[account]};return {account,history:[]};};
 const c=createController({request,newKey:()=> 'synthetic',onChange:s=>state=s});c.context({session:'u',active:true,account});await tick();await c.open('edit');c.update('isPosting',true);c.update('reason','Reason');restrict=true;await c.submit();assert.equal(writes,0);assert.equal(state.form.error,'am.fieldsChanged');assert.equal(state.form.values.isPosting,true);c.reconcile();assert.equal(state.form.values.isPosting,false);assert.equal(state.form.review.proposed.isPosting,true);assert.equal(state.form.values.reason,'Reason');
});
