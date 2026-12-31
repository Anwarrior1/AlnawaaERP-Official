'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
function unsafeTempCalls(source,file){
 const ts=require('typescript'),tree=ts.createSourceFile(file,source,99,true,ts.ScriptKind.JS),found=[];
 function walk(node){
  if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&["mkdtempSync","mkdtemp"].includes(node.expression.name.text)&&node.arguments[0]&&ts.isStringLiteralLike(node.arguments[0])&&node.arguments[0].text.startsWith('/private/tmp')){
   found.push(file+':'+(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1));
  }
  ts.forEachChild(node,walk);
 }walk(tree);return found;
}
function assertIncludedTempRoots(){
 const fs=require('node:fs'),m=JSON.parse(fs.readFileSync('scripts/acceptance/non-browser-manifest.json','utf8'));
 assert.equal(unsafeTempCalls("fs.mkdtemp('/private/tmp/a-',cb);fs.mkdtempSync('/private/tmp/b-');fs.writeFileSync('/private/tmp/image.png','');",'synthetic').length,2);
 const files=new Set(m.entries.filter(e=>e.disposition==='included').map(e=>e.file));
 const violations=[...files].flatMap(file=>unsafeTempCalls(fs.readFileSync(file,'utf8'),file));
 assert.deepEqual(violations,[],'Included test temp creation must honor TMPDIR');
}
function check(body){
 const preamble=`import ast,pathlib,json,os,tempfile,re,shutil,types
tree=ast.parse(pathlib.Path('scripts/acceptance/independent.py').read_text())
names={'scratch_directory','reviewed_scope_totals','consistent_tap_counts','colima_paths','remove_partial_disk'}
nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in names]
constants=[n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='NON_BROWSER_REVIEWED_TOTALS' for t in n.targets)]
def require(ok,message):
 if not ok: raise RuntimeError(message)
ns={'Path':pathlib.Path,'os':os,'json':json,'re':re,'shutil':shutil,'require':require,
 'legacy':types.SimpleNamespace(ENV={}), 'command':lambda *args,**kwargs:'',
 'subprocess':types.SimpleNamespace(run=lambda *args,**kwargs:types.SimpleNamespace(returncode=1,stdout='',stderr=''))}
exec(compile(ast.Module(body=constants+nodes,type_ignores=[]),'safety-contract','exec'),ns)
if 'colima_paths' not in ns:
 main=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='main')
 assignments=[n for n in main.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'profile','identity'} for t in n.targets)]
 old={'Path':pathlib.Path,'out':pathlib.Path('/Users/macbook/.hermes/cache/scratch/alnawaa-b5-xqc38yuv'),'token':'d21931ac0f0c'}
 exec(compile(ast.Module(body=assignments,type_ignores=[]),'actual-old-layout','exec'),old)
 sock=pathlib.Path(old['identity']['colimaHome'])/'_lima'/old['identity']['context']/'ssh.sock.1234567890123456'
 assert len(os.fsencode(sock))<104, 'Actual old Lima path length '+str(len(os.fsencode(sock)))+' violates <104'
assert names <= ns.keys(), 'Missing safety behavior'
`;
 const r=spawnSync('python3',['-c',preamble+body],{encoding:'utf8',env:{...process.env,TMPDIR:'/Users/macbook/.hermes/cache/scratch'}});assert.equal(r.status,0,r.stderr);
}
test('non-browser scratch root is mandatory validated and contained; full default is unchanged',()=>{assertIncludedTempRoots();check(`
approved=pathlib.Path('/Users/macbook/.hermes/cache/scratch')
assert ns['scratch_directory']('non-browser',approved)==str(approved.resolve())
assert ns['scratch_directory']('full',None)=='/private/tmp'
run='0123456789ab'
layout=ns['colima_paths'](approved/'b-xxxxxxxx',run,'non-browser')
socket=pathlib.Path(layout['colimaHome'])/'_lima'/layout['context']/'ssh.sock.1234567890123456'
assert len(os.fsencode(socket))<104, str(socket)
assert run in layout['profile'], 'Full run identity retained'
full=ns['colima_paths'](approved/'legacy',run,'full')
assert full['profile']=='b5reg-'+run and pathlib.Path(full['colimaHome']).name=='colima'
with tempfile.TemporaryDirectory(dir=approved,prefix='b-') as tmp:
 scratch=pathlib.Path(tmp);layout=ns['colima_paths'](scratch,run,'non-browser');identity={'run':run,'scratch':str(scratch),'lane':'non-browser',**layout}
 home=pathlib.Path(layout['colimaHome']);home.mkdir(mode=0o700)
 marker={key:identity[key] for key in ['run','scratch','profile','context']}
 (home/'.acceptance-owner.json').write_text(json.dumps(marker))
 disk=home/'_lima'/'_disks'/identity['context'];disk.mkdir(parents=True);(disk/'datadisk').write_bytes(b'')
 sibling=disk.parent/'unrelated';sibling.mkdir();(sibling/'keep').write_text('keep')
 guest=home/'_lima'/identity['context'];guest.mkdir()
 try: ns['remove_partial_disk'](identity)
 except RuntimeError: pass
 else: raise AssertionError('Guest-present disk removal accepted')
 assert disk.exists();guest.rmdir()
 (home/'.acceptance-owner.json').write_text('{}')
 try: ns['remove_partial_disk'](identity)
 except RuntimeError: pass
 else: raise AssertionError('Unowned disk removal accepted')
 assert disk.exists();(home/'.acceptance-owner.json').write_text(json.dumps(marker))
 profile=home/identity['profile'];profile.mkdir()
 try: ns['remove_partial_disk'](identity)
 except RuntimeError: pass
 else: raise AssertionError('Profile-present disk removal accepted')
 assert disk.exists();profile.rmdir()
 ns['command']=lambda *args,**kwargs:'colima start --profile '+identity['profile']
 try: ns['remove_partial_disk'](identity)
 except RuntimeError: pass
 else: raise AssertionError('Active run process removal accepted')
 assert disk.exists();ns['command']=lambda *args,**kwargs:''
 ns['subprocess']=types.SimpleNamespace(run=lambda *args,**kwargs:types.SimpleNamespace(returncode=0,stdout='123',stderr=''))
 try: ns['remove_partial_disk'](identity)
 except RuntimeError: pass
 else: raise AssertionError('Open disk removal accepted')
 assert disk.exists()
 ns['subprocess']=types.SimpleNamespace(run=lambda *args,**kwargs:types.SimpleNamespace(returncode=1,stdout='',stderr=''))
 assert ns['remove_partial_disk'](identity) is True
 assert not disk.exists() and (sibling/'keep').read_text()=='keep'

with tempfile.TemporaryDirectory(dir=approved,prefix='b5-root-contract-') as tmp:
 parent=pathlib.Path(tmp);file=parent/'file';file.write_text('not a directory')
 link=parent/'link';link.symlink_to(approved,target_is_directory=True)
 for invalid in [file,link]:
  try: ns['scratch_directory']('non-browser',invalid)
  except (ValueError,AssertionError): pass
  else: raise AssertionError('Non-directory/symlink root accepted')

for value in [None,pathlib.Path('relative'),approved/'missing-b5-safety-root',pathlib.Path('/tmp')]:
 try: ns['scratch_directory']('non-browser',value)
 except (AssertionError,ValueError,FileNotFoundError): pass
 else: raise AssertionError('Invalid scratch accepted')
`);});
test('reviewed exact source totals cannot shrink silently',()=>check(`
m=json.loads(pathlib.Path('scripts/acceptance/non-browser-manifest.json').read_text())
assert ns['reviewed_scope_totals'](m)==ns['NON_BROWSER_REVIEWED_TOTALS']
m['entries'].pop()
try: ns['reviewed_scope_totals'](m)
except AssertionError: pass
else: raise AssertionError('Shrunken scope accepted')
`));
test('TAP counter partition is exact including all non-pass outcomes',()=>check(`
good={'tests':5,'pass':1,'fail':1,'cancelled':1,'skipped':1,'todo':1}
assert ns['consistent_tap_counts'](good)
assert not ns['consistent_tap_counts']({**good,'tests':4})
assert not ns['consistent_tap_counts']({**good,'fail':-1})
`));
