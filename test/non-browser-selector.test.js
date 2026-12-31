'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {selector}=require('../scripts/acceptance/non-browser-selector.cjs');
const entry=(names,disposition='included')=>({file:'mixed.js',names,disposition});
function setup(entries){let ran=0;const records=[];const s=selector(entries,record=>records.push(record));const context={test:async(name,fn)=>{await fn(context);},after(){}};const register=async(name,options,fn)=>{if(typeof options==='function')fn=options;await fn(context);};return{s,records,context,register,run:()=>ran++,count:()=>ran};}
test('top-level browser/performance exclusions never invoke the real registration or callback',async()=>{
 const x=setup([entry(['web'],'browser'),entry(['load'],'performance'),entry(['HTTP'])]);
 const fail=()=>{throw Error('excluded callback ran');};
 await x.s.register('mixed.js',[],x.register,'web',fail);await x.s.register('mixed.js',[],x.register,'load',fail);
 await x.s.register('mixed.js',[],x.register,'HTTP',()=>x.run());
 assert.equal(x.count(),1);assert.equal(x.s.finish().executed.length,1);assert.equal(x.records.filter(r=>r.kind==='excluded').length,2);
});
test('nested exclusion preserves parent assertions, real child assertions and hooks',async()=>{
 const x=setup([entry(['parent']),entry(['parent','web'],'browser'),entry(['parent','HTTP'])]);
 await x.s.register('mixed.js',[],x.register,'parent',async t=>{x.run();t.after(()=>{});await t.test('web',()=>{throw Error('browser');});await t.test('HTTP',()=>x.run());x.run();});
 assert.equal(x.count(),3);assert.equal(x.s.finish().executed.length,2);
});
test('unknown registration, duplicate registration and unmatched manifest fail closed',async()=>{
 const x=setup([entry(['a'])]);await assert.rejects(x.s.register('mixed.js',[],x.register,'unknown',()=>{}));assert.throws(()=>x.s.finish());
 const y=setup([entry(['a'])]);await y.s.register('mixed.js',[],y.register,'a',()=>{});await assert.rejects(y.s.register('mixed.js',[],y.register,'a',()=>{}));
});
test('unexpected skip/todo never becomes an executed success',async()=>{
 for(const options of [{skip:true},{todo:'later'}]){const x=setup([entry(['a'])]);await assert.rejects(x.s.register('mixed.js',[],x.register,'a',options,()=>x.run()));assert.equal(x.count(),0);}
});
test('startChrome attempt is an explicit failure and cannot be counted as executed success',async()=>{
 const x=setup([entry(['a'])]);await assert.rejects(x.s.register('mixed.js',[],x.register,'a',()=>x.s.browserHelper.startChrome()),/Browser forbidden/);assert.throws(()=>x.s.finish());
});
test('ambiguity is rejected at manifest construction',()=>{assert.throws(()=>selector([entry(['a']),entry(['a'])]));});
