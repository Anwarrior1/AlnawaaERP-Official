#!/usr/bin/env python3
"""Run Batch 1 on a disposable Colima VM and preserve sanitized acceptance evidence."""
import argparse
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

import run as legacy

PORT = legacy.PORT
PROTECTED_PORTS = (4280, 4281, 4282, 55460, 55463)
HISTORICAL_CLUSTER = "7707454674867265578"
FOCUSED = [
    "test/write-regression.integration.test.js",
    "test/accounting-settings.integration.test.js",
    "test/account-management-write.integration.test.js",
    "test/security.integration.test.js",
    "test/journal-entries.integration.test.js",
]
HISTORICAL_SCHEMAS = {
    "main": (r"invoice_evidence_[a-f0-9]{16}", r"invoice_profile_[a-f0-9]{16}", r"nullable_cost_[a-f0-9]{16}"),
    "recovery": (r"nullable_cost_[a-f0-9]{16}",),
}
COLIMA = shutil.which("colima")
COLIMA_BASE_IMAGE = (
    "https://github.com/abiosoft/colima-core/releases/download/"
    "v0.10.4/ubuntu-24.04-minimal-cloudimg-arm64-docker.raw.gz"
)


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def command(*args, env, stdin=None, cwd=None, timeout=40):
    result = subprocess.run(args, input=stdin, text=True, capture_output=True,
                            env=env, cwd=cwd, timeout=timeout)
    if result.returncode:
        # SQL stdin and child environments can contain credentials.
        name = Path(args[0]).name
        raise RuntimeError(f"{name} exited {result.returncode}")
    return result.stdout.strip()


def docker(identity, *args, **options):
    return command(legacy.DOCKER, "--context", identity["context"], *args,
                   env=docker_env(identity), **options)


def docker_env(identity):
    return {"PATH": os.environ["PATH"], "LC_ALL": "C",
            "DOCKER_CONFIG": identity["dockerConfig"]}


def transport(identity, running=True):
    socket_path = Path(identity["socket"])
    vm_root = Path(identity["colimaHome"]).resolve()
    require(socket_path.is_socket() and socket_path.resolve().is_relative_to(vm_root),
            "Docker socket escaped the run-owned VM")
    require(docker(identity, "context", "inspect", identity["context"], "--format",
                   "{{.Endpoints.docker.Host}}") == f"unix://{socket_path}",
            "Docker context does not match the run socket")
    require(docker(identity, "info", "--format", "{{.ID}}|{{.OSType}}|{{.Architecture}}") ==
            identity["daemon"], "Docker daemon identity changed")
    if "container" not in identity:
        return
    form = ('{{.Id}}|{{.Image}}|{{index .Config.Labels "alnawaa.acceptance"}}'
            '|{{.HostConfig.RestartPolicy.Name}}|{{.HostConfig.Privileged}}|{{.State.Running}}')
    expected = f'{identity["container"]}|{identity["image"]}|{identity["run"]}|no|false|{str(running).lower()}'
    require(docker(identity, "inspect", "--format", form, identity["container"]) == expected,
            "Container identity changed")
    mount = '{{range .Mounts}}{{.Type}}|{{.Name}}|{{.Destination}}{{end}}'
    require(docker(identity, "inspect", "--format", mount, identity["container"]) ==
            f'volume|{identity["volume"]}|/var/lib/postgresql', "Unexpected container mount")
    label = '{{.Driver}}|{{index .Labels "alnawaa.acceptance"}}'
    require(docker(identity, "volume", "inspect", "--format", label, identity["volume"]) ==
            f'local|{identity["run"]}', "Volume identity changed")
    require(docker(identity, "inspect", "--format", "{{json .HostConfig.PortBindings}}",
                   identity["container"]) == f'{{"5432/tcp":[{{"HostIp":"127.0.0.1","HostPort":"{PORT}"}}]}}',
            "Container port mapping changed")
    if running:
        require(docker(identity, "port", identity["container"], "5432/tcp") == f"127.0.0.1:{PORT}",
                "Unexpected published database port")
        current = legacy.listeners((PORT,))
        require(len(current) == 1 and current[0][1] == f"127.0.0.1:{PORT}" and
                current[0] == list(identity["listener"]), "Loopback listener identity changed")


def control_file(identity):
    output = docker(identity, "exec", identity["container"], "sh", "-ec",
                    'cat "$PGDATA/PG_VERSION"; pg_controldata "$PGDATA"')
    match = re.search(r"^Database system identifier:\s+(\d+)$", output, re.M)
    require(output.splitlines()[0] == "18" and match and match[1] != HISTORICAL_CLUSTER,
            "PostgreSQL 18 control-file identity could not be verified")
    return match[1]


def pg(identity, url, sql, purpose):
    u = urlsplit(url)
    database = identity["database"] + ("_recovery" if purpose == "recovery" else "")
    role = identity["app"] if purpose == "runtime" else identity["owner"]
    require((u.scheme, u.netloc.rsplit("@", 1)[-1], u.path, u.username, u.query, u.fragment) ==
            ("postgresql", f"127.0.0.1:{PORT}", f"/{database}", role, "schema=public", "") and
            bool(re.fullmatch(r"[a-f0-9]{64}", u.password or "")), "Rejected database URL")
    with tempfile.NamedTemporaryFile(mode="w", dir=identity["scratch"]) as pgpass:
        pgpass.write(f"127.0.0.1:{PORT}:{database}:{role}:{u.password}\n")
        pgpass.flush()
        return command(legacy.PSQL, "-XqAtw", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1",
                       "-p", str(PORT), "-U", role, "-d", database, stdin=sql,
                       env={"PATH": os.environ["PATH"], "LC_ALL": "C", "PGPASSFILE": pgpass.name,
                            "PGCONNECT_TIMEOUT": "3", "PGSSLMODE": "disable"})


def owner_fingerprint(identity, url, purpose="main"):
    return pg(identity, url, """BEGIN READ ONLY;
SELECT current_database(), current_user, current_setting('cluster_name'),
       current_setting('server_version_num')::int / 10000, inet_server_addr(), inet_server_port(),
       (SELECT oid FROM pg_database WHERE datname=current_database()),
       (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=current_database()),
       (pg_control_system()).system_identifier, current_setting('data_directory');
ROLLBACK;""", purpose)


def verify_owner(identity, url):
    transport(identity)
    require(control_file(identity) == identity["systemId"], "Control-file identifier changed")
    return owner_fingerprint(identity, url)


