#!/usr/bin/env python3
"""Run the audited PostgreSQL test roster against a fresh, labeled Docker cluster."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
CONTEXT = "colima-p2d"
PORT = 55474
PROTECTED = (4282, 55463)
IMAGE = "postgres:18"
TARGET = "schema=public"
ENV = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR") if key in os.environ}
ENV.update({"LC_ALL": "C", "DOCKER_CONFIG": os.environ.get("DOCKER_CONFIG", str(Path.home() / ".docker"))})
PSQL = shutil.which("psql")
DOCKER = shutil.which("docker")
NODE = shutil.which("node")


def run(*args, env=None, stdin=None, cwd=None):
    return subprocess.check_output(args, text=True, input=stdin, env=env or ENV, cwd=cwd).strip()


def docker(*args):
    return run(DOCKER, "--context", CONTEXT, *args)


def pg(url, sql, *, recovery=False):
    u = urlsplit(url)
    assert (u.scheme, u.hostname, u.port) == ("postgresql", "127.0.0.1", PORT)
    assert re.fullmatch(r"/alnawaa_regression_phase1_[a-f0-9]{12}" + ("_recovery" if recovery else ""), u.path)
    if recovery:
        assert u.username == "phase1_owner_" + u.path.removesuffix("_recovery").rsplit("_", 1)[1]
    assert re.fullmatch(r"phase1_(owner|app)_[a-f0-9]{12}", u.username or "")
    return run(PSQL, "-XqAt", "-v", "ON_ERROR_STOP=1", "-h", u.hostname, "-p", str(PORT),
               "-U", u.username, "-d", u.path[1:], stdin=sql,
               env={**ENV, "PGPASSWORD": u.password, "PGCONNECT_TIMEOUT": "3", "PGSSLMODE": "disable"})


def listeners(ports):
    output = subprocess.run(["/usr/sbin/lsof", "-nP", "-a", "-iTCP", "-sTCP:LISTEN", "-Fpcn"],
                            text=True, capture_output=True, env=ENV).stdout
    result = []
    for entry in output.splitlines():
        if entry.startswith("p"):
            pid = entry[1:]
        if entry.startswith("n") and any(entry.endswith(f":{port}") for port in ports):
            result.append([pid, entry[1:]])
    return sorted(result)


def verify(identity, url):
    assert docker("info", "--format", "{{.ID}}") == identity["daemon"]
    form = '{{.Id}}|{{.Image}}|{{index .Config.Labels "alnawaa.acceptance"}}|{{.State.Running}}'
    assert docker("inspect", "--format", form, identity["container"]) == (
        f'{identity["container"]}|{identity["image"]}|{identity["run"]}|true')
    assert docker("port", identity["container"], "5432/tcp") == f"127.0.0.1:{PORT}"
    mount = '{{range .Mounts}}{{.Type}}|{{.Name}}|{{.Destination}}{{end}}'
    assert docker("inspect", "--format", mount, identity["container"]) == (
        f'volume|{identity["volume"]}|/var/lib/postgresql')
    assert docker("volume", "inspect", "--format", '{{index .Labels "alnawaa.acceptance"}}',
                  identity["volume"]) == identity["run"]
    assert [host for _, host in listeners((PORT,))] == [f"127.0.0.1:{PORT}"]
    query = """SELECT current_database(), current_user, current_setting('cluster_name'),
                      current_setting('server_version_num')::int / 10000, inet_server_port(),
                      (SELECT oid FROM pg_database WHERE datname=current_database()),
                      (pg_control_system()).system_identifier;"""
    return pg(url, "BEGIN READ ONLY;\n" + query + "\nROLLBACK;")


def fixture_gate(schema, grant=False, verifier=verify):
    env = os.environ
    assert re.fullmatch(r"[a-z][a-z0-9_]{0,62}", schema) and schema != "public"
    identity = json.loads(Path(env["ALNAWAA_ACCEPTANCE_IDENTITY"]).read_text())
    owner = env["ALNAWAA_TEST_DATABASE_URL"]
    assert verifier(identity, owner) == identity["sql"]
    if not grant:
        return
    actor = urlsplit(env["ALNAWAA_ACCEPTANCE_RUNTIME_URL"]).username
    assert actor == "phase1_app_" + identity["run"]
    # Application DML in this one temporary fixture schema. Private tickets and audit
    # inserts stay behind their database issuers and triggers.
    helpers = "'ac_access','ac_active','ac_context','ac_journal_snapshot','ac_period_snapshot','ac_permitted','ac_request','ac_require','ac_reversal_snapshot','accounting_post_journal','accounting_cash_actor','auto_approve_child','auto_begin','auto_plan_fingerprint','auto_policy','auto_prepare_semantics','auto_reversal_semantics','auto_service_reverse_authorized','auto_source_module'"
    pg(owner, f"""
