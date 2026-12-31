'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('analytics controls preserve semantic tabs and scoped compact exports',()=>{
 const html=fs.readFileSync('public/index.html','utf8'),js=fs.readFileSync('public/sales-analytics.js','utf8'),css=fs.readFileSync('public/styles.css','utf8');
 for(const tab of ['product','client'])assert.match(html,new RegExp('data-analytics-tab="'+tab+'"[^>]*>[\\s\\S]*?<svg'));
 assert.match(html,/data-analytics-export="xlsx"[^>]*>[\s\S]*?XLSX/);
 assert.match(js,/analytics-export-group/);assert.match(js,/format\.toUpperCase/);
 assert.match(css,/analytics-export-button/);assert.match(css,/min-block-size: 44px/);
});