def independent_fixture_gate(schema, grant):
    identity = json.loads(Path(os.environ["ALNAWAA_ACCEPTANCE_IDENTITY"]).read_text())
    paths = colima_paths(Path(identity["scratch"]), identity["run"], identity.get("lane", "full"))
    require(identity["run"] == os.environ["ALNAWAA_ACCEPTANCE_RUN"] and
            Path(identity["scratch"]).resolve() == Path(os.environ["ALNAWAA_ACCEPTANCE_IDENTITY"]).resolve().parent and
            all(identity.get(k) == v for k, v in paths.items()) and
            identity["context"] == f'colima-{identity["profile"]}' and
            Path(identity["dockerConfig"]) == Path(identity["scratch"]) / "docker" and
            os.environ["DOCKER_CONFIG"] == identity["dockerConfig"],
            "Unverified independent run manifest")
    require(verify_owner(identity, os.environ["ALNAWAA_TEST_DATABASE_URL"]) == identity["sql"],
            "Main database identity changed")
    require(owner_fingerprint(identity, os.environ["ALNAWAA_ACCEPTANCE_RECOVERY_URL"], "recovery") ==
            identity["recoverySql"], "Recovery database identity changed")
    verify_runtime(identity, os.environ["ALNAWAA_ACCEPTANCE_RUNTIME_URL"])
    legacy.fixture_gate(schema, grant=grant, verifier=lambda _identity, _url: identity["sql"])
    if grant:
        runtime_schema_check(identity, schema)


def verify_runtime(identity, url):
    result = pg(identity, url, f"""BEGIN READ ONLY;
SELECT current_database(), current_user, current_setting('cluster_name'), inet_server_port(),
       rolsuper, rolcreaterole, rolcreatedb, rolreplication, rolbypassrls,
       has_database_privilege(current_user,current_database(),'CREATE'),
       has_database_privilege(current_user,current_database(),'TEMP'),
       has_schema_privilege(current_user,'public','CREATE'),
       has_database_privilege(current_user,'{identity["database"]}_recovery','CONNECT'),
       EXISTS (SELECT FROM pg_auth_members WHERE member = pg_roles.oid)
FROM pg_roles WHERE rolname=current_user;
ROLLBACK;""", "runtime")
    expected = f'{identity["database"]}|{identity["app"]}|{identity["database"]}|5432' + "|f" * 10
    require(result == expected, "Restricted runtime database identity or privileges differ")
    return result


def runtime_schema_check(identity, schema):
    url = os.environ["ALNAWAA_ACCEPTANCE_RUNTIME_URL"]
    result = pg(identity, url, f"""BEGIN READ ONLY;
SET LOCAL search_path TO "{schema}", pg_catalog;
SELECT has_schema_privilege(current_user, current_schema(), 'USAGE'),
       (SELECT bool_and(has_table_privilege(current_user, '"Sale"', privilege))
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) AS privilege),
       NOT EXISTS (
         SELECT FROM pg_class WHERE relnamespace=current_schema()::regnamespace
         AND relname IN ('HistoricalInvoiceEvidence','HistoricalInvoiceIntegrityEpoch','InvoiceCreationFact')
         AND has_table_privilege(current_user,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       ),
       NOT has_table_privilege(current_user, '"AccountingAuditEvent"', 'INSERT,UPDATE,DELETE,TRUNCATE');
ROLLBACK;""", "runtime")
    require(result == "t|t|t|t", "Fixture runtime grants failed verification")


def inventory(identity, url, purpose):
    return json.loads(pg(identity, url, """BEGIN READ ONLY;
SELECT json_build_object(
 'schemas', (SELECT json_agg(nspname ORDER BY nspname) FROM pg_namespace
             WHERE nspname !~ '^pg_' AND nspname <> 'information_schema'),
 'publicObjects', (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace),
 'roles', (SELECT json_agg(rolname ORDER BY rolname) FROM pg_roles),
 'databases', (SELECT json_agg(datname ORDER BY datname) FROM pg_database),
 'otherSessions', (SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()
                   AND pid<>pg_backend_pid()));
ROLLBACK;""", purpose))


def baseline(identity, urls):
    transport(identity)
    require(control_file(identity) == identity["systemId"], "Cluster identity changed")
    require(owner_fingerprint(identity, urls["main"]) == identity["sql"] and
            owner_fingerprint(identity, urls["recovery"], "recovery") == identity["recoverySql"],
            "Database fingerprints changed")
    verify_runtime(identity, urls["runtime"])
    return {kind: inventory(identity, urls[kind], kind) for kind in ("main", "recovery")}


def host_preflight(chrome):
    owner = command("/usr/bin/id", "-un", env=legacy.ENV)
    uid = command("/usr/bin/id", "-u", env=legacy.ENV)
    record = command("/usr/bin/dscacheutil", "-q", "user", "-a", "uid", uid, env=legacy.ENV)
    require(f"name: {owner}" in record.splitlines() and f"uid: {uid}" in record.splitlines(),
            "Host account lookup disagrees with runner identity")
    for tool in ("limactl", "colima", "docker", "psql", "pg_dump", "pg_restore", "node"):
        executable = shutil.which(tool)
        require(executable, f"Missing {tool}")
        version = command(executable, "--version", env=legacy.ENV)
        if tool in ("psql", "pg_dump", "pg_restore"):
            require(bool(re.search(r"\b18\.", version)), f"{tool} must be PostgreSQL major 18")
    require(sys.platform == "darwin" and os.uname().machine == "arm64", "Requires the approved Apple VZ host")
    if chrome is not None:
        require(chrome.is_file() and os.access(chrome, os.X_OK), "Local Chrome is missing")
    require(not legacy.listeners((PORT,)), "Required fixture port is already listening")
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", PORT))


def fixture_output_environment(candidate, artifacts):
    # Stage only an empty output directory, never retained performance datasets.
    (candidate / "docs" / "performance" / "runs").mkdir(parents=True, exist_ok=True, mode=0o700)
    metrics = artifacts.resolve(strict=True) / ("performance-" + secrets.token_hex(16) + ".json")
    return {"ALNAWAA_PERFORMANCE_METRICS": str(metrics)}


NON_BROWSER_REVIEWED_SHA256 = "a4f9f36d4084c3b49e7fc6406b9b3e574481d6dda5ee3c7e2e306090541a6137"

NON_BROWSER_REVIEWED_TOTALS = {"registrations": 866, "files": 129, "included": 816,
                               "browser": 42, "performance": 8, "included_files": 113}


