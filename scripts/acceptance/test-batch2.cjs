'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const source=()=>fs.readFileSync('test/write-regression.integration.test.js','utf8');
const patterns=[
 ['AC06', '    const cash = await prisma.ledgerAccount.findUnique', '\n    const expense = (await write', ['cash']],
 ['AC07', '    const expense = await prisma.ledgerAccount.findUnique', '\n    const mapBody', ['expense']],
 ['AC08', '    const revenue = await prisma.ledgerAccount.findUnique', '\n    const discount', ['revenue','ar','mapping']],
 ['AC09', '    const acquisition = await prisma.ledgerAccount.findUnique', '\n    const discount', ['acquisition','ap','mapping']]
];
test('G2 actual query fragments reject each missing prerequisite explicitly and accept existing rows',async()=>{
 const s=source();
 for(const [label,start,end,names]of patterns){
  const a=s.indexOf(start,label==='AC06'?s.indexOf(start)+1:0),b=s.indexOf(end,a);assert.ok(a>=0&&b>a);
  const fragment=s.slice(a,b)+'\n'+names.map(n=>n+'.id;').join('\n');
  for(const missing of [null,...names]){
   let index=0;const find=async()=>names[index++]===missing?null:{id:'synthetic'};
   const pending=vm.runInNewContext('(async()=>{'+fragment+'})()',{assert,prisma:{ledgerAccount:{findUnique:find},receivableControl:{findUnique:find},payableControl:{findUnique:find},cashBankMapping:{findUnique:find}}});
   if(missing)await assert.rejects(pending,e=>e.code==='ERR_ASSERTION'&&e.message.includes(label));
   else await pending;
  }
 }
 const match=s.match(/counterAccountId: await \(async \(\) => \{([\s\S]*?)\}\)\(\), reference: "HTTP-PA-CAPITAL"/);
 assert.ok(match,'equity query must remain in its original argument position');
 for(const row of [null,{id:'equity'}]){
  const pending=vm.runInNewContext('(async()=>{'+match[1]+'})()',{assert,prisma:{ledgerAccount:{findUnique:async()=>row}}});
  if(row)assert.equal(await pending,'equity');else await assert.rejects(pending,e=>e.code==='ERR_ASSERTION'&&e.message.includes('AC09'));
 }
});
test('Batch2 real helper validates exact scoped identities and rejects disposition drift',()=>{
 const py=`
import sys,json,copy
from pathlib import Path
sys.path.insert(0,"scripts/acceptance")
import independent as x
m=json.loads(Path("scripts/acceptance/non-browser-manifest.json").read_text())
s=x.batch2_scope(m)
assert s["included"]==96 and s["registrations"]==98 and s["browser"]==2 and s["performance"]==0
bad=copy.deepcopy(m)
a=next(e for e in bad["entries"] if e["file"]==x.FOCUSED[0] and e["disposition"]=="included")
b=next(e for e in bad["entries"] if e["file"]==x.FOCUSED[0] and e["disposition"]=="browser")
a["disposition"],b["disposition"]=b["disposition"],a["disposition"]
try: x.batch2_scope(bad)
except (AssertionError,RuntimeError): pass
else: raise AssertionError("same-total disposition swap accepted")
assert x.batch2_files()==x.FOCUSED
for mode in ("hash","missing","unknown"):
 bad=copy.deepcopy(m)
 if mode=="hash": bad["files"][x.FOCUSED[0]]="0"*64
 elif mode=="missing": del bad["files"][x.FOCUSED[0]]
 else: bad["entries"].append({"file":x.FOCUSED[0],"names":["unreviewed"],"disposition":"included"})
 try: x.batch2_scope(bad)
 except (KeyError,AssertionError,RuntimeError): pass
 else: raise AssertionError("source/scope drift accepted: "+mode)
`;
 const r=spawnSync('python3',['-B','-c',py],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);
});

