'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Execute only this fixture callback against synthetic boundaries, never import its live hooks.
function fixture(mode='rejected'){
 const source=fs.readFileSync(require.resolve('./sales-accounting.integration.test.js'),'utf8');
 const marker=source.indexOf('await source("sa-future-receipt"');
 const start=source.lastIndexOf('pgTest(',marker),end=source.indexOf('\npgTest(',marker);
 let run,mutated=false;
 const sale={id:'sa-future-receipt'},receipt={id:'sa-future-receipt-payment'};
 const model={findMany:async()=>[],count:async()=>0};
 const prisma=new Proxy({accountTransaction:{create:async({data})=>data},sale:{findUnique:async()=>sale},customerPayment:{create:async()=>receipt,findUnique:async()=>receipt}},{get:(obj,key)=>obj[key]??model});
 vm.runInNewContext(source.slice(start,end),{pgTest:(_,fn)=>{run=fn;},assert,prisma,source:async()=>sale,date:s=>new Date(s),customer:{id:'customer'},bank:{id:'bank',ledgerAccountId:'cash',bankAccountId:'bank',accountName:'Cash'},maker:{id:'maker'},admin:{id:'reviewer'},
  footprint:async()=>JSON.stringify({entries:mutated?1:0}),
  arWrite:async()=>{if(mode==='success')return {body:{workflow:{}}};if(mode==='leak')mutated=true;throw Object.assign(new Error('AR write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.'),{statusCode:mode==='wrong-status'?500:409});},
  complete:()=>{throw new Error('Must not fabricate invoice/discount reservation');},
 });return run;
}
test('pre-recognition guard fixture accepts only sanitized 409 with unchanged footprint',async()=>{await fixture()();});
test('guard fixture catches leaked writes, wrong status and unexpected acceptance',async()=>{
 for(const mode of ['leak','wrong-status','success'])await assert.rejects(fixture(mode)(),{code:'ERR_ASSERTION'});
});
