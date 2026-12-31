#!/usr/bin/env python3
"""Sales Analytics's direct PostgreSQL fixture; no HTTP, Docker, Preview, or B5."""
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import shlex
import shutil
import socket
import subprocess
import sys
from urllib.parse import urlsplit

BIN = Path('/opt/homebrew/opt/postgresql@18/bin')
OUT = Path.cwd() / 'docs' / 'sales-analytics-runtime-evidence'
SCOPED = ('sales-analytics.integration.test.js', 'sales-analytics-feature.integration.test.js')
EXPECTED_TESTS = 2
PROTECTED = {4280, 4281, 4282, 5432, 55460, 55463, 55474}
IDENTITY_SQL = "SELECT current_database(),current_user,current_setting('cluster_name'),current_setting('server_version_num')::int/10000,inet_server_port(),(select oid from pg_database where datname=current_database()),(pg_control_system()).system_identifier;"
ROLES_SQL = "SELECT NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR has_database_privilege(current_user,current_database(),'CREATE') OR has_database_privilege(current_user,current_database(),'TEMP') OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid)) FROM pg_roles WHERE rolname=current_user;"

def cap(args, **kw):
    return subprocess.check_output([str(a) for a in args], text=True, **kw).strip()

def listeners():
    r = subprocess.run(['/usr/sbin/lsof','-nP','-a','-iTCP','-sTCP:LISTEN','-Fpn'],text=True,capture_output=True)
    assert r.returncode in (0,1) and not r.stderr, r.stderr
    rows=[]
    for s in r.stdout.splitlines():
        if s.startswith('p'): pid=int(s[1:])
        elif s.startswith('n'):
            m=re.search(r':(\d+)$',s)
            if m: rows.append((pid,s[1:],int(m[1])))
    return sorted(rows)

def query(url, sql):
    u=urlsplit(url)
    assert (u.scheme,u.hostname,u.port)==('postgresql','127.0.0.1',int(os.environ['PHASE7_PORT']))
    assert u.path=='/'+os.environ['PHASE7_DB'] and not u.query
    assert u.username in {os.environ['PHASE7_OWNER'],os.environ['PHASE7_APP']}
    line = cap([BIN/'psql','-XqAt','-v','ON_ERROR_STOP=1','-h',u.hostname,'-p',u.port,'-U',u.username,'-d',u.path[1:]],input=sql,env={**os.environ,'LC_ALL':'C','PGPASSWORD':u.password,'PGSSLMODE':'disable','PGCONNECT_TIMEOUT':'3'})
    # Existing ACL grant transaction prints set_config's value; callers ignore it.
    return line

def verified(identity,url,*,host_process=False):
    directory=Path(identity['data'])
    assert directory.is_dir() and not directory.is_symlink()
    pid=int((directory/'postmaster.pid').read_text().splitlines()[0]); port=identity['port']
    assert pid==identity['pid']
    assert [(p,h) for p,h,n in listeners() if n==port]==[(pid,f'127.0.0.1:{port}')]
    if host_process:
        argv=shlex.split(cap(['/bin/ps','-ww','-p',pid,'-o','command=']))
        assert argv and Path(argv[0]).resolve()==(BIN/'postgres').resolve() and '-D' in argv and Path(argv[argv.index('-D')+1]).resolve()==directory.resolve(), argv
    assert Path(query(url,'SHOW data_directory;')).resolve()==directory.resolve()
    return query(url,IDENTITY_SQL)

def adapter():
    assert len(sys.argv)==4 and Path(sys.argv[1]).resolve()==Path.cwd()/'scripts/acceptance/run.py'
    action,schema=sys.argv[2:]; assert action in ('verify-fixture','grant-runtime')
    assert re.fullmatch(r'(?:capabilities|write_diag|phase6_acceptance)_[a-f0-9]{20}',schema), schema
    path=Path(os.environ['ALNAWAA_ACCEPTANCE_IDENTITY']); identity=json.loads(path.read_text())
    assert int(os.environ['PHASE7_PORT'])==identity['port']
    spec=importlib.util.spec_from_file_location('original_acceptance',sys.argv[1]); assert spec and spec.loader
    m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    m.pg=query
    m.fixture_gate(schema,action=='grant-runtime',verified)
    with (path.parent/'phase7-gates.jsonl').open('a') as f: f.write(json.dumps({'action':action,'schema':schema,'verified':True})+'\n')

