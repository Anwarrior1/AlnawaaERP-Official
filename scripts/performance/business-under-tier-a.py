"""Run unchanged business fixtures during owner-required Tier A soak, on its pinned cluster."""
from pathlib import Path
import importlib.util
import json
import math
import os
import re
import signal
import socket
import subprocess
import sys
import time
from urllib.parse import urlencode

ROOT=Path(__file__).resolve().parents[2]
helper=ROOT/'scripts/performance/verify-tier-oracles.py'
source=helper.read_text();marker='deadline=time.monotonic()+9*3600'
assert source.count(marker)==1
scope={'__file__':str(helper),'__name__':'business_observer'}
exec(compile(source.split(marker)[0],str(helper),'exec'),scope)
scope['verify_identity']()
run=scope['run'];pin=scope['pin'];data=scope['data'];query=scope['query']
owner=scope['owner'];schema=scope['schema'];port=scope['port'];expected=scope['expected']
sock=Path((data/'postmaster.pid').read_text().splitlines()[4])
url='postgresql://'+owner+'@127.0.0.1:'+str(port)+'/'+expected[0]+'?'+urlencode({'host':str(sock),'schema':schema})
assert not (run/'business-tier-a-result.json').exists()
env={**scope['env'],'PATH':str(scope['pg'])+':/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin','TMPDIR':str(data.parent),'NODE_ENV':'test','CHECKPOINT_DISABLE':'1','PRISMA_HIDE_UPDATE_MESSAGE':'1','DATABASE_URL':url,'ALNAWAA_TEST_DATABASE_URL':url,'ALNAWAA_TEST_DATABASE_SYSTEM_ID':expected[-1],'EXPECTED_DB':expected[0],'EXPECTED_OWNER':owner,'EXPECTED_SCHEMA':schema,'EXPECTED_SYSID':expected[-1]}
policy='(version 1)(allow default)(deny network-outbound (remote ip "*:*"))'
sandbox=['/usr/bin/sandbox-exec','-p',policy]
node='/usr/local/bin/node'
roster=['cash-bank.integration.test.js','purchase-accounting.integration.test.js','inventory-accounting.integration.test.js']
worker=None;main_pid=None

def read_json(name):
    try:return json.loads((run/name).read_text())
    except (FileNotFoundError,json.JSONDecodeError):return None

def app_identity():
    out=subprocess.check_output(['/usr/sbin/lsof','-nP','-a','-iTCP:'+str(pin['http_port']),'-sTCP:LISTEN','-Fpn'],text=True)
    rows=out.splitlines();pids=[int(row[1:]) for row in rows if row.startswith('p')]
    assert len(pids)==1 and [r[1:] for r in rows if r.startswith('n')]==['127.0.0.1:'+str(pin['http_port'])]
    app_pid=pids[0]
    command=subprocess.check_output(['/bin/ps','-ww','-p',str(app_pid),'-o','command='],text=True)
    assert 'node server.js' in command
    cwd=subprocess.check_output(['/usr/sbin/lsof','-a','-p',str(app_pid),'-d','cwd','-Fn'],text=True)
    assert 'n'+str(run/'candidate') in cwd.splitlines()
    parent=int(subprocess.check_output(['/bin/ps','-p',str(app_pid),'-o','ppid='],text=True))
    parent_cmd=subprocess.check_output(['/bin/ps','-ww','-p',str(parent),'-o','command='],text=True).strip()
    assert parent_cmd.endswith(' scripts/performance/run-tiers.py') and 'Python' in parent_cmd
    return app_pid,parent

