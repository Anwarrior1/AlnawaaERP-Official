#!/usr/bin/env python3
"""Fresh synthetic distribution review server. Never contacts existing ERP services."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import subprocess
import tempfile
import time
from urllib.parse import urlencode

import run as legacy
import sales_analytics as native

ROOT = Path(__file__).resolve().parents[2]
BIN = native.BIN


def main():
    os.umask(0o077)
    evidence = Path(tempfile.mkdtemp(prefix="preview-", dir=ROOT / "docs/sales-analytics-distribution-2026-12-29"))
    scratch = Path(tempfile.mkdtemp(prefix="alnawaa-distribution-preview-", dir="/private/tmp"))
    sock = Path(tempfile.mkdtemp(prefix="distpg-", dir="/private/tmp"))
    before = native.listeners()
    token = secrets.token_hex(6)
    db, owner, app, admin = (prefix + token for prefix in ("alnawaa_regression_distribution_", "phase1_owner_", "phase1_app_", "dist_admin_"))
    schema = "preview_" + token
    cluster = "distribution_" + token
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0)); port = probe.getsockname()[1]
    assert port not in native.PROTECTED and port not in {n for _, _, n in before}
    http_port = 4283
    with socket.socket(socket.AF_INET6) as probe:
        probe.bind(("::1", http_port))
    assert http_port not in {n for _, _, n in before}
    url = f"http://[::1]:{http_port}"
    login = {"email": "distribution-admin@example.invalid", "password": secrets.token_urlsafe(16) + "aA7!"}
    (scratch / "login.json").write_text(json.dumps(login))
    home = scratch / "home"; home.mkdir()
    data = scratch / "pg"
    paths = {"PATH": str(BIN) + ":" + os.environ["PATH"], "HOME": str(home), "TMPDIR": str(scratch), "LC_ALL": "C"}
    identity = None
    server = None
    started = False
    state = "preparing"

    def write(name, value):
        (evidence / name).write_text(json.dumps(value, indent=2) + "\n")

    def stop(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGINT, stop); signal.signal(signal.SIGTERM, stop)
    try:
        candidate = legacy.stage(scratch)
        shutil.copyfile(scratch / "release-candidate.json", evidence / "release-candidate.json")
        native.cap([BIN / "initdb", "-D", data, "-U", admin, "--auth-local=trust", "--auth-host=scram-sha-256", "--no-locale", "-E", "UTF8"], env=paths)
        flags = f"-h 127.0.0.1 -p {port} -k {sock} -c unix_socket_permissions=0700 -c cluster_name={cluster} -c log_statement=none"
        native.cap([BIN / "pg_ctl", "-D", data, "-l", evidence / "postgres.log", "-o", flags, "-w", "start"], env=paths)
        started = True
        pid = int((data / "postmaster.pid").read_text().splitlines()[0])
        assert [(p, h) for p, h, n in native.listeners() if n == port] == [(pid, f"127.0.0.1:{port}")]

        def local(sql, database="postgres"):
            return native.cap([BIN / "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-h", sock, "-p", port, "-U", admin, "-d", database], input=sql, env=paths)

        control = native.cap([BIN / "pg_controldata", data], env=paths)
        system_id = re.search(r"^Database system identifier:\s+(\d+)$", control, re.M)[1]
        assert local("SELECT (pg_control_system()).system_identifier;") == system_id
        assert system_id != "7707454674867265578"
        owner_secret, runtime_secret = secrets.token_hex(32), secrets.token_hex(32)
        local(f"CREATE ROLE {owner} LOGIN PASSWORD '{owner_secret}'; CREATE ROLE {app} LOGIN PASSWORD '{runtime_secret}'; CREATE DATABASE {db} OWNER {owner}; REVOKE ALL ON DATABASE {db} FROM PUBLIC; GRANT CONNECT ON DATABASE {db} TO {app}; GRANT pg_read_all_settings TO {owner};")
        local(f'GRANT EXECUTE ON FUNCTION pg_control_system() TO "{owner}";', db)
        owner_url = f"postgresql://{owner}:{owner_secret}@127.0.0.1:{port}/{db}"
        runtime_url = f"postgresql://{app}:{runtime_secret}@127.0.0.1:{port}/{db}"
        os.environ.update(PHASE7_PORT=str(port), PHASE7_DB=db, PHASE7_OWNER=owner, PHASE7_APP=app)
        oid = local(f"SELECT oid FROM pg_database WHERE datname='{db}';")
        identity = {"run": token, "data": str(data), "port": port, "pid": pid, "owner": owner, "app": app,
                    "sql": f"{db}|{owner}|{cluster}|18|{port}|{oid}|{system_id}"}
        assert native.verified(identity, owner_url, host_process=True) == identity["sql"]
        assert native.query(runtime_url, native.ROLES_SQL) == "t"
        assert native.query(owner_url, "SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace;") == "0"
        write("identity.json", {**identity, "httpPort": http_port, "host": "::1", "schema": schema, "scratch": str(scratch)})
        (scratch / "identity.json").write_text(json.dumps(identity))
        migrated = owner_url + "?schema=" + schema
        seeded_env = {**paths, "DATABASE_URL": migrated, "ALNAWAA_TEST_DATABASE_URL": migrated,
                      "ALNAWAA_TEST_DATABASE_SYSTEM_ID": system_id, "PREVIEW_SCHEMA": schema,
                      "PREVIEW_LOGIN_FILE": str(scratch / "login.json")}
        for name, args in [("migrations.log", [legacy.NODE, "node_modules/prisma/build/index.js", "migrate", "deploy"]),
                           ("seed.log", [legacy.NODE, "scripts/acceptance/distribution-preview-seed.cjs"])]:
            with (evidence / name).open("w") as log:
                completed = subprocess.run(args, cwd=candidate, env=seeded_env, stdout=log, stderr=subprocess.STDOUT, timeout=120)
            assert completed.returncode == 0, name + " failed; private evidence retained"
        os.environ.update(ALNAWAA_ACCEPTANCE_RUN=token, ALNAWAA_ACCEPTANCE_IDENTITY=str(scratch / "identity.json"),
                          ALNAWAA_TEST_DATABASE_URL=owner_url, ALNAWAA_ACCEPTANCE_RUNTIME_URL=runtime_url)
        legacy.pg = lambda target, sql: native.query(target, sql)
        legacy.fixture_gate(schema, grant=True, verifier=lambda item, target: native.verified(item, target, host_process=True))
        policy = '(version 1)(allow default)(deny network-outbound)' + f'(allow network-outbound (remote ip "localhost:{port}"))'
        with socket.socket() as forbidden:
            forbidden.bind(("127.0.0.1", 0)); forbidden.listen(1)
            check = "import socket,sys; socket.create_connection(('127.0.0.1',int(sys.argv[1])),timeout=2).close();\ntry: socket.create_connection(('127.0.0.1',int(sys.argv[2])),timeout=1)\nexcept PermissionError: pass\nelse: raise SystemExit('confinement failed')"
            native.cap(["/usr/bin/sandbox-exec", "-p", policy, shutil.which("python3"), "-c", check, port, forbidden.getsockname()[1]], env=paths)
        env = {**paths, "NODE_ENV": "test", "HOST": "::1", "PORT": str(http_port),
               "DATABASE_URL": runtime_url + "?schema=" + schema, "ALNAWAA_DATA_DIR": str(scratch / "data"),
               "ALNAWAA_ALLOW_JSON_FALLBACK": "false", "ALNAWAA_ENABLE_SALES_ANALYTICS": "true",
               "ALNAWAA_BACKUP_SIGNING_KEY": secrets.token_hex(32), "ALNAWAA_SESSION_SIGNING_KEY": secrets.token_hex(32)}
        with (evidence / "server.log").open("w") as log:
            server = subprocess.Popen(["/usr/bin/sandbox-exec", "-p", policy, legacy.NODE, "server.js"], cwd=candidate, env=env,
                                      stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        for _ in range(200):
            assert server.poll() is None, "New preview server exited; inspect its scoped log"
            if [(p, h) for p, h, n in native.listeners() if n == http_port] == [(server.pid, f"[::1]:{http_port}")]: break
            time.sleep(0.1)
        else: raise RuntimeError("New HTTP listener identity could not be verified")

        def request(method, path, body=None, cookie=None):
            conn = http.client.HTTPConnection("::1", http_port, timeout=15)
            headers = {"Content-Type": "application/json", "Origin": url}
            if cookie: headers["Cookie"] = cookie
            try:
                conn.request(method, path, json.dumps(body) if body is not None else None, headers)
                response = conn.getresponse(); raw = response.read()
                return response.status, raw, response.getheader("Set-Cookie")
            finally: conn.close()

        status, _, _ = request("GET", "/api/health"); assert status == 200
        status, _, cookie = request("POST", "/api/login", login); assert status == 200 and cookie, "Synthetic admin login failed"
        cookie = cookie.split(";", 1)[0]
        status, raw, _ = request("GET", "/api/bootstrap", cookie=cookie)
        assert status == 200 and "salesAnalytics" in json.loads(raw)["availableFeatures"], "Sales Analytics not advertised to the authenticated admin"
        day = native.query(owner_url, "SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text;")
        scope = {"from": day[:7] + "-01", "to": day, "view": "product", "detail": "distribution"}
        status, raw, _ = request("GET", "/api/sales-analytics?" + urlencode(scope), cookie=cookie)
        assert status == 200, "New distribution HTTP read failed"
        report = json.loads(raw); product = next(row for row in report["rows"] if row["id"] == "dist-a")
        assert [product["grossQuantity"], product["returnedQuantity"], product["netQuantity"]] == ["350", "20", "330"]
        status, html, _ = request("GET", "/")
        assert status == 200 and hashlib.sha256(html).hexdigest() == legacy.digest(candidate / "public/index.html")
        assert "Medicine sales distribution" in html.decode()
        assert native.verified(identity, owner_url, host_process=True) == identity["sql"]
        protected = {n for _, _, n in before}
        assert [r for r in native.listeners() if r[2] in protected] == before
        state = "ready"
        write("ready.json", {"url": url, "serverPid": server.pid, "featureAdvertised": True, "authenticatedDistributionVerified": True,
                             "sample": {"sold": "350", "returned": "20", "net": "330"}, "existingListenersUnchanged": True,
                             "runtimeRoleRestricted": True, "privateLoginFile": str(scratch / "login.json"), "syntheticOnly": True})
        print(json.dumps({"url": url, "email": login["email"], "password": login["password"], "evidence": str(evidence)}), flush=True)
        while server.poll() is None: time.sleep(1)
        raise RuntimeError("Owned review server exited")
    finally:
        if server and server.poll() is None:
            server.terminate(); server.wait(timeout=15)
        if started:
            if identity: assert native.verified(identity, owner_url, host_process=True) == identity["sql"]
            native.cap([BIN / "pg_ctl", "-D", data, "-m", "fast", "-w", "stop"], env=paths)
        shutil.rmtree(sock); shutil.rmtree(scratch)
        write("cleanup.json", {"state": state, "scratchRemoved": not scratch.exists(), "httpStopped": server is None or server.poll() is not None,
                               "postgresStopped": all(n != port for _, _, n in native.listeners()), "protectedListenersUnchanged":
                               [r for r in native.listeners() if r[2] in {n for _, _, n in before}] == before})


if __name__ == "__main__":
    main()