test('Batch2 rejects an out-of-roster file before any test child starts',()=>{
 const py=`
import sys,os,tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,"scripts/acceptance")
import independent as x
with tempfile.TemporaryDirectory(dir=os.environ["TMPDIR"]) as d:
 env={"ALNAWAA_ACCEPTANCE_BATCH":"2","ALNAWAA_NON_BROWSER_MANIFEST":str(Path("scripts/acceptance/non-browser-manifest.json").resolve()),"TMPDIR":d}
 with patch.object(x.subprocess,"run",side_effect=AssertionError("test child reached")):
  try: x.run_tests(Path.cwd(),["test/historical-import.test.js"],env,Path(d),"forbidden",[])
  except RuntimeError as e: assert "Batch 2" in str(e)
  else: raise AssertionError("out-of-scope file accepted")
`;
 const r=spawnSync('python3',['-B','-c',py],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);
});

test('actual Batch2 orchestration stops after real-preflight boundary, preserves order and cleans up on failure',()=>{
 const py=`
import sys,os,json,tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0,"scripts/acceptance")
import independent as x
root=Path.cwd()
for stop,fail in [(True,False),(False,False),(True,True)]:
 events=[]
 with tempfile.TemporaryDirectory(dir=os.environ["TMPDIR"]) as directory:
  home=Path(directory)
  def prepare(out,*args,**kw):
   assert kw["batch2"]
   (out/"artifacts").mkdir(); (out/"home").mkdir()
   (out/"release-candidate.json").write_text(json.dumps({"head":"synthetic","sha256":{}}))
   (out/"roster.json").write_text("{}");(out/"prisma-generate.log").write_text("")
   return root,x.batch2_files()
  def database(i,*args):
   events.append("database");i["systemId"]="synthetic"
   return {"main":"synthetic-main","recovery":"synthetic-recovery","runtime":"synthetic-runtime"}
  def baseline(i,*args):
   events.append("identity")
   d=sorted(["postgres","template0","template1",i["database"],i["database"]+"_recovery"])
   return {k:{"schemas":["public"],"publicObjects":0,"otherSessions":0,"databases":d} for k in ("main","recovery")}
  def preflight(argv,**kw):
   assert argv[1]=="scripts/acceptance/fixture-preflight.cjs"
   assert "non-browser-loader" in kw["env"]["NODE_OPTIONS"]
   assert not Path(kw["env"]["ALNAWAA_TEST_CHROME"]).exists()
   events.append("fixture-contract")
   return SimpleNamespace(returncode=int(fail),stdout="",stderr="")
  class Socket:
   def bind(self,*a): pass
   def listen(self,*a): pass
   def getsockname(self): return ("127.0.0.1",12345)
   def close(self): events.append("sentinel-cleanup")
  patches={
   "scratch_directory":lambda *a:directory,"colima_paths":lambda *a:{"profile":"synthetic","colimaHome":str(home/"c")},
   "prepare":prepare,"command":lambda *a,**k:"","start_vm":lambda *a:events.append("vm"),
   "start_database":database,"baseline":baseline,"check_inventory":lambda *a,**k:events.append("inventory-check"),
   "docker_env":lambda *a:{},"fixture_output_environment":lambda *a:{},
   "run_tests":lambda c,files,*a:events.extend(files),"cleanup":lambda *a:events.append("cleanup")
  }
  with patch.multiple(x,**patches),patch.object(x.legacy,"listeners",return_value=[]),patch.object(x.legacy,"run",return_value="synthetic"),patch.object(x.socket,"socket",Socket),patch.object(x.subprocess,"run",side_effect=preflight):
   try: x.main(home/"evidence",None,False,None,lane="non-browser",scratch_root=home,batch2=True,runtime_preflight_only=stop)
   except RuntimeError:
    assert fail
   else: assert not fail
  executed=[e for e in events if e in x.BATCH2_FILES]
  assert executed==([] if stop else x.batch2_files()),events
  assert events.index("database")<events.index("fixture-contract")<events.index("cleanup")
  assert "sentinel-cleanup" in events
  if executed: assert events.index("fixture-contract")<events.index(executed[0])
`;
 const r=spawnSync('python3',['-B','-c',py],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);
});
