"""Independent SELECT-only oracle for the explicitly pinned disposable tier cluster."""
from pathlib import Path
from decimal import Decimal
import json
import os
import re
import shlex
import subprocess
import sys
import time

ROOT=Path(__file__).resolve().parents[2]
run=Path(sys.argv[1]).resolve(strict=True)
assert run.parent==ROOT/'docs/performance/runs' and run.name.startswith('tiers-')
pin=json.loads((run/'preview-identity.json').read_text())
assert re.fullmatch('[a-f0-9]{10}',pin['run'])
expected=pin['sql'].split('|')
assert expected[0]=='alnawaa_regression_preview_'+pin['run']
data=Path(pin['data']).resolve(strict=True)
assert data.parent.parent==run and data.name=='db' and data.stat().st_uid==os.getuid()
pg=Path('/opt/homebrew/opt/postgresql@18/bin')
admin='preview_admin_'+pin['run'];owner='preview_owner_'+pin['run'];schema='preview_'+pin['run']
port=int(expected[4])
assert port>1024 and port not in {4280,4281,4282,5432,55460,55463,55474}
env={'PATH':str(pg)+':/usr/bin:/bin','HOME':str(data.parent/'home'),'PGSSLMODE':'disable','PGCONNECT_TIMEOUT':'3','LC_ALL':'C'}
records=json.loads((run/'independent-revenue-oracles.json').read_text())['observations'] if (run/'independent-revenue-oracles.json').exists() else []

def query(sql):
    fields=(data/'postmaster.pid').read_text().splitlines()
    assert int(fields[0])==pin['db_pid'] and int(fields[3])==port
    sock=Path(fields[4])
    assert sock.parent==Path('/private/tmp') and sock.name.startswith('analytics-') and sock.is_dir() and not sock.is_symlink()
    assert sock.stat().st_uid==os.getuid() and sock.stat().st_mode&0o077==0
    command=shlex.split(subprocess.check_output(['/bin/ps','-ww','-p',str(pin['db_pid']),'-o','command='],text=True))
    assert Path(command[0]).resolve()==(pg/'postgres').resolve() and command[command.index('-D')+1]==str(data)
    return subprocess.check_output([str(pg/'psql'),'-w','-XqAt','-v','ON_ERROR_STOP=1','-h',str(sock),'-p',str(port),'-U',admin,'-d',expected[0]],input=sql,text=True,env=env,timeout=20).strip()

def verify_identity():
    identity=query("SELECT current_database(),current_user,current_setting('cluster_name'),current_setting('server_version_num')::int/10000,current_setting('port')::int,(SELECT oid FROM pg_database WHERE datname=current_database()),(pg_control_system()).system_identifier;").split('|')
    assert identity==[expected[0],admin,*expected[2:]]

def read_json(name):
    try:return json.loads((run/name).read_text())
    except (FileNotFoundError,json.JSONDecodeError):return None

deadline=time.monotonic()+9*3600
try:
    tiers=[('A',10000)] if '--tier-a-only' in sys.argv else [('A',10000),('B',100000)]
    for tier,count in tiers:
        for phase in ('before-load','after-soak'):
            if any(row['tier']==tier and row['phase']==phase and row.get('pass') is True for row in records): continue
            while True:
                if read_json('cleanup.json') is not None:
                    raise RuntimeError('Fixture stopped before all independent observations completed')
                assert time.monotonic()<deadline,'Observer wait budget exhausted'
                seed=read_json('tier-'+tier+'-seed.json')
                stages=read_json('tier-'+tier+'-load.json')
                ready=seed and seed.get('pass') is True
                if phase=='after-soak': ready=ready and stages and any(s['module']=='tier-'+tier.lower()+'-soak' for s in stages['stages'])
                if ready:break
                time.sleep(1)
            verify_identity()
            sql='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL ROLE "'+owner+'"; SET LOCAL search_path TO "'+schema+'"; '+'''
SELECT json_build_object(
 'readOnly',current_setting('transaction_read_only')='on',
 'sales',(SELECT count(*) FROM "Sale" WHERE id LIKE 'tier-sale-%'),
 'sourceNominalTotal',(SELECT coalesce(sum(total),0)::text FROM "Sale" WHERE id LIKE 'tier-sale-%'),
 'lineNominalTotal',(SELECT coalesce(sum("lineTotal"),0)::text FROM "SaleItem" WHERE "saleId" LIKE 'tier-sale-%'),
 'postedSalesNet',(SELECT coalesce(sum(l.credit-l.debit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "SalesAccountingSettings" s ON s."companyId"=j."companyId" WHERE j.status='posted' AND l."accountId" IN(s."revenueAccountId",s."discountAccountId",s."returnsAccountId")),
 'ledgerDifference',(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted'),
 'saleClaims',(SELECT count(*) FROM "JournalSourceClaim" WHERE "sourceType"='sale'),
 'duplicateClaims',(SELECT count(*)-count(DISTINCT ("sourceType","sourceId")) FROM "JournalSourceClaim"),
 'stock',(SELECT sum(stock) FROM "Medicine" WHERE id LIKE 'tier-batch-%'));
COMMIT;
'''
            facts=json.loads(query(sql))
            assert facts['readOnly'] is True and facts['sales']==count
            assert Decimal(facts['sourceNominalTotal'])==Decimal(count)*5==Decimal(facts['lineNominalTotal'])
            assert Decimal(facts['postedSalesNet'])==Decimal(count)*5+Decimal('35.007')
            assert Decimal(facts['ledgerDifference'])==0 and facts['saleClaims']==count+2 and facts['duplicateClaims']==0
            assert facts['stock']==3000000-count*5
            records.append({'tier':tier,'phase':phase,'pass':True,'identityReverified':True,'facts':facts})
            (run/'independent-revenue-oracles.json').write_text(json.dumps({'observations':records},indent=2)+'\n')
            print('Independent revenue oracle',tier,phase,'PASS',flush=True)
    (run/'independent-revenue-oracles-result.json').write_text(json.dumps({'pass':True,'scope':[tier for tier,_ in tiers],'observations':len(records),'deferred':['B'] if len(tiers)==1 else []})+'\n')
except Exception as error:
    (run/'independent-revenue-oracles-error.json').write_text(json.dumps({'error':str(error),'completedObservations':len(records)})+'\n')
    raise
