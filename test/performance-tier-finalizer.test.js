'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateLoad,validateContinuity}=require('../scripts/performance/finalize-tier-a.cjs');
function metrics(){return {stages:['1','5','10','25','50','soak','recovery'].map((n,i)=>({module:'tier-a-'+n,concurrency:[1,5,10,25,50,50,1][i],durationSeconds:i===5?1800:i===6?60:300,samples:[{ms:10,status:200,timeout:false,valid:true}]}))};}
test('owner-scoped load verifier requires all seven actual stages and rejects invalid or failed responses',()=>{
 assert.equal(validateLoad(metrics()).length,7);
 const absent=metrics();absent.stages.splice(4,1);assert.throws(()=>validateLoad(absent));
 const invalid=metrics();invalid.stages[0].samples[0].valid=false;assert.throws(()=>validateLoad(invalid));
 const failed=metrics();failed.stages[0].samples[0].status=429;assert.throws(()=>validateLoad(failed));
 const slow=metrics();slow.stages[0].samples[0].ms=501;assert.throws(()=>validateLoad(slow));
 const short=metrics();short.stages[5].durationSeconds=1799;assert.throws(()=>validateLoad(short));
});
test('sustained window rejects host gaps without discarding earlier qualified measurements',()=>{
 const rows=[{at:0},...Array.from({length:801},(_,i)=>({at:1000+i*5}))];
 assert.ok(validateContinuity(rows,1860).largestGapSeconds<=15);
 const interrupted=rows.map(r=>({...r}));interrupted[interrupted.length-10].at+=30;
 assert.throws(()=>validateContinuity(interrupted,1860),error=>error.acceptanceStatus==='BLOCKED');
});
