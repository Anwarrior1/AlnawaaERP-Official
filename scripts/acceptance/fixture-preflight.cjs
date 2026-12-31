"use strict";

// Exercise the unchanged migration/grant/restore path before expensive test files.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {PrismaClient} = require("@prisma/client");

async function main() {
  const schema = `b5_preflight_${process.env.ALNAWAA_ACCEPTANCE_RUN}`;
  const source = new URL(process.env.ALNAWAA_TEST_DATABASE_URL);
  const target = new URL(process.env.ALNAWAA_ACCEPTANCE_RECOVERY_URL);
  const runtime = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL);
  for (const url of [source, target, runtime]) url.searchParams.set("schema", schema);
  const owner = new PrismaClient({datasourceUrl: source.href});
  const recovered = new PrismaClient({datasourceUrl: target.href});
  const restricted = new PrismaClient({datasourceUrl: runtime.href});
  const archive = path.join(process.env.TMPDIR, "fixture-preflight.dump");
  const pgEnv = url => ({PATH: process.env.PATH, PGHOST: url.hostname, PGPORT: url.port,
    PGUSER: url.username, PGPASSWORD: url.password, PGDATABASE: url.pathname.slice(1)});
  try {
    const [identity] = await owner.$queryRawUnsafe("SELECT (pg_control_system()).system_identifier::text AS id");
    assert.equal(identity.id, process.env.ALNAWAA_TEST_DATABASE_SYSTEM_ID);
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      {env: {...process.env, DATABASE_URL: source.href}, stdio: "pipe"});
    execFileSync(process.env.ALNAWAA_ACCEPTANCE_PYTHON,
      ["scripts/acceptance/run.py", "grant-runtime", schema], {stdio: "pipe"});
    const migrations = await owner.$queryRawUnsafe('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name');
    const expected = fs.readdirSync("prisma/migrations").filter(name =>
      fs.existsSync(path.join("prisma/migrations", name, "migration.sql"))).sort();
    assert.deepEqual(migrations.map(row => row.migration_name), expected);
    await restricted.$queryRawUnsafe('SELECT count(*) FROM "Sale"');
    await assert.rejects(restricted.$executeRawUnsafe(`CREATE TABLE "${schema}".forbidden (id int)`), /permission denied/);
    await assert.rejects(restricted.$queryRawUnsafe('SELECT * FROM "HistoricalInvoiceEvidence"'), /permission denied/);
    execFileSync("pg_dump", ["--format=custom", "--schema", schema, "--file", archive], {env: pgEnv(source), stdio: "pipe"});
    execFileSync("pg_restore", ["--dbname", target.pathname.slice(1), "--exit-on-error", "--single-transaction", "--no-owner", archive],
      {env: pgEnv(target), stdio: "pipe"});
    assert.deepEqual(await recovered.$queryRawUnsafe('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name'), migrations);
    console.log(JSON.stringify({migrationCount: expected.length, november29: expected.filter(name => name.startsWith("20261129")),
      runtimeGrantsVerified: true, runtimeDdlDenied: true, privateEvidenceDenied: true, recoveryRestoreVerified: true}));
  } finally {
    await restricted.$disconnect();
    try { await recovered.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
    finally {
      await recovered.$disconnect();
      try { await owner.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
      finally { await owner.$disconnect(); fs.rmSync(archive, {force: true}); }
    }
  }
}

main().catch(error => { console.error("Fixture contract preflight failed; no integration tests started", error); process.exitCode = 1; });
