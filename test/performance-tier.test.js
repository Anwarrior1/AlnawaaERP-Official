'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {tierPlan,saleSource,runBatches}=require('../scripts/performance/seed-tier.cjs');
test('tier stock quantities and exact scoped gross reconcile without historical openings or partial net',()=>{
 for(const [name,count]of [['A',10000],['B',100000]]){
  const p=tierPlan(name);assert.equal(p.sales,count);assert.equal(p.lines,count*5);
  assert.equal(p.suppliers,200);assert.equal(p.customers,1000);assert.equal(p.batches,2000);assert.equal(p.purchases,3000);
  assert.equal(p.purchasedUnits-p.soldUnits,p.remainingUnits);assert.ok(p.remainingUnits>0);
  assert.equal(p.clientSales,count/1000);assert.equal(p.clientGross,(count/1000*5).toFixed(3));assert.ok(p.clientSales<1000);
  const rows=Array.from({length:count},(_,i)=>saleSource(i,'2026-12-28')).filter(x=>x.customerId==='tier-client-0');
  assert.equal(rows.length,p.clientSales);assert.ok(rows.every(r=>r.day==='2026-12-28'));
  assert.ok(new Set(rows.flatMap(r=>r.medicineIds)).size<=200);
  assert.ok(rows.every(r=>r.medicineIds.length===5&&new Set(r.medicineIds).size===5));
 }
 assert.throws(()=>tierPlan('C'));
 assert.throws(()=>saleSource(0));assert.throws(()=>saleSource(0,'2026-02-30'));
});
test('generation concurrency is bounded and every in-flight operation settles before a failed batch stops',async()=>{
 let active=0,peak=0,settled=0;const calls=[];
 await runBatches(12,5,async i=>{calls.push(i);active++;peak=Math.max(peak,active);await new Promise(r=>setImmediate(r));active--;settled++;});
 assert.equal(peak,5);assert.equal(active,0);assert.equal(settled,12);assert.deepEqual(calls,Array.from({length:12},(_,i)=>i));
 const started=[];settled=0;
 await assert.rejects(runBatches(20,5,async i=>{started.push(i);await new Promise(r=>setImmediate(r));settled++;if(i===3)throw Error('Synthetic batch failure');}),/Synthetic batch failure/);
 assert.equal(settled,5);assert.deepEqual(started,[0,1,2,3,4]);
 await assert.rejects(runBatches(1,6,async()=>{}));
});
test('each tier retains the complete approved load, soak and recovery protocol',()=>{
 for(const name of ['A','B']){
  const p=tierPlan(name).protocol;
  assert.deepEqual(p,{clients:[1,5,10,25,50],warmupSeconds:60,measuredSeconds:300,soakSeconds:1800,recoverySeconds:60});
 }
});
test('fixture construction respects the existing schema-wide single-writer guard',()=>{
 for(const name of ['A','B'])assert.equal(tierPlan(name).constructionConcurrency,1);
});
test('existing EN/AR PDF exporter preserves exact readable financial values and unavailable net',async()=>{
 const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
 const {exportSalesAnalytics}=require('../lib/sales-analytics-export');
 const reader='/Users/macbook/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/poppler/poppler/bin/pdftotext';
 assert.ok(fs.existsSync(reader),'Existing offline PDF reader required');
 const out=fs.mkdtempSync(path.join(__dirname,'../docs/performance/runs/export-validator-'));fs.chmodSync(out,0o700);
 const report={filters:{view:'client',from:'2026-12-28',to:'2026-12-28',clientId:'synthetic-client'},currency:'LYD',net:null,rows:[{id:'synthetic-client',label:'Synthetic clinic',gross:'5.000',discount:'0.000',returns:'0.000',adjustments:'0.000',net:null,quantity:'1',quantityUnit:'Recorded stock units'}]};
 for(const locale of ['en','ar']){
  const body=await exportSalesAnalytics(report,locale,'pdf');assert.equal(body.subarray(0,5).toString(),'%PDF-');
  const target=path.join(out,locale+'.pdf');fs.writeFileSync(target,body,{mode:0o600});
  const text=execFileSync(reader,[target,'-'],{encoding:'utf8',timeout:10000});fs.writeFileSync(path.join(out,locale+'.txt'),text,{mode:0o600});
  assert.deepEqual((text.match(/(?<!\d)-?\d+\.\d{3}(?!\d)/g)??[]).sort(),['0.000','0.000','0.000','5.000']);
 }
});