def scratch_directory(lane, scratch_root):
    if lane == "full":
        return "/private/tmp"
    if lane != "non-browser" or scratch_root is None:
        raise ValueError("--scratch-root is required for non-browser")
    approved = Path("/Users/macbook/.hermes/cache/scratch")
    root = Path(scratch_root)
    if not root.is_absolute() or not (root == approved or approved in root.parents):
        raise ValueError("Scratch root must be under the approved scratch directory")
    if root.is_symlink():
        raise ValueError("Scratch root cannot be a symlink")
    resolved = root.resolve(strict=True)
    if not resolved.is_dir() or not (resolved == approved.resolve(strict=True) or approved.resolve() in resolved.parents):
        raise ValueError("Scratch root escapes approved directory")
    if resolved.stat().st_uid != os.getuid() or not os.access(resolved, os.W_OK | os.X_OK):
        raise ValueError("Scratch root is not owned and writable")
    return str(resolved)


def reviewed_manifest(manifest_path):
    contents = Path(manifest_path).read_bytes()
    require(hashlib.sha256(contents).hexdigest() == NON_BROWSER_REVIEWED_SHA256,
            "Reviewed manifest digest mismatch")
    return json.loads(contents)


def reviewed_scope_totals(manifest):
    entries = manifest["entries"]
    counts = {"registrations": len(entries), "files": len(manifest["files"]),
              "included": sum(e["disposition"] == "included" for e in entries),
              "browser": sum(e["disposition"] == "browser" for e in entries),
              "performance": sum(e["disposition"] == "performance" for e in entries),
              "included_files": len({e["file"] for e in entries if e["disposition"] == "included"})}
    assert counts == NON_BROWSER_REVIEWED_TOTALS, "Reviewed scope totals drift"
    return counts


def consistent_tap_counts(counts):
    keys = ("tests", "pass", "fail", "cancelled", "skipped", "todo")
    return (all(type(counts.get(k)) is int and counts[k] >= 0 for k in keys) and
            counts["tests"] == sum(counts[k] for k in keys[1:]))


def non_browser_scope(candidate, manifest_path):
    manifest = json.loads(manifest_path.read_text())
    assert manifest["version"] == 1, "Unknown lane manifest"
    actual = sorted(str(p.relative_to(candidate)) for p in (candidate / "test").glob("*.test.js"))
    assert actual == sorted(manifest["files"]), "Lane roster drift"
    for filename, digest in manifest["files"].items():
        target = (candidate / filename).resolve(strict=True)
        assert candidate.resolve() in target.parents, "Source outside candidate"
        assert hashlib.sha256(target.read_bytes()).hexdigest() == digest, "Lane source drift: " + filename
    keys = [json.dumps([e["file"], *e["names"]]) for e in manifest["entries"]]
    assert len(keys) == len(set(keys)), "Ambiguous lane manifest"
    assert all(e["file"] in manifest["files"] and e["names"] and e["disposition"] in
               ("included", "browser", "performance") for e in manifest["entries"]), "Invalid lane case"
    included = sorted({e["file"] for e in manifest["entries"] if e["disposition"] == "included"})
    assert included, "Empty lane"
    return included



BATCH2_FILES = (
    "test/write-regression.integration.test.js",
    "test/accounting-settings.integration.test.js",
    "test/account-management-write.integration.test.js",
    "test/security.integration.test.js",
    "test/journal-entries.integration.test.js",
)
BATCH2_REVIEWED_SHA256 = "37f88e2231b05e7ea3c0b19141faa5ba9baa5f393f37bb54594038252f7165d8"


def batch2_files():
    return list(BATCH2_FILES)


