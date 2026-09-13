# Write-request regression audit

Verified on 2026-09-13. The patch is implemented and validated locally; it has not been deployed to the production server.

## Root causes and evidence

1. **Bodyless writes never initialized parser metadata.** `handleApi` enabled PostgreSQL idempotency, but left body reading to each route. User DELETE and several other valid bodyless routes did not call `readJsonBody`. `saveDatabase` called `canonicalRequestBodyHash`, which threw `Idempotent write did not parse its request body before persistence.` JSON-storage tests could not expose this PostgreSQL-only failure. The unchanged deployment commit `1a11634` reproduced HTTP 500 with that exact logged message.
2. **The browser's CSRF token could become detached from its cookie.** Tokens are derived from the raw session cookie and the server's signing secret. The browser kept its token in tab-local memory, initialized at session check/login/account update. Cookies are shared across tabs. A new session in another tab leaves an existing tab with an old token; changing the signing secret also invalidates existing tab tokens. Before hardening, the browser helper sent no CSRF header, so an already-open old bundle also fails against the hardened server. The helper had no recovery path. Both invoice PUT and DELETE/void fail at `enforceCsrf`, before body parsing or idempotency. The confirmation and reason are retained correctly; they are not the source of the token mismatch. The final integration test reproduces a real same-account cookie rotation and executes the actual browser helper against the real production-mode server.
3. **Completed requests were looked up too late.** Reservations were checked only at persistence, after business validation/mutation. An already deleted record could return 404 before replay; POST retries could also fail uniqueness/business validation before replay.
4. **The reservation insert invalidated PostgreSQL transactions on duplicates.** Catching Prisma P2002 and then querying the same transaction does not recover from PostgreSQL's unique violation. The unchanged code reproduced SQLSTATE `25P02`, `current transaction is aborted`. Mock transaction tests did not model this database behavior.
5. **User removal was absent from targeted PostgreSQL persistence.** The route removed the user from memory and requested session revocation, but `persistDatabaseChanges` never deleted removed user rows. This would allow the account to reappear after reload even after fixing the parser error.
6. **Worker contention surfaced as HTTP 500.** Real two-worker testing reproduced Prisma P2034 on simultaneous reservation inserts. The rolled-back serialization conflict now produces HTTP 409 with a database reload, allowing the same key to replay the successful worker's response.

The supplied production observations do not include CSRF headers or browser cookie history. Consequently, the exact live invoice trigger (missing old-bundle token versus stale token) cannot be distinguished from those observations alone. The validation failure location and both client failure mechanisms are established; the patch addresses both without relaxing token checks.

## Implementation and security

- PostgreSQL protected writes parse once before routing. Zero bytes are tracked explicitly; malformed JSON, whitespace-only input, null, arrays and unsafe keys are rejected. Routes continue to enforce required fields and void reasons. No frontend dummy body was introduced.
- Existing body-size limits remain: ordinary writes use the configured limit, void DELETE/reset use 32 KiB, and import uses its configured separate limit. Interrupted bodies reject rather than leaving the parser pending.
- JSON fingerprints remain canonical and compatible with prior JSON requests. New zero-byte requests have a separate hash from explicit `{}`. A verified zero-byte request can replay an older completed record whose parser historically hashed empty input as `{}`; that historical ambiguity already existed. New empty-body records reject key reuse with `{}`.
- The pre-routing idempotency lookup is read-only. Each of the 56 protected write branches invokes replay only after its current permission/feature checks. Invoice/receipt replay also checks ownership against live or stored records and sanitizes invoice responses for the current user.
- New reservations use `createMany` with `skipDuplicates`, generating a conflict-safe insert. Reservation, ERP writes, session changes, audit entries and completed response still commit in one serializable transaction. Storage revision checks remain active. Unknown failures propagate. Processing/uncertain records fail closed and are never deleted by retries.
- The browser retries only the explicit server `CSRF_TOKEN_INVALID` rejection, once, after authenticated `/api/me` confirms the same account and returns a fresh token. It preserves the serialized body, void reason and idempotency key. It refuses an account change and does not recover origin/RBAC failures or expired sessions.
- User deletion remains admin-only, retains current-account and last-active-admin restrictions, and revokes sessions atomically. Existing PostgreSQL SetNull foreign keys retain linked invoices and audit records. The server reloads authoritative state after deletion to remove stale nullable creator references from its cache.
- Authentication, session expiry/revocation, secure/HttpOnly/SameSite cookies, HMAC token validation, origin checks, RBAC, IDOR, confirmations, server validation, append-only audit/void history and financial protections remain enabled. Accounting algorithms were not rewritten.
- No schema, migration, production data, dependency version or environment configuration changed.

