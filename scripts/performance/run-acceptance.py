#!/usr/bin/env python3
"""Reuse the identity-checked synthetic HTTP fixture in a new private run."""
from pathlib import Path
import json
import os
import shutil
import tempfile
import textwrap

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path('/Users/macbook/Documents/AlnawaaERP-Acceptance/2026-12-27-sales-analytics-complete/owner-local-pause/preview-active')

def main():
    os.umask(0o077)
    run = Path(tempfile.mkdtemp(prefix='acceptance-', dir=ROOT/'docs/performance/runs'))
    print(run, flush=True)
    def excluded(directory, names):
        return {name for name in names if name in {'.git','graphify-out','node_modules','data','docs','.aws','.codex','.agents'} or name.startswith('.env')}
    source = (FIXTURE/'preview.py').read_text().replace("run = Path(__file__).resolve().parent", 'run = Path('+repr(str(run))+')')
    source = source.replace("digest=hashlib.scrypt(login_pw.encode(),salt=salt.encode(),n=32768,r=8,p=1,maxmem=64*1024*1024,dklen=32).hex()", "digest=call([node,'-e',\"const fs=require('node:fs'),c=require('node:crypto');const p=JSON.parse(fs.readFileSync(0,'utf8'));console.log(c.scryptSync(p.password,p.salt,32,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'))\"],sql=json.dumps({'password':login_pw,'salt':salt}),sandboxed=True)")
    source = source.replace("    raise SystemExit(app.wait())", textwrap.indent((ROOT/'scripts/performance/workload.py').read_text(), '    '))
    insert="""    for index in range(50):
        fixture['users'].append({'id':'load-user-'+str(index),'name':'Synthetic load user '+str(index),
            'email':'load-'+str(index)+'@synthetic.invalid','role':'Admin','status':'Active','createdAt':fixed,
            'salt':salt,'passwordHash':'scrypt$32768$8$1$'+digest})
"""
    source=source.replace("    (src/'data/database.json').write_text",insert+"    (src/'data/database.json').write_text")
    source=source.replace("    (run/'credentials.txt').write_text(f'Synthetic account, valid only for {url}/\\nEmail: {email}\\nPassword: {login_pw}\\n')", '')
    compile(source,str(run/'fixture.py'),'exec')
    namespace={'__file__':str(run/'fixture.py'),'__name__':'__main__','ROOT':ROOT}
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
