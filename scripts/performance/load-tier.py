"""Complete fixed tier protocol, executed only inside the pinned fixture namespace."""
import concurrent.futures
import math
import threading
import urllib.error
from decimal import Decimal

protocol=seed_result['plan']['protocol']
assert protocol=={'clients':[1,5,10,25,50],'warmupSeconds':60,'measuredSeconds':300,'soakSeconds':1800,'recoverySeconds':60}
load_clients=[]
for index in range(50):
    jar=CookieJar()
    client=http.build_opener(http.ProxyHandler({}),NoRedirect(),http.HTTPCookieProcessor(jar))
    address='192.0.2.'+str(index+1)
    request=http.Request(url+'/api/login',data=json.dumps({'email':'load-'+str(index)+'@synthetic.invalid','password':login_pw}).encode(),headers={'Content-Type':'application/json','Origin':url,'X-Forwarded-For':address})
    with client.open(request,timeout=10) as response: session=json.load(response)
    assert session['user']['id']=='load-user-'+str(index) and session['csrfToken']
    load_clients.append({'address':address,'cookie':'; '.join(c.name+'='+c.value for c in jar)})
assert len({c['cookie'] for c in load_clients})==50
(run/('tier-'+letter+'-clients.json')).write_text(json.dumps({'users':50,'distinctSessions':50,'trustedLoopbackProxyContract':True})+'\n')

def load_sample(index):
    paths=['/api/sales-analytics?view=client','/api/sales-analytics?view=product','/api/accounting-settings','/api/receivables/configuration','/api/dashboard/metrics?view=operations']
    path=paths[index%5]
    if index%5<2: path+='&from='+seed_result['plan']['postingDay']+'&to='+seed_result['plan']['postingDay']+'&clientId=tier-client-'+str(index)
    client=load_clients[index];begin=time.monotonic()
    try:
        request=http.Request(url+path,headers={'Cookie':client['cookie'],'X-Forwarded-For':client['address'],'Origin':url})
        channel=http.build_opener(http.ProxyHandler({}),NoRedirect())
        with channel.open(request,timeout=10) as response: body=json.load(response);status=response.status
        valid=status==200
        if valid and index%5<2:
            valid=body['net'] is None and isinstance(body['rows'],list) and sum((Decimal(row['gross']) for row in body['rows']),Decimal(0))==Decimal(expected)
        return {'ms':(time.monotonic()-begin)*1000,'status':status,'timeout':False,'valid':valid}
    except urllib.error.HTTPError as error: return {'ms':(time.monotonic()-begin)*1000,'status':error.code,'timeout':False,'valid':False}
    except Exception as error:
        return {'ms':(time.monotonic()-begin)*1000,'status':0,'timeout':isinstance(error,(TimeoutError,socket.timeout)),'valid':False,'error':type(error).__name__}

stages=[];telemetry=[];load_stop=threading.Event();load_safety=threading.Event()
write_process=None;write_started=None
def monitor_load():
    try:
        while not load_stop.is_set():
            rows=[line.split() for line in sp.check_output(['/bin/ps','-axo','pid=,ppid=,%cpu=,rss='],text=True).splitlines()]
            family={app.pid,db_pid}
            if write_process: family.add(write_process.pid)
            for _ in range(4): family.update(int(row[0]) for row in rows if int(row[1]) in family)
            selected=[row for row in rows if int(row[0]) in family]
            dbstats=json.loads(query(own,"SELECT json_build_object('connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),'locksWaiting',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'),'deadlocks',deadlocks,'maxConnections',current_setting('max_connections')::int) FROM pg_stat_database WHERE datname=current_database();"))
            row={'at':time.time(),'rssMiB':sum(int(r[3]) for r in selected)/1024,'cpuPercentOneCore':sum(float(r[2]) for r in selected),'database':dbstats,'freeDiskBytes':shutil.disk_usage(base).free}
            telemetry.append(row);(run/('tier-'+letter+'-load-telemetry.json')).write_text(json.dumps(telemetry)+'\n')
            assert row['rssMiB']<4096 and row['freeDiskBytes']>2*1024**3 and dbstats['connections']<=.8*dbstats['maxConnections'] and dbstats['deadlocks']==0,'Tier load resource safety stop'
            if write_process:
                assert write_process.poll() in (None,0),'Business integrity suite failed under load'
                assert write_process.poll() is not None or time.monotonic()-write_started<=180,'Business integrity suite timed out under load'
            load_stop.wait(5)
    except Exception as error:
        (run/('tier-'+letter+'-load-monitor-error.json')).write_text(json.dumps({'error':str(error)})+'\n')
        load_safety.set()

