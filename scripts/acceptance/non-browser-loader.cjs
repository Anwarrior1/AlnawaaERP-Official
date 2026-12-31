'use strict';
// Opt-in loader contract; not activated by the default full acceptance path.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),Module=require('node:module');
const {selector}=require('./non-browser-selector.cjs');
const manifest=JSON.parse(fs.readFileSync(process.env.ALNAWAA_NON_BROWSER_MANIFEST,'utf8'));
assert.equal(manifest.version,1);const root=fs.realpathSync(process.env.ALNAWAA_NON_BROWSER_ROOT||manifest.root);
const listed=Object.keys(manifest.files).sort(),actual=fs.readdirSync(path.join(root,'test')).filter(n=>n.endsWith('.test.js')).map(n=>'test/'+n).sort();
assert.deepEqual(actual,listed,'Roster drift');
for(const [file,hash]of Object.entries(manifest.files)){
 const target=fs.realpathSync(path.join(root,file));assert.ok(target.startsWith(root+path.sep),'Source escaped root');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex'),hash,'Source drift: '+file);
}
const forbidden=path.join(root,'.non-browser-chrome-must-not-exist');assert.ok(!fs.existsSync(forbidden));process.env.ALNAWAA_TEST_CHROME=forbidden;
const states=new Map(),load=Module._load;
function state(file){if(!states.has(file)){const events=[];states.set(file,{events,selector:selector(manifest.entries.filter(e=>e.file===file),event=>events.push(event))});}return states.get(file);}
Module._load=function(request,parent,isMain){
 const filename=parent?.filename&&path.relative(root,parent.filename).split(path.sep).join('/');
 if(request.includes('headless-chrome'))return state(filename).selector.browserHelper;
 if(request==='node:test'||request==='test'){
  assert.ok(Object.hasOwn(manifest.files,filename),'Unknown test source: '+filename);
  const real=load.apply(this,arguments),s=state(filename).selector;
  const register=(...args)=>s.register(filename,[],real.test||real,...args);
  return new Proxy(register,{get(_,name){if(name==='test')return register;if(['skip','todo','only','suite','describe','it'].includes(name))return()=>{throw Error('Unsupported test registration: '+name);};return real[name];}});
 }
 return load.apply(this,arguments);
};
process.on('exit',()=>{
 for(const [file,s]of states){let result={status:'FAIL',file,events:s.events};try{result={...result,...s.selector.finish(),status:process.exitCode?'FAIL':'CALLBACKS-COMPLETED'};}catch(error){result.error=error.message;process.exitCode=1;}
 fs.writeFileSync(path.join(process.env.ALNAWAA_NON_BROWSER_EVIDENCE,process.pid+'-'+path.basename(file)+'.json'),JSON.stringify(result)+'\n');
 }
});
