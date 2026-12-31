'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {registrations}=require('../scripts/acceptance/non-browser-manifest.cjs');
const names=s=>registrations(s,'synthetic.test.js').map(e=>e.names);
test('literal table titles expand exactly without evaluating row functions or importing modules',()=>{
 assert.deepEqual(names("for(const name of ['A']) { noop(); test(`row ${name}`,()=>{}); }"),[['row A']]);
 assert.deepEqual(names("function pgTest(name,fn){test(name,{},fn);} pgTest('A',()=>{});"),[['A']]);
 const source="throw Error('must not execute'); for(const [name,change] of [['absent',()=>{throw Error('row')}],['null',()=>{}]]) { test(`captures ${name} before normalization`,()=>{}); }";
 assert.deepEqual(names(source),[['captures absent before normalization'],['captures null before normalization']]);
 assert.deepEqual(names("for(const name of ['A','B'])test(`row ${name}`,()=>{});"),[['row A'],['row B']]);
});
test('expanded nested ancestry is exact and synthetic shadow contexts are not Node registrations',()=>{
 assert.deepEqual(names("test('outer',t=>t.test('inner',()=>{}));"),[['outer'],['outer','inner']]);
 assert.deepEqual(names("test('parent',async t=>{ for(const [name] of [['A'],['B']]) await t.test(`child ${name}`,()=>{}); run(async t=>{await t.test('fake',()=>{});}); });"),[['parent'],['parent','child A'],['parent','child B']]);
});
test('unsupported title expressions, nonliteral tables and sparse rows fail closed',()=>{
 for(const source of ["for(const name of ['A'])test('outer',name=>test(`shadow ${name}`,()=>{}));","test(`x ${getName()}`,()=>{});","for(const name of getRows())test(`x ${name}`,()=>{});","for(const [name] of [[factory()]])test(`x ${name}`,()=>{});","for(const [name] of [,['A']])test(`x ${name}`,()=>{});","for(let name of ['A'])test(`x ${name}`,()=>{});"]){assert.throws(()=>names(source),/Unsupported|Unreviewed/);}
});
