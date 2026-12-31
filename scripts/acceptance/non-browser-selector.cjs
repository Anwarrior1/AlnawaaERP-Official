'use strict';
const assert=require('node:assert/strict');
// Registration core only. No Node loader hooks or provisioning are installed here.
function selector(entries,emit=()=>{}){
 const key=(file,names)=>JSON.stringify([file,...names]),expected=new Map(),observed=new Set(),executed=new Set();
 let failed=false;
 for(const entry of entries){const id=key(entry.file,entry.names);assert.ok(!expected.has(id),'Ambiguous manifest');assert.ok(['included','browser','performance'].includes(entry.disposition));expected.set(id,entry);}
 const browserHelper={startChrome(){failed=true;throw Error('Browser forbidden in non-browser lane');},chromeAvailable:false};
 async function register(file,parents,real,...args){
  try{
   const [name]=args;assert.equal(typeof name,'string');const names=[...parents,name],id=key(file,names),entry=expected.get(id);
   assert.ok(entry,'Unknown registration: '+id);assert.ok(!observed.has(id),'Duplicate registration: '+id);observed.add(id);emit({kind:'observed',...entry});
   if(entry.disposition!=='included'){emit({kind:'excluded',status:entry.disposition==='browser'?'OWNER-DEFERRED':'OUT-OF-SCOPE — DEFERRED',...entry});return;}
   const options=typeof args[1]==='object'&&args[1]!==null?args[1]:{};assert.ok(!options.skip&&!options.todo,'Unexpected skip/todo');
   const index=args.findIndex((value,i)=>i>0&&typeof value==='function');assert.ok(index>0,'Missing callback');const callback=args[index];
   args[index]=async function(context,...rest){
    const wrapped=new Proxy(context,{get(target,property){if(property==='test')return(...nested)=>register(file,names,target.test.bind(target),...nested);if(property==='skip'||property==='todo')return()=>{failed=true;throw Error('Unexpected '+property);};const value=Reflect.get(target,property,target);return typeof value==='function'?value.bind(target):value;}});
    try{const result=await callback.call(this,wrapped,...rest);executed.add(id);emit({kind:'executed',...entry});return result;}catch(error){failed=true;throw error;}
   };
   return await real(...args);
  }catch(error){failed=true;throw error;}
 }
 function finish(){assert.ok(!failed,'Selector observed a failed gate');assert.equal(observed.size,expected.size,'Unmatched manifest entry');for(const [id,entry]of expected)if(entry.disposition==='included')assert.ok(executed.has(id),'Included callback did not complete');return{observed:[...observed],executed:[...executed]};}
 return{register,finish,browserHelper};
}
module.exports={selector};
