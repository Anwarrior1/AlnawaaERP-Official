"""Runs within the verified fresh PG18/HTTP fixture; no target fallback."""
import io
import math
import re
import zipfile
import xml.etree.ElementTree as ET
from decimal import Decimal

pdftext=next((p for p in (Path('/opt/homebrew/bin/pdftotext'),Path('/Users/macbook/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/poppler/poppler/bin/pdftotext')) if p.is_file()),None)
assert pdftext,'Existing local PDF text validator required'
financial_pattern=r'(?<!\d)-?\d+\.\d{3}(?!\d)'
export_reference={}

samples=[]
startups=[{'tier':'A','ms':(time.monotonic()-startup_begin)*1000,'scope':'process start through authenticated bootstrap and retained December preflight'}]

def checkpoint():
    (run/'tier-http.json').write_text(json.dumps({'samples':samples,'startups':startups})+'\n')

def measure(path,expected=None,artifact=None,report_data=None):
    begin=time.monotonic()
    try:
        with opener.open(http.Request(url+path),timeout=10) as response:
            raw=response.read();status=response.status;content_type=response.headers.get('Content-Type','')
    except Exception as error:
        samples.append({'tier':letter,'path':path.split('&reportVersion=')[0],'ms':(time.monotonic()-begin)*1000,'status':getattr(error,'code',0),'error':type(error).__name__})
        checkpoint()
        raise
    samples.append({'tier':letter,'path':path.split('&reportVersion=')[0],'ms':(time.monotonic()-begin)*1000,'bytes':len(raw),'status':status})
    rows=[line.split() for line in sp.check_output(['/bin/ps','-axo','pid=,ppid=,%cpu=,rss='],text=True).splitlines()]
    family={app.pid,db_pid}
    for _ in range(4): family.update(int(row[0]) for row in rows if int(row[1]) in family)
    selected=[row for row in rows if int(row[0]) in family]
    samples[-1].update(rssMiB=sum(int(row[3]) for row in selected)/1024,cpuPercentOneCore=sum(float(row[2]) for row in selected))
    checkpoint()
    assert samples[-1]['rssMiB']<4096,'Tier runtime memory safety stop'
    assert status==200
    if artifact:
        (run/artifact).write_bytes(raw)
        if artifact.endswith('.xlsx'):
            assert 'spreadsheetml' in content_type
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                assert z.testzip() is None
                tree=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
                grid=[[''.join(cell.itertext()) for cell in row] for row in tree.findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row')]
                for item in report_data['rows']:
                    cells=next(row for row in grid if row[0]==item['label'])
                    for offset,key in enumerate(('gross','discount','returns','adjustments'),1):
                        if item[key] is not None: assert Decimal(cells[offset])==Decimal(item[key])
                        else: assert not re.fullmatch(r'-?\d+(\.\d+)?',cells[offset])
                    assert item['net'] is None and not re.fullmatch(r'-?\d+(\.\d+)?',cells[-1])
                export_reference[(report_data['filters']['view'],locale)]=sorted(token for row in grid for cell in row for token in re.findall(financial_pattern,cell))
        else:
            assert raw.startswith(b'%PDF-') and content_type.startswith('application/pdf')
            text=sp.check_output(['/usr/bin/sandbox-exec','-p','(version 1)(allow default)(deny network*)',pdftext,run/artifact,'-'],text=True,env=env,timeout=10)
            (run/(artifact+'.txt')).write_text(text)
            assert sorted(re.findall(financial_pattern,text))==export_reference[(report_data['filters']['view'],locale)],'PDF/XLSX financial parity failed'
        return raw
    result=json.loads(raw)
    if expected is not None:
        assert result['net'] is None
        assert sum((Decimal(row['gross']) for row in result['rows']),Decimal(0))==Decimal(expected)
    return result

def start_process():
    global app
    begin=time.monotonic()
    with (run/('app-restart-'+secrets.token_hex(4)+'.log')).open('x') as log:
        app=sp.Popen([*sandbox,node,'server.js'],cwd=src,env=cfg,stdout=log,stderr=sp.STDOUT)
    for _ in range(100):
        assert app.poll() is None
        if {(p,a) for p,a in listeners() if a.endswith(':'+str(app_port))}=={(app.pid,f'127.0.0.1:{app_port}')}: break
        time.sleep(.2)
    else: raise AssertionError('Fresh process readiness failed')
    assert read('/api/health')['ok'] is True
    assert read('/api/login',{'email':email,'password':login_pw})['user']['role']=='Admin'
    assert 'salesAnalytics' in read('/api/bootstrap')['availableFeatures']
    startups.append({'tier':letter,'ms':(time.monotonic()-begin)*1000,'scope':'fresh ERP process plus authenticated bootstrap; existing DB/OS caches'})
    checkpoint()

def verify_baseline():
    groups={}
    for row in samples:
        if row['tier']!=letter: continue
        assert row['status']==200
        groups.setdefault(row['path'],[]).append(row['ms'])
    result=[]
    for path,values in groups.items():
        ordered=sorted(values);p95=ordered[math.ceil(len(ordered)*.95)-1];p99=ordered[math.ceil(len(ordered)*.99)-1]
        limit=5000 if '/export?' in path else 2000 if path.startswith('/api/sales-analytics?') else 500
        passed=len(values)>=20 and p95<=limit and (p99<=5000 if limit==2000 else p99<=1000 if limit==500 else True)
        result.append({'path':path,'samples':len(values),'p95Ms':p95,'p99Ms':p99,'targetP95Ms':limit,'pass':passed})
    boots=[row for row in startups if row['tier']==letter]
    valid=len(boots)==3 and all(row['ms']<=15000 for row in boots) and bool(result) and all(row['pass'] for row in result)
    (run/('tier-'+letter+'-baseline-result.json')).write_text(json.dumps({'pass':valid,'startups':boots,'endpoints':result})+'\n')
    assert valid,'Tier startup/API/export baseline failed; no escalation or retry'

for letter in ('A','B'):
    if letter=='B':
        app.terminate();app.wait(timeout=15)
        seed_tier('B')
        start_process()
    seed_result=json.loads((run/('tier-'+letter+'-seed.json')).read_text())
    expected=seed_result['plan']['clientGross']
    dates='&from='+seed_result['plan']['postingDay']+'&to='+seed_result['plan']['postingDay']+'&clientId=tier-client-0'
    for _ in range(2):
        app.terminate();app.wait(timeout=15)
        assert not any(addr.endswith(':'+str(app_port)) for _,addr in listeners())
        start_process()
    run_tier_program('analyze-tier.cjs',letter,'analysis',240)
    assert (run/('tier-'+letter+'-analysis.json')).is_file(),'Complete query/reload analysis required'
    for view in ('client','product'):
        report_path='/api/sales-analytics?view='+view+dates
        for _ in range(20):
            report=measure(report_path,expected)
            time.sleep(.5)
        for locale in ('en','ar'):
            for fmt in ('xlsx','pdf'):
                for export_index in range(20):
                    measure('/api/sales-analytics/export?view='+view+dates+'&format='+fmt+'&locale='+locale+'&reportVersion='+report['reportVersion'],expected,'tier-'+letter+'-'+view+'-'+locale+'-'+str(export_index)+'.'+fmt,report)
                    time.sleep(.5)
    for _ in range(20):
        measure('/api/dashboard/metrics?view=operations')
        first=measure('/api/sales-accounting/workflows')
        ids=[row['id'] for row in first['workflows']]
        assert len(ids)==100 and ids==sorted(ids) and first['nextCursor']==ids[-1]
        second=measure('/api/sales-accounting/workflows?cursor='+first['nextCursor'])
        following=[row['id'] for row in second['workflows']]
        assert len(following)==100 and following==sorted(following) and not set(ids)&set(following) and following[0]>ids[-1]
        time.sleep(.5)
    verify_baseline()
    exec(compile(checked_script('load-tier.py').read_text(),str(run/'load-tier.py'),'exec'),globals())
    run_tier_program('analyze-tier.cjs',letter,'postload',240,('--integrity-only',))
    assert json.loads((run/('tier-'+letter+'-postload-integrity.json')).read_text())['pass'] is True
    assert query(runtime,"SELECT NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR has_database_privilege(current_user,current_database(),'CREATE') OR has_database_privilege(current_user,current_database(),'TEMP') OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid)) FROM pg_roles WHERE rolname=current_user;")=='t'
    (run/'tier-http.json').write_text(json.dumps({'samples':samples,'startups':startups})+'\n')
    assert verify(ident,own)==ident['sql']
    print('TIER_HTTP',letter,'PASS',flush=True)
(run/'tier-completion.json').write_text(json.dumps({'tiers':['A','B'],'allMeasuredRequests200':True,'samples':len(samples),'startups':len(startups)})+'\n')