## Complete protected route inventory

All POST/PUT/PATCH/DELETE API writes use CSRF after authentication except login. PostgreSQL requires idempotency for the following **56 method/route combinations**. Login, logout and own-account PATCH retain their existing idempotency exemptions. The health endpoint does not mutate ERP state.

| Route | Protected methods | Verification |
|---|---|---|
| `/api/import`, `/api/reset` | POST each | Reviewed destructive/password/backup guards; existing security suite checks unauthorized/invalid restore. No destructive production operation performed. |
| `/api/medicines` | POST | PostgreSQL creation/replay |
| `/api/medicines/:id` | PUT, DELETE | PUT validation/security reviewed; bodyless DELETE/replay tested |
| `/api/suppliers` | POST | PostgreSQL creation/replay |
| `/api/suppliers/:id` | DELETE | Bodyless delete/replay and linked-data rejection |
| `/api/customers` | POST | PostgreSQL creation/replay |
| `/api/customers/:id` | PUT, DELETE | Update/replay, bodyless delete/replay, linked-invoice rejection; existing credit authority tests |
| `/api/medical-reps` | POST | PostgreSQL creation/replay |
| `/api/medical-reps/:id` | PUT, DELETE | PUT reviewed; bodyless delete/replay |
| `/api/medical-reps/:id/customers/:customerId` | POST, DELETE | Bodyless assignment/removal/replay |
| `/api/partners` | POST | PostgreSQL creation/replay |
| `/api/partners/:id` | PUT, DELETE | PUT reviewed; bodyless delete/replay |
| `/api/partners/:id/product-links` | POST | Validation/permissions/link integrity/replay placement reviewed |
| `/api/partners/:id/product-links/:linkId` | PUT, DELETE | Validation/permissions/link integrity/replay placement reviewed |
| `/api/vendors` | POST | PostgreSQL creation/replay and linked expense fixtures |
| `/api/vendors/:id` | PUT, DELETE | PUT reviewed; bodyless delete/replay |
| `/api/users` | POST | PostgreSQL creation and existing role/password validation tests |
| `/api/users/:id` | DELETE | Eligible, protected/current-account, unauthorized, missing/bad token/key, durable removal, session revocation, linked records and replay |
| `/api/purchases` | POST | Creation/replay and supplier invoice uniqueness |
| `/api/purchases/:id` | DELETE | Reason, inventory/payment reversal and replay |
| `/api/purchases/:id/payments` | POST | Supplier receipt creation/replay |
| `/api/supplier-payments/:id` | DELETE | Reason and cash reversal |
| `/api/sales` | POST | Creation/replay, concurrent workers, pricing and IDOR protections |
| `/api/sales/:id` | PUT, DELETE | Real browser stale-token recovery, edit/void reconciliation, reasons, retry and concurrent-worker void |
| `/api/sales/:id/bonus-items/:index` | PUT, DELETE | PUT stock/ownership/paid-document guards reviewed; bodyless DELETE returns only its bonus stock once |
| `/api/sales/:id/payments` | POST | Receipt creation/replay and linked reversal; existing payment-account/IDOR tests |
| `/api/customer-payments/:id` | DELETE | Reason/ownership/reversal/replay placement reviewed; linked reversal exercised through invoice void |
| `/api/sales/:id/delivery-receipts` | POST | Creation and invoice-linked void |
| `/api/delivery-receipts/:id` | DELETE | Reason/ownership/history/replay placement reviewed; linked void exercised through invoice void |
| `/api/sales/:id/payment` | PATCH | Ownership/status/payment validation and replay reviewed |
| `/api/expenses` | POST | Creation/replay and posting reversal |
| `/api/expenses/:id` | PUT, DELETE | Existing edit/reconciliation/security suite; PostgreSQL void/replay |
| `/api/salaries` | POST | Creation/replay, server-calculated net/payroll protection |
| `/api/salaries/:id` | DELETE | Reason/financial reversal/replay |
| `/api/withdrawals` | POST | Creation/replay |
| `/api/withdrawals/:id` | PUT, DELETE | Existing edit/reconciliation/security suite; PostgreSQL void/replay |
| `/api/bank-accounts` | POST | Creation/replay |
| `/api/bank-accounts/:id` | PATCH, DELETE | Adjustment/canonical-body replay, bodyless eligible delete/replay |
| `/api/internal-transfers` | POST | Creation/replay |
| `/api/internal-transfers/:id` | PUT, DELETE | Existing edit/reconciliation/security suite; PostgreSQL reversal/replay |
| `/api/modules/:key`, `/api/feature-visibility` | PATCH each | Current admin/feature/type checks and replay placement reviewed |

Review is distinguished from an automated endpoint test above. Not every route has a dedicated database integration test.

