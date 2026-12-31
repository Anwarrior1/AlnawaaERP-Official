#!/usr/bin/env python3
"""Fresh private candidate, pinned native PG18 fixture launcher, no existing services."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
RUNS = ROOT / "docs/performance/runs"

def main():
    os.umask(0o077)
    RUNS.mkdir(parents=True, exist_ok=True)
    evidence = Path(tempfile.mkdtemp(prefix="isolated-", dir=RUNS))
    scratch = Path(tempfile.mkdtemp(prefix="alnawaa-performance-", dir="/private/tmp"))
    candidate = scratch / "candidate"
    print(evidence, flush=True)
    try:
        def excluded(directory, names):
            return {name for name in names if name in {".git", "graphify-out", "node_modules", "data", "docs", ".aws", ".codex", ".agents"}
                    or name.startswith(".env")}
        shutil.copytree(ROOT, candidate, ignore=excluded, symlinks=False)
        shutil.copytree(ROOT / "node_modules", candidate / "node_modules", symlinks=True)
        spec = importlib.util.spec_from_file_location("isolated_sales_fixture", ROOT / "scripts/acceptance/sales_analytics.py")
        launcher = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(launcher)
        launcher.OUT = evidence
        if os.environ.get("ALNAWAA_PERFORMANCE_SMOKE") == "true":
            launcher.SCOPED = ("performance-smoke.integration.test.js",)
            launcher.EXPECTED_TESTS = 1
            original_run = launcher.subprocess.run
            def run(args, **kwargs):
                if "--test" in [str(arg) for arg in args]:
                    kwargs["env"] = {**kwargs["env"], "ALNAWAA_PERFORMANCE_METRICS": str(evidence / "metrics.json")}
                return original_run(args, **kwargs)
            launcher.subprocess.run = run
        previous = launcher.cap
        def cap(args, **kwargs):
            if str(args[0]).endswith("/initdb"):
                with (evidence / "prisma-generate.log").open("x") as log:
                    subprocess.run(["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)(deny network*)",
                        shutil.which("node"), "node_modules/prisma/build/index.js", "generate"],
                        cwd=candidate, env={**os.environ, "CHECKPOINT_DISABLE":"1", "PRISMA_HIDE_UPDATE_MESSAGE":"1"},
                        stdout=log, stderr=subprocess.STDOUT, check=True)
            return previous(args, **kwargs)
        launcher.cap = cap
        launcher.main(candidate)
        (evidence / "prerequisites.json").write_text(json.dumps({"functionalFixtures":"PASS","performanceStagesExecuted": len(json.loads((evidence / "metrics.json").read_text())["stages"]) if (evidence / "metrics.json").exists() else 0})+"\n")
    finally:
        shutil.rmtree(scratch)
        (evidence / "candidate-cleanup.json").write_text(json.dumps({"scratchRemoved":not scratch.exists()})+"\n")

if __name__ == "__main__":
    main()
