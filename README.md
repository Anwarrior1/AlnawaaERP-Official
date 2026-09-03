# AlnawaaERP Official

AlnawaaERP Official is a server-backed ERP web app for a medicine-selling company.

## Run Locally

Use the bundled Node runtime from this Codex workspace:

```bash
/Users/macbook/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node server.js
```

Then open:

```text
http://localhost:4280
```

For production, run the app behind HTTPS and a reverse proxy. Do not expose the development HTTP listener directly to a LAN or the public internet. `NODE_ENV=production` requires PostgreSQL, HSTS, secure cookies, a backup-signing secret, a separate session-signing secret, and loopback-only binding.

## First administrator / legacy-password rotation

There is no built-in administrator password. Before the first start, or to rotate a legacy account that used the former known default password, set `ALNAWAA_BOOTSTRAP_ADMIN_EMAIL` and `ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD` in a private runtime environment. The password must be at least 12 characters and contain upper-case, lower-case, and numeric characters. The configured email must match an existing administrator unless the database contains no usable administrator.

The bootstrap credentials are single-use: the application records their use and refuses the next start until both bootstrap variables are removed. Never commit `.env`, database files, or backups. New and changed passwords use memory-hard scrypt; a successful legacy-password login upgrades the old PBKDF2 hash.

## What This Version Includes

- Backend API with login sessions
- Server-side JSON database at `data/database.json`
- alnawaa visual identity applied to the login screen, sidebar, dashboard, and printable documents
- Official brand colors: primary `#09B2AC`, secondary `#FF7450`, dark background `#0A3030`, text `#1F1F1F`, paper accent `#F4F0E4`
- Logo assets in `public/assets/`
- Medicine inventory with batch numbers, supplier, stock, reorder level, cost, price, expiry
- Production/manufacturing date tracking for medicine batches
- Supplier and customer records
- Purchases that add stock and track supplier balances
- Sales invoices with multiple medicine line items, optional FREE bonus items, per-batch stock deduction, and expired-batch blocking unless an admin override is used
- Invoice preview and print with batch number, production date, expiry date, payment history, and signatures
- Void sale/invoice action with a mandatory reason, immutable financial evidence, stock restoration, and linked payment reversal
- Goods Delivery Receipt / Customer Receiving Receipt generation and print view
- Partial and full customer payment receipts with receipt numbers and remaining balances
- Customer debt workspace with credit limits, due dates, aging, statements, and payment receipts
- Accounting dashboard for sales, purchases, receivables, payables, gross profit, net profit, expenses, salaries, withdrawals, cashbox, and bank accounts
- General and vendor-linked expense tracking, including vendor history and quick vendor creation
- Profit-sharing partners with medicine-specific percentage allocations
- Payroll, withdrawal, cashbox, bank account, and internal transfer tracking
- Main Cashbox, Al Nouran Bank, Jumhouria Bank, and ability to add more bank accounts
- User roles, with administrator credentials configured at deployment time
- Reports for sales, purchases, customer balances, supplier balances, expenses, salaries, withdrawals, account statements, profit/loss, expiry risk, and reorder plan
- Branded printable document templates and CSV report export
- Module toggles for barcode, payments, delivery, and accounting
- Audit activity view
- Backup export

The database starts blank: no sample medicines, suppliers, customers, purchases, sales, invoices, or report totals.

## Public Deployment Note

This remediation does not by itself establish production readiness; complete the final production audit after configuring the environment. Before using it as a real public business system, use PostgreSQL, enable HTTPS and HSTS, configure monitored encrypted backups, restrict database/network access, use a real domain, and review medicine-business compliance and security requirements. Browser restore/reset is disabled in production unless `ALNAWAA_ENABLE_DESTRUCTIVE_RESTORE=true` is set for a controlled maintenance window and the administrator re-enters their current password.

## PostgreSQL Migration

Use `MIGRATION.md` for the VPS migration commands and `BACKUP.md` for backup, restore, and rollback instructions. JSON fallback requires the explicit `ALNAWAA_ALLOW_JSON_FALLBACK=true` setting when `DATABASE_URL` is configured.

Build and migrate with the Prisma CLI, then remove both development and optional peer tooling before creating the public runtime artifact: `npm run runtime:prune && npm run runtime:verify`. This is required because npm can otherwise retain Prisma's optional CLI peer alongside `@prisma/client` even with `--omit=dev` alone.
