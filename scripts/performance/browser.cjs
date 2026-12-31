"use strict";
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const input = JSON.parse(fs.readFileSync(0,'utf8'));
const url = new URL(input.url);
assert.equal(url.hostname,'127.0.0.1');
assert.ok(Number(url.port)>1024 && ![4280,4281,4282,5432,55460,55463,55474].includes(Number(url.port)));
// Performance-owned CDP transport on the exact preapproved loopback port.
const { spawn } = require('node:child_process');
const os = require('node:os');
const pathModule = require('node:path');
async function startChrome() {
 const profile=fs.mkdtempSync(pathModule.join(os.tmpdir(),'performance-chrome-'));
 const child=spawn(process.env.ALNAWAA_TEST_CHROME,['--headless=new','--remote-debugging-port=0',
  '--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--disable-extensions','--disable-sync','--disable-component-update','about:blank'],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',data=>{stderr=(stderr+data).slice(-2000);});
 const port=Number(process.env.ALNAWAA_PERFORMANCE_DEVTOOLS);
 assert.ok(Number.isInteger(port)&&port>1024);
 let socket,seq=0;const pending=new Map();
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function close() {
  socket?.close();
  if(child.exitCode===null && child.signalCode===null) {
   const ended=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');
   await Promise.race([ended,delay(3000)]);
   if(child.exitCode===null && child.signalCode===null)child.kill('SIGKILL');
   await Promise.race([ended,delay(3000)]);
  }
  await fs.promises.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
 try {
  let version;
  for(let n=0;n<200;n++) {
   if(child.exitCode!==null||child.signalCode!==null)throw Error('Chrome exited '+stderr);
   try { version=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();break; }
   catch { await delay(50); }
  }
  assert.ok(version?.webSocketDebuggerUrl,'Chrome DevTools startup timeout '+stderr);
  const endpoint=new URL(version.webSocketDebuggerUrl);
  assert.equal(endpoint.hostname,'127.0.0.1');assert.equal(Number(endpoint.port),port);
  socket=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(!msg.id)return;const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
   const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},20000);
   pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const call=(method,params)=>send(method,params,sessionId);
  await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let n=0;n<200;n++){if(await evaluate(expression))return;await delay(50);}throw Error('Browser condition timed out '+expression);};
  return {call,evaluate,wait,close};
 } catch(error) {await close();throw error;}
}
let completed=false;
process.on('beforeExit',()=>{if(!completed){console.error(JSON.stringify({pass:false,error:'Browser driver exited without completion'}));process.exitCode=1;}});
(async()=>{
 const browser=await startChrome();
 try {
  await browser.call('Network.setCookies',{cookies:input.cookie.split('; ').map(value=>{
   const i=value.indexOf('=');return {name:value.slice(0,i),value:value.slice(i+1),url:url.href};
  })});
  const began=performance.now();
  await browser.call('Page.navigate',{url:url.href});
  await browser.wait("document.getElementById('appShell') && !document.getElementById('appShell').classList.contains('hidden')");
  const bootstrapMs=performance.now()-began;
  await browser.evaluate("document.querySelector('[data-view=salesAnalytics]').click()");
  await browser.evaluate("const f=document.querySelector('#salesAnalyticsView form');f.elements.from.value='2026-12-01';f.elements.to.value='2026-12-31';f.requestSubmit()");
  await browser.wait("document.querySelectorAll('#salesAnalyticsView tbody tr').length>0");
  await browser.evaluate("document.querySelector('[data-analytics-tab=client]').click()");
  await browser.wait("document.querySelector('[data-analytics-tab=client]').getAttribute('aria-selected')==='true' && document.querySelectorAll('#salesAnalyticsView tbody tr').length>=2");
  await browser.evaluate("document.getElementById('languageToggle').click()");
  await browser.wait("document.documentElement.dir==='rtl'");
  await browser.evaluate("document.getElementById('themeToggle').click()");
  const dark=await browser.evaluate("document.body.classList.contains('theme-dark')");
  await browser.evaluate("document.getElementById('languageToggle').click()");
  await browser.wait("document.documentElement.dir==='ltr'");
  completed=true;console.log(JSON.stringify({pass:true,bootstrapMs,byProduct:true,byClient:true,arabicRTL:true,englishLTR:true,themeToggleObserved:dark}));
 } finally { await browser.close(); }
})().catch(error=>{completed=true;console.error(JSON.stringify({pass:false,error:error.message}));process.exitCode=1;});
