'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
function contract(stage){
 const python=String.raw`import ast,pathlib,json,hashlib,tempfile,types,time,re,os
tree=ast.parse(pathlib.Path('scripts/acceptance/independent.py').read_text())
functions={'prepare','non_browser_scope','reviewed_scope_totals','reviewed_manifest','run_tests','consistent_tap_counts'}
nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in functions]
constants=[n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'NON_BROWSER_REVIEWED_TOTALS','NON_BROWSER_REVIEWED_SHA256'} for t in n.targets)]
def require(ok,message):
 if not ok: raise RuntimeError(message)
ns={'Path':pathlib.Path,'json':json,'hashlib':hashlib,'tempfile':tempfile,'time':time,'re':re,'require':require,'host_preflight':lambda chrome:None}
exec(compile(ast.Module(body=constants+nodes,type_ignores=[]),'actual-helper-path','exec'),ns)
original=pathlib.Path('scripts/acceptance/non-browser-manifest.json').read_bytes()
m=json.loads(original);changed=json.loads(original)
group=[e for e in changed['entries'] if e['file']=='test/accounting-automatic-posting-ui.test.js']
included=next(e for e in group if e['disposition']=='included');browser=next(e for e in group if e['disposition']=='browser')
included['disposition'],browser['disposition']='browser','included'
assert ns['reviewed_scope_totals'](m)==ns['reviewed_scope_totals'](changed)
assert (json.dumps(m,indent=2,ensure_ascii=False)+'\n').encode()==original, 'Fixture must preserve exact reviewed formatting'
mutated=(json.dumps(changed,indent=2,ensure_ascii=False)+'\n').encode()

with tempfile.TemporaryDirectory(dir='/Users/macbook/.hermes/cache/scratch',prefix='b5-reviewed-pin-') as tmp:
 root=pathlib.Path(tmp);candidate=root/'candidate';config=candidate/'scripts/acceptance/non-browser-manifest.json'
 config.parent.mkdir(parents=True);evidence=root/'evidence';evidence.mkdir()
 config.write_bytes(original)
 if 'reviewed_manifest' in ns: assert ns['reviewed_manifest'](config)==m
 calls=[]
 ns.update(legacy=types.SimpleNamespace(stage=lambda out:candidate,NODE='never-executed'),sanitize=lambda text,secrets:text,write_json=lambda p,d:p.write_text(json.dumps(d)))
 def simulated_child(*args,**kwargs):
  calls.append(True);config.write_bytes(mutated)
  kwargs['stdout'].write(b'TAP version 13\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n')
  return types.SimpleNamespace(returncode=0)
 ns['subprocess']=types.SimpleNamespace(run=simulated_child,STDOUT=None)
 env={'TMPDIR':str(root),'ALNAWAA_NON_BROWSER_MANIFEST':str(config)}
 stage=STAGE_VALUE
 if stage!='final': config.write_bytes(mutated)
 try:
  if stage=='prepare':ns['prepare'](root,None,'non-browser')
  else:ns['run_tests'](candidate,['test/a.test.js'],env,evidence,stage,[])
 except (RuntimeError,AssertionError) as error:
  assert 'Reviewed manifest digest mismatch' in str(error),str(error)
 else: raise AssertionError('Disposition permutation accepted')
 assert len(calls)==(1 if stage=='final' else 0),calls
print('PASS')
`;
 const r=spawnSync('python3',['-c',python.replace('STAGE_VALUE',JSON.stringify(stage))],{encoding:'utf8',env:{...process.env,TMPDIR:'/Users/macbook/.hermes/cache/scratch'}});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/PASS/);
}
test('actual prepare and execution entry reject equal-total disposition swaps before selection/launch',()=>{contract('prepare');contract('entry');});
test('actual final reconciliation rechecks exact reviewed bytes after child completion',()=>contract('final'));
