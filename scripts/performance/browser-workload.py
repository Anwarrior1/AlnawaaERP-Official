"""Authenticated browser gate in its own identity-checked synthetic fixture."""
jar=next(h.cookiejar for h in opener.handlers if isinstance(h,http.HTTPCookieProcessor))
cookie='; '.join(c.name+'='+c.value for c in jar)
with socket.socket() as devtools:
    devtools.bind(('127.0.0.1',0));devtools_port=devtools.getsockname()[1]
assert devtools_port not in protected and devtools_port not in (db_port,app_port)
chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
wrapper=run/'chrome-inherited-confinement.py'
wrapper.write_text('#!/usr/bin/python3\nimport os,sys\nargs=[a for a in sys.argv[1:] if a!="--remote-debugging-port=0"]\nos.execv('+repr(chrome)+','+repr([chrome,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+str(devtools_port)])+'+args)\n')
wrapper.chmod(0o700)
policy=f'(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:{app_port}"))(allow network-outbound (remote ip "localhost:{devtools_port}"))'
with (run/'browser.json').open('x') as log:
    completed=sp.run(['/usr/bin/sandbox-exec','-p',policy,str(node),str(ROOT/'scripts/performance/browser.cjs')],cwd=src,
        env={**env,'ALNAWAA_TEST_CHROME':str(wrapper),'ALNAWAA_PERFORMANCE_DEVTOOLS':str(devtools_port)},input=json.dumps({'url':url,'cookie':cookie}),text=True,stdout=log,stderr=sp.STDOUT,timeout=90)
assert completed.returncode==0,'Browser verification failed; retain browser.json'
result=json.loads((run/'browser.json').read_text())
assert result.get('pass') is True and all(result.get(k) is True for k in ('byProduct','byClient','arabicRTL','englishLTR')),result
assert verify(ident,own)==ident['sql']
print('BROWSER_GATE PASS',flush=True)
