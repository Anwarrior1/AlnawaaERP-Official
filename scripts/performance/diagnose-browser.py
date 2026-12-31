"""One confined startup probe, retaining Chrome stderr. No ERP login or page request."""
from pathlib import Path
import json
import os
import re
import subprocess
import sys

run=Path(sys.argv[1]).resolve(strict=True)
root=Path(__file__).resolve().parents[2]
assert run.parent==root/'docs/performance/runs'
identity=json.loads((run/'ready.json').read_text())
wrapper=(run/'chrome-confined.sh').read_text()
http_port=int(re.search(r'localhost:(\d+)',wrapper).group(1))
devtools_port=int(re.findall(r'remote-debugging-port=(\d+)',wrapper)[-1])
assert identity['url']=='http://127.0.0.1:'+str(http_port)+'/'
assert not {http_port,devtools_port}&{4280,4281,4282,5432,55460,55463,55474}
probe=run/'chrome-diagnostic.sh'
errorlog=run/'chrome-stderr.log'
probe.write_text(wrapper.replace('os.execv(',"fd=os.open("+repr(str(errorlog))+",os.O_CREAT|os.O_WRONLY|os.O_EXCL,0o600)\nos.dup2(fd,2)\nos.close(fd)\nos.execv("))
probe.chmod(0o700)
base=next(run.glob('analytics-view-*'))
policy=f'(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:{http_port}"))(allow network-outbound (remote ip "localhost:{devtools_port}"))'
code="const h=require('./test/helpers/headless-chrome'); h.startChrome().then(async b=>{await b.close();console.log('Chrome startup PASS')}).catch(e=>{console.log(e.message);process.exitCode=1})"
with (run/'browser-probe-2.log').open('x') as log:
    result=subprocess.run(['/usr/bin/sandbox-exec','-p',policy,'/usr/local/bin/node','-e',code],cwd=run/'candidate',env={**os.environ,'HOME':str(base/'home'),'TMPDIR':str(base),'ALNAWAA_TEST_CHROME':str(probe)},stdout=log,stderr=subprocess.STDOUT,timeout=45)
print(json.dumps({'exit':result.returncode,'evidence':str(errorlog)}))