def batch2_scope(manifest):
    subset = {"files": {f: manifest["files"][f] for f in BATCH2_FILES},
              "entries": [e for e in manifest["entries"] if e["file"] in BATCH2_FILES]}
    digest = hashlib.sha256(json.dumps(subset, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    require(digest == BATCH2_REVIEWED_SHA256, "Batch 2 reviewed scope drift")
    entries = subset["entries"]
    counts = {"registrations": len(entries), "files": len(subset["files"]),
              "included": sum(e["disposition"] == "included" for e in entries),
              "browser": sum(e["disposition"] == "browser" for e in entries),
              "performance": sum(e["disposition"] == "performance" for e in entries),
              "included_files": len({e["file"] for e in entries if e["disposition"] == "included"})}
    require(counts == {"registrations": 98, "files": 5, "included": 96,
                      "browser": 2, "performance": 0, "included_files": 5}, "Batch 2 totals drift")
    return counts


def prepare(out, chrome, lane="full", batch2=False):
    host_preflight(chrome)
    candidate = legacy.stage(out)
    files = sorted(str(p.relative_to(candidate)) for p in (candidate / "test").glob("*.test.js"))
    if lane == "non-browser":
        (batch2_scope if batch2 else reviewed_scope_totals)(reviewed_manifest(candidate / "scripts/acceptance/non-browser-manifest.json"))
        files = non_browser_scope(candidate, candidate / "scripts/acceptance/non-browser-manifest.json")
        command(legacy.NODE, "scripts/acceptance/non-browser-manifest.cjs",
                "scripts/acceptance/non-browser-manifest.json", cwd=candidate,
                env={**legacy.ENV, "ALNAWAA_NON_BROWSER_ROOT": str(candidate)})
    require(set(FOCUSED) <= set(files) and
            all(f"test/historical-{name}.integration.test.js" in files for name in
                ("invoice-evidence", "invoice-operation-profiles", "nullable-cost")),
            "Fixture roster is incomplete")
    (out / "artifacts").mkdir()
    (out / "home").mkdir()
    require(shutil.disk_usage(out).free >= 20 * 1024**3, "Less than 20 GiB available after staging")
    write_json(out / "roster.json", {"focused": FOCUSED, "full": files})
    return candidate, batch2_files() if batch2 else files


def colima_paths(scratch, run, lane):
    require(bool(re.fullmatch(r"[a-f0-9]{12}", run)), "Invalid run identity")
    require(lane in ("full", "non-browser"), "Invalid lane")
    profile = ("b" if lane == "non-browser" else "b5reg-") + run
    home = Path(scratch) / ("c" if lane == "non-browser" else "colima")
    context = "colima-" + profile
    if lane == "non-browser":
        sock = home / "_lima" / context / "ssh.sock.1234567890123456"
        require(len(os.fsencode(sock)) < 104, "Generated Lima socket path must be <104 bytes")
    return {"profile": profile, "context": context, "colimaHome": str(home),
            "socket": str(home / profile / "docker.sock")}


def remove_partial_disk(identity):
    require(identity.get("lane") == "non-browser" and "daemon" not in identity and
            not identity.get("guestCreated"), "Not an uncreated non-browser guest")
    scratch = Path(identity["scratch"])
    approved = Path("/Users/macbook/.hermes/cache/scratch").resolve(strict=True)
    require(scratch.resolve(strict=True).is_relative_to(approved) and scratch.resolve() == scratch and
            re.fullmatch(r"b-[a-z0-9_]{8}", scratch.name), "Unverified private scratch")
    expected = colima_paths(scratch, identity["run"], "non-browser")
    require(all(identity.get(k) == v for k, v in expected.items()), "Partial disk identity changed")
    root = Path(identity["colimaHome"])
    guest, profile = root / "_lima" / identity["context"], root / identity["profile"]
    disk = root / "_lima" / "_disks" / identity["context"]
    require(not any(p.exists() or p.is_symlink() for p in (guest, profile, Path(identity["socket"]))),
            "Guest, profile or socket still exists")
    require(root.stat().st_uid == os.getuid() and root.stat().st_mode & 0o077 == 0,
            "Colima home is not private")
    require(all(not p.is_symlink() and p.resolve().is_relative_to(root.resolve())
                for p in (root, root / "_lima", disk.parent, disk)), "Partial disk path escapes private home")
    marker = root / ".acceptance-owner.json"
    require(not marker.is_symlink() and marker.is_file() and json.loads(marker.read_text()) ==
            {k: identity[k] for k in ("run", "scratch", "profile", "context")}, "Cannot prove partial disk ownership")
    require(disk.is_dir() and {p.name for p in disk.iterdir()} == {"datadisk"} and
            (disk / "datadisk").is_file() and not (disk / "datadisk").is_symlink() and
            (disk / "datadisk").stat().st_uid == os.getuid(), "Unexpected partial disk contents")
    processes = command("/bin/ps", "-Ao", "command=", env=legacy.ENV)
    require(not any(value in processes for value in (str(root), identity["profile"], identity["context"])),
            "Run-owned Colima process may still be active")
    opened = subprocess.run(["/usr/sbin/lsof", "-t", "+D", str(disk)], env=legacy.ENV,
                            capture_output=True, text=True, timeout=15)
    require(opened.returncode == 1 and not opened.stdout.strip() and not opened.stderr.strip(),
            "Partial disk openers cannot be excluded")
    shutil.rmtree(disk)
    require(not disk.exists(), "Partial disk remains")
    return True


def vm_environment(identity):
    return {**docker_env(identity), "HOME": identity["vmHome"],
            "COLIMA_HOME": identity["colimaHome"],
            "LIMA_HOME": str(Path(identity["colimaHome"]) / "_lima"),
            "XDG_CACHE_HOME": str(Path(identity["scratch"]) / "cache")}


def start_vm(identity, evidence):
    for key in ("colimaHome", "dockerConfig", "vmHome"):
        Path(identity[key]).mkdir()
    if identity.get("lane") == "non-browser":
        paths = colima_paths(Path(identity["scratch"]), identity["run"], "non-browser")
        require(all(identity.get(k) == v for k, v in paths.items()), "VM path identity changed")
        with (Path(identity["colimaHome"]) / ".acceptance-owner.json").open("x") as marker:
            json.dump({k: identity[k] for k in ("run", "scratch", "profile", "context")}, marker)
    env = vm_environment(identity)
    # Pin every profile invocation to a newly created configuration root.
    flags = ("--runtime", "docker", "--vm-type", "vz", "--arch", "aarch64",
             "--cpus", "2", "--memory", "2", "--root-disk", "4", "--disk", "8",
             "--mount", "none", "--network-mode", "shared", "--network-address=false",
             "--activate=false", "--ssh-config=false", "--ssh-agent=false",
             "--kubernetes=false", "--template=false")
    with (evidence / "colima-start.log").open("w") as log:
        result = subprocess.run([COLIMA, "start", "--profile", identity["profile"], *flags],
                                env=env, stdout=log, stderr=subprocess.STDOUT, timeout=600)
    if identity.get("lane") == "non-browser":
        identity["guestCreated"] = (Path(identity["colimaHome"]) / "_lima" / identity["context"]).exists()
    require(result.returncode == 0, "Independent Colima start failed")
    root = Path(identity["colimaHome"])
    guest = root / "_lima" / identity["context"]
    require(guest.resolve().is_relative_to(root.resolve()) and guest.is_dir(),
            "Run-owned Lima instance directory is missing")
    configuration = (guest / "lima.yaml").read_text()
    require(re.search(r"^vmType:\s*vz\s*$", configuration, re.M) and
            not re.search(r"^mounts:\s*\n[ \t]*-", configuration, re.M),
            "Unexpected Lima VM type or host mounts")
    require(Path(identity["socket"]).is_socket(), "Run-owned Docker socket is missing")
    contexts = command(legacy.DOCKER, "context", "ls", "--format", "{{.Name}}",
                       env=docker_env(identity)).splitlines()
    if identity["context"] not in contexts:
        command(legacy.DOCKER, "context", "create", identity["context"], "--docker",
                f'host=unix://{identity["socket"]}', env=docker_env(identity))
    endpoint = docker(identity, "context", "inspect", identity["context"], "--format",
                      "{{.Endpoints.docker.Host}}")
    require(endpoint == f'unix://{identity["socket"]}', "Unexpected Docker socket")
    identity["daemon"] = docker(identity, "info", "--format", "{{.ID}}|{{.OSType}}|{{.Architecture}}")
    require(re.fullmatch(r"[^|]+\|linux\|(aarch64|arm64)", identity["daemon"]),
            "Unexpected daemon architecture")
    require(not docker(identity, "ps", "-aq") and not docker(identity, "volume", "ls", "-q"),
            "New daemon has existing containers or volumes")
    write_json(evidence / "vm.json", identity)


def start_database(identity, secrets_by_role, evidence):
    transport(identity)
    require(not legacy.listeners((PORT,)), "Fixture port is already occupied")
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", PORT))
    repo = "docker.io/library/postgres"
    if identity.get("approvedImageDigest"):
        require(re.fullmatch(r"docker.io/library/postgres@sha256:[a-f0-9]{64}", identity["approvedImageDigest"]),
                "Image must be an immutable official PostgreSQL manifest")
        identity["imageDigest"] = identity["approvedImageDigest"]
    else:
        manifest = json.loads(docker(identity, "manifest", "inspect", repo + ":18", timeout=90))
        choices = [entry["digest"] for entry in manifest["manifests"]
                   if entry["platform"]["os"] == "linux" and entry["platform"]["architecture"] == "arm64"]
        require(len(choices) == 1 and re.fullmatch(r"sha256:[a-f0-9]{64}", choices[0]),
                "Unable to resolve a single immutable PostgreSQL ARM64 manifest")
        identity["imageDigest"] = repo + "@" + choices[0]
    docker(identity, "pull", "--platform", "linux/arm64", identity["imageDigest"], timeout=240)
    image = docker(identity, "image", "inspect", "--format", "{{.Id}}|{{.Os}}|{{.Architecture}}",
                   identity["imageDigest"]).split("|")
    require(len(image) == 3 and image[1:] == ["linux", "arm64"], "Image platform mismatch")
    identity["image"] = image[0]
    label = f'alnawaa.acceptance={identity["run"]}'
    require(docker(identity, "volume", "create", "--label", label, identity["volume"]) ==
            identity["volume"], "Volume creation returned a different name")
    identity["volumeCreated"] = True
    identity["container"] = docker(
        identity, "create", "--pull", "never", "--name", identity["profile"] + "-pg18",
        "--label", label, "--restart", "no", "--memory", "1g", "--cpus", "1.5",
        "--pids-limit", "256", "--shm-size", "128m", "--network", "bridge", "--ipc", "private",
        "-p", f"127.0.0.1:{PORT}:5432", "-v", f'{identity["volume"]}:/var/lib/postgresql',
        "-e", "POSTGRES_PASSWORD_FILE=/phase1-bootstrap",
        "-e", f'POSTGRES_DB={identity["database"]}', "-e", "POSTGRES_HOST_AUTH_METHOD=scram-sha-256",
        "-e", "POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256",
        identity["image"], "-c", f'cluster_name={identity["database"]}', "-c", "log_statement=none",
        "-c", "log_min_error_statement=panic")
    write_json(evidence / "provisioned.json", identity)
    transport(identity, running=False)
    with tempfile.NamedTemporaryFile(mode="w", dir=identity["scratch"]) as bootstrap:
        bootstrap.write(secrets_by_role["admin"])
        bootstrap.flush()
        docker(identity, "cp", bootstrap.name, identity["container"] + ":/phase1-bootstrap")
    docker(identity, "start", identity["container"])
    for _ in range(60):
        try:
            ready = docker(identity, "exec", identity["container"], "pg_isready", "-h", "127.0.0.1")
            if ready.endswith("accepting connections"):
                break
        except RuntimeError:
            time.sleep(1)
    else:
        raise RuntimeError("Disposable PostgreSQL did not start")
    listeners = legacy.listeners((PORT,))
    require(len(listeners) == 1 and listeners[0][1] == f"127.0.0.1:{PORT}", "Invalid host listener")
    listener_command = command("/bin/ps", "-p", listeners[0][0], "-o", "command=", env=legacy.ENV)
    require(identity["context"] in listener_command or identity["colimaHome"] in listener_command,
            "Loopback listener process is not attributable to the new VM")
    identity["listener"] = listeners[0]
    transport(identity)
    identity["systemId"] = control_file(identity)

    main, owner, app = (identity[key] for key in ("database", "owner", "app"))
    recovery = main + "_recovery"
    docker(identity, "exec", "-i", identity["container"], "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
           "-U", "postgres", "-d", main, stdin=f"""
CREATE ROLE "{owner}" LOGIN CREATEROLE PASSWORD '{secrets_by_role["owner"]}';
CREATE ROLE "{app}" LOGIN PASSWORD '{secrets_by_role["runtime"]}';
ALTER DATABASE "{main}" OWNER TO "{owner}";
ALTER ROLE "{owner}" IN DATABASE "{main}" SET createrole_self_grant = 'set, inherit';
CREATE DATABASE "{recovery}" OWNER "{owner}";
REVOKE ALL ON DATABASE "{main}", "{recovery}" FROM PUBLIC;
GRANT CONNECT ON DATABASE "{main}" TO "{app}";
GRANT pg_read_all_settings TO "{owner}";
GRANT EXECUTE ON FUNCTION pg_control_system() TO "{owner}";
""")
    # Function grants are scoped to a database, including this catalog grant.
    docker(identity, "exec", "-i", identity["container"], "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
           "-U", "postgres", "-d", recovery,
           stdin=f'GRANT EXECUTE ON FUNCTION pg_control_system() TO "{owner}";')
    urls = {
        key: f'postgresql://{role}:{secrets_by_role[password]}@127.0.0.1:{PORT}/{db}?schema=public'
        for key, role, password, db in (("main", owner, "owner", main), ("runtime", app, "runtime", main),
                                        ("recovery", owner, "owner", recovery))
    }
    identity["sql"] = owner_fingerprint(identity, urls["main"])
    identity["recoverySql"] = owner_fingerprint(identity, urls["recovery"], "recovery")
    for kind, fingerprint, db in (("main", identity["sql"], main),
                                   ("recovery", identity["recoverySql"], recovery)):
        parts = fingerprint.split("|")
        require(len(parts) == 10 and parts[:4] == [db, owner, main, "18"] and
                parts[4] and parts[5] == "5432" and parts[6].isdigit() and
                parts[7:] == [owner, identity["systemId"], "/var/lib/postgresql/18/docker"],
                f"{kind} database identity differs from the manifest")
    require(identity["sql"].split("|")[6] != identity["recoverySql"].split("|")[6],
            "Main and recovery database OIDs must differ")
    return urls


def check_inventory(before, after, historical=False):
    for kind, start in before.items():
        expected = dict(start)
        if historical:
            observed = set(after[kind]["schemas"]) - {"public"}
            spec = HISTORICAL_SCHEMAS[kind]
            require(len(observed) == len(spec) and
                    all(sum(bool(re.fullmatch(pattern, name)) for name in observed) == 1 for pattern in spec),
                    f"Unexpected {kind} historical fixture schemas: {sorted(observed)}")
            expected["schemas"] = sorted(["public", *observed])
        require(after[kind] == expected, f"Unexpected {kind} fixture inventory: {after[kind]}")


def sanitize(contents, secret_values):
    for value in secret_values:
        contents = contents.replace(value, "[REDACTED]")
    return re.sub(r"postgres(?:ql)?://[^\s'\"<>]+", "[REDACTED DATABASE URL]", contents)


def run_tests(candidate, files, env, evidence, name, secret_values):
    if env.get("ALNAWAA_ACCEPTANCE_BATCH") == "2":
        require(env.get("ALNAWAA_NON_BROWSER_MANIFEST"), "Batch 2 requires registration guards")
        batch2_scope(reviewed_manifest(Path(env["ALNAWAA_NON_BROWSER_MANIFEST"])))
        require(files and len(files) == len(set(files)) and set(files) <= set(BATCH2_FILES), "Outside Batch 2 roster")
    if env.get("ALNAWAA_NON_BROWSER_MANIFEST"):
        reviewed_manifest(Path(env["ALNAWAA_NON_BROWSER_MANIFEST"]))
        records = evidence / (name + "-registrations")
        records.mkdir()
        env = {**env, "ALNAWAA_NON_BROWSER_EVIDENCE": str(records)}
    started = time.monotonic()
    with tempfile.TemporaryFile(mode="w+b", dir=env["TMPDIR"]) as raw:
        result = subprocess.run([legacy.NODE, "--test", "--test-concurrency=1",
                                 "--test-timeout=60000", "--test-reporter=tap", *files],
                                cwd=candidate, env=env, stdout=raw, stderr=subprocess.STDOUT)
        raw.seek(0)
        tap = sanitize(raw.read().decode(errors="replace"), secret_values)
    (evidence / (name + ".tap")).write_text(tap)
    counts = {}
    for key in ("tests", "pass", "fail", "cancelled", "skipped", "todo"):
        matches = re.findall(rf"^# {key} (\d+)$", tap, re.M)
        if len(matches) == 1:
            counts[key] = int(matches[0])
    write_json(evidence / (name + ".json"),
               {"files": files, "exit": result.returncode, "seconds": round(time.monotonic()-started, 2),
                "counts": counts})
    if env.get("ALNAWAA_NON_BROWSER_MANIFEST"):
        require(consistent_tap_counts(counts), "Inconsistent TAP counter partition")
    require(tap.startswith("TAP version ") and len(counts) == 6 and counts["tests"] > 0 and
            counts["tests"] == counts["pass"] and result.returncode == 0 and
            not any(counts[k] for k in ("fail", "cancelled", "skipped", "todo")),
            f"{name} failed the TAP acceptance gate: {counts}")

    if env.get("ALNAWAA_NON_BROWSER_MANIFEST"):
        manifest = reviewed_manifest(Path(env["ALNAWAA_NON_BROWSER_MANIFEST"]))
        is_batch2 = env.get("ALNAWAA_ACCEPTANCE_BATCH") == "2"
        audited = (batch2_scope if is_batch2 else reviewed_scope_totals)(manifest)
        if is_batch2:
            require(set(files) <= set(BATCH2_FILES), "Outside Batch 2 roster")
            manifest = {**manifest, "entries": [e for e in manifest["entries"] if e["file"] in BATCH2_FILES]}
        expected = {json.dumps([e["file"], *e["names"]], separators=(",", ":"), ensure_ascii=False) for e in manifest["entries"]
                    if e["file"] in files and e["disposition"] == "included"}
        rows = [json.loads(p.read_text()) for p in records.glob("*.json")]
        executed = [key for row in rows for key in row.get("executed", [])]
        observed = [key for row in rows for key in row.get("observed", [])]
        all_expected = {json.dumps([e["file"], *e["names"]], separators=(",", ":"), ensure_ascii=False) for e in manifest["entries"] if e["file"] in files}
        require(rows and all(r["status"] == "CALLBACKS-COMPLETED" for r in rows) and
                len(executed) == len(set(executed)) and set(executed) == expected and
                len(observed) == len(set(observed)) and set(observed) == all_expected and
                counts["tests"] == len(expected), "Lane registration/execution mismatch")
        write_json(evidence / (name + "-lane.json"), {"reviewed-manifest-sha256": NON_BROWSER_REVIEWED_SHA256,
                   "batch2-scope-sha256": BATCH2_REVIEWED_SHA256 if is_batch2 else None,
                   "audited-total": audited["registrations"], "audited-totals": audited,
                   "excluded-browser-count": audited["browser"], "excluded-performance-count": audited["performance"],
                   "exclusion-dispositions": {"browser": "OWNER-DEFERRED", "performance": "OWNER-DEFERRED" if is_batch2 else "OUT-OF-SCOPE — DEFERRED"},
                   "included": len(expected), "observed": len(observed),
                   "executed": len(executed), "excluded-browser": [e for e in manifest["entries"] if e["disposition"] == "browser"],
                   "excluded-performance": [e for e in manifest["entries"] if e["disposition"] == "performance"]})


def cleanup(identity, evidence, protected):
    root = Path(identity["colimaHome"])
    if "daemon" in identity:
        if "container" in identity:
            running = docker(identity, "inspect", "--format", "{{.State.Running}}", identity["container"])
            if running == "true" and "listener" not in identity:
                addresses = legacy.listeners((PORT,))
                require(len(addresses) == 1 and addresses[0][1] == f"127.0.0.1:{PORT}",
                        "Could not identify the running disposable container for cleanup")
                identity["listener"] = addresses[0]
            transport(identity, running=running == "true")
            docker(identity, "rm", "-f", identity["container"])
            del identity["container"]
        transport(identity)
        if identity.get("volumeCreated"):
            label = '{{.Driver}}|{{index .Labels "alnawaa.acceptance"}}'
            require(docker(identity, "volume", "inspect", "--format", label, identity["volume"]) ==
                    f'local|{identity["run"]}', "Cannot prove volume ownership for cleanup")
            docker(identity, "volume", "rm", identity["volume"])
        require(not docker(identity, "ps", "-aq") and not docker(identity, "volume", "ls", "-q"),
                "Disposable daemon retains containers or volumes")
    if root.exists() and any(root.iterdir()):
        # Colima itself resolves this exact name under the private root.
        guest = root / "_lima" / identity["context"]
        disk = root / "_lima" / "_disks" / identity["context"]
        require(all(p.resolve().is_relative_to(root.resolve()) for p in (guest, disk)),
                "Cannot prove ownership of VM or disk")
        profile = root / identity["profile"]
        if (identity.get("lane") == "non-browser" and disk.exists() and not guest.exists() and
                not profile.exists() and "daemon" not in identity and not identity.get("guestCreated")):
            remove_partial_disk(identity)
            write_json(evidence / "partial-disk-cleanup.json", {"path": str(disk), "removed": True,
                       "ownershipVerified": True, "guestProfileAbsent": True, "noProcessOrOpener": True})
        elif guest.exists() or disk.exists() or profile.exists():
            command(COLIMA, "delete", "--profile", identity["profile"], "--data", "--force",
                    env=vm_environment(identity), timeout=90)
        require(not any(p.exists() for p in (guest, disk, profile)) and not Path(identity["socket"]).exists(),
                "Disposable VM, socket or disk remains")
    after = legacy.listeners(PROTECTED_PORTS)
    write_json(evidence / "cleanup.json", {"protectedBefore": protected, "protectedAfter": after,
               "fixtureListenerGone": not legacy.listeners((PORT,)),
               "runVmAbsent": not (root / "_lima" / identity["context"]).exists()})
    require(after == protected and not legacy.listeners((PORT,)), "Listener preservation check failed")


def seed_colima_cache(out, image, evidence):
    cache_key = legacy.hashlib.sha256(COLIMA_BASE_IMAGE.encode()).hexdigest()
    require(image.is_file() and image.name == cache_key, "Cached image does not match the Colima release URL")
    require(command(COLIMA, "version", env=legacy.ENV).splitlines()[0] == "colima version 0.10.3",
            "Cached image selection requires the reviewed Colima version")
    target = out / "cache" / "colima" / "caches" / cache_key
    target.parent.mkdir(parents=True)
    command("/bin/cp", "-c", str(image), str(target), env=legacy.ENV)
    write_json(evidence / "colima-base-image.json", {"source": COLIMA_BASE_IMAGE, "sha256": legacy.digest(target)})


def main(evidence, chrome, preflight_only, cache_image, diagnose=False, security_diagnose=False, image_digest=None, lane="full", scratch_root=None, batch2=False, runtime_preflight_only=False):
    require(not batch2 or (lane == "non-browser" and chrome is None and not (diagnose or security_diagnose or preflight_only)), "Batch 2 requires non-browser operational mode")
    require(not runtime_preflight_only or batch2, "Runtime preflight stop requires Batch 2")
    scratch = scratch_directory(lane, scratch_root)
    os.umask(0o077)
    evidence.mkdir(mode=0o700)
    protected = legacy.listeners(PROTECTED_PORTS)
    out = Path(tempfile.mkdtemp(prefix="b-" if lane == "non-browser" else "alnawaa-b5-", dir=scratch))
    print(f"Private scratch: {out}", flush=True)
    token = secrets.token_hex(6)
    paths = colima_paths(out, token, lane)
    profile = paths["profile"]
    identity = {"run": token, "scratch": str(out), **paths,
                "dockerConfig": str(out / "docker"),
                "vmHome": str(out / "vm-home"),
                "volume": profile + "-data", "database": "alnawaa_regression_phase1_" + token,
                "owner": "phase1_owner_" + token, "app": "phase1_app_" + token}
    identity["lane"] = lane
    if image_digest:
        identity["approvedImageDigest"] = image_digest
    secrets_by_role = {key: secrets.token_hex(32) for key in ("admin", "owner", "runtime")}
    state = "host and candidate preflight"
    try:
        candidate, files = prepare(out, chrome, lane, batch2=batch2) if batch2 else prepare(out, chrome, lane)
        command("/usr/bin/clang", "-Wall", "-Wextra", "-Werror", str(candidate / "scripts/acceptance/confined-startup.c"), "-o", str(out / "confined-startup"), env=legacy.ENV)
        sentinel = socket.socket()
        sentinel.bind(("127.0.0.1", 0))
        sentinel.listen(2)
        confinement_port = str(sentinel.getsockname()[1])
        command(str(out / "confined-startup"), confinement_port, "--control", env=legacy.ENV)
        command("/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)(deny network*)", str(out / "confined-startup"), confinement_port, "/usr/bin/true", env=legacy.ENV)
        write_json(evidence / "confinement.json", {"controlConnected": True, "sandboxDeniedBeforeExec": True, "port": confinement_port})
        for name in ("release-candidate.json", "roster.json", "prisma-generate.log"):
            shutil.copyfile(out / name, evidence / name)
        if preflight_only:
            return
        if lane == "non-browser":
            shutil.copyfile(candidate / "scripts/acceptance/non-browser-manifest.json", evidence / "non-browser-scope.json")
        if batch2:
            write_json(evidence / "batch2-scope.json", {"sha256": BATCH2_REVIEWED_SHA256, "files": batch2_files(), "totals": batch2_scope(reviewed_manifest(candidate / "scripts/acceptance/non-browser-manifest.json"))})
        state = "independent VM"
        if cache_image:
            seed_colima_cache(out, cache_image, evidence)
        print("Starting fresh independent Colima VM", flush=True)
        start_vm(identity, evidence)
        state = "database identity"
        urls = start_database(identity, secrets_by_role, evidence)
        initial = baseline(identity, urls)
        for kind, inventory_start in initial.items():
            require(inventory_start["schemas"] == ["public"] and inventory_start["publicObjects"] == 0 and
                    inventory_start["otherSessions"] == 0 and inventory_start["databases"] ==
                    sorted(["postgres", "template0", "template1", identity["database"],
                            identity["database"] + "_recovery"]), f"Unexpected initial {kind} database inventory")
        write_json(out / "identity.json", identity)
        write_json(evidence / "identity.json", {**identity, "initialInventory": initial})
        env = {**docker_env(identity), "HOME": str(out / "home"), "TMPDIR": str(out),
               "DATABASE_URL": "", "ALNAWAA_TEST_DATABASE_URL": urls["main"],
               "ALNAWAA_TEST_DATABASE_SYSTEM_ID": identity["systemId"],
               "ALNAWAA_TEST_CHROME": str(chrome), "ALNAWAA_ACCEPTANCE_RUN": token,
               "ALNAWAA_ACCEPTANCE_RUNTIME_URL": urls["runtime"], "ALNAWAA_ACCEPTANCE_RECOVERY_URL": urls["recovery"],
               "ALNAWAA_ACCEPTANCE_PYTHON": sys.executable, "ALNAWAA_ACCEPTANCE_INDEPENDENT": "1",
               "ALNAWAA_ACCEPTANCE_IDENTITY": str(out / "identity.json"),
               "NODE_OPTIONS": "--require=" + str(candidate / "scripts/acceptance/independent-preload.cjs")}
        env["ALNAWAA_ACCEPTANCE_CONFINED_EXEC"] = str(out / "confined-startup")
        env["ALNAWAA_ACCEPTANCE_CONFINEMENT_PORT"] = confinement_port
        if lane == "non-browser":
            forbidden = out / "non-browser-chrome-must-not-exist"
            require(not forbidden.exists(), "Forbidden Chrome path exists")
            env.update({"ALNAWAA_TEST_CHROME": str(forbidden),
                        "ALNAWAA_NON_BROWSER_ROOT": str(candidate),
                        "ALNAWAA_NON_BROWSER_MANIFEST": str(candidate / "scripts/acceptance/non-browser-manifest.json"),
                        "NODE_OPTIONS": "--require=" + str(candidate / "scripts/acceptance/runtime-role.cjs") +
                                        " --require=" + str(candidate / "scripts/acceptance/non-browser-loader.cjs")})

        if batch2:
            env["ALNAWAA_ACCEPTANCE_BATCH"] = "2"
        env.update(fixture_output_environment(candidate, out / "artifacts"))
        state = "fixture contract preflight"
        print(state, flush=True)
        preflight = subprocess.run([legacy.NODE, "scripts/acceptance/fixture-preflight.cjs"],
                                   cwd=candidate, env=env, capture_output=True, text=True, timeout=120)
        (evidence / "fixture-preflight.log").write_text(
            sanitize(preflight.stdout + preflight.stderr, secrets_by_role.values()))
        require(preflight.returncode == 0, "Fixture contract preflight failed")
        preflight_inventory = baseline(identity, urls)
        write_json(evidence / "preflight-inventory.json", preflight_inventory)
        check_inventory(initial, preflight_inventory)
        if runtime_preflight_only:
            state = "Batch 2 real PostgreSQL preflight passed; stopped before tests"
            return
        selected = [FOCUSED[3]] if security_diagnose else ([FOCUSED[0], FOCUSED[3]] if diagnose else (batch2_files() if batch2 else FOCUSED))
        for index, filename in enumerate(selected, 1):
            state = f"focused {index}: {filename}"
            print(state, flush=True)
            check_inventory(initial, baseline(identity, urls))
            run_tests(candidate, [filename], env, evidence, f"focused-{index}", secrets_by_role.values())
            after = baseline(identity, urls)
            write_json(evidence / f"focused-{index}-inventory.json", after)
            check_inventory(initial, after)
        if batch2:
            after = baseline(identity, urls)
            check_inventory(initial, after)
            write_json(evidence / "batch2-final-inventory.json", after)
            write_json(evidence / "batch2-scope.json", {"sha256": BATCH2_REVIEWED_SHA256, "files": batch2_files(), "totals": batch2_scope(reviewed_manifest(candidate / "scripts/acceptance/non-browser-manifest.json"))})
            state = "Batch 2 test gates passed"
            return
        if diagnose or security_diagnose:
            state = "diagnostic files passed; owner disposition remains required"
            return
        state = "full sorted regression suite"
        print(state, flush=True)
        run_tests(candidate, files, env, evidence, "full", secrets_by_role.values())
        after = baseline(identity, urls)
        write_json(evidence / "full-inventory.json", after)
        check_inventory(initial, after, historical=True)
        state = "test gates passed"
    finally:
        write_json(evidence / "last-stage.json", {"stage": state})
        for netlog in out.glob("chrome-network-*.json"):
            (evidence / netlog.name).write_text(sanitize(netlog.read_text(errors="replace"), secrets_by_role.values()))
        try:
            cleanup(identity, evidence, protected)
            for artifact in (out / "artifacts").glob("performance-*.json"):
                (evidence / artifact.name).write_text(sanitize(artifact.read_text(), secrets_by_role.values()))
            manifest = out / "release-candidate.json"
            if manifest.exists():
                source = json.loads(manifest.read_text())
                require(legacy.run("git", "rev-parse", "HEAD", cwd=legacy.ROOT) == source["head"] and
                        all(legacy.digest(legacy.ROOT / filename) == digest for filename, digest in
                            source["sha256"].items()), "Candidate source changed during acceptance")
                write_json(evidence / "preservation.json", {"candidateFilesMatched": len(source["sha256"]),
                           "gitHead": source["head"]})
        except Exception:
            print(f"Cleanup or preservation could not be verified. Scratch retained at {out}", file=sys.stderr)
            raise
        else:
            if "sentinel" in locals():
                sentinel.close()
            shutil.rmtree(out)


if __name__ == "__main__":
    require(not sys.flags.optimize, "Run without Python optimization")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", type=Path, required=True, help="new evidence directory")
    parser.add_argument("--chrome", type=Path)
    parser.add_argument("--lane", choices=("full", "non-browser"), default="full")
    parser.add_argument("--scratch-root", type=Path, help="required approved scratch directory for non-browser lane")
    parser.add_argument("--batch2", action="store_true", help="exact five-file non-browser Batch 2 roster only")
    parser.add_argument("--runtime-preflight-only", action="store_true", help="Batch 2: provision, verify migration/grant/recovery contract, then clean up without tests")
    parser.add_argument("--preflight-only", action="store_true")
    parser.add_argument("--postgres-image-digest")
    parser.add_argument("--security-diagnose", action="store_true")
    parser.add_argument("--diagnose", action="store_true", help="run unchanged write and security files without advancing acceptance")
    parser.add_argument("--colima-cache-image", type=Path, help="local cache entry for the reviewed Colima base image")
    options = parser.parse_args()
    if options.lane == "non-browser" and options.scratch_root is None:
        parser.error("--scratch-root is required for non-browser")
    if options.lane == "full" and options.scratch_root is not None:
        parser.error("--scratch-root is only for non-browser")
    if options.lane == "full" and options.chrome is None:
        parser.error("--chrome is required for the full lane")
    if options.lane == "non-browser" and (options.chrome or options.diagnose or options.security_diagnose):
        parser.error("non-browser lane forbids Chrome and diagnostic modes")
    if options.batch2 and (options.lane != "non-browser" or options.preflight_only or options.diagnose or options.security_diagnose):
        parser.error("--batch2 requires non-browser and forbids host-only/diagnostic modes")
    if options.runtime_preflight_only and not options.batch2:
        parser.error("--runtime-preflight-only requires --batch2")
    main(options.evidence.resolve(), options.chrome.resolve(strict=True) if options.chrome else None, options.preflight_only,
         options.colima_cache_image.resolve(strict=True) if options.colima_cache_image else None, options.diagnose, options.security_diagnose, options.postgres_image_digest, options.lane, options.scratch_root, options.batch2, options.runtime_preflight_only)