BEGIN;
SELECT set_config('search_path', '{schema},pg_catalog', true);
GRANT USAGE ON SCHEMA "{schema}" TO "{actor}";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "{schema}" TO "{actor}";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA "{schema}" TO "{actor}";
REVOKE ALL ON "AccountingControlContext", "AutomaticPostingPermit" FROM "{actor}";
SELECT format('REVOKE ALL ON %I FROM %I', relname, '{actor}') FROM pg_class
WHERE relname IN ('HistoricalInvoiceEvidence', 'HistoricalInvoiceIntegrityEpoch', 'InvoiceCreationFact') AND relnamespace = current_schema()::regnamespace \gexec
REVOKE INSERT, UPDATE, DELETE ON "AccountingAuditEvent" FROM "{actor}";
SELECT format('GRANT EXECUTE ON FUNCTION %s TO %I', p.oid::regprocedure, '{actor}')
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='{schema}' AND p.proname IN ({helpers}) \gexec
-- Older SECURITY INVOKER triggers call these two read-only permit predicates.
-- They cannot issue a permit and return false without the trusted transaction context.
GRANT EXECUTE ON FUNCTION auto_approval_matches(text,jsonb),
    auto_expense_document_matches(jsonb) TO "{actor}";
COMMIT;
""")
    verify_runtime_grants(env["ALNAWAA_ACCEPTANCE_RUNTIME_URL"], schema)


def verify_runtime_grants(url, schema):
    result = pg(url, f"""
BEGIN READ ONLY;
SET LOCAL search_path TO "{schema}", pg_catalog;
SELECT has_schema_privilege(current_user, current_schema(), 'CREATE'),
       has_table_privilege(current_user, '"AccountingControlContext"', 'SELECT'),
       has_table_privilege(current_user, '"AutomaticPostingPermit"', 'SELECT'),
       has_table_privilege(current_user, '"AccountingAuditEvent"', 'INSERT'),
       has_function_privilege(current_user, 'auto_approval_ticket()', 'EXECUTE'),
       auto_approval_matches('ReceivableWorkflow', '{{}}'::jsonb),
       auto_expense_document_matches('{{}}'::jsonb);
