'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const loader=path.resolve('scripts/acceptance/non-browser-loader.cjs');
function run(source,entries,alter=()=>{}){
 const scratch=fs.realpathSync(os.tmpdir()),approved=fs.realpathSync('/Users/macbook/.hermes/cache/scratch');
 assert.ok(scratch===approved||scratch.startsWith(approved+path.sep),'Synthetic fixture scratch escaped approved root');
 const root=fs.mkdtempSync(path.join(scratch,'b5-loader-contract-'));
 try{
  fs.mkdirSync(path.join(root,'test/helpers'),{recursive:true});fs.mkdirSync(path.join(root,'evidence'));
  const file='test/mixed.test.js';fs.writeFileSync(path.join(root,file),source);
  fs.writeFileSync(path.join(root,'test/helpers/headless-chrome.js'),'throw Error("Real helper must never load");');
  const manifest={version:1,root,files:{[file]:crypto.createHash('sha256').update(source).digest('hex')},entries:entries.map(([names,disposition='included'])=>({file,names,disposition}))};alter(manifest,root);
  const config=path.join(root,'manifest.json');fs.writeFileSync(config,JSON.stringify(manifest));
  const audit=spawnSync(process.execPath,[path.resolve('scripts/acceptance/non-browser-manifest.cjs'),config],{encoding:'utf8',env:{...process.env,NODE_OPTIONS:'',ALNAWAA_NON_BROWSER_ROOT:root}});
  if(audit.status!==0)return {...audit,text:audit.stdout+audit.stderr,evidence:[]};
  const result=spawnSync(process.execPath,['--require',loader,'--test','--test-reporter=tap',path.join(root,file)],{encoding:'utf8',timeout:10000,env:{...process.env,NODE_TEST_CONTEXT:undefined,NODE_OPTIONS:'',ALNAWAA_NON_BROWSER_MANIFEST:config,ALNAWAA_NON_BROWSER_ROOT:root,ALNAWAA_NON_BROWSER_EVIDENCE:path.join(root,'evidence')}});
  const evidence=fs.readdirSync(path.join(root,'evidence')).map(n=>JSON.parse(fs.readFileSync(path.join(root,'evidence',n))));
  return{...result,text:result.stdout+result.stderr,evidence};
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
const prefix="const {test,after}=require('node:test'),assert=require('node:assert/strict');";
test('real loader excludes only listed nested/top browser and performance cases, retaining parent assertions and hooks',()=>{
 const keys=['NODE_OPTIONS','ALNAWAA_NON_BROWSER_MANIFEST'],saved=new Map(keys.map(key=>[key,process.env[key]]));
 let r;
 try{
  process.env.NODE_OPTIONS='--require='+loader;
  process.env.ALNAWAA_NON_BROWSER_MANIFEST=path.resolve('scripts/acceptance/non-browser-manifest.json');
  r=run(prefix+`let count=0;after(()=>assert.equal(count,3));test('web',()=>{throw Error('web body')});test('load',()=>{throw Error('load body')});test('parent',async t=>{count++;t.after(()=>count++);await t.test('web',()=>{throw Error('nested body')});assert.ok(true);count++;});`,[[['web'],'browser'],[['load'],'performance'],[['parent']],[['parent','web'],'browser']]);
 }finally{
  for(const [key,value] of saved)if(value===undefined)delete process.env[key];else process.env[key]=value;
 }
 assert.equal(r.status,0,r.text);assert.match(r.text,/# pass 1\b/);assert.match(r.text,/# skipped 0\b/);assert.equal(r.evidence.length,1);assert.equal(r.evidence[0].executed.length,1);assert.equal(r.evidence[0].events.filter(e=>e.kind==='excluded').length,3);
});
test('real loader rejects source drift before callbacks',()=>{const r=run(prefix+"test('a',()=>{});",[[['a']]],m=>{m.files['test/mixed.test.js']='bad';});assert.notEqual(r.status,0);assert.match(r.text,/Source drift/);});
test('real loader rejects unknown, ambiguous and stale manifests',()=>{
 for(const entries of [[],[[['a']],[['a']]],[[['a']],[['missing']]]]){const r=run(prefix+"test('a',()=>{});",entries);assert.notEqual(r.status,0,r.text);}
});
test('real loader rejects source roster drift',()=>{const r=run(prefix+"test('a',()=>{});",[[['a']]],(_,root)=>fs.writeFileSync(path.join(root,'test/extra.test.js'),''));assert.notEqual(r.status,0);assert.match(r.text,/Roster drift/);});
test('real loader rejects actual skip and todo declarations and context methods',()=>{
 for(const body of ["test('a',{skip:true},()=>{});","test('a',{todo:true},()=>{});","test('a',t=>t.skip());","test('a',t=>t.todo());"]){const r=run(prefix+body,[[['a']]]);assert.notEqual(r.status,0,r.text);}
});
test('real helper interception forbids startChrome without loading the helper or any executable',()=>{
 const r=run(prefix+"test('a',()=>require('./helpers/headless-chrome').startChrome());",[[['a']]]);assert.notEqual(r.status,0);assert.match(r.text,/Browser forbidden/);assert.doesNotMatch(r.text,/Real helper must never load/);
});
test('loader deliberately disables fallback discovery with nonexistent Chrome path',()=>{
 const r=run(prefix+"test('a',()=>assert.equal(require('node:fs').existsSync(process.env.ALNAWAA_TEST_CHROME),false));",[[['a']]]);assert.equal(r.status,0,r.text);
});
test('Task C retains post-browser HTTP assertions in parent before the explicitly nested browser case',()=>{
 const source=fs.readFileSync(require.resolve('./write-regression.integration.test.js'),'utf8');
 const block=source.slice(source.indexOf('pgTest("Task C operational'),source.indexOf('pgTest("Task E exact'));
 const nested=block.indexOf('await t.test("Task C browser print, CSV and invoice permissions"');
 assert.ok(nested>0,'Task C needs a separately registered browser child');
 const parent=block.slice(0,nested);
 for(const literal of ['assert.equal(deniedPdf.status, 403)','invoice access survives hidden sales','invoice payment lookup survives hidden banking','ops.purchase-total'])assert.ok(parent.includes(literal),literal);
 assert.ok(!parent.includes('await startChrome()'));
});
test('lane scope validates source and explicit exclusions without importing or provisioning the launcher',()=>{
 const r=spawnSync('python3',['-c',`import ast,pathlib,tempfile,json,hashlib
source=pathlib.Path('scripts/acceptance/independent.py').read_text(); tree=ast.parse(source)
fn=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='non_browser_scope')
ns={'Path':pathlib.Path,'json':json,'hashlib':hashlib}
exec(compile(ast.Module(body=[fn],type_ignores=[]),'lane-contract','exec'),ns)
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp);(root/'test').mkdir();p=root/'test/a.test.js';p.write_text('synthetic')
 manifest={'version':1,'files':{'test/a.test.js':hashlib.sha256(p.read_bytes()).hexdigest()},'entries':[{'file':'test/a.test.js','names':['HTTP'],'disposition':'included'},{'file':'test/a.test.js','names':['web'],'disposition':'browser'}]}
 config=root/'manifest.json';config.write_text(json.dumps(manifest))
 assert ns['non_browser_scope'](root,config)==['test/a.test.js']
 p.write_text('changed')
 try: ns['non_browser_scope'](root,config)
 except (AssertionError,RuntimeError): pass
 else: raise AssertionError('Source drift accepted')
print('PASS')`],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/PASS/);
});
