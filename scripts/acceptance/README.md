# Local PostgreSQL 18 acceptance

Run from the Alnawaa repository with the prior audit's TAP file and a supported local Chrome executable.

```sh
python3 scripts/acceptance/run.py /absolute/path/to/audit/tests.tap /absolute/path/to/chrome
python3 scripts/acceptance/ledger.py /private/tmp/alnawaa-phase1-<run-directory-suffix>
```

Optional exact repository-relative test paths after the Chrome path run only those test files from the 438-case audit roster. Preserve the full and supplemental ledgers separately.

The runner requires the existing local Colima context, the locally cached `postgres:18` image, the preview listeners on 4282 and 55463, and a free 55474. It creates a private scratch directory. A new labeled container and volume host the database. The image ID, mounts, published port, system identifier and SQL identity bind the run. The preview control-file ID is sampled through its container without opening a database connection. Host, Docker daemon and VM resources are shared.

The PostgreSQL bootstrap administrator provisions the two fixture roles inside the run container. The migrator creates schemas and temporary roles for direct SQL fixtures. Application children receive a separate role with DML in their fixture schema and the routine grants needed by the service. The runtime role has no schema creation, role creation, temporary-table permission or ownership. Private accounting tickets and direct audit writes retain their restrictions. This profile is for local acceptance only. Repeat staging authorization with an approved production grant model.

The candidate is staged from a source allowlist, including untracked source, test and asset files. Dependency versions are checked against the lockfile. Local settings, data, backups, credentials, version control metadata and audit output are left outside the candidate. The runner uses a filtered environment and does not execute package lifecycle hooks.

The printed directory contains the manifest, migration and test output, database identity and preservation evidence. If interrupted, identify runs through the `alnawaa.acceptance` labels and match the recorded container and volume before cleanup. Retain the original TAP evidence when interpreting failed setup, skips, or missing assertions.
