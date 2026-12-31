"""Executed inside the fresh synthetic fixture namespace. No standalone target fallback."""
import concurrent.futures
import threading
import urllib.error
import shutil

assert verify(ident, own) == ident['sql']
(run/'socket-identity.json').write_text(json.dumps({'directory':str(shortsock),'createdByRun':True})+'\n')
clients=[]

def make_client(index):
    jar=CookieJar()
    client=http.build_opener(http.ProxyHandler({}),NoRedirect(),http.HTTPCookieProcessor(jar))
    address='192.0.2.'+str(index+1)
    credentials={'email':'load-'+str(index)+'@synthetic.invalid','password':login_pw}
    req=http.Request(url+'/api/login',data=json.dumps(credentials).encode(),headers={
        'Content-Type':'application/json','Origin':url,'X-Forwarded-For':address})
    with client.open(req,timeout=10) as response: session=json.load(response)
    assert session['user']['id']=='load-user-'+str(index)
    cookie='; '.join(c.name+'='+c.value for c in jar)
    assert cookie and session['csrfToken']
    return {'address':address,'cookie':cookie,'csrf':session['csrfToken']}

for index in range(50): clients.append(make_client(index))
assert len({client['cookie'] for client in clients})==50
(run/'client-identities.json').write_text(json.dumps({'users':50,'distinctSessions':50,'trustedLoopbackForwarding':True,'addressRange':'192.0.2.1-50'})+'\n')

def exchange(client,path,body=None,key=None):
    assert path.startswith('/api/') and not path.startswith('//')
    headers={'Cookie':client['cookie'],'X-Forwarded-For':client['address'],'Origin':url}
    if body is not None: headers.update({'Content-Type':'application/json','X-CSRF-Token':client['csrf'],'Idempotency-Key':key or secrets.token_hex(16)})
    request=http.Request(url+path,data=None if body is None else json.dumps(body).encode(),headers=headers)
    begin=time.monotonic()
    opener_local=http.build_opener(http.ProxyHandler({}),NoRedirect())
    try:
        with opener_local.open(request,timeout=10) as response:
            data=json.load(response)
            return response.status,data,(time.monotonic()-begin)*1000
    except urllib.error.HTTPError as error:
        return error.code,json.load(error),(time.monotonic()-begin)*1000

# Prove the actual loopback proxy contract keeps budgets independent.
probe=dict(clients[0],address='192.0.2.200')
for index in range(241):
    status,_,_=exchange(probe,'/api/me')
    if status==429: break
assert status==429
assert exchange(dict(clients[1],address='192.0.2.201'),'/api/me')[0]==200
(run/'limiter-contract.json').write_text(json.dumps({'exhaustedClientRejected':True,'independentClientAccepted':True,'controlsUnchanged':True})+'\n')

stop_monitor=threading.Event(); safety=threading.Event(); telemetry=[]

def monitor():
    try:
        while not stop_monitor.is_set():
            raw=sp.check_output(['/bin/ps','-axo','pid=,ppid=,%cpu=,rss='],text=True)
            rows=[line.split() for line in raw.splitlines()]
            family={db_pid,app.pid}
            for _ in range(4): family.update(int(row[0]) for row in rows if int(row[1]) in family)
            selected=[row for row in rows if int(row[0]) in family]
            cpu=sum(float(row[2]) for row in selected); rss=sum(int(row[3]) for row in selected)
            dbstats=json.loads(query(own,"SELECT json_build_object('connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),'locksWaiting',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'),'deadlocks',deadlocks,'maxConnections',current_setting('max_connections')::int) FROM pg_stat_database WHERE datname=current_database();"))
            record={'at':time.time(),'cpuPercentOneCore':cpu,'rssKiB':rss,'database':dbstats,'freeDiskBytes':shutil.disk_usage(base).free}
            telemetry.append(record)
            (run/'telemetry.json').write_text(json.dumps(telemetry)+'\n')
            if rss>4*1024*1024 or dbstats['connections']>0.8*dbstats['maxConnections'] or dbstats['deadlocks']>0 or record['freeDiskBytes']<2*1024**3:
                safety.set(); return
            stop_monitor.wait(5)
    except Exception as error:
        (run/'monitor-error.json').write_text(json.dumps({'error':type(error).__name__})+'\n')
        safety.set()

