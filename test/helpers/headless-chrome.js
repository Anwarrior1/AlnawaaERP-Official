'use strict';
// Real Chrome with an ephemeral profile. Never attaches to a user's browser.
const fs=require('node:fs'),{spawn}=require('node:child_process');
const path=require('node:path');
const candidates=process.env.ALNAWAA_TEST_CHROME ? [process.env.ALNAWAA_TEST_CHROME] : [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...String(process.env.PATH||'').split(path.delimiter).filter(Boolean).flatMap(dir=>['google-chrome','chromium','chromium-browser','chrome.exe'].map(name=>path.join(dir,name))),
];
const chromePath=candidates.find(candidate=>{try{fs.accessSync(candidate,fs.constants.X_OK);return true;}catch{return false;}});
const chromeAvailable=Boolean(chromePath);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function startChrome() {
  if(!chromeAvailable)throw Error('A local Chrome executable is required for browser verification');
  const profile=fs.mkdtempSync('/private/tmp/alnawaa-ui01a-chrome-');
  const child=spawn(chromePath,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--disable-component-update','about:blank'],{stdio:'ignore'});
  let socket,sequence=0;const pending=new Map(),listeners=new Set();
  async function close(){if(socket)socket.close();if(child.exitCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await exited;}await fs.promises.rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
  try {
    const portFile=profile+'/DevToolsActivePort';
    for(let i=0;i<200&&!fs.existsSync(portFile);i++){if(child.exitCode!==null)throw Error('Headless Chrome exited');await delay(50);}
    const [port,path]=fs.readFileSync(portFile,'utf8').trim().split('\n');
    socket=new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
    socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timeout);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}else for(const fn of listeners)fn(m);});
    const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;const timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},20000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const call=(method,params)=>send(method,params,sessionId);
    await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
    const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    const wait=async expression=>{for(let i=0;i<200;i++){if(await evaluate(expression))return;await delay(50);}throw Error('Browser condition timed out: '+expression);};
    return {call,evaluate,wait,events:fn=>listeners.add(fn),close};
  } catch(error){await close();throw error;}
}
module.exports={startChrome,chromeAvailable};
