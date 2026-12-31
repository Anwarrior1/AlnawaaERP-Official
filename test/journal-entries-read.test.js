'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Prisma}=require('@prisma/client');
const {readJournalEntries}=require('../lib/journal-entries');
const decimal=value=>new Prisma.Decimal(value);
function fixture({rows=[],detail=null,sums=[],events=[]}={}){
 const calls=[];
 const tx={journalEntry:{findMany:async query=>{calls.push(['list',query]);return rows;},findUnique:async query=>{calls.push(['detail',query]);return detail;}},journalLine:{groupBy:async query=>{calls.push(['sums',query]);return sums;}},journalEvent:{findMany:async query=>{calls.push(['events',query]);return events;}}};
 return {calls,prisma:{$transaction:async(work,options)=>{calls.push(['transaction',options]);return work(tx);}}};
}
test('journal list returns at most 100 summaries and exact database totals in one repeatable-read snapshot',async()=>{
 const rows=Array.from({length:101},(_,i)=>({id:'journal-'+String(i).padStart(3,'0'),status:'draft',description:'Stored prose'}));
 rows[1]={...rows[1],status:'posted',reversal:{id:'reversal',status:'posted',journalNumber:'REV'}};
 const f=fixture({rows,sums:[{journalEntryId:rows[0].id,_sum:{debit:decimal('9007199254740993.001'),credit:decimal('9007199254740993.002')}},{journalEntryId:rows[1].id,_sum:{debit:decimal('12.1'),credit:decimal('12.100')}}]});
 const result=await readJournalEntries(f.prisma,null,'previous');
 assert.equal(result.journals.length,100);assert.equal(result.nextCursor,rows[99].id);
 assert.deepEqual(result.journals[0].totals,{debit:'9007199254740993.001',credit:'9007199254740993.002',balanced:false});
 assert.deepEqual(result.journals[1].totals,{debit:'12.100',credit:'12.100',balanced:true});assert.equal(result.journals[1].state,'reversed');
 assert.deepEqual(result.journals[2].totals,{debit:'0.000',credit:'0.000',balanced:true});assert.equal(result.journals[2].state,'draft');
 assert.ok(result.journals.every(row=>!Object.hasOwn(row,'lines')));
 assert.deepEqual(f.calls[0],['transaction',{isolationLevel:'RepeatableRead'}]);
 const list=f.calls.find(([name])=>name==='list')[1];assert.equal(list.take,101);assert.deepEqual(list.cursor,{id:'previous'});assert.equal(list.skip,1);assert.deepEqual(list.orderBy,{id:'asc'});assert.equal(list.include.lines,undefined);
 const query=f.calls.find(([name])=>name==='sums')[1];assert.deepEqual(query,{by:['journalEntryId'],where:{journalEntryId:{in:rows.slice(0,100).map(row=>row.id)}},_sum:{debit:true,credit:true}});
 assert.deepEqual(f.calls.map(([name])=>name),['transaction','list','sums']);
});
test('empty journal page needs no line query and retains cursor contract',async()=>{
 const f=fixture();assert.deepEqual(await readJournalEntries(f.prisma),{journals:[],nextCursor:null});assert.deepEqual(f.calls.map(([name])=>name),['transaction','list']);
});
test('journal detail adds current account identity without replacing immutable snapshots and uses database totals',async()=>{
 const accountSnapshot={code:'OLD',name:'Historic account'},account={id:'a',code:'NEW',name:'Current account'};
 const detail={id:'j',status:'draft',sourceSnapshot:{amount:'1.001'},lines:[{id:'line',accountId:'a',debit:decimal('1.001'),credit:decimal('0'),accountSnapshot,account}]};
 const f=fixture({detail,sums:[{journalEntryId:'j',_sum:{debit:decimal('2.002'),credit:null}}],events:[{id:'event'}]});
 const result=await readJournalEntries(f.prisma,'j');
 assert.deepEqual(result.journal.totals,{debit:'2.002',credit:'0.000',balanced:false});
 assert.equal(result.journal.lines[0].debit,'1.001');assert.equal(result.journal.lines[0].credit,'0.000');assert.deepEqual(result.journal.lines[0].accountSnapshot,accountSnapshot);assert.deepEqual(result.journal.lines[0].account,account);assert.deepEqual(result.journal.sourceSnapshot,detail.sourceSnapshot);assert.deepEqual(result.events,[{id:'event'}]);
 const query=f.calls.find(([name])=>name==='detail')[1];assert.deepEqual(query.include.lines,{orderBy:{lineNumber:'asc'},include:{account:{select:{id:true,code:true,name:true}}}});
 assert.deepEqual(f.calls[0],['transaction',{isolationLevel:'RepeatableRead'}]);assert.deepEqual(f.calls.find(([name])=>name==='sums')[1].where,{journalEntryId:{in:['j']}});
});
test('missing journal detail remains 404 without querying lines or events',async()=>{
 const f=fixture();await assert.rejects(readJournalEntries(f.prisma,'missing'),error=>error.statusCode===404);assert.deepEqual(f.calls.map(([name])=>name),['transaction','detail']);
});
