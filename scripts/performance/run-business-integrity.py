#!/usr/bin/env python3
"""Unchanged AC07/09/10 real fixtures in one independent PG18 cluster."""
from pathlib import Path
import importlib.util
import json
import os
import shutil
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[2]
ROSTER=('cash-bank.integration.test.js','purchase-accounting.integration.test.js','inventory-accounting.integration.test.js')

def main():
    os.umask(0o077)
    run=Path(tempfile.mkdtemp(prefix='business-integrity-',dir=ROOT/'docs/performance/runs'))
    scratch=Path(tempfile.mkdtemp(prefix='erp-business-integrity-',dir='/private/tmp'))
    candidate=scratch/'candidate'
    print(run,flush=True)
    try:
        def exclude(directory,names):
            return {n for n in names if n in {'.git','graphify-out','node_modules','data','docs','.aws','.codex','.agents'} or n.startswith('.env')}
        shutil.copytree(ROOT,candidate,ignore=exclude)
        shutil.copytree(ROOT/'node_modules',candidate/'node_modules',symlinks=True)
        spec=importlib.util.spec_from_file_location('isolated_fixture',ROOT/'scripts/acceptance/sales_analytics.py')
        launcher=importlib.util.module_from_spec(spec);spec.loader.exec_module(launcher)
        launcher.OUT=run;launcher.SCOPED=ROSTER;launcher.EXPECTED_TESTS=77
        previous=launcher.cap
        def cap(args,**kwargs):
            if str(args[0]).endswith('/initdb'):
                with (run/'prisma-generate.log').open('x') as log:
                    subprocess.run(['/usr/bin/sandbox-exec','-p','(version 1)(allow default)(deny network*)',shutil.which('node'),'node_modules/prisma/build/index.js','generate'],cwd=candidate,env={**os.environ,'CHECKPOINT_DISABLE':'1','PRISMA_HIDE_UPDATE_MESSAGE':'1'},stdout=log,stderr=subprocess.STDOUT,check=True)
            return previous(args,**kwargs)
        launcher.cap=cap
        launcher.main(candidate)
    finally:
        shutil.rmtree(scratch)
        (run/'candidate-cleanup.json').write_text(json.dumps({'scratchRemoved':not scratch.exists()})+'\n')

if __name__=='__main__':main()