load_thread=threading.Thread(target=monitor_load,daemon=True);load_thread.start()
def persist_load():
    (run/('tier-'+letter+'-load.json')).write_text(json.dumps({'stages':stages})+'\n')

try:
    plan=[(str(n),n,protocol['measuredSeconds'],protocol['warmupSeconds']) for n in protocol['clients']]
    plan += [('soak',50,protocol['soakSeconds'],0),('recovery',1,protocol['recoverySeconds'],0)]
    for label,concurrency,duration,warmup in plan:
        if letter=='B' and label=='soak':
            roster=['cash-bank.integration.test.js','purchase-accounting.integration.test.js','inventory-accounting.integration.test.js']
            with (run/'business-under-load.tap').open('x') as log:
                write_process=sp.Popen([*sandbox,node,'--test','--test-concurrency=1','--test-reporter=tap',*['test/'+name for name in roster]],cwd=src,env={**env,'ALNAWAA_TEST_DATABASE_URL':own},stdout=log,stderr=sp.STDOUT)
            write_started=time.monotonic()
        stage={'module':'tier-'+letter.lower()+'-'+label,'concurrency':concurrency,'durationSeconds':0,'samples':[]}
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
            for phase,seconds in [('warmup',warmup),('measured',duration)]:
                began=time.monotonic()
                while time.monotonic()-began<seconds:
                    batch=list(pool.map(load_sample,range(concurrency)))
                    if phase=='measured': stage['samples'].extend(batch)
                    if not all(row['status']==200 and row['valid'] for row in batch) or load_safety.is_set():
                        (run/('tier-'+letter+'-load-failure.json')).write_text(json.dumps({'label':label,'phase':phase,'batch':batch,'resourceGate':load_safety.is_set()})+'\n')
                        stage['durationSeconds']=time.monotonic()-began;stages.append(stage);persist_load()
                        raise AssertionError('Tier load gate failed; no retry')
                    time.sleep(2)
                if phase=='measured': stage['durationSeconds']=time.monotonic()-began
        stages.append(stage);persist_load()
        latencies=sorted(row['ms'] for row in stage['samples'])
        p95=latencies[math.ceil(len(latencies)*.95)-1];p99=latencies[math.ceil(len(latencies)*.99)-1]
        assert p95<=500 and p99<=1000,'Tier load latency acceptance failed; retain measured stage'
        print('TIER_LOAD',letter,label,'PASS',len(latencies),round(p95,2),flush=True)
    baseline=sorted(row['ms'] for row in stages[0]['samples']);recovery=sorted(row['ms'] for row in stages[-1]['samples'])
    quantile=lambda values:values[math.ceil(len(values)*.95)-1]
    assert quantile(recovery)<=1.2*quantile(baseline),'Tier recovery acceptance failed'
    end=telemetry[-1]['at'];last=[r['rssMiB'] for r in telemetry if r['at']>end-300];prior=[r['rssMiB'] for r in telemetry if end-600<r['at']<=end-300]
    assert last and prior and sum(last)/len(last)<=1.2*sum(prior)/len(prior),'Tier memory plateau acceptance failed'
    if write_process:
        assert write_process.wait(timeout=5)==0
        tap=(run/'business-under-load.tap').read_text().replace(owner_pw,'[REDACTED]').replace(actor_pw,'[REDACTED]')
        (run/'business-under-load.tap').write_text(tap)
        spec=importlib.util.spec_from_file_location('tap_verifier',src/'scripts/acceptance/sales_analytics.py')
        tap_helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(tap_helper)
        counts=tap_helper.tap_counts(tap,77)
        (run/'business-under-load-result.json').write_text(json.dumps(counts)+'\n')
    (run/('tier-'+letter+'-load-result.json')).write_text(json.dumps({'pass':True,'baselineP95':quantile(baseline),'recoveryP95':quantile(recovery),'memoryPlateau':True,'stages':7})+'\n')
finally:
    load_stop.set();load_thread.join(timeout=15);assert not load_thread.is_alive()
    if write_process and write_process.poll() is None: write_process.terminate();write_process.wait(timeout=15)
    if (run/'business-under-load.tap').exists():
        text=(run/'business-under-load.tap').read_text().replace(owner_pw,'[REDACTED]').replace(actor_pw,'[REDACTED]')
        (run/'business-under-load.tap').write_text(text)
