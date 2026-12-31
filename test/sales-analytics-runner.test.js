"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
test("PostgreSQL runner requires its declared roster, exact counters and complete successful TAP", () => {
  execFileSync("python3", ["-c", `
import importlib.util
spec=importlib.util.spec_from_file_location("runner","scripts/acceptance/sales_analytics.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
good="# tests 2\\n# pass 2\\n# fail 0\\n# cancelled 0\\n# skipped 0\\n# todo 0\\n"
assert m.tap_counts(good,2)["pass"]==2
for value in (good.replace("# pass 2","# pass 1"),good.replace("# skipped 0","# skipped 1"),good+"# tests 2\\n",good.replace("# todo 0\\n","")):
 try: m.tap_counts(value,2)
 except (AssertionError,ValueError): pass
 else: raise AssertionError("Incomplete or failing evidence accepted")
try: m.tap_counts(good,1)
except AssertionError: pass
else: raise AssertionError("Wrong roster count accepted")
`], { stdio: "pipe", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.ok(true);
});
