'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createJournalController,validateJournal}=require('../public/accounting-journals');
const tick=()=>new Promise(r=>setImmediate(r));
const totals={debit:'999999999999999999.001',credit:'999999999999999999.001',balanced:true};
const header=(id='j')=>({id,status:'posted',state:'posted',journalNumber:'FY-J000001',postingDate:'2026-01-01',description:'Save <img src=x>',totals});
const page=(nextCursor='two')=>({journals:[header()],nextCursor});
const detail=(id='j')=>({journal:{...header(id),lines:[{lineNumber:1,accountId:'a',accountSnapshot:{code:'001',name:'Delete'},debit:'10.001',credit:'0.000',narration:'<svg onload=alert(1)>'}]},events:[]});
test('journal list is lazy, cursor-only GET100; server totals unchanged and previous page exact',async()=>{
 const calls=[],seen=[];const c=createJournalController({request:async(url,options)=>{calls.push({url,options});return page();},onChange:s=>seen.push(s)});
 c.context({session:'s',active:false});assert.equal(calls.length,0);c.context({session:'s',active:true});await tick();
 assert.equal(calls[0].url,'/api/journals');assert.deepEqual(seen.at(-1).list.data.journals[0].totals,totals);
 c.page(true);await tick();assert.equal(calls[1].url,'/api/journals?cursor=two');assert.equal(seen.at(-1).previous,true);
 c.page(false);await tick();assert.equal(calls[2].url,'/api/journals');assert.equal(seen.at(-1).previous,false);
 c.context({session:'s',active:true});assert.equal(calls.length,3);assert.ok(calls.every(c=>!c.options.method&&!c.options.body));
});
test('detail requests freeze ID, chains keep return origin, back keeps list cursor and denied data cleared',async()=>{
 const seen=[],calls=[];let deny=false;const c=createJournalController({request:async(url)=>{calls.push(url);if(deny)throw Object.assign(Error('denied'),{statusCode:403});return url.startsWith('/api/journals/')?detail(decodeURIComponent(url.slice(14))):page();},onChange:s=>seen.push(s)});
 c.context({session:'s',active:true});await tick();c.page(true);await tick();c.open('j');await tick();c.open('original');await tick();assert.equal(seen.at(-1).origin,'list');
 c.back();await tick();assert.equal(seen.at(-1).selectedId,'');assert.equal(seen.at(-1).previous,true);assert.equal(calls.length,4);
 c.open('j','ledger');await tick();c.open('reversal');await tick();assert.equal(seen.at(-1).origin,'ledger');
 deny=true;c.retry('detail');await tick();assert.equal(seen.at(-1).detail.phase,'forbidden');assert.equal(seen.at(-1).detail.data,undefined);assert.equal(seen.at(-1).list.data,undefined);
});
test('late responses cannot restore data after session change, hidden view, or newer detail',async()=>{
 const pending=[],seen=[];const c=createJournalController({request:(url,{signal})=>new Promise((resolve,reject)=>pending.push({url,signal,resolve,reject})),onChange:s=>seen.push(s)});
 c.context({session:'a',active:true});c.open('old');c.open('new');assert.equal(pending[1].signal.aborted,true);pending[1].resolve(detail('old'));pending[2].resolve(detail('new'));await tick();assert.equal(seen.at(-1).detail.data.journal.id,'new');
 c.context({session:'b',active:true});pending[0].resolve(page());await tick();assert.equal(seen.at(-1).list.data,undefined);assert.equal(seen.at(-1).detail.data,undefined);
 c.context({session:'b',active:false});pending[3].resolve(page());await tick();assert.equal(seen.at(-1).list.data,undefined);
});
test('missing, unavailable, expired-session and malformed exact amounts are honest failures',async()=>{
 const phases={401:'forbidden',403:'forbidden',404:'missing',503:'unavailable',409:'cursor',400:'cursor'};
 for(const [code,phase] of Object.entries(phases)){const seen=[];const c=createJournalController({request:async()=>{throw Object.assign(Error('error'),{statusCode:Number(code)});},onChange:s=>seen.push(s)});c.open('j');c.context({session:'s',active:true});await tick();assert.equal(seen.at(-1).detail.phase,phase);assert.equal(seen.at(-1).detail.data,undefined);}
 assert.throws(()=>validateJournal({...header(),totals:{...totals,debit:1}}));assert.throws(()=>validateJournal({...header(),totals:{...totals,credit:'1.0001'}}));assert.throws(()=>validateJournal({...detail().journal,lines:[{debit:1,credit:'0.000'}]},true));
 assert.equal(validateJournal({...header(),status:'draft',state:'draft',journalNumber:null,totals:{debit:'0.000',credit:'1.001',balanced:false}}).totals.balanced,false);
});
