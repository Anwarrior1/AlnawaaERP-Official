# Backup and Restore Guide

Backups contain business and financial information. Store them outside the application directory, encrypt them at rest, limit access to the deployment operator, and test restoration regularly.

## Required recovery configuration

Set a unique `ALNAWAA_BACKUP_SIGNING_KEY` of at least 32 characters in the private production environment. The application signs browser exports with this key and accepts only backups carrying a valid signature from the same key.

Also set an independent `ALNAWAA_SESSION_SIGNING_KEY` of at least 32 characters. Do not reuse the backup-signing key for sessions or any other purpose.

Keep the key in a managed secret store or another protected recovery location. If it is lost or changed, previously signed browser exports cannot be imported through the application. Do not place the key in a repository, a ticket, or a backup filename.

The application also writes a private safety copy before an import or reset. By default it is placed in `data/backups/`; set `ALNAWAA_BACKUP_DIR` to a protected, monitored location outside the deployment directory. Safety copies are incident-recovery artifacts, not browser-import files: the browser import accepts only signed export envelopes.

## Application export and restore

An administrator can create a signed backup from the Settings screen. The export contains operational data but excludes password hashes, session data, audit history, and authorization settings.

To restore it, first open a controlled maintenance window: stop other app instances, take and verify a PostgreSQL dump, and set `ALNAWAA_ENABLE_DESTRUCTIVE_RESTORE=true` only for that window. Sign in as an administrator, choose the exported `.json` file in Settings, and re-enter the current administrator password. The current deployment's users, modules, and feature-visibility policy remain in place. An altered, unsigned, or backup-signed-with-a-different-key file is rejected. Set the flag back to `false` and restart the service as soon as the restore is verified.

Before importing, capture and verify a database-level backup as well. Import is a high-impact action and creates a local safety copy first; that safety copy is not a substitute for a PostgreSQL dump.

## Manual JSON Backup

Run this from the project directory:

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