ROLLBACK;
""")
    assert result == "f|f|f|f|f|f|f", "Unexpected runtime privileges or untrusted permit match"


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def stage(out):
    candidate = out / "candidate"
    candidate.mkdir()
    selected = [ROOT / name for name in ("server.js", "package.json", "package-lock.json",
                "eslint.config.cjs", "tsconfig.base.json", "tsconfig.browser.json",
                "tsconfig.node.json", "tsconfig.tests.json")]
    for directory in ("lib", "public", "prisma", "scripts", "test", "refs", "fonts", "types", "docs/localization"):
        selected.extend(sorted((ROOT / directory).rglob("*")))
    files = {}
    for source in selected:
        relative = source.relative_to(ROOT)
        if any(part.startswith(".") for part in relative.parts) or source.name == "dashboard-demo.local.json":
            continue
        if source.is_symlink():
            assert source.resolve(strict=True).relative_to(ROOT).parts[0] == "public", relative
        if not source.is_file():
            continue
        assert not re.search(r"\.(pem|key|dump|sqlite|log|zip)$", source.name, re.I), relative
        target = candidate / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        files[str(relative)] = digest(target)
    if sys.platform == "darwin":
        # APFS cloning keeps the staged tree separate without duplicating every dependency block.
        run("/bin/cp", "-cRP", str(ROOT / "node_modules"), str(candidate / "node_modules"))
    else:
        shutil.copytree(ROOT / "node_modules", candidate / "node_modules", symlinks=True)
    generated = candidate / "node_modules" / ".prisma"
    assert generated.resolve().is_relative_to(candidate.resolve())
    with (out / "prisma-generate.log").open("w") as log:
        subprocess.run([NODE, "node_modules/prisma/build/index.js", "generate", "--schema", "prisma/schema.prisma"],
                       cwd=candidate, env={"PATH": ENV["PATH"], "HOME": str(out), "TMPDIR": str(out),
                                           "PRISMA_GENERATE_SKIP_AUTOINSTALL": "true"},
                       stdout=log, stderr=subprocess.STDOUT, check=True)
    lock = json.loads((candidate / "package-lock.json").read_text())
    installed = {}
    for name, entry in lock["packages"].items():
        if not name:
            continue
        manifest = candidate / name / "package.json"
        if not manifest.exists():
            assert entry.get("optional"), name
            installed[name] = None
            continue
        installed[name] = json.loads(manifest.read_text())["version"]
        assert installed[name] == entry["version"], name
    for d in ("p2d-phase5", "p2d-phase6", "p2d-phase6-session-resolution"):
        (candidate / "docs" / d).mkdir(exist_ok=True)
    result = {"head": run("git", "rev-parse", "HEAD", cwd=ROOT), "node": run(NODE, "--version"),
              "sha256": dict(sorted(files.items())), "lockfileInstalledVersions": installed}
    (out / "release-candidate.json").write_text(json.dumps(result, indent=2) + "\n")
    return candidate


def main(baseline, chrome, selected_files, additional):
    os.umask(0o077)
    rows = re.findall(r"^ok \d+ - (.*?) # SKIP (?:Requires dedicated local ALNAWAA_TEST_DATABASE_URL|Set ALNAWAA_TEST_DATABASE_URL to a dedicated local regression database|Requires isolated PostgreSQL)\s*$", baseline.read_text(), re.M)
    assert len(rows) == len(set(rows)) == 438
    assert not set(additional).intersection(rows)
    rows.extend(additional)
    out = Path(tempfile.mkdtemp(prefix="alnawaa-phase1-", dir="/private/tmp"))
    print(out, flush=True)
    candidate = stage(out)
    (out / "roster.json").write_text(json.dumps(rows, indent=2))
    protected = listeners(PROTECTED)
    assert sorted(addr for _, addr in protected) == [f"127.0.0.1:{port}" for port in PROTECTED]
    assert not listeners((PORT,))
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", PORT))
    existing = docker("ps", "--no-trunc", "--format", "{{.ID}} {{.Names}} {{.Ports}}")
    preview = [line.split()[0] for line in existing.splitlines() if ":55463->" in line]
    assert len(preview) == 1
    preview_form = "{{.Id}}|{{.State.StartedAt}}|{{.RestartCount}}|{{range .Mounts}}{{.Name}} {{end}}"
    preview_before = docker("inspect", "--format", preview_form, preview[0])
    # Read the preview control-file identifier locally inside its container. No preview SQL connection.
    preview_system = docker("exec", preview[0], "sh", "-c",
                            "pg_controldata \"$PGDATA\" | awk '/Database system identifier/{print $NF}'")
    assert preview_system.isdigit()
    token = secrets.token_hex(6)
    name = "alnawaa-phase1-" + token
    volume = name + "-data"
    database = "alnawaa_regression_phase1_" + token
    owner = "phase1_owner_" + token
    app = "phase1_app_" + token
    admin_password, owner_password, app_password = (secrets.token_hex(32) for _ in range(3))
    identity = {"run": token, "daemon": docker("info", "--format", "{{.ID}}"),
                "image": docker("image", "inspect", "--format", "{{.Id}}", IMAGE), "volume": volume}
    container = None
    volume_created = False
    try:
        docker("volume", "create", "--label", f"alnawaa.acceptance={token}", volume)
        volume_created = True
        container = docker("create", "--pull", "never", "--name", name, "--label", f"alnawaa.acceptance={token}",
                           "--restart", "no", "--memory", "768m", "--cpus", "1.5", "--shm-size", "128m",
                           "-p", f"127.0.0.1:{PORT}:5432", "-v", f"{volume}:/var/lib/postgresql",
                           "-e", "POSTGRES_PASSWORD_FILE=/phase1-bootstrap", "-e", f"POSTGRES_DB={database}",
                           "-e", "POSTGRES_HOST_AUTH_METHOD=scram-sha-256", identity["image"],
                           "-c", f"cluster_name={database}", "-c", "log_error_verbosity=verbose",
                           "-c", "log_min_error_statement=panic", "-c", "log_line_prefix=%m [%p] %u@%d ")
        identity["container"] = container
        password_file = out / "bootstrap"
        password_file.write_text(admin_password)
        docker("cp", str(password_file), container + ":/phase1-bootstrap")
        password_file.unlink()
        docker("start", container)
        for _ in range(90):
            try:
                docker("exec", container, "pg_isready", "-h", "127.0.0.1", "-d", database)
                break
            except subprocess.CalledProcessError:
                time.sleep(1)
        else:
            raise RuntimeError("New PostgreSQL did not become ready")
        system_id = docker("exec", container, "sh", "-c",
                           "pg_controldata \"$PGDATA\" | awk '/Database system identifier/{print $NF}'")
        assert system_id.isdigit() and system_id != preview_system
        sql = f"""