thread=threading.Thread(target=monitor,daemon=True);thread.start()
baseline_path=ROOT/'docs/performance/runs/acceptance-837vpwcb/metrics.json'
metrics=json.loads(baseline_path.read_text())['stages']
assert len(metrics)==1 and metrics[0]['module']=='mixed-1' and all(row['status']==200 for row in metrics[0]['samples'])
(run/'baseline-reference.json').write_text(json.dumps({'source':str(baseline_path),'measuredStageReused':'mixed-1'})+'\n')
expected_net='35.007'
paths=['/api/sales-analytics?view=client&from=2026-12-01&to=2026-12-31','/api/sales-analytics?view=product&from=2026-12-01&to=2026-12-31','/api/accounting-settings','/api/receivables/configuration','/api/dashboard/metrics?view=operations']

def sample(index):
    started=time.monotonic()
    try:
        status,data,ms=exchange(clients[index],paths[index%len(paths)])
        if status==200 and index%len(paths)==0: assert data['net']==expected_net
        return {'ms':ms,'status':status,'timeout':False}
    except (TimeoutError,socket.timeout): return {'ms':(time.monotonic()-started)*1000,'status':0,'timeout':True}

try:
    # Concurrent operational writes retain original request keys for exact replay.
    status,supplier,_=exchange(clients[0],'/api/suppliers',{'name':'Synthetic load supplier','phone':'0000'})
    assert status==201,(status,supplier.get('error'))
    supplier_id=supplier['supplier']['id']
    status,customer,_=exchange(clients[0],'/api/customers',{'name':'Synthetic load customer','phone':'0000'})
    assert status==201,(status,customer.get('error'))
    customer_id=customer['customer']['id']
    status,medicine,_=exchange(clients[0],'/api/medicines',{'name':'Synthetic batch','sku':'PERF-ONE','category':'Synthetic','batch':'PERF-BATCH','supplierId':supplier_id,'stock':20,'cost':'1.000','price':'1.000','expiry':'2028-12-31'})
    assert status==201,(status,medicine.get('error'))
    medicine_id=medicine['medicine']['id']
    body={'customerId':customer_id,'date':'2026-12-15','dueDate':'2026-12-31','paymentMethod':'Credit / On Account','items':[{'medicineId':medicine_id,'quantity':1,'unitPrice':'1.000'}],'bonusItems':[],'deliveryStatus':'Ready','initialPaymentAmount':'0'}
    keys=[secrets.token_hex(16) for _ in range(25)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=25) as pool:
        outcomes=list(pool.map(lambda i:exchange(clients[i],'/api/sales',body,keys[i]),range(25)))
    assert all(item[0] in (201,409) for item in outcomes),[(s,d.get('error')) for s,d,_ in outcomes if s not in (201,409)]
    winners=[i for i,item in enumerate(outcomes) if item[0]==201]
    assert winners
    for i in winners:
        status,replay,_=exchange(clients[i],'/api/sales',body,keys[i])
        assert status==201 and replay['sale']['id']==outcomes[i][1]['sale']['id']
    assert all(__import__('re').fullmatch('[A-Za-z][A-Za-z0-9_-]*', value) for value in (medicine_id,customer_id))
    facts=json.loads(query(own,'SET search_path TO "'+schema+'"; SELECT json_build_object(\'stock\',(SELECT stock FROM "Medicine" WHERE id=\''+medicine_id+'\'),\'sales\',(SELECT count(*) FROM "Sale" WHERE "customerId"=\''+customer_id+'\'),\'duplicates\',(SELECT count(*)-count(DISTINCT "invoiceNumber") FROM "Sale"));'))
    assert facts['sales']==len(winners) and facts['stock']==20-len(winners) and facts['duplicates']==0,facts
    (run/'write-integrity.json').write_text(json.dumps({'attempts':25,'committed':len(winners),'conflicts':25-len(winners),'replaySingleEffect':True,'inventory':facts})+'\n')

    # Post independent canonical invoices through authenticated normal workflow routes.
    def account_sale(i):
        sale_id=outcomes[i][1]['sale']['id']
        status,draft,_=exchange(clients[0],'/api/sales-accounting/invoices',{'saleId':sale_id,'mode':'credit','recognitionDate':'2026-12-15','description':'Synthetic load recognition','discountAmount':'0.000'})
        if status==409: return {'saleId':sale_id,'posted':False,'conflict':True}
        assert status==201,(status,draft.get('error'))
        row=draft['workflow']
        status,approval,_=exchange(clients[1],'/api/sales-accounting/workflows/'+row['id']+'/approve',{'expectedRevision':row['revision'],'reason':'Independent synthetic load approval'})
        if status==409: return {'saleId':sale_id,'posted':False,'conflict':True}
        assert status==200,(status,approval.get('error'))
        status,posting,_=exchange(clients[0],'/api/sales-accounting/workflows/'+row['id']+'/post',{'expectedRevision':approval['workflow']['revision']})
        assert status in (200,409),(status,posting.get('error'))
        return {'saleId':sale_id,'posted':status==200,'conflict':status==409}
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        financial=list(pool.map(account_sale,winners))
    posted=sum(item['posted'] for item in financial)
    assert posted>0,financial
    from decimal import Decimal
    expected_net=format(Decimal('35.007')+posted,'.3f')
    reconciliation=json.loads(query(own,'SET search_path TO "'+schema+'"; SELECT json_build_object(\'difference\',(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status=\'posted\'),\'claims\',(SELECT count(*) FROM "JournalSourceClaim" WHERE "sourceType"=\'sale\'),\'duplicateClaims\',(SELECT count(*)-count(DISTINCT ("sourceType","sourceId")) FROM "JournalSourceClaim"));'))
    assert Decimal(reconciliation['difference'])==0 and reconciliation['claims']==2+posted and reconciliation['duplicateClaims']==0,reconciliation
    (run/'accounting-integrity.json').write_text(json.dumps({'posted':posted,'expectedNet':expected_net,'workflows':financial,'ledger':reconciliation})+'\n')

    for index,path in enumerate(paths):
        status,data,_=exchange(clients[index],path)
        assert status==200,(path,status,data.get('error'))
    (run/'endpoint-preflight.json').write_text(json.dumps({'paths':paths,'all200':True})+'\n')

    # Recorded protocol is sixty-second warmup plus five measured minutes per stage.
    for label,concurrency,duration in [(str(n),n,300) for n in (5,10,25,50)]+[('soak',50,1800),('recovery',1,60)]:
        assert not safety.is_set(),'Resource/monitor safety gate failed'
        if label.isdigit():
            warm_until=time.monotonic()+60
            with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
                while time.monotonic()<warm_until:
                    results=list(pool.map(sample,range(concurrency)))
                    assert all(item['status']==200 for item in results),results
                    assert not safety.is_set()
                    time.sleep(2)
        samples=[]; begin=time.monotonic()
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
            while time.monotonic()-begin<duration:
                batch=list(pool.map(sample,range(concurrency)));samples.extend(batch)
                assert all(item['status']==200 for item in batch),batch
                assert not safety.is_set(),'Resource/monitor safety gate failed'
                time.sleep(2)
        metrics.append({'module':'mixed-'+label,'concurrency':concurrency,'durationSeconds':time.monotonic()-begin,'samples':samples})
        (run/'metrics.json').write_text(json.dumps({'stages':metrics})+'\n')
        print('PERFORMANCE_STAGE',label,'PASS',len(samples),flush=True)
    baseline=sorted(item['ms'] for item in metrics[0]['samples'])
    recovery=sorted(item['ms'] for item in metrics[-1]['samples'])
    p95=lambda values:values[max(0,__import__('math').ceil(len(values)*.95)-1)]
    assert p95(recovery)<=1.2*p95(baseline),'Recovery P95 exceeded target'
    (run/'recovery.json').write_text(json.dumps({'baselineP95':p95(baseline),'recoveryP95':p95(recovery),'pass':True})+'\n')
finally:
    stop_monitor.set();thread.join(timeout=15)
    assert not thread.is_alive()
