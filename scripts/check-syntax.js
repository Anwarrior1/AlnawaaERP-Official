"use strict";

const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");

/** @param {string} directory @returns {Generator<string, void>} */
function* scripts(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* scripts(path);
    else if (entry.isFile() && /\.(?:cjs|mjs|js)$/.test(entry.name)) yield path;
  }
}

const files = ["server.js", "eslint.config.cjs", ...["lib", "public", "scripts", "test"].flatMap(directory => [...scripts(directory)])];
let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.status !== 0) {
    failures++;
    if (result.error) console.error(file, result.error.message);
  }
}
console.log(`Syntax checked ${files.length} JavaScript files, ${failures} failed`);
if (failures) process.exitCode = 1;