try:
    # Exact owned Unix socket, no password fallback. All IP egress independently denied.
    with socket.socket() as prohibited:
        prohibited.bind(('127.0.0.1',0));prohibited.listen(1)
        deny_port=prohibited.getsockname()[1]
        assert deny_port not in {port,pin['http_port'],4280,4281,4282,5432,55460,55463,55474}
        probe="""const assert=require('node:assert/strict'),net=require('node:net');const {PrismaClient}=require('@prisma/client');
const p=new PrismaClient();(async()=>{
await new Promise((r,j)=>{const s=net.connect({host:'127.0.0.1',port:Number(process.env.DENIED_PORT)});s.on('connect',()=>{s.destroy();j(Error('IP confinement failed'))});s.on('error',e=>{s.destroy();try{assert.ok(['EPERM','EACCES'].includes(e.code));r()}catch(x){j(x)}})});
const [id]=await p.$queryRawUnsafe("SELECT current_database() db,current_user role,current_schema() schema,(pg_control_system()).system_identifier::text sysid");
assert.deepEqual(id,{db:process.env.EXPECTED_DB,role:process.env.EXPECTED_OWNER,schema:process.env.EXPECTED_SCHEMA,sysid:process.env.EXPECTED_SYSID});
const [role]=await p.$queryRawUnsafe("SELECT NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) allowed FROM pg_roles WHERE rolname=current_user");assert.equal(role.allowed,true);
console.log(JSON.stringify({identity:id,ownerRestricted:true,ipDenied:true,ownedUnixSocket:true}));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>p.$disconnect());"""
        with (run/'business-tier-a-preflight.json').open('x') as log:
            result=subprocess.run([*sandbox,node,'-e',probe],cwd=run/'candidate',env={**env,'DENIED_PORT':str(deny_port)},stdout=log,stderr=subprocess.STDOUT,timeout=30)
        assert result.returncode==0,'Private Unix fixture preflight failed; no business tests run'
    deadline=time.monotonic()+3*3600
    while True:
        assert not read_json('cleanup.json'),'Core run ended before business soak gate'
        assert time.monotonic()<deadline,'Soak wait budget exhausted'
        metrics=read_json('tier-A-load.json')
        if metrics and any(s['module']=='tier-a-50' for s in metrics['stages']):
            stage=next(s for s in metrics['stages'] if s['module']=='tier-a-50')
            values=sorted(s['ms'] for s in stage['samples'])
            assert stage['durationSeconds']>=300 and all(s['valid'] and s['status']==200 and not s['timeout'] for s in stage['samples'])
            assert values[math.ceil(len(values)*.95)-1]<=500 and values[math.ceil(len(values)*.99)-1]<=1000
            assert not read_json('tier-A-load-monitor-error.json')
            break
        time.sleep(1)
    scope['verify_identity']();app_pid,main_pid=app_identity()
    inventory="SELECT coalesce(string_agg(nspname,',' ORDER BY nspname),'') FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname!='information_schema';"
    before=query(inventory)
    with (run/'business-tier-a-under-load.tap').open('x') as log:
        worker=subprocess.Popen([*sandbox,node,'--test','--test-concurrency=1','--test-reporter=tap',*['test/'+name for name in roster]],cwd=run/'candidate',env=env,stdout=log,stderr=subprocess.STDOUT)
    began=time.monotonic();telemetry=[]
    while worker.poll() is None:
        assert not read_json('cleanup.json'),'Core run stopped during integrity suite'
        rows=[line.split() for line in subprocess.check_output(['/bin/ps','-axo','pid=,ppid=,%cpu=,rss='],text=True).splitlines()]
        family={app_pid,pin['db_pid'],worker.pid}
        for _ in range(4):family.update(int(r[0]) for r in rows if int(r[1]) in family)
        selected=[r for r in rows if int(r[0]) in family]
        row={'seconds':time.monotonic()-began,'rssMiB':sum(int(r[3]) for r in selected)/1024,'cpuPercentOneCore':sum(float(r[2]) for r in selected)}
        telemetry.append(row);(run/'business-tier-a-telemetry.json').write_text(json.dumps(telemetry)+'\n')
        assert row['seconds']<=180 and row['rssMiB']<4096,'Integrity runtime/resource gate failed'
        time.sleep(2)
    tap=(run/'business-tier-a-under-load.tap').read_text()
    spec=importlib.util.spec_from_file_location('tap_helper',ROOT/'scripts/acceptance/sales_analytics.py')
    verifier=importlib.util.module_from_spec(spec);spec.loader.exec_module(verifier)
    counts=verifier.tap_counts(tap,77)
    assert worker.returncode==0
    scope['verify_identity']();assert query(inventory)==before,'Fixture schemas not restored'
    (run/'business-tier-a-result.json').write_text(json.dumps({'pass':True,'counts':counts,'exit':worker.returncode,'schemaInventoryRestored':True,'identityReverified':True,'scope':'Unchanged canonical fixtures under real Tier A read soak; owner DB role on exact private Unix socket with all IP egress denied'},indent=2)+'\n')
    print('Tier A business under load PASS',json.dumps(counts),flush=True)
except Exception as error:
    (run/'business-tier-a-error.json').write_text(json.dumps({'error':str(error),'testsStarted':worker is not None})+'\n')
    if worker is not None and main_pid is not None:
        # Fail closed on a genuine under-load acceptance failure; preserve TAP and stop owned core safely.
        try:
            _,current_parent=app_identity();assert current_parent==main_pid
            os.kill(main_pid,signal.SIGTERM)
        except (ProcessLookupError,subprocess.CalledProcessError,AssertionError):pass
    raise
finally:
    if worker and worker.poll() is None:worker.terminate();worker.wait(timeout=15)