def tap_counts(tap, expected):
    assert expected > 0
    pairs = re.findall(r'^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$', tap, re.M)
    assert len(pairs) == 6 and len({key for key, _ in pairs}) == 6
    counts = {key: int(value) for key, value in pairs}
    assert counts['tests'] == expected and counts['pass'] == expected
    assert all(counts[key] == 0 for key in ('fail','cancelled','skipped','todo'))
    return counts

def main(candidate):
    os.umask(0o077)
    OUT.mkdir(parents=True, exist_ok=True)
    stage=OUT/('sales-pg-'+secrets.token_hex(4)); stage.mkdir(mode=0o700)
    print(stage,flush=True)
    tmp=Path(os.environ['TMPDIR']).resolve(); scratch=Path(__import__('tempfile').mkdtemp(prefix='alnawaa-phase7-',dir=tmp)); data=scratch/'pg'; home=scratch/'home'; home.mkdir(mode=0o700)
    sock=Path(__import__('tempfile').mkdtemp(prefix='p7s-',dir='/private/tmp'))
    ident=secrets.token_hex(6); db='alnawaa_regression_sales_'+ident; owner='sales_owner_'+ident; app='sales_app_'+ident; admin='sales_admin_'+ident
    before=listeners(); blocked=PROTECTED|{n for _,_,n in before}
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); port=s.getsockname()[1]; assert port not in blocked
        with socket.socket() as h:
            h.bind(('127.0.0.1',0)); http_port=h.getsockname()[1]; assert http_port not in blocked and http_port!=port
    paths={'PATH':str(BIN)+':'+os.environ['PATH'],'HOME':str(home),'TMPDIR':str(scratch),'LC_ALL':'C','NODE_ENV':'test'}
    pgctl=BIN/'pg_ctl'; started=False; identity=None
    def local(sql):
        return cap([BIN/'psql','-XqAt','-v','ON_ERROR_STOP=1','-h',sock,'-p',port,'-U',admin,'-d','postgres'],env=paths,input=sql)
    try:
        cap([BIN/'initdb','-D',data,'-U',admin,'--auth-local=trust','--auth-host=scram-sha-256','--no-locale','-E','UTF8'],env=paths)
        flag=f'-h 127.0.0.1 -p {port} -k {sock} -c unix_socket_permissions=0700 -c cluster_name=p7_{ident} -c log_statement=none'
        cap([pgctl,'-D',data,'-l',stage/'postgres.log','-o',flag,'-w','start'],env=paths); started=True
        pid=int((data/'postmaster.pid').read_text().splitlines()[0]); assert [(p,h) for p,h,n in listeners() if n==port]==[(pid,f'127.0.0.1:{port}')]
        sysid=local('select (pg_control_system()).system_identifier;'); assert sysid.isdecimal()
        a,b=secrets.token_hex(24),secrets.token_hex(24)
        local(f"CREATE ROLE {owner} LOGIN PASSWORD '{a}'; CREATE ROLE {app} LOGIN PASSWORD '{b}';\nCREATE DATABASE {db} OWNER {owner};\nREVOKE ALL ON DATABASE {db} FROM PUBLIC; GRANT CONNECT ON DATABASE {db} TO {app}; GRANT pg_read_all_settings TO {owner};")
        cap([BIN/'psql','-XqAt','-v','ON_ERROR_STOP=1','-h',sock,'-p',port,'-U',admin,'-d',db],input=f'GRANT EXECUTE ON FUNCTION pg_control_system() TO {owner};',env=paths)
        oid=local(f"select oid from pg_database where datname='{db}';")
        owner_url=f'postgresql://{owner}:{a}@127.0.0.1:{port}/{db}'; runtime_url=f'postgresql://{app}:{b}@127.0.0.1:{port}/{db}'
        os.environ.update(PHASE7_PORT=str(port),PHASE7_DB=db,PHASE7_OWNER=owner,PHASE7_APP=app)
        identity={'data':str(data),'port':port,'pid':pid,'run':ident,'sql':f'{db}|{owner}|p7_{ident}|18|{port}|{oid}|{sysid}'}
        # All queries to the ephemeral port follow a listener + process check.
        assert verified(identity,owner_url,host_process=True)==identity['sql']
        role_gate=query(runtime_url,ROLES_SQL)
        assert role_gate=='t', role_gate
        (stage/'identity.json').write_text(json.dumps(identity,indent=2)+'\n')
        inventory="select coalesce(string_agg(nspname,',' order by nspname),'') from pg_namespace where nspname not like 'pg_%' and nspname!='information_schema';"
        assert query(owner_url,inventory)=='public'
        policy='(version 1)(allow default)(deny network-outbound)'+f'(allow network-outbound (remote ip "localhost:{port}"))'
        sandbox=['/usr/bin/sandbox-exec','-p',policy]; python=Path(sys.executable).resolve(); node=shutil.which('node'); assert node
        # Check the confinement semantics against a run-owned dummy prohibited endpoint, not actual protected services.
        with socket.socket() as dummy:
            dummy.bind(('127.0.0.1',0)); dummy.listen(1); deny_port=dummy.getsockname()[1]
            assert deny_port not in (port,http_port)
            cap([*sandbox,python,'-c',"import socket,sys; socket.create_connection(('127.0.0.1',int(sys.argv[1])),timeout=1).close();\ntry: socket.create_connection(('127.0.0.1',int(sys.argv[2])),timeout=1)\nexcept PermissionError: pass\nelse: raise SystemExit('containment failed')",port,deny_port],env=paths)
        env={**paths,'ALNAWAA_TEST_DATABASE_URL':owner_url,'ALNAWAA_TEST_DATABASE_SYSTEM_ID':sysid}
        with (stage/'focused.tap').open('x') as log:
            cp=subprocess.run([*sandbox,node,'--test','--test-concurrency=1','--test-reporter=tap',*(f'test/{name}' for name in SCOPED)],cwd=candidate,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=180)
        tap=(stage/'focused.tap').read_text().replace(a,'[REDACTED]').replace(b,'[REDACTED]'); (stage/'focused.tap').write_text(tap)
        counts={key:int(value) for key,value in re.findall(r'^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$',tap,re.M)}
        after=verified(identity,owner_url,host_process=True)==identity['sql'] and query(owner_url,inventory)=='public'
        gates=[json.loads(l) for l in (stage/'phase7-gates.jsonl').read_text().splitlines()] if (stage/'phase7-gates.jsonl').exists() else []
        (stage/'result.json').write_text(json.dumps({'roster':SCOPED,'expectedTests':EXPECTED_TESTS,'counts':counts,'exit':cp.returncode,'fixtureInventoryRestored':after,'gates':gates},indent=2)+'\n')
        tap_counts(tap, EXPECTED_TESTS)
        assert cp.returncode==0 and counts.get('tests',0)==EXPECTED_TESTS and counts['tests']==counts['pass'] and all(counts.get(k)==0 for k in ('fail','cancelled','skipped','todo')) and after
        print(json.dumps(counts),flush=True)
    finally:
        if started:
            cap([pgctl,'-D',data,'-m','fast','-w','stop'],env=paths)
            assert all(n!=port for _,_,n in listeners())
        shutil.rmtree(sock); shutil.rmtree(scratch)
        (stage/'cleanup.json').write_text(json.dumps({'stopped':started,'scratchRemoved':not scratch.exists(),'protectedUnchanged':[r for r in before if r[2] in PROTECTED]==[r for r in listeners() if r[2] in PROTECTED]},indent=2)+'\n')

if __name__=='__main__':
    if sys.argv[1]=='--adapter':
        sys.argv.pop(1)
        adapter()
    else:
        main(Path(sys.argv[1]).resolve(strict=True))