CREATE ROLE "{owner}" LOGIN CREATEROLE PASSWORD '{owner_password}';
ALTER ROLE "{owner}" IN DATABASE "{database}" SET createrole_self_grant = 'set, inherit';
CREATE ROLE "{app}" LOGIN PASSWORD '{app_password}';
REVOKE ALL ON DATABASE "{database}" FROM PUBLIC;
GRANT CONNECT, CREATE, TEMP ON DATABASE "{database}" TO "{owner}";
GRANT CONNECT ON DATABASE "{database}" TO "{app}";
GRANT pg_read_all_settings TO "{owner}";
GRANT EXECUTE ON FUNCTION pg_control_system() TO "{owner}";
"""
        run(DOCKER, "--context", CONTEXT, "exec", "-i", container, "psql", "-XqAt", "-v",
            "ON_ERROR_STOP=1", "-U", "postgres", "-d", database, stdin=sql)
        base = f"127.0.0.1:{PORT}/{database}?{TARGET}"
        owner_url = f"postgresql://{owner}:{owner_password}@{base}"
        app_url = f"postgresql://{app}:{app_password}@{base}"
        recovery_url = None
        if "Logical PostgreSQL recovery preserves nullable historical cost and original evidence" in additional:
            recovery_database = database + "_recovery"
            recovery_sql = (f'CREATE DATABASE "{recovery_database}" OWNER "{owner}";\n'
                            f'REVOKE ALL ON DATABASE "{recovery_database}" FROM PUBLIC;')
            run(DOCKER, "--context", CONTEXT, "exec", "-i", container, "psql", "-XqAt", "-v",
                "ON_ERROR_STOP=1", "-U", "postgres", "-d", database, stdin=recovery_sql)
            recovery_url = owner_url.replace(f"/{database}?", f"/{recovery_database}?")
            assert pg(recovery_url, "SELECT current_database() || '|' || system_identifier FROM pg_control_system()", recovery=True) == f"{recovery_database}|{system_id}"
        fingerprint = verify(identity, owner_url)
        assert re.fullmatch(rf"{database}\|{owner}\|{database}\|18\|5432\|\d+\|{system_id}", fingerprint)
        assert pg(app_url, """SELECT rolsuper,rolcreaterole,rolcreatedb,
            has_database_privilege(current_user,current_database(),'CREATE'),
            has_schema_privilege(current_user,'public','CREATE')
            FROM pg_roles WHERE rolname=current_user;""") == "f|f|f|f|f"
        identity["sql"] = fingerprint
        identity["protectedSystemId"] = preview_system
        identity["version"] = pg(owner_url, "SHOW server_version;")
        (out / "identity.json").write_text(json.dumps(identity, indent=2))
        test_env = {"PATH": ENV["PATH"], "HOME": str(out / "home"), "TMPDIR": str(out),
                    "DATABASE_URL": "", "ALNAWAA_TEST_DATABASE_URL": owner_url,
                    "ALNAWAA_TEST_CHROME": str(chrome), "ALNAWAA_ACCEPTANCE_RUN": token,
                    "ALNAWAA_ACCEPTANCE_RUNTIME_URL": app_url,
                    "ALNAWAA_ACCEPTANCE_PYTHON": sys.executable,
                    "ALNAWAA_ACCEPTANCE_IDENTITY": str(out / "identity.json"),
                    "DOCKER_CONFIG": ENV["DOCKER_CONFIG"]}
        if recovery_url:
            test_env["ALNAWAA_ACCEPTANCE_RECOVERY_URL"] = recovery_url
        (out / "home").mkdir()
        test_env["NODE_OPTIONS"] = "--require=" + str(candidate / "scripts/acceptance/runtime-role.cjs")
        migration_env = {**test_env, "DATABASE_URL": owner_url.replace(TARGET, "schema=phase1_migration_proof")}
        assert verify(identity, owner_url) == fingerprint
        with (out / "migration.log").open("w") as log:
            migration = subprocess.run([NODE, "node_modules/prisma/build/index.js", "migrate", "deploy"],
                                       env=migration_env, cwd=candidate, stdout=log, stderr=subprocess.STDOUT)
        applied = pg(owner_url, """SELECT count(*) FROM phase1_migration_proof."_prisma_migrations"
                                   WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;""")
        assert migration.returncode == 0 and int(applied) == len(list((candidate / "prisma/migrations").glob("*/migration.sql")))
        assert verify(identity, owner_url) == fingerprint
        files = sorted(str(p.relative_to(candidate)) for p in (candidate / "test").glob("*.test.js")
                       if "ALNAWAA_TEST_DATABASE_URL" in p.read_text())
        if selected_files:
            assert all(file in files for file in selected_files)
            files = sorted(set(selected_files))
        pattern = "^(?:" + "|".join(re.escape(n) for n in rows) + ")$"
        started = time.monotonic()
        with (out / "tests.tap").open("w") as log:
            result = subprocess.run([NODE, "--test", "--test-concurrency=1", "--test-timeout=120000",
                                    "--test-reporter=tap", "--test-name-pattern", pattern, *files],
                                    cwd=candidate, env=test_env, stdout=log, stderr=subprocess.STDOUT)
        (out / "execution.json").write_text(json.dumps({"seconds": time.monotonic() - started,
                    "exit": result.returncode, "migrationCount": int(applied), "testFiles": files}, indent=2))
        assert verify(identity, owner_url) == fingerprint
    finally:
        if container:
            logs = subprocess.run([DOCKER, "--context", CONTEXT, "logs", container],
                                  env=ENV, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            (out / "postgres.log").write_text(logs.stdout)
        for filename in ("tests.tap", "migration.log", "postgres.log"):
            file = out / filename
            if file.exists():
                content = file.read_text(errors="replace")
                for password in (admin_password, owner_password, app_password):
                    content = content.replace(password, "[REDACTED]")
                file.write_text(content)
        if container:
            assert docker("inspect", "--format", '{{index .Config.Labels "alnawaa.acceptance"}}', container) == token
            docker("rm", "-f", container)
        if volume_created:
            assert docker("volume", "inspect", "--format", '{{index .Labels "alnawaa.acceptance"}}', volume) == token
            docker("volume", "rm", volume)
        after = {"beforeListeners": protected, "afterListeners": listeners(PROTECTED),
                 "beforeContainer": preview_before, "afterContainer": docker("inspect", "--format", preview_form, preview[0]),
                 "acceptanceListenerRemoved": not listeners((PORT,))}
        (out / "preservation.json").write_text(json.dumps(after, indent=2))
        assert after["beforeListeners"] == after["afterListeners"]
        assert after["beforeContainer"] == after["afterContainer"] and after["acceptanceListenerRemoved"]


if __name__ == "__main__":
    if sys.flags.optimize:
        raise RuntimeError("Acceptance assertions require unoptimized Python")
    if sys.argv[1] in {"grant-runtime", "verify-fixture"}:
        if os.environ.get("ALNAWAA_ACCEPTANCE_INDEPENDENT") == "1":
            from independent import independent_fixture_gate

            independent_fixture_gate(sys.argv[2], grant=sys.argv[1] == "grant-runtime")
        else:
            fixture_gate(sys.argv[2], grant=sys.argv[1] == "grant-runtime")
    else:
        import argparse

        parser = argparse.ArgumentParser()
        parser.add_argument("baseline", type=Path)
        parser.add_argument("chrome", type=Path)
        parser.add_argument("files", nargs="*")
        parser.add_argument("--additional-test", action="append", default=[])
        options = parser.parse_args()
        main(options.baseline.resolve(strict=True), options.chrome.resolve(strict=True),
             options.files, options.additional_test)
