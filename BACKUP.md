# Backup and Restore Guide

Backups contain business and financial information. Store them outside the application directory, encrypt them at rest, limit access to the deployment operator, and test restoration regularly.

## Official production recovery

PostgreSQL is the authoritative production database. Server-side PostgreSQL backup and restore is the official production recovery process. Use the PostgreSQL Backup and PostgreSQL Restore procedures below, protected off-host retention, and independently verified restoration into an isolated recovery database. Preserve required roles, grants, configuration and recovery secrets separately; a database dump alone is not a cluster-role or secret-store backup.

The ERP has no user-facing JSON Import, Export or Download backup controls. Signed application JSON is not a full PostgreSQL backup and is not a wrapper around pg_dump. It does not contain the complete database schema, migrations, indexes, constraints, accounting tables, authentication credentials, sessions or audit history. HMAC signing authenticates the envelope; it does not encrypt its financial contents.

## Required recovery configuration

Set a unique `ALNAWAA_BACKUP_SIGNING_KEY` of at least 32 characters in the private production environment. The application signs operator-requested JSON exports with this key and accepts only backups carrying a valid signature from the same key.

Also set an independent `ALNAWAA_SESSION_SIGNING_KEY` of at least 32 characters. Do not reuse the backup-signing key for sessions or any other purpose.

Keep the key in a managed secret store or another protected recovery location. If it is lost or changed, previously signed application JSON exports cannot be imported through the application. Do not place the key in a repository, a ticket, or a backup filename.

The application also writes a private safety copy before an import or reset. By default it is placed in `data/backups/`; set `ALNAWAA_BACKUP_DIR` to a protected, monitored location outside the deployment directory. Safety copies are incident-recovery artifacts, not signed import envelopes: the import API accepts only valid signed export envelopes.

## Signed JSON API — internal/operator capability only

GET /api/export and POST /api/import remain available as an internal/operator recovery capability, not an end-user backup feature. This designation does not add a network restriction or disable the endpoints: existing authentication, authorization, feature checks, rate limiting, CSRF and restore safeguards still apply.

The export is a signed operational snapshot, with sanitized user identities but without credentials, sessions or audit history. Import deliberately retains the current deployment's users, modules, feature-visibility policy, audit history and financial-void ledger; it is not complete database disaster recovery.

An authorized operator must first open a controlled maintenance window, stop other application instances, and create and verify a PostgreSQL backup. In production, enable ALNAWAA_ENABLE_DESTRUCTIVE_RESTORE=true only for that window. Use the retained authenticated API with the original signed envelope, explicit RESTORE confirmation, current administrator password and required CSRF/session context. Unsigned, altered or differently signed envelopes are rejected; historical-data checks remain mandatory. A private safety copy is created before replacement, an audit entry is recorded, and other sessions are revoked. Disable the destructive-restore flag and restart after verification.

The ERP no longer provides a JSON picker or restore confirmation dialog. No new operator client is supplied by this UI change. Keep signing keys protected; preserve old signed envelopes where required. A local safety copy is not a substitute for PostgreSQL backup.

## Legacy JSON file preservation — not production database backup

This applies only to legacy JSON files. It does not back up authoritative PostgreSQL data. Run this from the project directory only when an operator explicitly needs those legacy artifacts:

```bash
BACKUP_DIR="backups/json-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR/data"
cp -p data/*.json "$BACKUP_DIR/data/"
shasum -a 256 "$BACKUP_DIR"/data/*.json > "$BACKUP_DIR/SHA256SUMS"
```

On Linux, `sha256sum "$BACKUP_DIR"/data/*.json > "$BACKUP_DIR/SHA256SUMS"` is equivalent. Restrict the resulting backup directory to the deployment operator and copy it to encrypted off-host storage.

## PostgreSQL Backup

Run this on the VPS:

```bash
BACKUP_DIR="backups/postgres-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
pg_dump --host=localhost --port=5432 --username=alnawaa_user --format=custom --file="$BACKUP_DIR/alnawaa_erp.dump" alnawaa_erp
```

The password is not stored in commands. PostgreSQL will prompt for it unless your server uses a secure `.pgpass` file or environment-managed secret. Protect the resulting dump with encrypted storage and copy it off-host.

## PostgreSQL Restore

This is a destructive infrastructure operation. Stop the ERP, restore only from a verified dump, and use a maintenance database or an owner-approved target. Do not run a clean restore against the live database merely to test a backup.

Restore into an empty database or a database you intentionally prepared for restore:

```bash
pg_restore --host=localhost --port=5432 --username=alnawaa_user --dbname=alnawaa_erp --clean --if-exists backups/postgres-YYYYMMDD-HHMMSS/alnawaa_erp.dump
```

Then validate:

```bash
npm run db:validate
npm run storage:health
```

## Intentional JSON fallback

When `DATABASE_URL` is configured, the server refuses to start if PostgreSQL is unavailable or its import has not been validated. It does not silently switch to JSON storage.

Use JSON only for an intentional, controlled recovery. Remove `DATABASE_URL` from the private runtime configuration, or set `ALNAWAA_ALLOW_JSON_FALLBACK=true` temporarily when a configured PostgreSQL connection must be bypassed. Confirm the JSON file is the intended recovery copy and configure a usable administrator with `ALNAWAA_BOOTSTRAP_ADMIN_EMAIL` and `ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD` if necessary.

Never use the fallback flag as a routine production availability mechanism; it can split live data between PostgreSQL and JSON storage.

## Full Rollback To JSON

1. Stop the ERP service.
2. Remove `DATABASE_URL` from the private service environment, or set `ALNAWAA_ALLOW_JSON_FALLBACK=true` only for the controlled recovery window.
3. Restore and verify the intended `data/database.json` copy; ensure it is readable only by the service account.
4. Set bootstrap administrator credentials if the recovered database has no active administrator with usable password credentials.
5. Start the server:

```bash
npm start
```

The server will log:

```text
Storage: json
```

Do not delete PostgreSQL data during rollback. Keep it for diagnosis until the owner approves cleanup, and reconcile any records created while running from JSON before returning to PostgreSQL.
