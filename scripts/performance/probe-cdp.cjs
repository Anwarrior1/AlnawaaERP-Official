'use strict';
// Bounded diagnostic: only fresh owned Chrome, synthetic HTTP and exact loopback ports.
const fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),net=require('node:net'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',()=>r(server.address().port)));
const stop=async child=>{if(!child||child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await Promise.race([ended,delay(3000)]);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');await Promise.race([ended,delay(3000)]);assert.ok(child.exitCode!==null||child.signalCode!==null);};
async function worker(run,ports){
 const profile=path.join(run,'profile');fs.mkdirSync(profile,{mode:0o700});
 const log=fs.openSync(path.join(run,'chrome-stderr.log'),'wx',0o600);
 const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port='+ports.cdp,
 '--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking',
 '--disable-extensions','--disable-sync','--disable-component-update','about:blank'],{stdio:['ignore','ignore',log]});fs.closeSync(log);
 let ws;const trace=[],pending=new Map();let sequence=0;
 process.once('SIGTERM',()=>{stop(chrome).then(()=>{fs.rmSync(profile,{recursive:true,force:true});process.exit(143);}).catch(()=>process.exit(1));});
 const note=row=>{trace.push({ms:Date.now()-began,...row});fs.writeFileSync(path.join(run,'cdp-trace.json'),JSON.stringify(trace,null,2)+'\n');};const began=Date.now();
 chrome.on('exit',(code,signal)=>note({event:'chromeExit',code,signal}));
 try{
  await new Promise((resolve,reject)=>{const s=net.connect({host:'127.0.0.1',port:ports.denied});s.on('connect',()=>{s.destroy();reject(Error('Confinement failed'));});s.on('error',e=>{assert.ok(['EPERM','EACCES'].includes(e.code));note({event:'confinementDenied',code:e.code});resolve();});});
  let version;for(let i=0;i<200;i++){assert.equal(chrome.exitCode,null);try{version=await(await fetch('http://127.0.0.1:'+ports.cdp+'/json/version')).json();break;}catch{await delay(50);}}
  assert.ok(version?.webSocketDebuggerUrl);note({event:'version',browser:version.Browser,protocol:version['Protocol-Version']});
  const endpoint=new URL(version.webSocketDebuggerUrl);assert.equal(endpoint.hostname,'127.0.0.1');assert.equal(Number(endpoint.port),ports.cdp);
  ws=new WebSocket(endpoint);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
  ws.addEventListener('close',e=>note({event:'socketClose',code:e.code}));ws.addEventListener('error',()=>note({event:'socketError'}));
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);note({direction:'receive',...m});if(m.id){const p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;note({direction:'send',id,method,params,sessionId});const timer=setTimeout(()=>{pending.delete(id);note({event:'timeout',id,method});reject(Error('CDP timeout '+method));},20000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  try{await send('Page.enable',{},sessionId);}catch(e){await send('Browser.getVersion');await send('Target.getTargetInfo',{targetId});throw e;}
  await send('Runtime.enable',{},sessionId);
  await send('Page.navigate',{url:'http://127.0.0.1:'+ports.http+'/'},sessionId);
  const evaluated=await send('Runtime.evaluate',{expression:'document.title',returnByValue:true},sessionId);
  note({event:'evaluation',value:evaluated.result.value});
  fs.writeFileSync(path.join(run,'result.json'),JSON.stringify({pass:true,pageEnabled:true,navigated:true})+'\n');
 }catch(e){fs.writeFileSync(path.join(run,'result.json'),JSON.stringify({pass:false,error:e.message})+'\n');process.exitCode=1;}
 finally{for(const p of pending.values())clearTimeout(p.timer);ws?.close();await stop(chrome);fs.rmSync(profile,{recursive:true,force:true});}
}
async function main(){
 const run=fs.mkdtempSync(path.join(__dirname,'../../docs/performance/runs/cdp-probe-'));fs.chmodSync(run,0o700);console.log(run);
 const arrivals=[];const server=http.createServer((req,res)=>{arrivals.push({at:Date.now(),path:req.url});res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Synthetic CDP probe</title><p>Local only</p>');});
 const denied=net.createServer(s=>s.end());const reserve=net.createServer();let child;
 try{const ports={http:await listen(server),denied:await listen(denied),cdp:await listen(reserve)};await new Promise(r=>reserve.close(r));assert.equal(new Set(Object.values(ports)).size,3);assert.ok(Object.values(ports).every(p=>p>1024&&![4280,4281,4282,5432,55460,55463,55474].includes(p)));
 const policy='(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:'+ports.http+'"))(allow network-outbound (remote ip "localhost:'+ports.cdp+'"))';
 fs.writeFileSync(path.join(run,'identity.json'),JSON.stringify({ports,parent:process.pid,synthetic:true,policy},null,2)+'\n');
 const home=path.join(run,'home');fs.mkdirSync(home,{mode:0o700});
 child=spawn('/usr/bin/sandbox-exec',['-p',policy,process.execPath,__filename,'--worker',run,JSON.stringify(ports)],{env:{PATH:'/usr/bin:/bin',HOME:home,TMPDIR:run},stdio:['ignore','inherit','inherit']});
 const timer=setTimeout(()=>child.kill('SIGTERM'),75000);const code=await new Promise(r=>child.once('exit',r));clearTimeout(timer);assert.equal(code,0,'Diagnostic failed; retain result and trace');
 }finally{await stop(child);server.close();denied.close();reserve.close();fs.writeFileSync(path.join(run,'arrivals.json'),JSON.stringify(arrivals)+'\n');fs.writeFileSync(path.join(run,'cleanup.json'),JSON.stringify({workerStopped:!child||child.exitCode!==null||child.signalCode!==null,profileRemoved:!fs.existsSync(path.join(run,'profile')),serversClosed:!server.listening&&!denied.listening})+'\n');}
}
(process.argv[2]==='--worker'?worker(process.argv[3],JSON.parse(process.argv[4])):main()).catch(e=>{console.error(e.message);process.exitCode=1;});