## Reconciliation evidence

- **Invoice edit:** an unpaid sale of 2 normal + 1 bonus units was changed to 4 normal + 2 bonus units. Stock ended at baseline minus 6, total/debt at 40. Replaying the same key, including reordered/whitespace-formatted JSON, left the complete database snapshot unchanged. No payment or account movement was added. Paid and delivered invoices remain uneditable; their corrections require void/reissue under existing rules.
- **Invoice void/delete:** 3 sold + 1 bonus units were restored to baseline. Initial receipt 10 plus subsequent receipt 5 increased cash by 15 before void; void restored cash and outstanding invoice debt to baseline. Two existing receipt movements were marked reversed, with no extra movements. Sale, two payment receipts and delivery receipt produced exactly four history snapshots, all with the entered reason. Concurrent/later retries left the complete database snapshot unchanged.
- **Two workers:** concurrent invoice creation produced one invoice, one payment, one movement and one stock deduction. Concurrent void restored stock/cash once and appended two history snapshots (sale/payment) once. A contending transaction either replays or returns a rolled-back 409; subsequent identical requests on both workers return the completed response without changing the database.
- **User deletion:** eligible user is absent from PostgreSQL and its session fails authentication. Retrying adds no audit entry or mutation. Deleting a user who created an invoice retains the invoice and stock/financial state, sets its nullable creator relation to null, preserves audit history and revokes login.
- **Other finance:** purchases/supplier payments, payroll, expenses, withdrawals and transfers return stock/cash/bank balances to their expected baseline after reversal; protected replays do not alter full snapshots.

## Final validation

Environment: Node v24.17.0, PostgreSQL 18.6 built in `/private/tmp`, existing Prisma Client 6.19.3. Test schemas were random and isolated in a dedicated loopback regression database; all were removed after testing. No production database was accessed.

| Check | Result |
|---|---|
| Four selected reproduction tests against unchanged `1a11634` | 4 failed as expected, 0 skipped: exact DELETE parser error, real browser invoice-token rejection, PostgreSQL aborted replay transaction, browser-helper stale token |
| Full `npm test` with PostgreSQL tests enabled | **69 passed, 0 failed, 0 skipped**, including all existing 17 security/integration tests |
| `npm run check` | Passed JavaScript syntax checks |
| Typecheck | No TypeScript/typecheck configuration or script exists; syntax validation is the configured project check |
| Lint | No lint configuration/script exists |
| `npm run build` | Passed configured production build and asset verification |
| `prisma validate` | Passed |
| `npm run prisma:generate` | Passed with existing Prisma version |
| `git diff --check` | Passed |

Evidence: [before-fix reproduction log](audit/write-regression-before.log), [full final test log](audit/write-regression-tests.log), [build log](audit/write-regression-build.log).

Run the full database-inclusive suite with:

```sh
ALNAWAA_TEST_DATABASE_URL='postgresql://TEST_USER@127.0.0.1:TEST_PORT/alnawaa_regression_writes' npm test
npm run check
npm run build
npx --no-install prisma validate
npm run prisma:generate
```

The dedicated test database must already exist. The fixture requires a loopback host and database name beginning `alnawaa_regression_`, applies the existing migrations to its own random schema, and drops only that schema afterward. Without this variable, the PostgreSQL tests explicitly skip; a release check must supply it.

## Changed files and deployment

Production: `server.js`, `lib/postgres-store.js`, `public/app.js`, `public/index.html`. Tests: `test/security.integration.test.js` (conflict-safe Prisma mock), `test/write-regression.integration.test.js` (13 regression tests). Audit: this report and evidence logs.

1. Deploy the four production files together as one release and restart every ERP worker using the existing service procedure. No database migration, manual data edit or dependency upgrade is required for this patch.
2. Keep the existing session-signing secret stable and identical across workers, along with all existing secure-cookie/TLS/HSTS configuration. Do not disable protections or reset idempotency history.
3. Reload existing browser tabs to load the versioned app script. New pages request the updated script URL. Old already-running JavaScript cannot be repaired by changing files on the server alone.
4. Smoke-test an eligible account delete and invoice edit/void with valid reasons, then monitor for parser/token errors and unexpected repeated financial effects. A 409 under worker contention is a deliberate safe retry response; preserve the original request key.
5. Use the existing read-only idempotency reconciliation report for any historical processing/uncertain records. They remain blocked pending the established reconciliation procedure; this patch does not infer success or delete those records.

Remaining limits: validation is local, not a production deployment/smoke test; production browser headers were unavailable; some catalogued endpoints were reviewed rather than individually exercised. Existing business restrictions on paid/delivered invoice edits and historical unresolved idempotency records remain active.
