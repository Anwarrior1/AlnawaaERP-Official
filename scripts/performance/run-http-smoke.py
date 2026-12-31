#!/usr/bin/env python3
"""Reuse the identity-checked synthetic HTTP fixture in a new private run."""
from pathlib import Path
import json
import os
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path('/Users/macbook/Documents/AlnawaaERP-Acceptance/2026-12-27-sales-analytics-complete/owner-local-pause/preview-active')

def main():
    os.umask(0o077)
    run = Path(tempfile.mkdtemp(prefix='http-smoke-', dir=ROOT/'docs/performance/runs'))
    print(run, flush=True)
    def excluded(directory, names):
        return {name for name in names if name in {'.git','graphify-out','node_modules','data','docs','.aws','.codex','.agents'} or name.startswith('.env')}
    source = (FIXTURE/'preview.py').read_text().replace("run = Path(__file__).resolve().parent", 'run = Path('+repr(str(run))+')')
    source = source.replace("digest=hashlib.scrypt(login_pw.encode(),salt=salt.encode(),n=32768,r=8,p=1,maxmem=64*1024*1024,dklen=32).hex()", "digest=call([node,'-e',\"const fs=require('node:fs'),c=require('node:crypto');const p=JSON.parse(fs.readFileSync(0,'utf8'));console.log(c.scryptSync(p.password,p.salt,32,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'))\"],sql=json.dumps({'password':login_pw,'salt':salt}),sandboxed=True)")
    source = source.replace("    raise SystemExit(app.wait())", '''    import concurrent.futures
    metrics=[]
    endpoints=['/api/sales-analytics?view=client&from=2026-12-01&to=2026-12-31','/api/sales-analytics?view=product&from=2026-12-01&to=2026-12-31']
    jar=next(h.cookiejar for h in opener.handlers if isinstance(h,http.HTTPCookieProcessor))
    cookie='; '.join(c.name+'='+c.value for c in jar)
    def request_once(index):
        begin=time.monotonic()
        try:
            request=http.Request(url+endpoints[index%2],headers={'Cookie':cookie})
            client=http.build_opener(http.ProxyHandler({}),NoRedirect())
            with client.open(request,timeout=10) as response:
                data=json.load(response)
                assert data.get('rows') is not None
                return {'ms':(time.monotonic()-begin)*1000,'status':response.status,'timeout':False}
        except http.HTTPError as error:
            return {'ms':(time.monotonic()-begin)*1000,'status':error.code,'timeout':False}
        except (TimeoutError, socket.timeout):
            return {'ms':(time.monotonic()-begin)*1000,'status':0,'timeout':True}
    for concurrency in (1,5,10,25,50):
        samples=[]; begin=time.monotonic()
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
            for tick in range(10):
                batch=list(pool.map(request_once,range(concurrency)))
                samples.extend(batch)
                if any(sample['status']!=200 for sample in batch): break
                time.sleep(1)
        metrics.append({'module':'http-analytics-single-client-identity','concurrency':concurrency,'durationSeconds':time.monotonic()-begin,'samples':samples})
        (run/'metrics.json').write_text(json.dumps({'stages':metrics})+'\\n')
        if any(sample['status']!=200 for sample in samples): break
    assert verify(ident,own)==ident['sql']
    (run/'http-result.json').write_text(json.dumps({'startupAndLogin':'PASS','initialNet':'35.007','fixture':'two synthetic posted invoices','throttlesPreserved':True})+'\\n')''')
    source=source.replace("    (run/'credentials.txt').write_text(f'Synthetic account, valid only for {url}/\\nEmail: {email}\\nPassword: {login_pw}\\n')", '')
    namespace={'__file__':str(run/'fixture.py'),'__name__':'__main__'}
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
            for path in run.glob('analytics-view-*'):
                shutil.rmtree(path)

if __name__=='__main__':
    main()
