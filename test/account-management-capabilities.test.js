'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {projectCapabilities}=require('../lib/ledger-account-capabilities');
const account={id:'leaf',active:true,isPosting:true,usedAt:null};
test('capability authorization is separate from record eligibility and availability',()=>{
 const p=projectCapabilities({account,configured:true,authorizationCodes:['legacy_permission_denied']});
 assert.equal(p.actions.delete.authorized,false);assert.equal(p.actions.delete.eligible,true);assert.equal(p.actions.delete.available,false);
 assert.deepEqual(p.actions.delete.authorizationCodes,['legacy_permission_denied']);assert.deepEqual(p.actions.delete.restrictionCodes,[]);
});
test('used structure is immutable while names/status remain editable; children constrain group/type edits',()=>{
 const p=projectCapabilities({account:{...account,isPosting:false,usedAt:'2026-01-01'},configured:true,hasChildren:true,referenced:true});
 for(const key of ['code','type','parentId','isPosting'])assert.equal(p.fields[key].available,false);
 assert.equal(p.fields.name.available,true);assert.equal(p.fields.active.available,true);assert.equal(p.actions.edit.available,true);
 assert.deepEqual(p.actions.delete.restrictionCodes,['account_used','account_has_children','account_referenced']);
 const unused=projectCapabilities({account:{...account,isPosting:false},configured:true,hasChildren:true});
 assert.equal(unused.fields.type.eligible,false);assert.equal(unused.fields.isPosting.eligible,false);assert.equal(unused.fields.parentId.eligible,true);
 assert.ok(unused.fields.parentId.conditions.includes('no_hierarchy_cycle'));
});
test('inactive ancestry affects posting eligibility rather than metadata maintenance',()=>{
 const p=projectCapabilities({account:{...account,active:false},configured:true,hasInactiveAncestor:true});
 assert.equal(p.actions.activate.available,true);assert.equal(p.actions.deactivate.available,false);assert.equal(p.actions.edit.available,true);
 assert.deepEqual(p.postingEligibility.restrictionCodes,['account_inactive','inactive_ancestor']);
 const global=projectCapabilities({account:null,configured:false});assert.equal(global.actions.create.available,false);assert.equal(global.actions.delete.available,false);
 assert.deepEqual(global.actions.create.restrictionCodes,['accounting_unconfigured']);
});
