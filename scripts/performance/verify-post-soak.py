"""Read-only final integrity check of one already verified run, before its cleanup."""
from pathlib import Path
import json
import os
import subprocess
import sys
import time

root=Path(__file__).resolve().parents[2]
run=Path(sys.argv[1]).resolve(strict=True)
assert run.parent==root/'docs/performance/runs'
identity=json.loads((run/'preview-identity.json').read_text())
socket_dir=Path(json.loads((run/'socket-identity.json').read_text())['directory'])
expected=identity['sql'].split('|')
assert expected[0]=='alnawaa_regression_preview_'+identity['run']
assert socket_dir.parent==Path('/private/tmp') and socket_dir.name.startswith('analytics-')
pg=Path('/opt/homebrew/opt/postgresql@18/bin')
port=int(expected[4]);admin='preview_admin_'+identity['run']
env={'PATH':str(pg)+':/usr/bin:/bin','HOME':str(Path(identity['data']).parent/'home'),'PGSSLMODE':'disable','PGCONNECT_TIMEOUT':'3','PGPASSFILE':'/dev/null'}

def sql(text):
    return subprocess.check_output([str(pg/'psql'),'-XqAt','-v','ON_ERROR_STOP=1','-h',str(socket_dir),'-p',str(port),'-U',admin,'-d',expected[0]],input=text,text=True,env=env).strip()

while True:
    if (run/'cleanup.json').exists():
        (run/'post-soak-integrity.json').write_text(json.dumps({'status':'BLOCKED','reason':'run stopped before soak completed'})+'\n')
        raise SystemExit(0)
    metrics=run/'metrics.json'
    if metrics.exists() and any(stage['module']=='mixed-soak' for stage in json.loads(metrics.read_text())['stages']): break
    time.sleep(5)

pid=int((Path(identity['data'])/'postmaster.pid').read_text().splitlines()[0])
assert pid==identity['db_pid']
import shlex
command=shlex.split(subprocess.check_output(['/bin/ps','-ww','-p',str(pid),'-o','command='],text=True))
assert Path(command[0]).resolve()==(pg/'postgres').resolve() and command[command.index('-D')+1]==identity['data']
pinned=sql("SELECT current_database(),current_user,current_setting('cluster_name'),current_setting('server_version_num')::int/10000,current_setting('port')::int,(SELECT oid FROM pg_database WHERE datname=current_database()),(pg_control_system()).system_identifier;").split('|')
assert pinned==[expected[0],admin,*expected[2:]]
schema='preview_'+identity['run']
query='SET search_path TO "'+schema+'"; '+'''
SELECT json_build_object(
 'sales',(SELECT count(*) FROM "Sale" s JOIN "Customer" c ON c.id=s."customerId" WHERE c.name='Synthetic load customer'),
 'soldQuantity',(SELECT coalesce(sum(i.quantity),0) FROM "SaleItem" i JOIN "Medicine" m ON m.id=i."medicineId" WHERE m.name='Synthetic batch'),
 'stock',(SELECT stock FROM "Medicine" WHERE name='Synthetic batch'),
 'duplicateInvoices',(SELECT count(*)-count(DISTINCT "invoiceNumber") FROM "Sale"),
 'claims',(SELECT count(*) FROM "JournalSourceClaim" WHERE "sourceType"='sale'),
 'duplicateClaims',(SELECT count(*)-count(DISTINCT ("sourceType","sourceId")) FROM "JournalSourceClaim"),
 'ledgerDifference',(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted'),
 'salesNet',(SELECT coalesce(sum(l.credit-l.debit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "SalesAccountingSettings" s ON s."companyId"=j."companyId" WHERE j.status='posted' AND l."accountId" IN(s."revenueAccountId",s."discountAccountId",s."returnsAccountId")));
'''
facts=json.loads(sql(query))
from decimal import Decimal
before=json.loads((run/'write-integrity.json').read_text())
accounting=json.loads((run/'accounting-integrity.json').read_text())
assert facts['sales']==before['committed'] and facts['soldQuantity']==before['committed'] and facts['stock']==20-before['committed']
assert facts['duplicateInvoices']==0 and facts['duplicateClaims']==0 and facts['claims']==accounting['ledger']['claims']
assert Decimal(facts['ledgerDifference'])==0 and Decimal(facts['salesNet'])==Decimal(accounting['expectedNet'])
(run/'post-soak-integrity.json').write_text(json.dumps({'status':'PASS','facts':facts,'identityReverified':True})+'\n')
print('Post-soak independent integrity PASS',flush=True)
