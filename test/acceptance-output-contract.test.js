'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
test('isolated launcher provides empty staging and unique bounded metrics artifacts without services',()=>{
 const result=execFileSync('python3',['-c',`
import ast,pathlib,secrets,tempfile,json
source=pathlib.Path('scripts/acceptance/independent.py').read_text()
tree=ast.parse(source)
fn=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='fixture_output_environment')
namespace={'Path':pathlib.Path,'secrets':secrets}
exec(compile(ast.Module(body=[fn],type_ignores=[]),'output-contract','exec'),namespace)
with tempfile.TemporaryDirectory(prefix='b5-output-contract-') as tmp:
 root=pathlib.Path(tmp);candidate=root/'candidate';candidate.mkdir();artifacts=root/'artifacts';artifacts.mkdir()
 first=namespace['fixture_output_environment'](candidate,artifacts)
 second=namespace['fixture_output_environment'](candidate,artifacts)
 assert first!=second
 runs=candidate/'docs/performance/runs';assert runs.is_dir() and list(runs.iterdir())==[]
 for env in [first,second]:
  target=pathlib.Path(env['ALNAWAA_PERFORMANCE_METRICS']);assert target.is_absolute() and target.parent==artifacts.resolve() and not target.exists()
  target.write_text('{}');pathlib.Path(str(target)+'.plan.json').write_text('{}')
 # Verify actual launcher wiring, not merely the isolated helper.
 main=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='main')
 assert any(isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='fixture_output_environment' for n in ast.walk(main))
 print('PASS')
`],{encoding:'utf8'});
 assert.equal(result.trim(),'PASS');
});
