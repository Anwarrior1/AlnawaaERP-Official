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

Local non-production runs default to an HTTP-compatible session cookie without
the `Secure` attribute. The cookie remains `HttpOnly` and `SameSite=Strict`.
Set `ALNAWAA_SECURE_COOKIES=true` only when testing local HTTPS. Production
continues to require secure cookies and refuses to start if they are disabled.

Customer Account Statements are available from Customer Debts. The Arabic RTL
preview supports all history or an applied date range, with opening balance,
chronological debits/credits, running balances, and closing totals. The unchanged
`refs/1.png` (4419 × 6250) is centered proportionally inside A4 portrait with zero browser
margins. Preview, Print, and Download PDF use the same image-relative overlay
geometry and embedded Arabic font family, independent of the app's language/theme.
The complete approved image repeats every 20 two-line row slots; long notes continue through
additional slots without truncation or duplicate amounts. Download PDF exports
the preview's applied date range. Both statement endpoints retain the existing
customer-debt access controls; all accounting calculations are unchanged.

`npm start`, `npm run build`, and `npm test` prepare/verify byte-identical runtime
assets in `public/assets/`. Keep `refs/1.png` as the source; deploy `public/`,
`lib/`, `scripts/`, `server.js`, and production dependencies. The built runtime
does not need `refs/`: preview/print use `/assets/customer-statement-1.png`
and Download PDF reads that same public image and the bundled public fonts.
Restart a running Node server after backend changes so its statement API matches
the browser code. Missing `/assets/` files return 404 instead of the HTML app.

Customer statement dynamic text uses the supplied Cairo Regular and SemiBold
fonts only, copied unchanged from `refs/ArbFONTS-Cairo-*.ttf` into `public/fonts/`.
Preview and Print require both faces to finish loading; Download PDF embeds those
same files. Totals and emphasized values use SemiBold. The labels/title already
baked into `1.png` remain unchanged raster artwork, not retyped font overlays.
Include `public/fonts/` in deployments; no global ERP typography is changed.
Only customer name, period, generation date, transactions, and final-page totals
are filled. Phone and opening balance are not displayed because the approved
form has no such fields. Preview scales the image and SVG together; Print/PDF
use the identical image-relative model at A4 size. Existing hh.png assets remain
untouched but are no longer the active statement template.
The statement-only text-size slider defaults to 100% and accepts 80–140% for
the current browser session. Slider input is strictly local: it measures the
loaded Cairo fonts and rebuilds overlays from already-fetched data with ZERO
statement/PDF API requests. Pending date edits are applied only with Apply.
Preview, Print and PDF share the pure `public/customer-statement-layout.js`
presentation algorithm; PDF receives the scale only when Download is clicked.
They use the
selected `textScale` and the same measured Cairo layout. Text wraps within fixed
columns; larger type uses taller row slots (20 at 100%, 14 at 140%). Long names
use at most two lines with an ellipsis and a full-name hover title. Financial
rows and long descriptions continue through additional slots without omission.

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
