"use strict";

const { spawnSync } = require("node:child_process");

const typeChecks = ["typecheck:node", "typecheck:browser", "typecheck:tests"];
const checks = process.argv.includes("--types-only") ? typeChecks : ["lint", "check", ...typeChecks];
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const failures = [];

for (const check of checks) {
  const result = spawnSync(npm, ["run", check], { stdio: "inherit" });
  if (result.status !== 0) failures.push({ check, status: result.status, error: result.error?.message });
}

if (failures.length) {
  console.error("Static validation failed", failures);
  process.exitCode = 1;
}
