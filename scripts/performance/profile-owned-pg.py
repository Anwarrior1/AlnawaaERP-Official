"""One bounded read-only SQL activity profile of the existing pinned tier fixture."""
from pathlib import Path
import json
import sys
import time
import hashlib
from collections import Counter

root=Path(__file__).resolve().parents[2]
helper=root/'scripts/performance/verify-tier-oracles.py'
source=helper.read_text()
marker='deadline=time.monotonic()+9*3600'
assert source.count(marker)==1
scope={'__file__':str(helper),'__name__':'profile_only'}
exec(compile(source.split(marker)[0],str(helper),'exec'),scope)
scope['verify_identity']()
query=scope['query'];run=scope['run']
profile=run/'generation-sql-profile.json'
assert not profile.exists()
samples=[]
for _ in range(40):
    rows=json.loads(query("""SELECT coalesce(json_agg(json_build_object(
        'pid',pid,'state',state,'query',left(query,4000),
        'queryAgeMs',extract(epoch FROM clock_timestamp()-query_start)*1000,
        'transactionAgeMs',extract(epoch FROM clock_timestamp()-xact_start)*1000,
        'waitType',wait_event_type,'waitEvent',wait_event)), '[]'::json)
        FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()
        AND backend_type='client backend' AND usename=current_database()::text IS NOT TRUE
        AND state IN ('active','idle in transaction');"""))
    samples.append({'at':time.time(),'activity':rows})
    time.sleep(.5)
tables=json.loads(query("""SELECT coalesce(json_agg(row_to_json(t)),'[]'::json) FROM(
    SELECT schemaname,relname,n_live_tup,n_dead_tup,seq_scan,seq_tup_read,idx_scan
    FROM pg_stat_user_tables ORDER BY seq_tup_read DESC LIMIT 15)t;"""))
result={'helperSha256':hashlib.sha256(source.encode()).hexdigest(),'samples':samples,'tableStats':tables,'scope':'Sampling query age is not per-query latency; active samples are biased toward long statements. No SQL parameters or customer rows collected.'}
profile.write_text(json.dumps(result,indent=2)+'\n')
counts=Counter(row['query'] for sample in samples for row in sample['activity'] if row['state']=='active')
print(json.dumps({'samples':len(samples),'activeSignatures':[{'query':q[:180],'samples':n} for q,n in counts.most_common(5)],'highestSequentialReadTables':tables[:5]},default=str))
