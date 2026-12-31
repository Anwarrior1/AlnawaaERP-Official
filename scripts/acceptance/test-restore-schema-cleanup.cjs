'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function exercise(mode,schema='invoice_evidence_0123456789abcdef'){
 const source=fs.readFileSync('test/historical-invoice-evidence.integration.test.js','utf8');
 const start=source.indexOf('    const restoreUrl = new URL(ownerUrl);'),end=source.indexOf('\n\n  } finally {',start);
 assert.ok(start>=0&&end>start);const events=[],record={payload:'{}'};
 function PrismaClient(){events.push('client');if(mode==='construct')throw Error('synthetic construct');return{
  $transaction:async fn=>{if(mode==='transaction')throw Error('synthetic transaction');await fn({$executeRaw:async()=>0});},
  sale:{delete:async()=>{throw Error('Historical invoice evidence requires review');}},
  $disconnect:async()=>{events.push('disconnect');if(mode==='disconnect')throw Error('synthetic disconnect');}
 };}
 const context={URL,ownerUrl:new URL('postgresql://synthetic@127.0.0.1/unused'),schema,PrismaClient,assert,source:{id:'synthetic-sale'},
  path:{resolve:value=>value},migrate:()=>{events.push('migrate');if(mode==='migrate')throw Error('synthetic migrate');},
  fs:{readFileSync:()=>'{}'},backup:'unused',capture:async()=>[record],record,
  owner:{$executeRawUnsafe:async sql=>{events.push('drop');assert.equal(sql,'DROP SCHEMA IF EXISTS \"'+schema+'_restore\" CASCADE');}}
 };
 const realm=vm.createContext(context);context.capture=async()=>vm.runInContext('[record]',realm);
 const pending=vm.runInContext('(async()=>{'+source.slice(start,end)+'})()',realm);
 if(mode==='success')await pending;
 else if(mode==='invalid')await assert.rejects(pending,{code:'ERR_ASSERTION'});
 else await assert.rejects(pending,new RegExp('synthetic '+mode));
 return events;
}
test('exact restore fragment drops only its generated schema on success and every migration/client/body/disconnect failure',async()=>{
 for(const mode of ['success','migrate','construct','transaction','disconnect']){
  const events=await exercise(mode);assert.equal(events.filter(e=>e==='drop').length,1,mode);
  assert.equal(events.at(-1),'drop',mode);
  if(['success','transaction','disconnect'].includes(mode))assert.ok(events.indexOf('disconnect')<events.indexOf('drop'),mode);
 }
});
test('unsafe restore schema is rejected before migration or cleanup SQL',async()=>{
 assert.deepEqual(await exercise('invalid','invoice_evidence_bad\"; DROP SCHEMA public;--'),[]);
});
