#!/usr/bin/env python3
"""Reuse the identity-checked synthetic HTTP fixture in a new private run."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import sys
import tempfile
import textwrap

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path('/Users/macbook/Documents/AlnawaaERP-Acceptance/2026-12-27-sales-analytics-complete/owner-local-pause/preview-active')

SEED_SETUP = """
import shutil
def checked_script(name):
    path=ROOT/'scripts/performance'/name
    assert name in AUDIT_HASHES and hashlib.sha256(path.read_bytes()).hexdigest()==AUDIT_HASHES[name],'Audit source changed during run'
    return path
tier_env={'DATABASE_URL':own,'PREVIEW_DB':db,'PREVIEW_OWNER':owner,'PREVIEW_SCHEMA':schema,'PREVIEW_SYSID':sysid,'PERF_TIER_OUT':str(run),'PERF_TIER_DIAGNOSE':'true' if '--diagnose' in sys.argv else 'false'}
def run_tier_program(script,letter,label,budget,extra_args=()):
    assert verify(ident,own)==ident['sql']
    began=time.monotonic();telemetry=[]
    with (run/('tier-'+letter+'-'+label+'.log')).open('x') as log:
        values={**env,**tier_env}
        if script=='analyze-tier.cjs': values.update(DATABASE_URL=runtime,PREVIEW_OWNER=actor)
        worker=sp.Popen([*sandbox,node,checked_script(script),letter,*extra_args],cwd=src,env=values,stdout=log,stderr=sp.STDOUT)
        try:
            while worker.poll() is None:
                rows=[line.split() for line in sp.check_output(['/bin/ps','-axo','pid=,ppid=,%cpu=,rss='],text=True).splitlines()]
                family={worker.pid,db_pid}
                if app and app.poll() is None: family.add(app.pid)
                for _ in range(4): family.update(int(row[0]) for row in rows if int(row[1]) in family)
                selected=[row for row in rows if int(row[0]) in family]
                row={'seconds':time.monotonic()-began,'rssMiB':sum(int(r[3]) for r in selected)/1024,'cpuPercentOneCore':sum(float(r[2]) for r in selected),'freeDiskBytes':shutil.disk_usage(base).free}
                telemetry.append(row)
                (run/('tier-'+letter+'-'+label+'-telemetry.json')).write_text(json.dumps(telemetry))
                assert row['rssMiB']<4096 and row['freeDiskBytes']>2*1024**3,'Tier program resource safety stop'
                assert row['seconds']<budget,'Tier program time budget exhausted'
                time.sleep(5)
            assert worker.returncode==0,'Tier program failed; retain log and progress'
        finally:
            if worker.poll() is None: worker.terminate();worker.wait(timeout=15)
    assert verify(ident,own)==ident['sql']
def seed_tier(letter):
    run_tier_program('seed-tier.cjs',letter,'seed',3600 if letter=='A' else 18000)
    if tier_env['PERF_TIER_DIAGNOSE']=='true': raise SystemExit(0)
    assert json.loads((run/('tier-'+letter+'-seed.json')).read_text())['pass'] is True
seed_tier('A')
"""

def main():
    os.umask(0o077)
    run = Path('/private/tmp/erp-tier-compile-only') if '--check' in sys.argv else Path(tempfile.mkdtemp(prefix='tiers-', dir=ROOT/'docs/performance/runs'))
    print(run, flush=True)
    def excluded(directory, names):
        return {name for name in names if name in {'.git','graphify-out','node_modules','data','docs','.aws','.codex','.agents'} or name.startswith('.env')}
    source = (FIXTURE/'preview.py').read_text().replace("run = Path(__file__).resolve().parent", 'run = Path('+repr(str(run))+')')
    source = source.replace("digest=hashlib.scrypt(login_pw.encode(),salt=salt.encode(),n=32768,r=8,p=1,maxmem=64*1024*1024,dklen=32).hex()", "digest=call([node,'-e',\"const fs=require('node:fs'),c=require('node:crypto');const p=JSON.parse(fs.readFileSync(0,'utf8'));console.log(c.scryptSync(p.password,p.salt,32,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'))\"],sql=json.dumps({'password':login_pw,'salt':salt}),sandboxed=True)")
    source = source.replace("    raise SystemExit(app.wait())", textwrap.indent((ROOT/'scripts/performance/tier-workload.py').read_text(), '    '))
    users="""    for index in range(50):
        fixture['users'].append({'id':'load-user-'+str(index),'name':'Synthetic load user '+str(index),'email':'load-'+str(index)+'@synthetic.invalid','role':'Admin','status':'Active','createdAt':fixed,'salt':salt,'passwordHash':'scrypt$32768$8$1$'+digest})
"""
    needle="    (src/'data/database.json').write_text"
    assert source.count(needle)==1
    source=source.replace(needle,users+needle)
    needle="    spec=importlib.util.spec_from_file_location('existing_erp_runtime_grants'"
    assert source.count(needle)==1
    source=source.replace(needle,textwrap.indent(textwrap.dedent(SEED_SETUP),'    ')+needle)
    needle="    with (run/'app.log').open('x') as f:"
    assert source.count(needle)==1
    source=source.replace(needle,"    startup_begin=time.monotonic()\n"+needle)
    source=source.replace("    (run/'credentials.txt').write_text(f'Synthetic account, valid only for {url}/\\nEmail: {email}\\nPassword: {login_pw}\\n')", '')
    source=source.replace('to=2026-12-31','to=2026-12-08')
    compile(source,str(run/'fixture.py'),'exec')
    audit_hashes={name:hashlib.sha256((ROOT/'scripts/performance'/name).read_bytes()).hexdigest() for name in ('seed-tier.cjs','analyze-tier.cjs','tier-workload.py','load-tier.py','run-tiers.py')}
    if '--check' in sys.argv:
        print('Complete fixture template compiles without provisioning',flush=True)
        return
    (run/'audit-source-hashes.json').write_text(json.dumps(audit_hashes,indent=2)+'\n')
    namespace={'__file__':str(run/'fixture.py'),'__name__':'__main__','ROOT':ROOT,'AUDIT_HASHES':audit_hashes}
    try:
        shutil.copytree(ROOT,run/'candidate',ignore=excluded)
        shutil.copytree(ROOT/'node_modules',run/'candidate/node_modules',symlinks=True)
        shutil.copyfile(FIXTURE/'seed-preview.cjs',run/'seed-preview.cjs')
        exec(compile(source,str(run/'fixture.py'),'exec'),namespace)
    finally:
        # Keep generated synthetic DB files if fixture shutdown cannot be verified.
        stopped=run/'stopped.json'
        if stopped.exists() and all(json.loads(stopped.read_text()).values()):
            if namespace.get('shortsock') and namespace['shortsock'].is_dir():
                shutil.rmtree(namespace['shortsock'])
            shutil.rmtree(run/'candidate',ignore_errors=False)
            (run/'cleanup.json').write_text(json.dumps({'httpStopped':True,'postgresStopped':True,'socketDirectoryRemoved':not namespace['shortsock'].exists(),'candidateRemoved':not (run/'candidate').exists(),'protectedListenersUnchanged':{(p,a) for p,a in namespace['before'] if int(a.rsplit(':',1)[-1]) in namespace['protected']}=={(p,a) for p,a in namespace['listeners']() if int(a.rsplit(':',1)[-1]) in namespace['protected']}})+'\n')
            for path in run.glob('analytics-view-*'):
                shutil.rmtree(path)

if __name__=='__main__':
    main()
