const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const vm = require("node:vm");
const { spawn, execFileSync } = require("node:child_process");
const { before, after, test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { createPostgresStore, initializeEmptyPostgresDatabase, markPostgresImportValidated, persistDatabaseChanges } = require("../lib/postgres-store");

const ROOT = path.resolve(__dirname, "..");
const databaseUrl = process.env.ALNAWAA_TEST_DATABASE_URL;
const password = `Regression!A${crypto.randomBytes(20).toString("hex")}`;
let /** @type {import("@prisma/client").PrismaClient} */ prisma, store, child, baseUrl, dataDir, admin, sales, medicineId, customerId, supplierId;
let serverLogs = "";
let schema;
let isolatedDatabaseUrl;

before(async () => {
  if (!databaseUrl) return;
  const url = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "Regression database must be local");
  assert.match(url.pathname, /^\/alnawaa_regression_[a-z0-9_]+$/, "Use a dedicated regression database");
  schema = `write_test_${crypto.randomBytes(12).toString("hex")}`;
  url.searchParams.set("schema", schema);
  const isolatedUrl = url.toString();
  isolatedDatabaseUrl = isolatedUrl;
  prisma = new PrismaClient({ datasources: { db: { url: isolatedUrl } } });
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    cwd: ROOT, env: { ...process.env, DATABASE_URL: isolatedUrl }, stdio: "pipe",
  });
  dataDir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-write-regression-"));
  await start("");
  await stop();
  const seed = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json")));
  await initializeEmptyPostgresDatabase(prisma, seed);
  await markPostgresImportValidated(prisma, { test: true });
  store = createPostgresStore(prisma);
  await start(isolatedUrl, "production");
  admin = await login("write-owner@example.org");
  const createdUser = await write("/api/users", { name: "Regression Sales", email: "write-sales@example.org", role: "Sales", status: "Active", password });
  assert.equal(createdUser.status, 201);
  sales = await login("write-sales@example.org");
  supplierId = (await write("/api/suppliers", { name: "Regression Supplier", type: "Company", phone: "0910000000" })).payload.supplier.id;
  customerId = (await write("/api/customers", { name: "Regression Customer", type: "Customer", phone: "0910000000", creditLimit: 0 })).payload.customer.id;
  medicineId = (await write("/api/medicines", { name: "Regression Medicine", sku: "REG-1", category: "Test", batch: "REG-1", productionDate: "2026-01-01", expiry: "2028-01-01", supplierId, location: "Shelf", stock: 100, reorderLevel: 1, cost: 5, price: 10 })).payload.medicine.id;
});

after(async () => {
  await stop();
  if (prisma) {
    if (schema) await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

function pgTest(name, fn) { test(name, { skip: !databaseUrl && "Set ALNAWAA_TEST_DATABASE_URL to a dedicated local regression database" }, fn); }

pgTest("AC01 API enforces authorization, CSRF and idempotency without changing operational records", async () => {
  const acSales = sales;
  const url = "/api/accounting-settings";
  const body = { cutoverDate: "2026-01-01", effectiveDate: "2026-01-01", reason: "Synthetic AC01 configuration" };
  const before = await store.loadDatabase();
  assert.equal((await request(url)).status, 401);
  assert.equal((await request(url, { session: acSales })).status, 403);
  assert.equal((await request(url, { method: "PUT", session: acSales, key: key(), body })).status, 403);
  assert.equal((await request(url, { method: "PUT", session: { ...admin, csrfToken: "invalid" }, key: key(), body })).status, 403);
  assert.equal((await request(url, { method: "PUT", session: admin, body })).status, 428);
  const requestKey = key();
  const first = await write(url, body, "PUT", requestKey);
  assert.equal(first.status, 200, JSON.stringify(first));
  assert.equal(first.payload.record.baseCurrency, "LYD");
  assert.equal(first.payload.record.precision, 3);
  assert.deepEqual(await write(url, body, "PUT", requestKey), first);
  const state = await request(url, { session: admin });
  assert.equal(state.status, 200);
  assert.equal(state.payload.policyVersions.length, 1);
  assert.equal(state.payload.changes.length, 1);
  assert.equal((await write(`${url}/reopen`, { id: "none" })).status, 405);
  assert.equal((await write(url, { cutoverDate: "2026-01-01", baseCurrency: "USD", reason: "Invalid currency" }, "PUT")).status, 400);
  assert.deepEqual(await store.loadDatabase(), before);
});



pgTest("AC02 API uses accounting permissions, CSRF, normalized codes, optimistic revisions and idempotency", async () => {
  for (const [name, role, email] of [["Chart reader", "Manager", "chart-reader@example.org"], ["Chart writer", "Accountant", "chart-writer@example.org"]]) {
    assert.equal((await write("/api/users", { name, role, email, status: "Active", password })).status, 201);
  }
  const reader = await login("chart-reader@example.org"), accountant = await login("chart-writer@example.org");
  const url = "/api/ledger-accounts";
  const before = await store.loadDatabase();
  assert.equal((await request(url)).status, 401);
  assert.equal((await request(url, { session: sales })).status, 403);
  assert.equal((await request(url, { session: reader })).status, 200);
  assert.equal((await request(url, { method: "POST", session: reader, key: key(), body: {} })).status, 403);
  assert.equal((await request(url, { method: "POST", session: accountant, body: {} })).status, 428);
  assert.equal((await request(url, { method: "POST", session: { ...accountant, csrfToken: "invalid" }, key: key(), body: {} })).status, 403);
  const seedKey = key(), seedBody = { reason: "Approved synthetic roots" };
  const seed = await write(`${url}/seed-defaults`, seedBody, "POST", seedKey);
  assert.equal(seed.status, 201, JSON.stringify(seed));
  assert.deepEqual(await write(`${url}/seed-defaults`, seedBody, "POST", seedKey), seed);
  assert.equal((await write(`${url}/seed-defaults`, seedBody)).status, 409);
  const createKey = key(), body = { code: " cash-api ", name: "Test cash account", type: "asset", parentId: seed.payload.accounts[0].id, reason: "Synthetic account" };
  const created = await request(url, { method: "POST", session: accountant, key: createKey, body });
  assert.equal(created.status, 201, JSON.stringify(created));
  assert.equal(created.payload.account.code, "CASH-API");
  assert.deepEqual(await request(url, { method: "POST", session: accountant, key: createKey, body }), created);
  assert.equal((await request(url, { method: "POST", session: accountant, key: createKey, body: { ...body, name: "Different request" } })).status, 409);
  assert.equal((await write(url, { ...body, code: "CASH-API" })).status, 409);
  const accountUrl = `${url}/${created.payload.account.id}`;
  const patchBody = { expectedRevision: created.payload.account.revision, active: false, reason: "Disable account" };
  const patchKey = key();
  const changed = await request(accountUrl, { method: "PATCH", session: accountant, key: patchKey, body: patchBody });
  assert.equal(changed.status, 200, JSON.stringify(changed));
  assert.equal(changed.payload.account.active, false);
  assert.deepEqual(await request(accountUrl, { method: "PATCH", session: accountant, key: patchKey, body: patchBody }), changed);
  assert.equal((await request(accountUrl, { method: "PATCH", session: accountant, key: key(), body: patchBody })).status, 409);
  const detail = await request(accountUrl, { session: reader });
  assert.equal(detail.status, 200);
  assert.equal(detail.payload.history.length, 2);
  const deleteKey = key(), deleteBody = { expectedRevision: changed.payload.account.revision, reason: "Remove unused synthetic account" };
  const deleted = await request(accountUrl, { method: "DELETE", session: accountant, key: deleteKey, body: deleteBody });
  assert.equal(deleted.status, 200, JSON.stringify(deleted));
  assert.deepEqual(await request(accountUrl, { method: "DELETE", session: accountant, key: deleteKey, body: deleteBody }), deleted);
  assert.equal((await request(accountUrl, { session: reader })).status, 404);
  assert.deepEqual(await store.loadDatabase(), before);
});



pgTest("AC03 API separates draft/post/reversal authority and replays journal mutations atomically", async () => {
  const reader = await login("chart-reader@example.org"), accountant = await login("chart-writer@example.org");
  const before = await store.loadDatabase();
  const fy = await write("/api/accounting-settings/fiscal-years", { code: "API-FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  assert.equal(fy.status, 200);
  const period = await write("/api/accounting-settings/periods", { fiscalYearId: fy.payload.record.id, code: "API-P2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  assert.equal(period.status, 200);
  const account = await write("/api/ledger-accounts", { code: "JOURNAL-CASH", name: "Journal cash", type: "asset", parentId: null, reason: "Journal test" });
  const contra = await write("/api/ledger-accounts", { code: "JOURNAL-INCOME", name: "Journal income", type: "income", reason: "Journal test" });
  assert.equal(account.status, 201); assert.equal(contra.status, 201);
  const url = "/api/journals", body = { postingDate: "2026-01-15", description: "Synthetic API journal",
    source: { type: "manual", id: "API-DOC-1", snapshot: { reference: "API-DOC-1" } },
    lines: [{ accountId: account.payload.account.id, debit: "0.300", credit: "0" }, { accountId: contra.payload.account.id, debit: "0", credit: "0.300" }] };
  assert.equal((await request(url)).status, 401);
  assert.equal((await request(url, { session: sales })).status, 403);
  assert.equal((await request(url, { session: reader })).status, 200);
  assert.equal((await request(url, { method: "POST", session: reader, key: key(), body })).status, 403);
  assert.equal((await request(url, { method: "POST", session: accountant, body })).status, 428);
  assert.equal((await request(url, { method: "POST", session: { ...accountant, csrfToken: "invalid" }, key: key(), body })).status, 403);
  const createKey = key();
  const created = await request(url, { method: "POST", session: accountant, key: createKey, body });
  assert.equal(created.status, 201, JSON.stringify(created));
  assert.equal(created.payload.journal.state, "draft");
  assert.deepEqual(await request(url, { method: "POST", session: accountant, key: createKey, body }), created);
  const journalUrl = `${url}/${created.payload.journal.id}`;
  const editKey = key(), editedBody = { ...body, description: "Edited draft", expectedRevision: created.payload.journal.revision };
  const edited = await request(journalUrl, { method: "PUT", session: accountant, key: editKey, body: editedBody });
  assert.equal(edited.status, 200, JSON.stringify(edited));
  assert.deepEqual(await request(journalUrl, { method: "PUT", session: accountant, key: editKey, body: editedBody }), edited);
  const postBody = { expectedRevision: edited.payload.journal.revision }, postKey = key();
  assert.equal((await request(`${journalUrl}/post`, { method: "POST", session: reader, key: key(), body: postBody })).status, 403);
  const posted = await request(`${journalUrl}/post`, { method: "POST", session: accountant, key: postKey, body: postBody });
  assert.equal(posted.status, 200, JSON.stringify(posted));
  assert.equal(posted.payload.journal.state, "posted");
  assert.deepEqual(await request(`${journalUrl}/post`, { method: "POST", session: accountant, key: postKey, body: postBody }), posted);
  assert.equal((await request(journalUrl, { method: "PUT", session: accountant, key: key(), body: { ...body, expectedRevision: posted.payload.journal.revision } })).status, 409);
  assert.equal((await request(journalUrl, { method: "DELETE", session: accountant, key: key(), body: { expectedRevision: posted.payload.journal.revision } })).status, 409);
  const reverseBody = { expectedRevision: posted.payload.journal.revision, postingDate: "2026-02-01", reason: "Synthetic correction" }, reverseKey = key();
  assert.equal((await request(`${journalUrl}/reverse`, { method: "POST", session: accountant, key: key(), body: reverseBody })).status, 403);
  const reversed = await write(`${journalUrl}/reverse`, reverseBody, "POST", reverseKey);
  assert.equal(reversed.status, 201, JSON.stringify(reversed));
  assert.deepEqual(await write(`${journalUrl}/reverse`, reverseBody, "POST", reverseKey), reversed);
  assert.equal((await request(journalUrl, { session: reader })).payload.journal.state, "reversed");
  assert.deepEqual(await store.loadDatabase(), before);
});



pgTest("AC04 report APIs authorize read access, preserve totals across pages and expose journal/source drill-down", async () => {
  const reader = await login("chart-reader@example.org"), accountant = await login("chart-writer@example.org");
  const before = await store.loadDatabase();
  const configured = (await request("/api/accounting-settings", { session: admin })).payload;
  const periodId = configured.periods.find(period => period.code === "API-P2026").id;
  const chart = (await request("/api/ledger-accounts", { session: admin })).payload.accounts;
  const accountId = chart.find(account => account.code === "JOURNAL-CASH").id;
  const url = `/api/general-ledger?periodId=${periodId}&accountId=${accountId}`;
  const trialUrl = `/api/trial-balance?periodId=${periodId}`;
  for (const endpoint of [url, trialUrl]) {
    assert.equal((await request(endpoint)).status, 401);
    assert.equal((await request(endpoint, { session: sales })).status, 403);
    assert.equal((await request(endpoint, { session: reader })).status, 200);
    assert.equal((await request(endpoint, { session: accountant })).status, 200);
  }
  const full = (await request(url, { session: reader })).payload;
  assert.equal(full.periodDebit, "0.300"); assert.equal(full.periodCredit, "0.300"); assert.equal(full.closingBalance.signed, "0.000");
  const first = (await request(`${url}&limit=1`, { session: reader })).payload;
  assert.ok(first.nextCursor);
  const second = (await request(`${url}&limit=1&cursor=${first.nextCursor}`, { session: reader })).payload;
  assert.deepEqual([...first.lines, ...second.lines], full.lines);
  for (const field of ["openingBalance", "periodDebit", "periodCredit", "closingBalance", "lineCount"]) {
    assert.deepEqual(first[field], full[field]); assert.deepEqual(second[field], full[field]);
  }
  const source = await request(full.lines[0].source.snapshotJournalHref, { session: reader });
  assert.equal(source.payload.journal.sourceSnapshot.reference, "API-DOC-1");
  const tb = (await request(trialUrl, { session: reader })).payload;
  assert.equal(tb.totals.balanced, true); assert.equal(tb.totals.periodDebit, "0.600"); assert.equal(tb.totals.periodCredit, "0.600");
  assert.ok(tb.rows.every(row => row.account.isPosting));
  assert.equal((await request(`${url}&limit=101`, { session: reader })).status, 400);
  assert.equal((await request(`${url}&periodId=${periodId}`, { session: reader })).status, 400);
  assert.equal((await request(`${url}&cursor=garbage`, { session: reader })).status, 400);
  assert.equal((await request(`${trialUrl}&accountId=${accountId}`, { session: reader })).status, 400);
  assert.equal((await request("/api/trial-balance", { session: reader })).status, 400);
  assert.equal((await request("/api/trial-balance?periodId=missing", { session: reader })).status, 404);
  assert.equal((await request(trialUrl, { method: "POST", session: admin, key: key(), body: {} })).status, 405);
  assert.deepEqual(await store.loadDatabase(), before);
});



pgTest("AC05 read APIs enforce accounting access and invalid writes do not post or allocate", async () => {
  // A separate worker gives this read-heavy test its own HTTP rate-limit window.
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
  const reader = await login("chart-reader@example.org"), accountant = await login("chart-writer@example.org");
  const before = await store.loadDatabase();
  const journalCount = await prisma.journalEntry.count();
  const base = "/api/receivables";
  for (const path of ["configuration", "aging?asOf=2026-09-30", "reconciliation?asOf=2026-09-30", "legacy?asOf=2026-09-30", `customers/${customerId}/statement?from=2026-01-01&to=2026-09-30`]) {
    const url = `${base}/${path}`;
    assert.equal((await request(url)).status, 401);
    assert.equal((await request(url, { session: sales })).status, 403);
    assert.equal((await request(url, { session: reader })).status, 200);
    assert.equal((await request(url, { session: accountant })).status, 200);
  }
  assert.equal((await request(`${base}/configuration`, { session: reader })).payload.configured, false);
  const control = await write("/api/ledger-accounts", { code: "AR-CONTROL", name: "AR control", type: "asset", reason: "Synthetic read fixture" });
  assert.equal(control.status, 201);
  await prisma.receivableControl.create({ data: { accountId: control.payload.account.id, configuredById: admin.payload.user.id, configuredByName: admin.payload.user.name, reason: "Synthetic control mapping" } });
  const configured = (await request(`${base}/configuration`, { session: reader })).payload;
  assert.equal(configured.configured, true);
  const recon = (await request(`${base}/reconciliation?asOf=2026-09-30`, { session: reader })).payload;
  assert.equal(recon.postedArBalance, "0.000"); assert.equal(recon.postedScopeReconciled, true);
  assert.equal((await request(`${base}/aging`, { session: reader })).status, 400);
  assert.equal((await request(`${base}/aging?asOf=2026-02-30`, { session: reader })).status, 400);
  assert.equal((await request(`${base}/aging?asOf=2026-09-30&asOf=2026-09-30`, { session: reader })).status, 400);
  assert.equal((await request(`${base}/customers/missing/statement?from=2026-01-01&to=2026-09-30`, { session: reader })).status, 404);
  assert.equal((await request(`${base}/sources/sale/missing`, { session: reader })).status, 404);
  for (const [path, status] of [["configuration", 405], ["allocations", 400], ["credit-notes", 400], ["post", 405]]) {
    assert.equal((await request(`${base}/${path}`, { method: "POST", session: admin, key: key(), body: {} })).status, status);
  }
  assert.equal(await prisma.journalEntry.count(), journalCount);
  assert.equal(await prisma.receivableDocument.count(), 0);
  assert.equal(await prisma.receivableAllocation.count(), 0);
  assert.deepEqual(await store.loadDatabase(), before);
  } finally {
    await stop();
    child = primary.child; baseUrl = primary.baseUrl;
  }
});


pgTest("AC05 write APIs enforce approval permissions, CSRF, idempotency and settlement without operational mutation", async () => {
  const primary = { child, baseUrl };
  try {
    await prisma.sale.create({ data: { id: "api-ar-invoice", invoiceNumber: "API-AR-INVOICE", customerId, date: new Date("2026-09-01T00:00:00Z"),
      dueDate: new Date("2026-09-15T00:00:00Z"), total: "100.001", totalPaid: "0", remainingBalance: "100.001", paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date() } });
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org");
    const before = await store.loadDatabase(), base = "/api/receivables";
    const cash = await prisma.ledgerAccount.findUnique({ where: { code: "JOURNAL-CASH" } });
    const income = await prisma.ledgerAccount.findUnique({ where: { code: "JOURNAL-INCOME" } });
    const control = await prisma.receivableControl.findUnique({ where: { companyId: "default" } });
    assert.ok(cash, "AC05 requires the JOURNAL-CASH ledger account");
    assert.ok(income, "AC05 requires the JOURNAL-INCOME ledger account");
    assert.ok(control, "AC05 requires the default receivable control");
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const ok = (result, status) => { assert.equal(result.status, status, JSON.stringify(result)); return result.payload.workflow; };
    const finish = async draft => {
      const approved = ok(await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Independent API approval" }, admin), 200);
      return ok(await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }), 200);
    };
    assert.equal((await request(`${base}/workflows`)).status, 401);
    assert.equal((await request(`${base}/workflows`, { session: sales })).status, 403);
    assert.equal((await call("/configuration", { accountId: control.accountId, reason: "Not authorized" }, accountant, key(), "PUT")).status, 403);
    assert.equal((await call("/configuration", { accountId: control.accountId, reason: "Reviewed control" }, admin, key(), "PUT")).status, 200);
    const invoice = await finish(ok(await call("/invoices", { saleId: "api-ar-invoice", postingDate: "2026-09-01", counterAccountId: income.id, description: "Recognize synthetic invoice" }), 201));
    const body = { customerId, reference: "API-AR-RECEIPT", amount: "25.001", postingDate: "2026-09-10", counterAccountId: cash.id,
      description: "Synthetic API receipt", allocations: [{ invoiceId: invoice.postedDocumentId, amount: "10.000" }] };
    assert.equal((await request(`${base}/receipts`, { method: "POST", body })).status, 401);
    assert.equal((await call("/receipts", body, sales)).status, 403);
    assert.equal((await call("/receipts", body, reader)).status, 403);
    assert.equal((await call("/receipts", body, { ...accountant, csrfToken: "invalid" })).status, 403);
    assert.equal((await request(`${base}/receipts`, { method: "POST", body, session: accountant })).status, 428);
    const receiptKey = key(), created = await call("/receipts", body, accountant, receiptKey), draft = ok(created, 201);
    assert.deepEqual(await call("/receipts", body, accountant, receiptKey), created);
    assert.equal((await call("/receipts", { ...body, amount: "26" }, accountant, receiptKey)).status, 409);
    assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403);
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const receipt = await finish(draft);
    assert.equal(receipt.postedDocument.journalEntry.lines[0].debit, "25.001");
    const allocation = { creditDocumentId: receipt.postedDocumentId, reference: "API-AR-TOPUP", date: "2026-09-11",
      allocations: [{ invoiceId: invoice.postedDocumentId, amount: "15.001" }], reason: "Allocate remaining receipt" };
    assert.equal((await call("/allocations", allocation, reader)).status, 403);
    const allocationKey = key(), allocated = await call("/allocations", allocation, accountant, allocationKey);
    assert.equal(allocated.status, 201, JSON.stringify(allocated));
    assert.deepEqual(await call("/allocations", allocation, accountant, allocationKey), allocated);
    const note = await finish(ok(await call("/credit-notes", { customerId, reference: "API-CREDIT-NOTE", amount: "5", postingDate: "2026-09-12", counterAccountId: income.id,
      description: "Synthetic approved credit note", allocations: [{ invoiceId: invoice.postedDocumentId, amount: "5" }] }), 201));
    assert.equal(note.postedDocument.kind, "credit-note");
    const adjustmentBody = { kind: "debit-adjustment", customerId, reference: "API-ADJUSTMENT", amount: "3", postingDate: "2026-09-12", counterAccountId: income.id, description: "Synthetic approved adjustment" };
    const adjustmentKey = key(), adjustment = await call("/adjustments", adjustmentBody, accountant, adjustmentKey);
    assert.deepEqual(await call("/adjustments", adjustmentBody, accountant, adjustmentKey), adjustment);
    await finish(ok(adjustment, 201));
    const cancelled = ok(await call("/receipts", { ...body, reference: "API-CANCELLED", allocations: [] }), 201);
    assert.equal((await call(`/workflows/${cancelled.id}/void`, { expectedRevision: cancelled.revision, reason: "Cannot void" })).status, 403);
    assert.equal(ok(await call(`/workflows/${cancelled.id}/void`, { expectedRevision: cancelled.revision, reason: "Cancel pending receipt" }, admin), 200).state, "voided");
    const reversalBody = { postingDate: "2026-09-13", reason: "Reverse synthetic receipt" }, reversalPath = `/documents/${receipt.postedDocumentId}/reverse`;
    assert.equal((await call(reversalPath, reversalBody)).status, 403);
    const reverseKey = key(), reversed = await call(reversalPath, reversalBody, admin, reverseKey);
    assert.equal(reversed.status, 201, JSON.stringify(reversed));
    assert.deepEqual(await call(reversalPath, reversalBody, admin, reverseKey), reversed);
    assert.equal((await request(`${base}/workflows/${receipt.id}`, { session: reader })).payload.workflow.state, "reversed");
    assert.equal((await request(`${base}/workflows`, { session: reader })).status, 200);
    const recon = (await request(`${base}/reconciliation?asOf=2026-09-30`, { session: reader })).payload;
    assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
    const statement = (await request(`${base}/customers/${customerId}/statement?from=2026-01-01&to=2026-09-30`, { session: reader })).payload;
    assert.equal(statement.closingBalance, "98.001");
    assert.deepEqual(await store.loadDatabase(), before);
  } finally {
    await stop(); child = primary.child; baseUrl = primary.baseUrl;
  }
});

pgTest("AC06 write APIs enforce approval permissions, CSRF, idempotency and settlement without operational mutation", async () => {
  const primary = { child, baseUrl };
  try {
    await prisma.purchase.create({ data: { id: "api-ap-invoice", invoiceNumber: "API-AP-INVOICE", supplierId, medicineId, quantity: 1, unitCost: "100.001", date: new Date("2026-09-01T00:00:00Z"),
      total: "100.001", paidAmount: "0", remainingBalance: "100.001", paymentStatus: "Unpaid", createdAt: new Date() } });
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org");
    const before = await store.loadDatabase(), base = "/api/payables";
    for (const path of ["configuration", "aging?asOf=2026-09-30", "reconciliation?asOf=2026-09-30", "legacy?asOf=2026-09-30", `suppliers/${supplierId}/statement?from=2026-01-01&to=2026-09-30`]) {
      assert.equal((await request(`${base}/${path}`)).status, 401);
      assert.equal((await request(`${base}/${path}`, { session: sales })).status, 403);
      assert.equal((await request(`${base}/${path}`, { session: reader })).status, 200);
    }
    const cash = await prisma.ledgerAccount.findUnique({ where: { code: "JOURNAL-CASH" } });
    assert.ok(cash, "AC06 requires the JOURNAL-CASH ledger account");
    const expense = (await write("/api/ledger-accounts", { code: "AP-PURCHASES", name: "AP purchases expense", type: "expense", reason: "Synthetic AP fixture" })).payload.account;
    const liability = (await write("/api/ledger-accounts", { code: "AP-CONTROL", name: "AP control", type: "liability", reason: "Synthetic AP fixture" })).payload.account;
    const control = { accountId: liability.id };
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const ok = (result, status) => { assert.equal(result.status, status, JSON.stringify(result)); return result.payload.workflow; };
    const finish = async draft => {
      const approved = ok(await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Independent API approval" }, admin), 200);
      return ok(await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }), 200);
    };
    assert.equal((await request(`${base}/workflows`)).status, 401);
    assert.equal((await request(`${base}/workflows`, { session: sales })).status, 403);
    assert.equal((await call("/configuration", { accountId: control.accountId, reason: "Not authorized" }, accountant, key(), "PUT")).status, 403);
    assert.equal((await call("/configuration", { accountId: control.accountId, reason: "Reviewed control" }, admin, key(), "PUT")).status, 200);
    const invoice = await finish(ok(await call("/invoices", { purchaseId: "api-ap-invoice", dueDate: "2026-09-15", postingDate: "2026-09-01", counterAccountId: expense.id, description: "Recognize synthetic invoice" }), 201));
    const body = { supplierId, reference: "API-AP-PAYMENT", amount: "25.001", postingDate: "2026-09-10", counterAccountId: cash.id,
      description: "Synthetic API payment", allocations: [{ invoiceId: invoice.postedDocumentId, amount: "10.000" }] };
    assert.equal((await request(`${base}/payments`, { method: "POST", body })).status, 401);
    assert.equal((await call("/payments", body, sales)).status, 403);
    assert.equal((await call("/payments", body, reader)).status, 403);
    assert.equal((await call("/payments", body, { ...accountant, csrfToken: "invalid" })).status, 403);
    assert.equal((await request(`${base}/payments`, { method: "POST", body, session: accountant })).status, 428);
    const paymentKey = key(), created = await call("/payments", body, accountant, paymentKey), draft = ok(created, 201);
    assert.deepEqual(await call("/payments", body, accountant, paymentKey), created);
    assert.equal((await call("/payments", { ...body, amount: "26" }, accountant, paymentKey)).status, 409);
    assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403);
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const payment = await finish(draft);
    assert.equal(payment.postedDocument.journalEntry.lines[0].debit, "25.001");
    const allocation = { paymentDocumentId: payment.postedDocumentId, reference: "API-AP-TOPUP", date: "2026-09-11",
      allocations: [{ invoiceId: invoice.postedDocumentId, amount: "15.001" }], reason: "Allocate remaining payment" };
    assert.equal((await call("/allocations", allocation, reader)).status, 403);
    const allocationKey = key(), allocated = await call("/allocations", allocation, accountant, allocationKey);
    assert.equal(allocated.status, 201, JSON.stringify(allocated));
    assert.deepEqual(await call("/allocations", allocation, accountant, allocationKey), allocated);
    const note = await finish(ok(await call("/debit-notes", { supplierId, reference: "API-DEBIT-NOTE", amount: "5", postingDate: "2026-09-12", counterAccountId: expense.id,
      description: "Synthetic approved debit note", allocations: [{ invoiceId: invoice.postedDocumentId, amount: "5" }] }), 201));
    assert.equal(note.postedDocument.kind, "debit-note");
    const adjustmentBody = { kind: "credit-adjustment", supplierId, reference: "API-ADJUSTMENT", amount: "3", postingDate: "2026-09-12", counterAccountId: expense.id, description: "Synthetic approved adjustment" };
    const adjustmentKey = key(), adjustment = await call("/adjustments", adjustmentBody, accountant, adjustmentKey);
    assert.deepEqual(await call("/adjustments", adjustmentBody, accountant, adjustmentKey), adjustment);
    await finish(ok(adjustment, 201));
    const cancelled = ok(await call("/payments", { ...body, reference: "API-CANCELLED", allocations: [] }), 201);
    assert.equal((await call(`/workflows/${cancelled.id}/void`, { expectedRevision: cancelled.revision, reason: "Cannot void" })).status, 403);
    assert.equal(ok(await call(`/workflows/${cancelled.id}/void`, { expectedRevision: cancelled.revision, reason: "Cancel pending payment" }, admin), 200).state, "voided");
    const reversalBody = { postingDate: "2026-09-13", reason: "Reverse synthetic payment" }, reversalPath = `/documents/${payment.postedDocumentId}/reverse`;
    assert.equal((await call(reversalPath, reversalBody)).status, 403);
    const reverseKey = key(), reversed = await call(reversalPath, reversalBody, admin, reverseKey);
    assert.equal(reversed.status, 201, JSON.stringify(reversed));
    assert.deepEqual(await call(reversalPath, reversalBody, admin, reverseKey), reversed);
    assert.equal((await request(`${base}/workflows/${payment.id}`, { session: reader })).payload.workflow.state, "reversed");
    assert.equal((await request(`${base}/workflows`, { session: reader })).status, 200);
    const recon = (await request(`${base}/reconciliation?asOf=2026-09-30`, { session: reader })).payload;
    assert.equal(recon.postedScopeReconciled, true); assert.equal(recon.difference, "0.000");
    const statement = (await request(`${base}/suppliers/${supplierId}/statement?from=2026-01-01&to=2026-09-30`, { session: reader })).payload;
    assert.equal(statement.closingBalance, "98.001");
    assert.equal((await request(`${base}/aging?asOf=2026-02-30`, { session: reader })).status, 400);
    assert.equal((await request(`${base}/aging?asOf=2026-09-30&asOf=2026-09-30`, { session: reader })).status, 400);
    assert.equal((await request(`${base}/sources/purchase/api-ap-invoice`, { session: reader })).payload.source.id, "api-ap-invoice");
    assert.equal((await request(`${base}/sources/ap-payment/API-AP-PAYMENT`, { session: reader })).payload.source.amount, "25.001");
    assert.deepEqual(await store.loadDatabase(), before);
  } finally {
    await stop(); child = primary.child; baseUrl = primary.baseUrl;
  }
});

pgTest("AC07 APIs authorize mappings, approvals, AR/AP settlement, reconciliation and reversals without operational mutation", async () => {
  const primary = { child, baseUrl };
  try {
    for (const id of ["http-cb-cash", "http-cb-bank"]) await prisma.bankAccount.create({ data: { id, name: id, type: id.endsWith("cash") ? "Cashbox" : "Bank", openingBalance: "0", currentBalance: "0", totalDeposits: "0", totalWithdrawals: "0", createdAt: new Date() } });
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), base = "/api/cash-bank";
    const call = (path, body, session = accountant, requestKey = key()) => request(`${base}${path}`, { method: "POST", body, session, key: requestKey });
    const ok = (result, status = 200) => { assert.equal(result.status, status, JSON.stringify(result)); return result.payload; };
    const before = await store.loadDatabase();
    const cashLedger = (await write("/api/ledger-accounts", { code: "HTTP-CB-CASH", name: "Cash", type: "asset", reason: "Synthetic AC07" })).payload.account;
    const bankLedger = (await write("/api/ledger-accounts", { code: "HTTP-CB-BANK", name: "Bank", type: "asset", reason: "Synthetic AC07" })).payload.account;
    const equity = (await write("/api/ledger-accounts", { code: "HTTP-CB-EQUITY", name: "Owner equity", type: "equity", reason: "Synthetic AC07" })).payload.account;
    const expense = await prisma.ledgerAccount.findUnique({ where: { code: "AP-PURCHASES" } });
    assert.ok(expense, "AC07 requires the AP-PURCHASES ledger account");
    const mapBody = { bankAccountId: "http-cb-cash", ledgerAccountId: cashLedger.id, reason: "Deny negative cash" };
    assert.equal((await request(`${base}/mappings`)).status, 401);
    assert.equal((await request(`${base}/mappings`, { session: sales })).status, 403);
    assert.equal((await request(`${base}/mappings`, { session: reader })).status, 200);
    assert.equal((await call("/mappings", mapBody)).status, 403);
    const mapKey = key(), mapped = await call("/mappings", mapBody, admin, mapKey), cash = ok(mapped, 201).mapping;
    assert.deepEqual(await call("/mappings", mapBody, admin, mapKey), mapped);
    const bank = ok(await call("/mappings", { bankAccountId: "http-cb-bank", ledgerAccountId: bankLedger.id, reason: "Deny bank overdrafts" }, admin), 201).mapping;
    const body = { kind: "deposit", mappingId: cash.id, reference: "HTTP-CB-CAPITAL", amount: "100", counterAccountId: equity.id, postingDate: "2026-10-01", description: "Synthetic cash capital" };
    assert.equal((await call("/movements", body, reader)).status, 403);
    assert.equal((await call("/movements", body, { ...accountant, csrfToken: "invalid" })).status, 403);
    assert.equal((await request(`${base}/movements`, { method: "POST", body, session: accountant })).status, 428);
    const createKey = key(), created = await call("/movements", body, accountant, createKey), draft = ok(created, 201).movement;
    assert.deepEqual(await call("/movements", body, accountant, createKey), created);
    assert.equal((await call(`/movements/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403);
    assert.equal((await call(`/movements/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const finish = async row => { const approved = ok(await call(`/movements/${row.id}/approve`, { expectedRevision: row.revision, reason: "Independent HTTP approval" }, admin)).movement; return ok(await call(`/movements/${row.id}/post`, { expectedRevision: approved.revision })).movement; };
    await finish(draft);
    const transfer = await finish(ok(await call("/movements", { kind: "transfer", mappingId: cash.id, destinationMappingId: bank.id, reference: "HTTP-CB-TRANSFER", amount: "10", postingDate: "2026-10-02", description: "Cash to bank" }), 201).movement);
    await finish(ok(await call("/movements", { ...body, kind: "owner-withdrawal", reference: "HTTP-CB-OWNER", amount: "10" }), 201).movement);
    await finish(ok(await call("/movements", { ...body, kind: "expense-payment", reference: "HTTP-CB-EXPENSE", amount: "2", counterAccountId: expense.id }), 201).movement);
    for (const [kind, party] of [["customer-receipts", { customerId }], ["supplier-payments", { supplierId }]]) {
      const settlement = ok(await call(`/${kind}`, { ...party, mappingId: cash.id, reference: `HTTP-${kind}`, amount: "1", postingDate: "2026-10-02", description: "Mapped HTTP settlement" }), 201).workflow;
      assert.equal((await call(`/${kind}/${settlement.id}/approve`, { expectedRevision: settlement.revision, reason: "Not approver" })).status, 403);
      const approved = ok(await call(`/${kind}/${settlement.id}/approve`, { expectedRevision: settlement.revision, reason: "Independent HTTP settlement" }, admin)).workflow;
      const posted = ok(await call(`/${kind}/${settlement.id}/post`, { expectedRevision: approved.revision })).workflow;
      assert.equal(posted.state, "posted");
    }
    const ledger = ok(await request(`${base}/accounts/${cash.id}/ledger?from=2026-10-01&to=2026-10-31&limit=2`, { session: reader }));
    assert.equal(ledger.closingBalance, "78.000"); assert.equal(ledger.entries.length, 2);
    assert.equal((await request(`${base}/accounts/${cash.id}/unreconciled?asOf=2026-10-31`, { session: reader })).status, 200);
    const rec = ok(await call("/reconciliations", { mappingId: bank.id, code: "HTTP-OCT", statementReference: "BANK-HTTP-OCT", startDate: "2026-10-01", endDate: "2026-10-31", openingBalance: "0", closingBalance: "10", reason: "Synthetic bank statement", lines: [{ externalId: "HTTP-EXT-1", date: "2026-10-02", amount: "10", reference: "Cash deposit" }] }), 201).reconciliation;
    ok(await call(`/reconciliations/${rec.id}/matches`, { statementLineId: rec.lines[0].id, journalLineId: transfer.journalEntry.lines[0].id, reason: "Match bank deposit" }), 201);
    assert.equal((await call(`/reconciliations/${rec.id}/complete`, { expectedRevision: rec.revision, reason: "Not reconciler" })).status, 403);
    assert.equal(ok(await call(`/reconciliations/${rec.id}/complete`, { expectedRevision: rec.revision, reason: "Independent bank confirmation" }, admin)).reconciliation.status, "completed");
    const report = ok(await request(`${base}/reconciliations/${rec.id}`, { session: reader })); assert.equal(report.state.bookDifference, "0.000");
    const reversal = { postingDate: "2026-11-01", reason: "Later period transfer reversal" };
    assert.equal((await call(`/journals/${transfer.journalEntryId}/reverse`, reversal)).status, 403);
    const reverseKey = key(), reversed = await call(`/journals/${transfer.journalEntryId}/reverse`, reversal, admin, reverseKey); ok(reversed, 201);
    assert.deepEqual(await call(`/journals/${transfer.journalEntryId}/reverse`, reversal, admin, reverseKey), reversed);
    assert.equal((await request(`${base}/movements/${transfer.id}`, { session: reader })).payload.movement.state, "reversed");
    assert.equal((await request(`${base}/sources/cash-transfer/HTTP-CB-TRANSFER`, { session: reader })).payload.source.kind, "transfer");
    assert.equal((await request(`${base}/mappings?asOf=2026-02-30`, { session: reader })).status, 400);
    assert.equal((await request(`${base}/mappings?asOf=2026-10-31&asOf=2026-10-31`, { session: reader })).status, 400);
    assert.deepEqual(await store.loadDatabase(), before);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC08 APIs authorize cash/credit recognition, collections, concessions and separate reversals", async () => {
  const primary = { child, baseUrl };
  try {
    for (const id of ["http-sa-credit", "http-sa-cash", "http-sa-void"]) {
      await prisma.sale.create({ data: { id, invoiceNumber: id.toUpperCase(), customerId, date: new Date("2026-11-02T00:00:00Z"), dueDate: new Date("2026-11-30T00:00:00Z"), total: "100", totalPaid: "0", remainingBalance: "100", paymentStatus: "Unpaid", deliveryStatus: "Ready", createdAt: new Date() } });
      await prisma.saleItem.create({ data: { id: `item-${id}`, saleId: id, lineNo: 0, kind: "NORMAL", medicineId, name: "Stored sale product", quantity: 1, unitPrice: "100", unitCost: "40.125", lineTotal: "100" } });
    }
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), base = "/api/sales-accounting";
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const ok = (result, status = 200) => { assert.equal(result.status, status, JSON.stringify(result)); return result.payload; };
    const revenue = await prisma.ledgerAccount.findUnique({ where: { code: "JOURNAL-INCOME" } }), ar = await prisma.receivableControl.findUnique({ where: { companyId: "default" } }), mapping = await prisma.cashBankMapping.findUnique({ where: { bankAccountId: "http-cb-cash" } });
    assert.ok(revenue, "AC08 requires JOURNAL-INCOME");
    assert.ok(ar, "AC08 requires the default receivable control");
    assert.ok(mapping, "AC08 requires the http-cb-cash mapping");
    const discount = ok(await write("/api/ledger-accounts", { code: "HTTP-SA-DISCOUNT", name: "Discounts", type: "income", reason: "Reviewed sales policy" }), 201).account;
    const returns = ok(await write("/api/ledger-accounts", { code: "HTTP-SA-RETURNS", name: "Returns", type: "income", reason: "Reviewed sales policy" }), 201).account;
    const config = { revenueAccountId: revenue.id, discountAccountId: discount.id, returnsAccountId: returns.id, receivableAccountId: ar.accountId, reason: "Synthetic sales configuration" };
    const before = await store.loadDatabase();
    assert.equal((await request(`${base}/configuration`)).status, 401);
    assert.equal((await request(`${base}/configuration`, { session: sales })).status, 403);
    assert.equal((await request(`${base}/configuration`, { session: reader })).status, 200);
    assert.equal((await call("/configuration", config, accountant, key(), "PUT")).status, 403);
    const cfgKey = key(), configured = await call("/configuration", config, admin, cfgKey, "PUT"); ok(configured);
    assert.deepEqual(await call("/configuration", config, admin, cfgKey, "PUT"), configured);
    const body = { saleId: "http-sa-credit", mode: "credit", discountAmount: "10.125", recognitionDate: "2026-11-02", description: "Explicit credit recognition" };
    assert.equal((await call("/invoices", body, reader)).status, 403);
    assert.equal((await call("/invoices", body, { ...accountant, csrfToken: "invalid" })).status, 403);
    assert.equal((await request(`${base}/invoices`, { method: "POST", body, session: accountant })).status, 428);
    const createKey = key(), created = await call("/invoices", body, accountant, createKey), draft = ok(created, 201).workflow;
    assert.deepEqual(await call("/invoices", body, accountant, createKey), created);
    assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403);
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const finish = async row => { const approved = ok(await call(`/workflows/${row.id}/approve`, { expectedRevision: row.revision, reason: "Independent HTTP sales approval" }, admin)).workflow; const postKey = key(), body = { expectedRevision: approved.revision }, posted = await call(`/workflows/${row.id}/post`, body, accountant, postKey); assert.deepEqual(await call(`/workflows/${row.id}/post`, body, accountant, postKey), posted); return ok(posted).workflow; };
    const credit = await finish(draft);
    assert.equal(credit.amount, "89.875"); assert.ok(credit.discountDocumentId);
    const cash = await finish(ok(await call("/invoices", { ...body, saleId: "http-sa-cash", mode: "cash", mappingId: mapping.id, cashReceiptReference: "HTTP-SA-CASH" }), 201).workflow);
    assert.equal(cash.arDocumentId, null); assert.equal(cash.journalEntry.lines.length, 3);
    const receipt = ok(await call(`/invoices/${credit.saleId}/payments`, { mappingId: mapping.id, reference: "HTTP-SA-RECEIPT", amount: "89.875", postingDate: "2026-11-03", description: "Settle reviewed credit invoice" }), 201).workflow;
    assert.equal((await call(`/payments/${receipt.id}/approve`, { expectedRevision: receipt.revision, reason: "Not approver" })).status, 403);
    const approvedReceipt = ok(await call(`/payments/${receipt.id}/approve`, { expectedRevision: receipt.revision, reason: "Independent receipt review" }, admin)).workflow;
    const paid = ok(await call(`/payments/${receipt.id}/post`, { expectedRevision: approvedReceipt.revision })).workflow;
    const cashReturn = await finish(ok(await call("/returns", { saleId: cash.saleId, mode: "cash", mappingId: mapping.id, reference: "HTTP-SA-RETURN", amount: "5", recognitionDate: "2026-11-03", description: "Approved cash return" }), 201).workflow);
    const note = await finish(ok(await call("/credit-notes", { saleId: credit.saleId, mode: "credit", reference: "HTTP-SA-NOTE", amount: "5", recognitionDate: "2026-11-03", description: "Approved customer credit" }), 201).workflow);
    assert.ok(note.arDocumentId);
    const unposted = ok(await call("/invoices", { ...body, saleId: "http-sa-void" }), 201).workflow;
    assert.equal((await call(`/workflows/${unposted.id}/void`, { expectedRevision: unposted.revision, reason: "No permission" })).status, 403);
    assert.equal(ok(await call(`/workflows/${unposted.id}/void`, { expectedRevision: unposted.revision, reason: "Cancel draft only" }, admin)).workflow.state, "voided");
    const reversal = { expectedRevision: cashReturn.revision, recognitionDate: "2026-11-04", reason: "Reverse approved cash refund" };
    assert.equal((await call(`/workflows/${cashReturn.id}/reverse`, reversal)).status, 403);
    assert.equal((await call(`/workflows/${cashReturn.id}/void`, { expectedRevision: cashReturn.revision, reason: "Posted cannot void" }, admin)).status, 409);
    const reverseKey = key(), reversed = await call(`/workflows/${cashReturn.id}/reverse`, reversal, admin, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed");
    assert.deepEqual(await call(`/workflows/${cashReturn.id}/reverse`, reversal, admin, reverseKey), reversed);
    assert.equal((await call(`/payments/${paid.id}/void`, { expectedRevision: paid.revision, reason: "Separate reversal needed" }, admin)).status, 409);
    assert.equal((await call(`/payments/${paid.id}/reverse`, { postingDate: "2026-11-04", reason: "Not authorized" })).status, 403);
    ok(await call(`/payments/${paid.id}/reverse`, { postingDate: "2026-11-04", reason: "Reverse customer receipt" }, admin), 201);
    const detail = ok(await request(`${base}/invoices/${credit.saleId}`, { session: reader }));
    assert.ok(detail.workflows.some(row => row.journalHref === `/api/journals/${credit.journalEntryId}`)); assert.ok(detail.relatedARCreditsAndPayments.some(row => row.id === paid.postedDocumentId));
    const report = ok(await request(`${base}/reconciliation?from=2026-11-01&to=2026-11-30`, { session: reader })); assert.equal(report.postedScopeReconciled, true, JSON.stringify(report));
    const arReport = ok(await request("/api/receivables/reconciliation?asOf=2026-11-30", { session: reader })); assert.equal(report.ar.balance, arReport.postedArBalance);
    const bankReport = ok(await request("/api/cash-bank/mappings?asOf=2026-11-30", { session: reader })); assert.equal(report.cash.mappedBalances.find(row => row.mappingId === mapping.id).balance, bankReport.mappings.find(row => row.id === mapping.id).balance);
    assert.equal((await request(`${base}/reconciliation?from=2026-11-01&to=2026-11-30&to=2026-11-30`, { session: reader })).status, 400);
    assert.deepEqual(await store.loadDatabase(), before);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC09 APIs authorize cash/credit recognition, supplier payments, concessions and separate reversals", async () => {
  const primary = { child, baseUrl };
  try {
    for (const id of ["http-pa-credit", "http-pa-cash", "http-pa-void"]) await prisma.purchase.create({ data: { id, invoiceNumber: id.toUpperCase(), supplierId, medicineId, quantity: 1, unitCost: "100", date: new Date("2026-11-02T00:00:00Z"), total: "100", paidAmount: "0", remainingBalance: "100", paymentStatus: "Unpaid", createdAt: new Date() } });
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), base = "/api/purchase-accounting";
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const ok = (result, status = 200) => { assert.equal(result.status, status, JSON.stringify(result)); return result.payload; };
    const acquisition = await prisma.ledgerAccount.findUnique({ where: { code: "AP-PURCHASES" } }), ap = await prisma.payableControl.findUnique({ where: { companyId: "default" } }), mapping = await prisma.cashBankMapping.findUnique({ where: { bankAccountId: "http-cb-cash" } });
    assert.ok(acquisition, "AC09 requires AP-PURCHASES");
    assert.ok(ap, "AC09 requires the default payable control");
    assert.ok(mapping, "AC09 requires the http-cb-cash mapping");
    const discount = ok(await write("/api/ledger-accounts", { code: "HTTP-PA-DISCOUNT", name: "Discounts", type: "expense", reason: "Reviewed purchases policy" }), 201).account;
    const returns = ok(await write("/api/ledger-accounts", { code: "HTTP-PA-RETURNS", name: "Returns", type: "expense", reason: "Reviewed purchases policy" }), 201).account;
    const config = { acquisitionTreatment: "expense", acquisitionAccountId: acquisition.id, discountAccountId: discount.id, returnsAccountId: returns.id, payableAccountId: ap.accountId, reason: "Synthetic purchases configuration" };
    const fund = (await request("/api/cash-bank/movements", { method: "POST", session: accountant, key: key(), body: { kind: "deposit", mappingId: mapping.id, counterAccountId: await (async () => { const equity = await prisma.ledgerAccount.findUnique({ where: { code: "HTTP-CB-EQUITY" } }); assert.ok(equity, "AC09 requires HTTP-CB-EQUITY"); return equity.id; })(), reference: "HTTP-PA-CAPITAL", amount: "1000", postingDate: "2026-11-02", description: "Synthetic acquisition funding" } })).payload.movement;
    const approvedFund = (await request(`/api/cash-bank/movements/${fund.id}/approve`, { method: "POST", session: admin, key: key(), body: { expectedRevision: fund.revision, reason: "Independent test funding" } })).payload.movement;
    ok(await request(`/api/cash-bank/movements/${fund.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: approvedFund.revision } }));
    const before = await store.loadDatabase();
    assert.equal((await request(`${base}/configuration`)).status, 401);
    assert.equal((await request(`${base}/configuration`, { session: sales })).status, 403);
    assert.equal((await request(`${base}/configuration`, { session: reader })).status, 200);
    assert.equal((await call("/configuration", config, accountant, key(), "PUT")).status, 403);
    const cfgKey = key(), configured = await call("/configuration", config, admin, cfgKey, "PUT"); ok(configured);
    assert.deepEqual(await call("/configuration", config, admin, cfgKey, "PUT"), configured);
    const body = { purchaseId: "http-pa-credit", mode: "credit", dueDate: "2026-11-30", discountAmount: "10.125", recognitionDate: "2026-11-02", description: "Explicit credit recognition" };
    assert.equal((await call("/invoices", body, reader)).status, 403);
    assert.equal((await call("/invoices", body, { ...accountant, csrfToken: "invalid" })).status, 403);
    assert.equal((await request(`${base}/invoices`, { method: "POST", body, session: accountant })).status, 428);
    const createKey = key(), created = await call("/invoices", body, accountant, createKey), draft = ok(created, 201).workflow;
    assert.deepEqual(await call("/invoices", body, accountant, createKey), created);
    assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403);
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const finish = async row => { const approved = ok(await call(`/workflows/${row.id}/approve`, { expectedRevision: row.revision, reason: "Independent HTTP purchases approval" }, admin)).workflow; const postKey = key(), body = { expectedRevision: approved.revision }, posted = await call(`/workflows/${row.id}/post`, body, accountant, postKey); assert.deepEqual(await call(`/workflows/${row.id}/post`, body, accountant, postKey), posted); return ok(posted).workflow; };
    const credit = await finish(draft);
    assert.equal(credit.amount, "89.875"); assert.ok(credit.discountDocumentId);
    const { dueDate, ...cashBody } = body;
    const cash = await finish(ok(await call("/invoices", { ...cashBody, purchaseId: "http-pa-cash", mode: "cash", mappingId: mapping.id, cashPaymentReference: "HTTP-PA-CASH" }), 201).workflow);
    assert.equal(cash.apDocumentId, null); assert.equal(cash.journalEntry.lines.length, 3);
    const receipt = ok(await call(`/invoices/${credit.purchaseId}/payments`, { mappingId: mapping.id, reference: "HTTP-PA-RECEIPT", amount: "89.875", postingDate: "2026-11-03", description: "Settle reviewed credit invoice" }), 201).workflow;
    assert.equal((await call(`/payments/${receipt.id}/approve`, { expectedRevision: receipt.revision, reason: "Not approver" })).status, 403);
    const approvedReceipt = ok(await call(`/payments/${receipt.id}/approve`, { expectedRevision: receipt.revision, reason: "Independent receipt review" }, admin)).workflow;
    const paid = ok(await call(`/payments/${receipt.id}/post`, { expectedRevision: approvedReceipt.revision })).workflow;
    const cashReturn = await finish(ok(await call("/returns", { purchaseId: cash.purchaseId, mode: "credit", reference: "HTTP-PA-RETURN", amount: "5", recognitionDate: "2026-11-03", description: "Approved cash return" }), 201).workflow);
    const note = await finish(ok(await call("/debit-notes", { purchaseId: credit.purchaseId, mode: "credit", reference: "HTTP-PA-NOTE", amount: "5", recognitionDate: "2026-11-03", description: "Approved supplier debit" }), 201).workflow);
    assert.ok(note.apDocumentId);
    const unposted = ok(await call("/invoices", { ...body, purchaseId: "http-pa-void" }), 201).workflow;
    assert.equal((await call(`/workflows/${unposted.id}/void`, { expectedRevision: unposted.revision, reason: "No permission" })).status, 403);
    assert.equal(ok(await call(`/workflows/${unposted.id}/void`, { expectedRevision: unposted.revision, reason: "Cancel draft only" }, admin)).workflow.state, "voided");
    const reversal = { expectedRevision: cashReturn.revision, recognitionDate: "2026-11-04", reason: "Reverse approved supplier return" };
    assert.equal((await call(`/workflows/${cashReturn.id}/reverse`, reversal)).status, 403);
    assert.equal((await call(`/workflows/${cashReturn.id}/void`, { expectedRevision: cashReturn.revision, reason: "Posted cannot void" }, admin)).status, 409);
    const reverseKey = key(), reversed = await call(`/workflows/${cashReturn.id}/reverse`, reversal, admin, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed");
    assert.deepEqual(await call(`/workflows/${cashReturn.id}/reverse`, reversal, admin, reverseKey), reversed);
    assert.equal((await call(`/payments/${paid.id}/void`, { expectedRevision: paid.revision, reason: "Separate reversal needed" }, admin)).status, 409);
    assert.equal((await call(`/payments/${paid.id}/reverse`, { postingDate: "2026-11-04", reason: "Not authorized" })).status, 403);
    ok(await call(`/payments/${paid.id}/reverse`, { postingDate: "2026-11-04", reason: "Reverse supplier payment" }, admin), 201);
    const detail = ok(await request(`${base}/invoices/${credit.purchaseId}`, { session: reader }));
    assert.ok(detail.workflows.some(row => row.journalHref === `/api/journals/${credit.journalEntryId}`)); assert.ok(detail.relatedAPNotesAndPayments.some(row => row.id === paid.postedDocumentId));
    const report = ok(await request(`${base}/reconciliation?from=2026-11-01&to=2026-11-30`, { session: reader })); assert.equal(report.postedScopeReconciled, true, JSON.stringify(report));
    const apReport = ok(await request("/api/payables/reconciliation?asOf=2026-11-30", { session: reader })); assert.equal(report.ap.balance, apReport.postedApBalance);
    const bankReport = ok(await request("/api/cash-bank/mappings?asOf=2026-11-30", { session: reader })); assert.equal(report.cash.mappedBalances.find(row => row.mappingId === mapping.id).balance, bankReport.mappings.find(row => row.id === mapping.id).balance);
    assert.equal((await request(`${base}/reconciliation?from=2026-11-01&to=2026-11-30&to=2026-11-30`, { session: reader })).status, 400);
    assert.deepEqual(await store.loadDatabase(), before);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("bodyless user DELETE persists, revokes sessions, replays once, and preserves security", async () => {
  const body = { name: "Eligible Delete", email: "write-delete@example.org", role: "Sales", status: "Active", password };
  const created = await write("/api/users", body);
  assert.equal(created.status, 201);
  const target = await login(body.email);
  const url = `/api/users/${created.payload.user.id}`;
  assert.equal((await request(url, { method: "DELETE" })).status, 401);
  assert.equal((await request(url, { method: "DELETE", session: sales, key: key() })).status, 403);
  assert.equal((await request(`/api/users/${admin.payload.user.id}`, { method: "DELETE", session: admin, key: key() })).status, 400);
  assert.equal((await request(url, { method: "DELETE", session: { ...admin, csrfToken: "wrong" }, key: key() })).status, 403);
  assert.equal((await request(url, { method: "DELETE", session: admin })).status, 428);
  const requestKey = key();
  const before = await store.loadDatabase();
  const first = await request(url, { method: "DELETE", session: admin, key: requestKey });
  assert.equal(first.status, 200, serverLogs);
  assert.equal(await prisma.user.findUnique({ where: { id: created.payload.user.id } }), null);
  assert.equal((await request("/api/me", { session: target })).status, 401);
  const after = await store.loadDatabase();
  const replay = await request(url, { method: "DELETE", session: admin, key: requestKey });
  assert.deepEqual(replay, first);
  assert.deepEqual(await store.loadDatabase(), after);
  assert.equal(after.auditLogs.filter(a => a.action === "user:delete").length, before.auditLogs.filter(a => a.action === "user:delete").length + 1);
  assert.equal((await request(url, { method: "DELETE", session: admin, key: requestKey, body: {} })).status, 409);
});

pgTest("invalid JSON and missing required bodies fail before persistence; empty and JSON bodies have distinct identities", async () => {
  const before = await store.loadDatabase();
  for (const raw of ["{", "null", "[]", " ", '{"__proto__":{}}']) {
    assert.equal((await request(`/api/users/usr-missing`, { method: "DELETE", session: admin, key: key(), raw })).status, 400);
  }
  assert.equal((await request("/api/sales", { method: "POST", session: admin, key: key() })).status, 400);
  assert.deepEqual(await store.loadDatabase(), before);
});

pgTest("invoice edit reconciles stock/debt once; paid or delivered edits remain forbidden", async () => {
  const before = await store.loadDatabase();
  const initial = saleBody(2, 1);
  const createKey = key();
  const created = await write("/api/sales", initial, "POST", createKey);
  assert.equal(created.status, 201);
  const birth = await creationFacts(created.payload.sale.id);
  assert.ok(birth.length > 0);
  const url = `/api/sales/${created.payload.sale.id}`;
  assert.equal((await request(url, { method: "PUT", session: sales, key: key(), body: editBody(3, 0) })).status, 403);
  assert.equal((await request(url, { method: "DELETE", session: sales, key: key(), body: { reason: "Unauthorized void" } })).status, 403);
  assert.deepEqual(await write("/api/sales", initial, "POST", createKey), created);
  const edit = editBody(4, 2);
  const editKey = key();
  const rotatedSession = await login("write-owner@example.org");
  const browser = browserClient(rotatedSession, admin.csrfToken);
  browser.context.pendingIdempotencyKeys.set(`PUT:${url}:${JSON.stringify(edit)}`, { key: editKey, createdAt: Date.now() });
  const changed = { status: 200, payload: await browser.context.api(url, { method: "PUT", body: edit }), cookie: "" };
  assert.equal(changed.status, 200, JSON.stringify(changed));
  const after = await store.loadDatabase();
  assert.equal(stock(after), stock(before) - 6);
  assert.equal(changed.payload.sale.total, 40);
  assert.ok(after.settings.storageRevision > birth[0].sourceRevision);
  assert.deepEqual(await creationFacts(created.payload.sale.id), birth);
  assert.equal(birth.find(row => row.sourceType === "sale" && row.fieldPath === "total").value, 20);
  assert.equal(changed.payload.sale.remainingBalance, 40);
  assert.equal(after.sales.length, before.sales.length + 1);
  assert.equal(after.customerPayments.length, before.customerPayments.length);
  assert.equal(after.accountTransactions.length, before.accountTransactions.length);
  // Canonical JSON is independent of key order and whitespace.
  assert.deepEqual(await request(url, { method: "PUT", session: admin, key: editKey, raw: JSON.stringify(Object.fromEntries(Object.entries(edit).reverse()), null, 2) }), changed);
  assert.deepEqual(await store.loadDatabase(), after);
  assert.equal((await write(url, editBody(5, 2), "PUT", editKey)).status, 409);
  const payment = await write(`${url}/payments`, { amount: 10, date: "2026-09-13", method: "Cash", accountId: "acct-cashbox", notes: "Edit protection" });
  assert.equal(payment.status, 201);
  assert.equal((await write(url, edit, "PUT")).status, 409);
  assert.equal((await write(url, { reason: "Clean up edit fixture" }, "DELETE")).status, 200);
  assert.equal(stock(await store.loadDatabase()), stock(before));
});

pgTest("invoice void accepts CSRF/reason, restores sold and bonus stock, reverses money/receipts exactly once on concurrent and later retries", async () => {
  const before = await store.loadDatabase();
  const created = await write("/api/sales", { ...saleBody(3, 1), initialPaymentAmount: 10 });
  assert.equal(created.status, 201);
  const url = `/api/sales/${created.payload.sale.id}`;
  const payment = await write(`${url}/payments`, { amount: 5, date: "2026-09-13", method: "Cash", accountId: "acct-cashbox", notes: "Void fixture" });
  assert.equal(payment.status, 201);
  const receipt = await write(`${url}/delivery-receipts`, { date: "2026-09-13", customerType: "Customer", receiverName: "Test", receiverPhone: "0910000000", deliveryPerson: "Test", notes: "" });
  assert.equal(receipt.status, 201);
  const paid = await store.loadDatabase();
  const facts = await creationFacts(created.payload.sale.id);
  assert.ok(facts.some(row => row.sourceType === "account-transaction"));
  assert.equal(stock(paid), stock(before) - 4);
  assert.equal(cash(paid), cash(before) + 15);
  assert.equal((await write(url, editBody(3, 1), "PUT")).status, 409);
  const rejected = await request(url, { method: "DELETE", session: { ...admin, csrfToken: "stale-token" }, key: key(), body: { reason: "Audit regression reason" } });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.payload.error, "Invalid request token");
  assert.deepEqual(await store.loadDatabase(), paid);
  // Another tab logs into the same account: the browser cookie is current but
  // this tab still holds the previous session's CSRF token.
  const session = await login("write-owner@example.org");
  assert.equal((await request(url, { method: "DELETE", session, key: key() })).status, 400);
  const requestKey = key(), body = { reason: "Audit regression reason" };
  const browser = browserClient(session, admin.csrfToken);
  browser.context.pendingIdempotencyKeys.set(`DELETE:${url}:${JSON.stringify(body)}`, { key: requestKey, createdAt: Date.now() });
  const results = await Promise.all([
    browser.context.api(url, { method: "DELETE", body }).then(payload => ({ status: 200, payload, cookie: "" })),
    request(url, { method: "DELETE", session, key: requestKey, body }),
  ]);
  assert.equal(results[0].status, 200);
  assert.deepEqual(results[1], results[0]);
  const attempts = browser.calls.filter(c => c.url === url);
  assert.equal(attempts.length, 2);
  assert.ok(attempts.every(c => c.request.body === JSON.stringify(body) && c.request.headers["Idempotency-Key"] === requestKey));
  assert.equal(attempts[1].request.headers["X-CSRF-Token"], session.csrfToken);
  const after = await store.loadDatabase();
  assert.equal(stock(after), stock(before));
  assert.equal(cash(after), cash(before));
  assert.equal(after.customerPayments.length, before.customerPayments.length);
  assert.equal(after.deliveryReceipts.length, before.deliveryReceipts.length);
  assert.equal(after.sales.length, before.sales.length);
  assert.equal(after.sales.reduce((sum, sale) => sum + sale.remainingBalance, 0), before.sales.reduce((sum, sale) => sum + sale.remainingBalance, 0));
  const voids = after.financialVoids.filter(v => v.entityId === created.payload.sale.id || v.entityId === payment.payload.payment.id || v.entityId === receipt.payload.receipt.id || paid.customerPayments.some(p => p.saleId === created.payload.sale.id && p.id === v.entityId));
  assert.equal(voids.length, 4);
  assert.ok(voids.every(v => v.reason === body.reason));
  const paymentIds = paid.customerPayments.filter(p => p.saleId === created.payload.sale.id).map(p => p.accountTransactionId);
  assert.equal(after.accountTransactions.filter(t => paymentIds.includes(t.id) && t.reversed).length, 2);
  assert.equal(after.accountTransactions.length, paid.accountTransactions.length);
  assert.deepEqual(await creationFacts(created.payload.sale.id), facts);
  assert.ok(after.settings.storageRevision > Math.max(...facts.map(row => row.sourceRevision)));
  assert.deepEqual(await request(url, { method: "DELETE", session, key: requestKey, body }), results[0]);
  assert.deepEqual(await store.loadDatabase(), after);
});

pgTest("bodyless partner/customer/supplier/vendor/inventory/bank deletes and customer updates replay safely", async () => {
  for (const [collection, body, field] of [
    ["customers", { name: "Delete Customer", type: "Customer", phone: "0910000001", creditLimit: 0 }, "customer"],
    ["suppliers", { name: "Delete Supplier", type: "Company", phone: "0910000001" }, "supplier"],
    ["vendors", { name: "Delete Vendor", phone: "0910000001", type: "Other", notes: "" }, "vendor"],
    ["partners", { name: "Delete Partner" }, "partner"],
    ["medical-reps", { name: "Delete Medical Rep", phone: "0910000001", territory: "Test", customerIds: [] }, "medicalRep"],
    ["bank-accounts", { name: "Delete Bank", type: "Bank", openingBalance: 0 }, "account"],
    ["medicines", { name: "Delete Medicine", sku: "REG-DELETE", category: "Test", batch: "REG-DELETE", productionDate: "2026-01-01", expiry: "2028-01-01", supplierId, location: "Shelf", stock: 0, reorderLevel: 1, cost: 5, price: 10 }, "medicine"],
  ]) {
    const createKey = key();
    const created = await write(`/api/${collection}`, body, "POST", createKey);
    assert.equal(created.status, 201, JSON.stringify(created));
    assert.deepEqual(await write(`/api/${collection}`, body, "POST", createKey), created);
    const url = `/api/${collection}/${created.payload[field].id}`;
    if (collection === "medical-reps") {
      const linkUrl = `${url}/customers/${customerId}`;
      for (const method of ["POST", "DELETE"]) {
        const linkKey = key();
        const linked = await write(linkUrl, undefined, method, linkKey);
        assert.equal(linked.status, 200);
        const snapshot = await store.loadDatabase();
        assert.deepEqual(await write(linkUrl, undefined, method, linkKey), linked);
        assert.deepEqual(await store.loadDatabase(), snapshot);
      }
    }
    if (collection === "customers") {
      const updatedBody = { ...body, name: "Updated Delete Customer" }, updateKey = key();
      const updated = await write(url, updatedBody, "PUT", updateKey);
      assert.equal(updated.status, 200);
      const snapshot = await store.loadDatabase();
      assert.deepEqual(await write(url, updatedBody, "PUT", updateKey), updated);
      assert.deepEqual(await store.loadDatabase(), snapshot);
    }
    const deleteKey = key();
    const deleted = await write(url, undefined, "DELETE", deleteKey);
    assert.equal(deleted.status, 200, JSON.stringify(deleted));
    const snapshot = await store.loadDatabase();
    assert.deepEqual(await write(url, undefined, "DELETE", deleteKey), deleted);
    assert.deepEqual(await store.loadDatabase(), snapshot);
  }
  assert.equal((await write(`/api/suppliers/${supplierId}`, undefined, "DELETE")).status, 400);
});

pgTest("bodyless invoice bonus DELETE restores only that line exactly once", async () => {
  const before = await store.loadDatabase();
  const created = await write("/api/sales", saleBody(1, 2));
  assert.equal(created.status, 201);
  const url = `/api/sales/${created.payload.sale.id}/bonus-items/0`, requestKey = key();
  const removed = await write(url, undefined, "DELETE", requestKey);
  assert.equal(removed.status, 200);
  const after = await store.loadDatabase();
  assert.equal(stock(after), stock(before) - 1);
  assert.equal(cash(after), cash(before));
  assert.deepEqual(await write(url, undefined, "DELETE", requestKey), removed);
  assert.deepEqual(await store.loadDatabase(), after);
  assert.equal((await write(`/api/sales/${created.payload.sale.id}`, { reason: "Bonus regression cleanup" }, "DELETE")).status, 200);
  assert.equal(stock(await store.loadDatabase()), stock(before));
});

pgTest("two ERP workers apply the same invoice/payment key once and safely replay after contention", async () => {
  const primary = { child, baseUrl };
  let secondary;
  try {
    await start(isolatedDatabaseUrl, "production");
    secondary = { child, baseUrl };
    child = primary.child; baseUrl = primary.baseUrl;
    const before = await store.loadDatabase();
    const requestKey = key(), body = { ...saleBody(2, 1), initialPaymentAmount: 10 };
    const results = await Promise.all([
      request("/api/sales", { method: "POST", session: admin, key: requestKey, body }),
      request("/api/sales", { method: "POST", session: admin, key: requestKey, body, baseUrl: secondary.baseUrl }),
    ]);
    assert.ok(results.every(r => [201, 409].includes(r.status)), JSON.stringify(results) + serverLogs);
    const succeeded = results.find(r => r.status === 201);
    assert.ok(succeeded);
    const after = await store.loadDatabase();
    assert.equal(after.sales.length, before.sales.length + 1);
    assert.equal(after.customerPayments.length, before.customerPayments.length + 1);
    assert.equal(after.accountTransactions.length, before.accountTransactions.length + 1);
    assert.equal(stock(after), stock(before) - 3);
    assert.equal(cash(after), cash(before) + 10);
    for (const url of [primary.baseUrl, secondary.baseUrl]) {
      assert.deepEqual(await request("/api/sales", { method: "POST", session: admin, key: requestKey, body, baseUrl: url }), succeeded);
    }
    assert.deepEqual(await store.loadDatabase(), after);
    const deleteUrl = `/api/sales/${succeeded.payload.sale.id}`, deleteKey = key(), reason = { reason: "Multiworker cleanup" };
    const deletions = await Promise.all([primary.baseUrl, secondary.baseUrl].map(url => request(deleteUrl, { method: "DELETE", session: admin, key: deleteKey, body: reason, baseUrl: url })));
    assert.ok(deletions.every(r => [200, 409].includes(r.status)), JSON.stringify(deletions));
    const deleted = deletions.find(r => r.status === 200);
    assert.ok(deleted);
    const restored = await store.loadDatabase();
    assert.equal(stock(restored), stock(before)); assert.equal(cash(restored), cash(before));
    assert.equal(restored.financialVoids.length, before.financialVoids.length + 2);
    assert.equal(restored.accountTransactions.length, before.accountTransactions.length + 1);
    for (const url of [primary.baseUrl, secondary.baseUrl]) {
      assert.deepEqual(await request(deleteUrl, { method: "DELETE", session: admin, key: deleteKey, body: reason, baseUrl: url }), deleted);
    }
    assert.deepEqual(await store.loadDatabase(), restored);
  } finally {
    if (secondary?.child.exitCode === null) {
      const exited = new Promise(resolve => secondary.child.once("exit", resolve));
      secondary.child.kill("SIGTERM"); await exited;
    }
    child = primary.child; baseUrl = primary.baseUrl;
  }
});

pgTest("Task D operational readers see only committed invoices, stock and cash across workers", async () => {
  const primary = { child, baseUrl };
  await start(isolatedDatabaseUrl, "production");
  const secondary = { child, baseUrl };
  child = primary.child;
  baseUrl = primary.baseUrl;
  const read = async (url = baseUrl) => {
    const response = await request("/api/bootstrap", { session: admin, baseUrl: url, signal: AbortSignal.timeout(3000) });
    assert.equal(response.status, 200);
    const snapshot = response.payload;
    return [snapshot.sales.length, stock(snapshot), cash(snapshot), snapshot.customerPayments.length,
      snapshot.accountTransactions.length, snapshot.settings.storageRevision];
  };
  try {
    const before = await read();
    const body = { ...saleBody(1, 0), initialPaymentAmount: 5 };
    const writeKey = key();
    const competingKey = key();
    const compete = () => request("/api/sales", { method: "POST", body, key: competingKey, session: admin, baseUrl: secondary.baseUrl });
    const paths = [primary.baseUrl, secondary.baseUrl];
    for (const rollback of [true, false]) {
      await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION task_d_pause_commit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM pg_advisory_xact_lock(8120622);
          ${rollback ? "RAISE EXCEPTION 'Task D fixture rollback at commit';" : ""}
          RETURN NEW;
        END $$`);
      await prisma.$executeRaw`CREATE CONSTRAINT TRIGGER task_d_pause AFTER UPDATE ON "CompanySettings"
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION task_d_pause_commit()`;
      let release = () => {};
      let locked = () => {};
      const hold = new Promise(resolve => { release = () => resolve(undefined); });
      const ready = new Promise(resolve => { locked = () => resolve(undefined); });
      const holder = prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(8120622)`;
        locked();
        await hold;
      }, { timeout: 12000 });
      let pending;
      let competing;
      try {
        await Promise.race([ready, holder]);
        pending = write("/api/sales", body, "POST", writeKey);
        let blocked = false;
        for (let attempt = 0; attempt < 100 && !blocked; attempt++) {
          const rows = await prisma.$queryRaw`SELECT EXISTS (
            SELECT 1 FROM pg_locks WHERE locktype='advisory' AND objid=8120622 AND NOT granted
          ) AS waiting`;
          blocked = rows[0].waiting;
          if (!blocked) await new Promise(resolve => setTimeout(resolve, 20));
        }
        assert.ok(blocked, "sale reached deferred commit barrier");
        assert.deepEqual(await Promise.all(paths.map(read)), [before, before]);
        if (!rollback) {
          competing = compete();
          let waitingOnWriter = false;
          for (let attempt = 0; attempt < 100 && !waitingOnWriter; attempt++) {
            const rows = await prisma.$queryRaw`SELECT EXISTS (
              SELECT 1 FROM pg_stat_activity AS worker
              JOIN pg_locks AS barrier ON barrier.pid = ANY(pg_blocking_pids(worker.pid))
              WHERE barrier.locktype='advisory' AND barrier.objid=8120622 AND NOT barrier.granted
            ) AS waiting`;
            waitingOnWriter = rows[0].waiting;
            if (!waitingOnWriter) await new Promise(resolve => setTimeout(resolve, 20));
          }
          assert.ok(waitingOnWriter, "second writer is waiting on the first revision claim");
        }
      } finally {
        release();
        await holder;
        if (pending) await pending;
        if (competing) await competing;
        await prisma.$executeRaw`DROP TRIGGER task_d_pause ON "CompanySettings"`;
      }
      const result = await pending;
      assert.equal(result.status, rollback ? 500 : 201, JSON.stringify(result.payload));
      if (rollback) {
        assert.deepEqual(await Promise.all(paths.map(read)), [before, before]);
      } else {
        assert.equal((await competing).status, 409, "stale draft must lose the revision claim");
        const [salesCount, quantity, balance, paymentsCount, transactionsCount, revision] = before;
        const committed = [salesCount + 1, quantity - 1, balance + 5, paymentsCount + 1, transactionsCount + 1, revision + 1];
        assert.deepEqual(await Promise.all(paths.map(read)), [committed, committed]);
        assert.deepEqual(await request("/api/sales", { method: "POST", body, key: writeKey, session: admin, baseUrl: secondary.baseUrl }), result);
        assert.deepEqual(await read(), committed);
      }
    }
    await prisma.$executeRaw`DROP FUNCTION task_d_pause_commit()`;
    await stop();
    await start(isolatedDatabaseUrl, "production");
    assert.equal((await read())[0], before[0] + 1);
    const result = await write("/api/sales", body, "POST", writeKey);
    assert.equal(result.status, 201);
    const retry = await compete();
    assert.equal(retry.status, 201, JSON.stringify(retry.payload));
    assert.equal((await read())[0], before[0] + 2);
    for (const sale of [result.payload.sale, retry.payload.sale]) {
      const cleanup = await write(`/api/sales/${sale.id}`, { reason: "Task D fixture cleanup" }, "DELETE");
      assert.equal(cleanup.status, 200);
    }
  } finally {
    const active = { child, baseUrl };
    child = secondary.child;
    await stop();
    child = active.child; baseUrl = active.baseUrl;
  }
});

pgTest("Task D competing workers preserve limited stock and customer and supplier payment balances", async () => {
  const primary = { child, baseUrl };
  await start(isolatedDatabaseUrl, "production");
  const secondary = { child, baseUrl };
  child = primary.child;
  baseUrl = primary.baseUrl;
  const post = (url, body, requestKey = key(), target = baseUrl) =>
    request(url, { method: "POST", session: admin, key: requestKey, body, baseUrl: target });
  const race = async (url, body) => {
    const keys = [key(), key()];
    const targets = [baseUrl, secondary.baseUrl];
    const outcomes = await Promise.all(keys.map((requestKey, i) => post(url, body, requestKey, targets[i])));
    const winners = outcomes.filter(outcome => outcome.status === 201);
    assert.equal(winners.length, 1, JSON.stringify(outcomes));
    const loser = outcomes.findIndex(outcome => outcome.status !== 201);
    assert.ok([400, 409].includes(outcomes[loser].status), JSON.stringify(outcomes[loser]));
    const retry = await post(url, body, keys[loser], targets[loser]);
    assert.ok([400, 409].includes(retry.status), JSON.stringify(retry));
    return winners[0].payload;
  };
  try {
    const batch = await post("/api/medicines", { name: "Task D Limited", category: "Test", sku: "TASK-D-1", batch: "TASK-D-1", supplierId, stock: 1, reorderLevel: 1, cost: 10, price: 10, expiry: "2028-01-01" });
    assert.equal(batch.status, 201, JSON.stringify(batch.payload));
    const id = batch.payload.medicine.id;
    const { sale } = await race("/api/sales", { ...saleBody(1, 0), items: [{ medicineId: id, quantity: 1, unitPrice: 10 }] });
    const purchaseResult = await post("/api/purchases", { supplierId, medicineId: id, quantity: 1, unitCost: 10, date: "2026-09-13", paidAmount: 0, invoiceNumber: "TASK-D-1" });
    assert.equal(purchaseResult.status, 201);
    const purchase = purchaseResult.payload.purchase;
    const initial = await store.loadDatabase();
    const payment = { amount: 6, date: "2026-09-13", method: "Cash", accountId: "acct-cashbox" };
    const receipt = await race(`/api/sales/${sale.id}/payments`, payment);
    assert.equal(cash(await store.loadDatabase()), cash(initial) + 6);
    const voucher = await race(`/api/purchases/${purchase.id}/payments`, payment);
    const after = await store.loadDatabase();
    assert.equal(after.sales.find(row => row.id === sale.id).remainingBalance, 4);
    assert.equal(after.purchases.find(row => row.id === purchase.id).remainingBalance, 4);
    assert.equal(after.medicines.find(row => row.id === id).stock, 1);
    assert.equal(after.customerPayments.length, initial.customerPayments.length + 1);
    assert.equal(after.supplierPayments.length, initial.supplierPayments.length + 1);
    assert.equal(after.accountTransactions.length, initial.accountTransactions.length + 2);
    assert.equal(cash(after), cash(initial));
    for (const url of [`/api/customer-payments/${receipt.payment.id}`, `/api/supplier-payments/${voucher.payment.id}`, `/api/sales/${sale.id}`, `/api/purchases/${purchase.id}`]) {
      assert.equal((await write(url, { reason: "Task D fixture cleanup" }, "DELETE")).status, 200);
    }
    assert.equal((await write(`/api/medicines/${id}`, undefined, "DELETE")).status, 200);
  } finally {
    child = secondary.child;
    await stop();
    child = primary.child;
    baseUrl = primary.baseUrl;
  }
});

pgTest("deleting a user with linked invoices retains stock, financial records and audit history under existing SetNull rules", async () => {
  const created = await request("/api/sales", { method: "POST", session: sales, key: key(), body: saleBody(1, 0) });
  assert.equal(created.status, 201);
  const before = await store.loadDatabase();
  assert.equal((await write(`/api/customers/${customerId}`, undefined, "DELETE")).status, 400);
  const requestKey = key(), url = `/api/users/${sales.payload.user.id}`;
  const deleted = await write(url, undefined, "DELETE", requestKey);
  assert.equal(deleted.status, 200);
  const after = await store.loadDatabase();
  assert.equal(await prisma.user.findUnique({ where: { id: sales.payload.user.id } }), null);
  const invoice = await prisma.sale.findUnique({ where: { id: created.payload.sale.id } });
  assert.ok(invoice); assert.equal(invoice.createdById, null);
  assert.equal(stock(after), stock(before)); assert.equal(cash(after), cash(before));
  assert.equal(after.sales.length, before.sales.length);
  assert.equal(after.accountTransactions.length, before.accountTransactions.length);
  assert.equal(after.auditLogs.length, before.auditLogs.length + 1);
  assert.equal((await request("/api/me", { session: sales })).status, 401);
  assert.deepEqual(await write(url, undefined, "DELETE", requestKey), deleted);
  assert.equal((await write(`/api/sales/${invoice.id}`, { reason: "Linked creator cleanup" }, "DELETE")).status, 200);
});



pgTest("POST/PATCH/PUT/DELETE regression across banking, withdrawals, payroll, expenses, purchases, supplier payments, and inventory", async () => {
  const before = await store.loadDatabase();
  const accounts = [];
  for (const name of ["Regression Bank A", "Regression Bank B"]) accounts.push((await write("/api/bank-accounts", { name, type: "Bank", openingBalance: 1000 })).payload.account.id);
  const patchKey = key();
  const patchBody = { adjustmentAmount: 10, reason: "Regression adjustment", date: "2026-09-13" };
  const patch = await write(`/api/bank-accounts/${accounts[0]}`, patchBody, "PATCH", patchKey);
  assert.equal(patch.status, 200);
  assert.deepEqual(await write(`/api/bank-accounts/${accounts[0]}`, Object.fromEntries(Object.entries(patchBody).reverse()), "PATCH", patchKey), patch);
  for (const [url, body, field] of [
    ["/api/internal-transfers", { fromAccountId: accounts[0], toAccountId: accounts[1], amount: 100, date: "2026-09-13", notes: "Regression" }, "transfer"],
    ["/api/withdrawals", { date: "2026-09-13", type: "Other withdrawals", amount: 20, withdrawnBy: "Test", accountId: accounts[0], reason: "Regression", notes: "" }, "withdrawal"],
    ["/api/expenses", { date: "2026-09-13", description: "Regression expense", amount: 30, accountId: accounts[0], method: "Bank Transfer", notes: "" }, "expense"],
    ["/api/salaries", { employeeName: "Regression Employee", month: "2026-08", baseSalary: 100, deductions: 0, bonuses: 0, advances: 0, netPaidAmount: 100, accountId: accounts[0], notes: "" }, "salary"],
    ["/api/purchases", { supplierId, medicineId, quantity: 5, unitCost: 5, date: "2026-09-13", paidAmount: 5, paymentMethod: "Cash", accountId: "acct-cashbox", invoiceNumber: "REG-PURCHASE-1" }, "purchase"],
  ]) {
    const requestKey = key();
    const created = await write(url, body, "POST", requestKey);
    assert.equal(created.status, 201, JSON.stringify(created));
    const afterCreate = await store.loadDatabase();
    assert.deepEqual(await write(url, body, "POST", requestKey), created);
    assert.deepEqual(await store.loadDatabase(), afterCreate);
    if (field === "purchase") {
      const paymentKey = key(), paymentBody = { amount: 5, date: "2026-09-13", method: "Cash", accountId: "acct-cashbox", notes: "Regression supplier receipt" };
      const payment = await write(`${url}/${created.payload[field].id}/payments`, paymentBody, "POST", paymentKey);
      assert.equal(payment.status, 201);
      assert.deepEqual(await write(`${url}/${created.payload[field].id}/payments`, paymentBody, "POST", paymentKey), payment);
      assert.equal((await write(`/api/supplier-payments/${payment.payload.payment.id}`, { reason: "Regression reversal" }, "DELETE")).status, 200);
    }
    const deleteKey = key(), reason = { reason: "Regression audit reversal" };
    const deleted = await write(`${url}/${created.payload[field].id}`, reason, "DELETE", deleteKey);
    assert.equal(deleted.status, 200, JSON.stringify(deleted));
    const afterDelete = await store.loadDatabase();
    assert.deepEqual(await write(`${url}/${created.payload[field].id}`, reason, "DELETE", deleteKey), deleted);
    assert.deepEqual(await store.loadDatabase(), afterDelete);
  }
  const after = await store.loadDatabase();
  assert.equal(stock(after), stock(before));
  assert.equal(cash(after), cash(before));
  assert.equal(after.bankAccounts.find(a => a.id === accounts[0]).currentBalance, 1010);
  assert.equal(after.bankAccounts.find(a => a.id === accounts[1]).currentBalance, 1000);
  assert.ok(!serverLogs.includes("Idempotent write did not parse"), serverLogs);
});

pgTest("durable transaction replays a completed request without aborting on a unique violation", async () => {
  const previous = await store.loadDatabase();
  const next = structuredClone(previous);
  next.bankAccounts.find(a => a.id === "acct-cashbox").balanceAdjustment += 1;
  const idempotency = { userId: admin.payload.user.id, method: "PATCH", path: "/api/bank-accounts/acct-cashbox", key: key(), requestHash: "atomic-regression", responseCode: 200, responseBody: { ok: true } };
  await persistDatabaseChanges(prisma, next, previous, { idempotency });
  const committed = await store.loadDatabase();
  await assert.rejects(() => persistDatabaseChanges(prisma, next, previous, { idempotency }), error => error.code === "IDEMPOTENCY_REPLAY");
  assert.deepEqual(await store.loadDatabase(), committed);
});

// Execute the real browser API helper with a cookie changed by another tab.
test("browser refreshes stale CSRF for the same user without changing the mutation body or idempotency key", async () => {
  const source = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
  const code = source.slice(source.indexOf("async function api("), source.indexOf("function setView("));
  const calls = [];
  const context = { authenticationEpoch: 0, AbortSignal, csrfToken: "old-token", currentUser: { id: "usr-owner" }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
    async fetch(url, request) {
      calls.push({ url, request: structuredClone(request) });
      const payload = url === "/api/me" ? { user: { id: "usr-owner" }, csrfToken: "fresh-token" } : request.headers["X-CSRF-Token"] === "fresh-token" ? { sale: { id: "sale-1" } } : { error: "Invalid request token", code: "CSRF_TOKEN_INVALID" };
      return { status: url === "/api/me" || request.headers["X-CSRF-Token"] === "fresh-token" ? 200 : 403, ok: url === "/api/me" || request.headers["X-CSRF-Token"] === "fresh-token", headers: { get: () => "application/json" }, json: async () => payload };
    },
  };
  vm.createContext(context); vm.runInContext(code, context);
  const result = await context.api("/api/sales/sale-1", { method: "DELETE", body: { reason: "Confirmed void reason" } });
  assert.equal(result.sale.id, "sale-1");
  const mutations = calls.filter(c => c.url !== "/api/me");
  assert.equal(mutations.at(-1).request.headers["X-CSRF-Token"], "fresh-token");
  assert.equal(mutations.at(-1).request.body, JSON.stringify({ reason: "Confirmed void reason" }));
  if (mutations.length === 2) assert.equal(mutations[0].request.headers["Idempotency-Key"], mutations[1].request.headers["Idempotency-Key"]);
});

test("CSRF recovery stops on an account change, a second token rejection, an origin rejection or an expired session", async () => {
  const source = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
  const code = source.slice(source.indexOf("async function api("), source.indexOf("function setView("));
  for (const scenario of ["changed-account", "second-token-rejection", "origin-rejection", "expired-session"]) {
    const calls = [];
    const context = { authenticationEpoch: 0, AbortSignal, csrfToken: "old-token", currentUser: { id: "usr-owner" }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
      async fetch(url, request) {
        calls.push({ url, request: structuredClone(request) });
        const isMe = url === "/api/me";
        const status = scenario === "expired-session" ? 401 : isMe ? 200 : 403;
        const payload = isMe ? { user: { id: scenario === "changed-account" ? "usr-other" : "usr-owner" }, csrfToken: "fresh-token" }
          : scenario === "origin-rejection" ? { error: "Cross-origin request denied" }
          : { error: "Invalid request token", code: "CSRF_TOKEN_INVALID" };
        return { status, ok: status === 200, headers: { get: () => "application/json" }, json: async () => payload };
      },
    };
    vm.createContext(context); vm.runInContext(code, context);
    await assert.rejects(() => context.api("/api/sales/sale-1", { method: "DELETE", body: { reason: "Audit reason" } }));
    assert.equal(calls.filter(c => c.url !== "/api/me").length, scenario === "second-token-rejection" ? 2 : 1, scenario);
    assert.equal(calls.filter(c => c.url === "/api/me").length, ["changed-account", "second-token-rejection"].includes(scenario) ? 1 : 0, scenario);
    assert.equal(context.pendingIdempotencyKeys.size, 1);
  }
});

test("zero-byte legacy replay stays compatible while new empty-body hashes reject explicit JSON objects", async () => {
  const jsonHash = crypto.createHash("sha256").update("{}").digest("hex");
  const emptyHash = crypto.createHash("sha256").update("alnawaa:empty-body:v1").digest("hex");
  const record = { requestHash: jsonHash, status: "completed", responseCode: 200, responseBody: { ok: true } };
  const store = createPostgresStore({ idempotencyKey: { async findUnique() { return record; } } });
  assert.equal(await store.findIdempotency({ requestHash: emptyHash, legacyEmptyBodyHash: jsonHash }), record);
  await assert.rejects(() => store.findIdempotency({ requestHash: emptyHash }), error => error.statusCode === 409);
  record.requestHash = emptyHash;
  await assert.rejects(() => store.findIdempotency({ requestHash: jsonHash }), error => error.statusCode === 409);
  record.status = "processing";
  await assert.rejects(() => store.findIdempotency({ requestHash: emptyHash }), error => error.code === "IDEMPOTENCY_UNCERTAIN");
});

pgTest("AC12 APIs separate expense/revenue recognition from settlements with approvals and immutable audit", async () => {
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), owner = await login("write-owner@example.org"), base = "/api/expenses-revenue";
    const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r)); return r.payload; };
    const call = (path, body, session = accountant, requestKey = key()) => request(`${base}${path}`, { method: "POST", body, session, key: requestKey });
    const [clock] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const day = clock.day, mapping = await prisma.cashBankMapping.findUnique({ where: { bankAccountId: "http-cb-cash" } }), before = await store.loadDatabase();
    assert.equal((await request(`${base}/documents`)).status, 401); assert.equal((await request(`${base}/documents`, { session: reader })).status, 403);
    async function classify(kind) {
      const data = { code: `HTTP-ER-${kind}`, name: `Other ${kind}`, kind, reason: "Explicit subledger account mapping" };
      for (const [field, type] of [["recognitionAccountId", kind === "expense" ? "expense" : "income"], ["accruedAccountId", kind === "expense" ? "liability" : "asset"], ["deferralAccountId", kind === "expense" ? "asset" : "liability"]]) data[field] = ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: `HTTP-ER-${kind}-${field}`, name: field, type, reason: "AC12 mapping" } }), 201).account.id;
      assert.equal((await call("/classifications", data)).status, 403);
      const requestKey = key(), result = await call("/classifications", data, owner, requestKey); assert.deepEqual(await call("/classifications", data, owner, requestKey), result); return ok(result, 201).classification;
    }
    const revenueClass = await classify("revenue"), expenseClass = await classify("expense");
    const finish = async w => { assert.equal((await call(`/workflows/${w.id}/approve`, { expectedRevision: w.revision, reason: "Escalate" })).status, 403); const approved = ok(await call(`/workflows/${w.id}/approve`, { expectedRevision: w.revision, reason: "Independent recognition/settlement review" }, owner)).workflow; const requestKey = key(), result = await call(`/workflows/${w.id}/post`, { expectedRevision: approved.revision }, accountant, requestKey); assert.deepEqual(await call(`/workflows/${w.id}/post`, { expectedRevision: approved.revision }, accountant, requestKey), result); return ok(result).workflow; };
    async function register(classification, amount) {
      const body = { classificationId: classification.id, mode: "accrual", amount, evidence: "Reviewed external source with no existing operational payment", source: { type: `external-${classification.kind}`, reference: `HTTP-ER-${classification.kind}-SOURCE`, date: day, partyReference: "EXTERNAL-CONTRACT", description: `Other ${classification.kind}` } };
      assert.equal((await call("/documents", body, reader)).status, 403); assert.equal((await call("/documents", body, { ...accountant, csrfToken: "bad-token" })).status, 403); assert.equal((await request(`${base}/documents`, { method: "POST", session: accountant, body })).status, 428);
      const requestKey = key(), result = await call("/documents", body, accountant, requestKey); assert.deepEqual(await call("/documents", body, accountant, requestKey), result); return ok(result, 201).document;
    }
    async function create(document, kind, extra = {}) { return ok(await call("/workflows", { documentId: document.id, kind, reference: `HTTP-ER-${kind}-${key()}`, postingDate: day, ...extra }), 201).workflow; }
    const revenue = await register(revenueClass, "10"), rec = await create(revenue, "recognize"); assert.equal((await call(`/workflows/${rec.id}/post`, { expectedRevision: rec.revision })).status, 409); await finish(rec); await finish(await create(revenue, "settle", { amount: "10", mappingId: mapping.id, paymentReference: "HTTP-ER-RECEIPT" }));
    const expense = await register(expenseClass, "8"), recognition = await finish(await create(expense, "recognize")), settlement = await finish(await create(expense, "settle", { amount: "8", mappingId: mapping.id, paymentReference: "HTTP-ER-PAYMENT" }));
    const report = ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })); assert.equal(report.reconciled, true); assert.equal(report.totalsByKind.expense.recognized, "8.000"); assert.equal(report.totalsByKind.revenue.recognized, "10.000");
    assert.equal(ok(await request(`${base}/documents/${expense.id}?asOf=${day}`, { session: accountant })).state.accruedBalance, "0.000"); const list = ok(await request(`${base}/workflows?documentId=${expense.id}&limit=1`, { session: accountant })); assert.equal(list.rows.length, 1); assert.ok(list.nextCursor); assert.equal(ok(await request(`${base}/workflows?documentId=${expense.id}&limit=1&cursor=${list.nextCursor}`, { session: accountant })).rows.length, 1);
    assert.equal((await request(`${base}/subledger?asOf=${day}&asOf=${day}`, { session: accountant })).status, 400); assert.equal((await request(`${base}/workflows?limit=1&cursor=unknown`, { session: accountant })).status, 400); assert.equal((await call(`/workflows/${settlement.id}/reverse`, { expectedRevision: settlement.revision, postingDate: day, reason: "Escalate" })).status, 403);
    const reverseKey = key(), reverseBody = { expectedRevision: settlement.revision, postingDate: day, reason: "Approved settlement correction" }, reversed = await call(`/workflows/${settlement.id}/reverse`, reverseBody, owner, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed"); assert.deepEqual(await call(`/workflows/${settlement.id}/reverse`, reverseBody, owner, reverseKey), reversed);
    ok(await call(`/workflows/${recognition.id}/reverse`, { expectedRevision: recognition.revision, postingDate: day, reason: "Approved recognition correction" }, owner));
    const canceled = await create(expense, "recognize"); assert.equal((await call(`/workflows/${canceled.id}/void`, { expectedRevision: canceled.revision, reason: "Escalate" })).status, 403); assert.equal(ok(await call(`/workflows/${canceled.id}/void`, { expectedRevision: canceled.revision, reason: "Cancel draft" }, owner)).workflow.status, "voided");
    assert.equal(ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })).reconciled, true); assert.deepEqual(await store.loadDatabase(), before);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC11 APIs enforce asset creation, independent approval, posting, reversal and exact GL reconciliation", async () => {
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), owner = await login("write-owner@example.org"), base = "/api/fixed-assets";
    const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r)); return r.payload; };
    const call = (path, body, session = accountant, requestKey = key()) => request(`${base}${path}`, { method: "POST", body, session, key: requestKey });
    const [clock] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const day = clock.day, categoryBody = { code: "HTTP-FA", name: "HTTP equipment", reason: "Explicit category mapping" };
    for (const [field, type] of [["costAccountId", "asset"], ["accumulatedAccountId", "asset"], ["expenseAccountId", "expense"], ["gainAccountId", "income"], ["lossAccountId", "expense"]]) categoryBody[field] = ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: `HTTP-FA-${field}`, name: field, type, reason: "Fixed asset category" } }), 201).account.id;
    assert.equal((await request(`${base}/assets`)).status, 401); assert.equal((await request(`${base}/assets`, { session: reader })).status, 403);
    assert.equal((await call("/categories", categoryBody)).status, 403);
    const categoryKey = key(), categoryResult = await call("/categories", categoryBody, owner, categoryKey), category = ok(categoryResult, 201).category; assert.deepEqual(await call("/categories", categoryBody, owner, categoryKey), categoryResult);
    const purchase = ok(await request("/api/purchases", { method: "POST", session: owner, key: key(), body: { supplierId, medicineId, quantity: 1, unitCost: 100, date: day, paidAmount: 0, invoiceNumber: "HTTP-FA-SOURCE" } }), 201).purchase;
    let source = ok(await request("/api/purchase-accounting/invoices", { method: "POST", session: accountant, key: key(), body: { purchaseId: purchase.id, mode: "credit", recognitionDate: day, dueDate: day, description: "Equipment source" } }), 201).workflow;
    source = ok(await request(`/api/purchase-accounting/workflows/${source.id}/approve`, { method: "POST", session: owner, key: key(), body: { expectedRevision: source.revision, reason: "Approved source" } })).workflow;
    source = ok(await request(`/api/purchase-accounting/workflows/${source.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: source.revision } })).workflow;
    const original = await prisma.purchase.findUnique({ where: { id: purchase.id } }), stockBefore = (await prisma.medicine.findUnique({ where: { id: medicineId } })).stock;
    const registration = { code: "HTTP-FA-001", name: "Equipment", categoryId: category.id, purchaseWorkflowId: source.id, residualValue: "10", usefulLifeMonths: 12, method: "straight-line", convention: "monthly-full-month", inServiceDate: day, location: "Main", custodianReference: "OPERATIONS", reason: "Reviewed acquisition and depreciation policy" };
    assert.equal((await call("/assets", registration, reader)).status, 403); assert.equal((await call("/assets", registration, { ...accountant, csrfToken: "bad-token" })).status, 403); assert.equal((await request(`${base}/assets`, { method: "POST", session: accountant, body: registration })).status, 428);
    const registerKey = key(), registered = await call("/assets", registration, accountant, registerKey), asset = ok(registered, 201).asset; assert.deepEqual(await call("/assets", registration, accountant, registerKey), registered);
    const workflowKey = key(), workflowBody = { assetId: asset.id, kind: "capitalize", reference: "HTTP-FA-CAP", postingDate: day }, created = await call("/workflows", workflowBody, accountant, workflowKey), draft = ok(created, 201).workflow; assert.deepEqual(await call("/workflows", workflowBody, accountant, workflowKey), created);
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409); assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Escalate" })).status, 403);
    const approved = ok(await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Independent policy approval" }, owner)).workflow;
    const postKey = key(), postedResult = await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }, accountant, postKey), posted = ok(postedResult).workflow; assert.deepEqual(await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }, accountant, postKey), postedResult);
    const report = ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })); assert.equal(report.reconciled, true); assert.equal(report.totals.cost, "100.000");
    const detail = ok(await request(`${base}/assets/${asset.id}?asOf=${day}`, { session: accountant })); assert.equal(detail.asset.purchaseWorkflow.purchaseId, purchase.id); assert.equal(detail.activeWorkflows[0].journalEntryId, posted.journalEntryId); assert.equal(ok(await request(`${base}/assets/${asset.id}/schedule?limit=1`, { session: accountant })).rows.length, 1);
    assert.equal((await request(`${base}/assets?limit=1&limit=2`, { session: accountant })).status, 400); assert.equal((await call(`/workflows/${draft.id}/reverse`, { expectedRevision: posted.revision, postingDate: day, reason: "Escalate" })).status, 403);
    const reverseKey = key(), reverseBody = { expectedRevision: posted.revision, postingDate: day, reason: "Approved correction" }, reversed = await call(`/workflows/${draft.id}/reverse`, reverseBody, owner, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed"); assert.deepEqual(await call(`/workflows/${draft.id}/reverse`, reverseBody, owner, reverseKey), reversed);
    const voidDraft = ok(await call("/workflows", { assetId: asset.id, kind: "capitalize", reference: "HTTP-FA-VOID", postingDate: day }), 201).workflow; assert.equal((await call(`/workflows/${voidDraft.id}/void`, { expectedRevision: voidDraft.revision, reason: "Escalate" })).status, 403); assert.equal(ok(await call(`/workflows/${voidDraft.id}/void`, { expectedRevision: voidDraft.revision, reason: "Cancel proposal" }, owner)).workflow.status, "voided");
    assert.deepEqual(await prisma.purchase.findUnique({ where: { id: purchase.id } }), original); assert.equal((await prisma.medicine.findUnique({ where: { id: medicineId } })).stock, stockBefore); assert.equal(ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })).reconciled, true); assert.equal(ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })).totals.cost, "0.000");
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC10 APIs preserve physical audit, approval boundaries, source journals and inventory GL parity", async () => {
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), owner = await login("write-owner@example.org"), base = "/api/inventory-accounting";
    const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r)); return r.payload; };
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const [clock] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const day = clock.day, medicineBody = { name: "HTTP inventory batch", sku: "HTTP-IA", category: "Test", batch: "HTTP-IA", supplierId, stock: 3, reorderLevel: 1, cost: 5, price: 10, expiry: "2028-12-31" };
    const med = ok(await request("/api/medicines", { method: "POST", session: owner, key: key(), body: medicineBody }), 201).medicine;
    const config = { method: "recorded-transaction-cost", effectiveDate: day, reason: "Independent approval of explicit recorded-cost policy" };
    for (const [field, type] of [["inventoryAccountId", "asset"], ["cogsAccountId", "expense"], ["writeoffAccountId", "expense"], ["adjustmentAccountId", "expense"], ["varianceAccountId", "expense"], ["openingAccountId", "equity"]]) config[field] = ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: `HTTP-IA-${field}`, name: field, type, reason: "Inventory mapping" } }), 201).account.id;
    assert.equal((await request(`${base}/configuration`)).status, 401); assert.equal((await request(`${base}/configuration`, { session: reader })).status, 200);
    assert.equal((await call("/configuration", config, accountant, key(), "PUT")).status, 403);
    const configurationKey = key(), configured = await call("/configuration", config, owner, configurationKey, "PUT"); ok(configured); assert.deepEqual(await call("/configuration", config, owner, configurationKey, "PUT"), configured);
    const openingBody = { kind: "opening", medicineId: med.id, postingDate: day, amount: "15", evidenceReason: "Reviewed physical opening and carrying value" };
    assert.equal((await call("/movements", openingBody, reader)).status, 403); assert.equal((await call("/movements", openingBody, { ...accountant, csrfToken: "bad-token" })).status, 403); assert.equal((await request(`${base}/movements`, { method: "POST", session: accountant, body: openingBody })).status, 428);
    const creationKey = key(), created = await call("/movements", openingBody, accountant, creationKey), draft = ok(created, 201).workflow; assert.deepEqual(await call("/movements", openingBody, accountant, creationKey), created);
    assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Not approver" })).status, 403); assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409);
    const finish = async w => { const approved = ok(await call(`/workflows/${w.id}/approve`, { expectedRevision: w.revision, reason: "Independent inventory review" }, owner)).workflow; const postKey = key(), posted = await call(`/workflows/${w.id}/post`, { expectedRevision: approved.revision }, accountant, postKey); assert.deepEqual(await call(`/workflows/${w.id}/post`, { expectedRevision: approved.revision }, accountant, postKey), posted); return ok(posted).workflow; };
    const open = await finish(draft); assert.equal(open.movements[0].quantity, 3);
    const purchase = ok(await request("/api/purchases", { method: "POST", session: owner, key: key(), body: { supplierId, medicineId: med.id, quantity: 2, unitCost: 5, date: day, paidAmount: 0, invoiceNumber: "HTTP-IA-PURCHASE" } }), 201).purchase;
    const recognize = async (side, path, body) => { let w = ok(await request(`/api/${side}-accounting/${path}`, { method: "POST", session: accountant, key: key(), body }), 201).workflow; w = ok(await request(`/api/${side}-accounting/workflows/${w.id}/approve`, { method: "POST", session: owner, key: key(), body: { expectedRevision: w.revision, reason: "Independent source review" } })).workflow; return ok(await request(`/api/${side}-accounting/workflows/${w.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: w.revision } })).workflow; };
    const invoice = await recognize("purchase", "invoices", { purchaseId: purchase.id, mode: "credit", recognitionDate: day, dueDate: day, description: "Inventory acquisition source" });
    const receipt = await finish(ok(await call("/movements", { kind: "receipt", purchaseId: purchase.id, postingDate: day, evidenceReason: "Matched recognized acquisition" }), 201).workflow);
    assert.ok(receipt.journalEntryId); assert.equal((await prisma.medicine.findUnique({ where: { id: med.id } })).stock, 5);
    const sale = ok(await request("/api/sales", { method: "POST", session: owner, key: key(), body: { customerId, date: day, dueDate: day, paymentMethod: "Credit / On Account", items: [{ medicineId: med.id, quantity: 1, unitPrice: 10 }], bonusItems: [{ medicineId: med.id, quantity: 1 }], deliveryStatus: "Ready", initialPaymentAmount: 0 } }), 201).sale;
    await recognize("sales", "invoices", { saleId: sale.id, mode: "credit", recognitionDate: day, description: "Inventory issue revenue source" });
    const issue = await finish(ok(await call("/movements", { kind: "issue", saleId: sale.id, postingDate: day, evidenceReason: "Frozen sale and bonus costs" }), 201).workflow);
    assert.equal(issue.movements.reduce((n, m) => n + m.quantity, 0), -2); assert.equal((await prisma.medicine.findUnique({ where: { id: med.id } })).stock, 3);
    const writeoff = await finish(ok(await call("/movements", { kind: "write-off", medicineId: med.id, quantity: 1, reference: "HTTP-IA-WRITEOFF", postingDate: day, evidenceReason: "Reviewed damaged unit" }), 201).workflow);
    assert.equal((await prisma.medicine.findUnique({ where: { id: med.id } })).stock, 2); assert.equal((await call(`/workflows/${writeoff.id}/reverse`, { expectedRevision: writeoff.revision, postingDate: day, reason: "Not reverser" })).status, 403);
    const reverseBody = { expectedRevision: writeoff.revision, postingDate: day, reason: "Reviewed physical restoration" }, reverseKey = key(), reversed = await call(`/workflows/${writeoff.id}/reverse`, reverseBody, owner, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed"); assert.deepEqual(await call(`/workflows/${writeoff.id}/reverse`, reverseBody, owner, reverseKey), reversed);
    assert.equal((await prisma.medicine.findUnique({ where: { id: med.id } })).stock, 3);
    const directEdit = await request(`/api/medicines/${med.id}`, { method: "PUT", session: owner, key: key(), body: { ...medicineBody, stock: 99 } }); assert.equal(directEdit.status, 409); assert.equal((await prisma.medicine.findUnique({ where: { id: med.id } })).stock, 3);
    const voidDraft = ok(await call("/movements", { kind: "adjustment-out", medicineId: med.id, quantity: 1, reference: "HTTP-IA-VOID", postingDate: day, evidenceReason: "Proposed count correction" }), 201).workflow; assert.equal((await call(`/workflows/${voidDraft.id}/void`, { expectedRevision: voidDraft.revision, reason: "Not authorized" })).status, 403); assert.equal(ok(await call(`/workflows/${voidDraft.id}/void`, { expectedRevision: voidDraft.revision, reason: "Cancel unposted correction" }, owner)).workflow.state, "voided");
    const report = ok(await request(`${base}/reconciliation?asOf=${day}`, { session: reader })); assert.equal(report.postedScopeReconciled, true); assert.equal(report.totalValue, "15.000"); assert.equal(report.difference, "0.000"); assert.equal(report.fullyReconciled, false); assert.ok(report.unreviewedBatches.length);
    const ledger = ok(await request(`${base}/ledger?medicineId=${med.id}&from=${day}&to=${day}&limit=1`, { session: reader })); assert.equal(ledger.entries.length, 1); assert.equal(ledger.closingValue, "15.000");
    const next = ok(await request(`${base}/ledger?medicineId=${med.id}&from=${day}&to=${day}&limit=1&cursor=${ledger.nextCursor}`, { session: reader })); assert.equal(next.closingValue, ledger.closingValue); assert.equal(next.entryCount, ledger.entryCount);
    assert.equal((await request(`${base}/ledger?medicineId=${med.id}&from=${day}&to=${day}&limit=1&cursor=invalid`, { session: reader })).status, 400);
    assert.equal((await request(`${base}/reconciliation?asOf=${day}&asOf=${day}`, { session: reader })).status, 400);
    assert.ok(ok(await request(`${base}/workflows/${issue.id}`, { session: reader })).movements.every(m => m.journalHref));
    const audit = ok(await request(`${base}/stock-events?medicineId=${med.id}`, { session: reader })); assert.ok(audit.events.some(e => e.context.origin === "operational-persistence")); assert.ok(audit.events.some(e => e.context.workflowId === writeoff.id)); assert.equal((await prisma.journalEntry.findUnique({ where: { id: invoice.journalEntryId } })).status, "posted");
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC13 APIs enforce precise historical tax/FX, independent approvals, idempotency and GL reconciliation", async () => {
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), owner = await login("write-owner@example.org"), base = "/api/tax-currencies";
    const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r)); return r.payload; };
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const [clock] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const day = clock.day, before = await store.loadDatabase();
    assert.equal((await request(`${base}/configuration`)).status, 401); assert.equal((await request(`${base}/configuration`, { session: reader })).status, 403);
    async function account(code, type) { return ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: `HTTP-TC-${code}`, name: code, type, reason: "Explicit tax and currency policy mapping" } }), 201).account.id; }
    const settings = { baseCurrency: "LYD", precision: 3, reason: "Explicit LYD base and foreign control policy" };
    for (const [field, type] of [["receivableAccountId", "asset"], ["payableAccountId", "liability"], ["gainAccountId", "income"], ["lossAccountId", "expense"]]) settings[field] = await account(field, type);
    assert.equal((await call("/configuration", settings, accountant, key(), "PUT")).status, 403);
    const configurationKey = key(), configured = await call("/configuration", settings, owner, configurationKey, "PUT"); ok(configured); assert.deepEqual(await call("/configuration", settings, owner, configurationKey, "PUT"), configured);
    ok(await call("/currencies", { code: "XTS", name: "Synthetic currency", precision: 6, reason: "Explicit synthetic precision" }, owner), 201);
    const fx = ok(await call("/exchange-rates", { currencyCode: "XTS", date: day, rate: "4.123456789123", reference: "HTTP-TC-FX", evidence: "Synthetic historical LYD per unit quotation" }, owner), 201).rate; assert.equal(fx.rate, "4.123456789123");
    const code = ok(await call("/tax-codes", { code: "HTTP-TAX", name: "Synthetic test tax", jurisdiction: "TEST ONLY", outputAccountId: await account("output", "liability"), inputAccountId: await account("input", "asset"), reason: "Explicit approved tax policy" }, owner), 201).taxCode;
    const tax = ok(await call("/tax-rates", { taxCodeId: code.id, effectiveDate: day, ratePpm: 150000, treatment: "standard", reference: "HTTP-TC-15", evidence: "Synthetic 15 percent version" }, owner), 201).taxRate;
    const body = { mode: "external", kind: "sale", source: { type: "external-sale", reference: "HTTP-TC-EXTERNAL-SALE", date: day, partyReference: "EXTERNAL-CUSTOMER", description: "Reviewed external foreign invoice" }, currencyCode: "XTS", exchangeRateId: fx.id, taxRateId: tax.id, taxMode: "exclusive", recoverablePpm: 0, foreignAmount: "1.123456", resultAccountId: await account("revenue", "income"), evidence: "Explicit immutable source, tax and FX approval" };
    assert.equal((await call("/documents", body, reader)).status, 403); assert.equal((await call("/documents", body, { ...accountant, csrfToken: "bad-token" })).status, 403); assert.equal((await request(`${base}/documents`, { method: "POST", session: accountant, body })).status, 428);
    const registerKey = key(), registered = await call("/documents", body, accountant, registerKey), doc = ok(registered, 201).document; assert.deepEqual(await call("/documents", body, accountant, registerKey), registered); assert.equal(doc.foreignAmount, "1.123456"); assert.equal(doc.calculation.rate, "4.123456789123");
    const draft = ok(await call("/workflows", { documentId: doc.id, kind: "recognize", reference: "HTTP-TC-RECOGNIZE", postingDate: day }), 201).workflow;
    assert.equal((await call(`/workflows/${draft.id}/post`, { expectedRevision: draft.revision })).status, 409); assert.equal((await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Escalate" })).status, 403);
    const approved = ok(await call(`/workflows/${draft.id}/approve`, { expectedRevision: draft.revision, reason: "Independent tax/source review" }, owner)).workflow;
    const postKey = key(), postedResult = await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }, accountant, postKey), posted = ok(postedResult).workflow; assert.deepEqual(await call(`/workflows/${draft.id}/post`, { expectedRevision: approved.revision }, accountant, postKey), postedResult);
    const detail = ok(await request(`${base}/documents/${doc.id}?asOf=${day}`, { session: accountant })); assert.equal(detail.document.exchangeRate.rate, fx.rate); assert.equal(detail.workflows[0].journalHref, `/api/journals/${posted.journalEntryId}`); assert.equal(detail.state.carryingValue, doc.calculation.baseGross);
    assert.equal(ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })).fullyReconciled, true); assert.equal(ok(await request(`${base}/tax-report?from=${day}&to=${day}&limit=1`, { session: accountant })).totals.outputTax, doc.calculation.baseTax);
    assert.equal((await request(`${base}/documents?limit=1&limit=2`, { session: accountant })).status, 400); assert.equal((await request(`${base}/documents?limit=1&cursor=unknown`, { session: accountant })).status, 400);
    assert.equal((await call(`/workflows/${posted.id}/reverse`, { expectedRevision: posted.revision, postingDate: day, reason: "Escalate" })).status, 403);
    const reverseKey = key(), reverseBody = { expectedRevision: posted.revision, postingDate: day, reason: "Approved tax/FX correction" }, reversed = await call(`/workflows/${posted.id}/reverse`, reverseBody, owner, reverseKey); assert.equal(ok(reversed).workflow.state, "reversed"); assert.deepEqual(await call(`/workflows/${posted.id}/reverse`, reverseBody, owner, reverseKey), reversed);
    const abandoned = ok(await call("/workflows", { documentId: doc.id, kind: "recognize", reference: "HTTP-TC-VOID", postingDate: day }), 201).workflow; assert.equal((await call(`/workflows/${abandoned.id}/void`, { expectedRevision: abandoned.revision, reason: "Escalate" })).status, 403); assert.equal(ok(await call(`/workflows/${abandoned.id}/void`, { expectedRevision: abandoned.revision, reason: "Cancel proposal" }, owner)).workflow.state, "voided");
    const current = await prisma.taxCurrencyDocument.findUnique({ where: { id: doc.id } }); assert.equal(ok(await call(`/documents/${doc.id}/void`, { expectedVersion: current.lockVersion, reason: "Preserve rejected registration" }, owner)).document.id, doc.id);
    assert.equal(ok(await request(`${base}/reconciliation?asOf=${day}`, { session: accountant })).fullyReconciled, true); assert.equal(ok(await request(`${base}/tax-report?from=${day}&to=${day}`, { session: accountant })).totals.outputTax, "0.000"); assert.deepEqual(await store.loadDatabase(), before);
    // Existing AC10 opening is retained; only the new synthetic purchase is used.
    const inventoryBatch = await prisma.medicine.findFirst({ where: { sku: "HTTP-IA", batch: "HTTP-IA" } });
    const purchase = ok(await request("/api/purchases", { method: "POST", session: owner, key: key(), body: { supplierId, medicineId: inventoryBatch.id, quantity: 1, unitCost: 115, date: day, paidAmount: 0, invoiceNumber: "HTTP-TC-INVENTORY-PROPOSAL" } }), 201).purchase;
    let original = ok(await request("/api/purchase-accounting/invoices", { method: "POST", session: accountant, key: key(), body: { purchaseId: purchase.id, mode: "credit", recognitionDate: day, dueDate: day, description: "Reviewed purchase with pending inventory proposal" } }), 201).workflow;
    original = ok(await request(`/api/purchase-accounting/workflows/${original.id}/approve`, { method: "POST", session: owner, key: key(), body: { expectedRevision: original.revision, reason: "Independent invoice review" } })).workflow;
    original = ok(await request(`/api/purchase-accounting/workflows/${original.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: original.revision } })).workflow;
    const proposal = ok(await request("/api/inventory-accounting/movements", { method: "POST", session: accountant, key: key(), body: { kind: "receipt", purchaseId: purchase.id, postingDate: day, evidenceReason: "Unposted gross-cost proposal" } }), 201).workflow;
    const adopted = ok(await call("/documents", { mode: "adopt", kind: "purchase", source: { type: "purchase", id: original.id }, currencyCode: "LYD", taxRateId: tax.id, taxMode: "inclusive", recoverablePpm: 1000000, evidence: "Explicit purchase tax reclassification" }), 201).document;
    let adjustment = ok(await call("/workflows", { documentId: adopted.id, kind: "recognize", reference: "HTTP-TC-PURCHASE-RECLASS", postingDate: day }), 201).workflow;
    adjustment = ok(await call(`/workflows/${adjustment.id}/approve`, { expectedRevision: adjustment.revision, reason: "Independent purchase tax review" }, owner)).workflow;
    ok(await call(`/workflows/${adjustment.id}/post`, { expectedRevision: adjustment.revision }));
    assert.equal((await request(`/api/inventory-accounting/workflows/${proposal.id}/approve`, { method: "POST", session: owner, key: key(), body: { expectedRevision: proposal.revision, reason: "Would capitalize recovered tax twice" } })).status, 409);
    assert.equal(ok(await request(`/api/inventory-accounting/workflows/${proposal.id}/void`, { method: "POST", session: owner, key: key(), body: { expectedRevision: proposal.revision, reason: "Cancel incompatible unposted proposal" } })).workflow.status, "voided");
    assert.equal((await request("/api/inventory-accounting/movements", { method: "POST", session: accountant, key: key(), body: { kind: "receipt", purchaseId: purchase.id, postingDate: day, evidenceReason: "Cannot capitalize gross after input tax recovery" } })).status, 409);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

pgTest("AC14 APIs authorize exact statements, subledger reconciliation, cash classification and immutable period sealing", async () => {
  const primary = { child, baseUrl };
  try {
    await start(isolatedDatabaseUrl, "production");
    const accountant = await login("chart-writer@example.org"), reader = await login("chart-reader@example.org"), owner = await login("write-owner@example.org"), base = "/api/financial-statements";
    const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r)); return r.payload; };
    const call = (path, body, session = accountant, requestKey = key(), method = "POST") => request(`${base}${path}`, { method, body, session, key: requestKey });
    const [clock] = await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;
    const period = await prisma.accountingPeriod.findFirst({ where: { startDate: { lte: new Date(clock.day) }, endDate: { gte: new Date(clock.day) } } }), q = `periodId=${period.id}`;
    assert.equal((await request(`${base}/income-statement?${q}`)).status, 401); assert.equal((await request(`${base}/income-statement?${q}`, { session: reader })).status, 403);
    const retained = ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: "HTTP-FS-RETAINED", name: "Retained equity", type: "equity", reason: "Statement presentation mapping" } }), 201).account;
    const policy = { retainedEarningsAccountId: retained.id, reason: "Posted GL statements; retain untransferred earnings without journals" };
    assert.equal((await call("/configuration", policy, accountant, key(), "PUT")).status, 403); const cfgKey = key(), configured = await call("/configuration", policy, owner, cfgKey, "PUT"); ok(configured); assert.deepEqual(await call("/configuration", policy, owner, cfgKey, "PUT"), configured);
    const before = await store.loadDatabase(), mapping = await prisma.cashBankMapping.findUnique({ where: { bankAccountId: "http-cb-cash" } }), income = ok(await request("/api/ledger-accounts", { method: "POST", session: owner, key: key(), body: { code: "HTTP-FS-INCOME", name: "Statement income", type: "income", reason: "Exact statement test" } }), 201).account;
    const journalBody = amount => ({ postingDate: clock.day, description: "Explicit statement cash source", lines: [{ accountId: mapping.ledgerAccountId, debit: amount }, { accountId: income.id, credit: amount }] });
    const original = ok(await request("/api/journals", { method: "POST", session: accountant, key: key(), body: journalBody("50.125") }), 201).journal;
    const posted = ok(await request(`/api/journals/${original.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: original.revision } })).journal;
    const pending = ok(await request("/api/journals", { method: "POST", session: accountant, key: key(), body: journalBody("9999") }), 201).journal;
    const profit = ok(await request(`${base}/income-statement?${q}&limit=1`, { session: accountant })), balance = ok(await request(`${base}/balance-sheet?${q}`, { session: accountant })), trial = ok(await request(`/api/trial-balance?${q}`, { session: accountant }));
    assert.deepEqual(profit.totals.trialBalance, trial.totals); assert.equal(balance.totals.balanceSheet.closing.difference, "0.000"); assert.equal(balance.postedRetainedEarnings.accountId, retained.id); assert.equal(balance.postedRetainedEarnings.includedInPostedEquity, true); assert.equal(profit.rows.length, 1); assert.ok(profit.rows[0].generalLedgerHref);
    const all = ok(await request(`${base}/income-statement?${q}&limit=100`, { session: accountant })); assert.deepEqual(profit.totals, all.totals);
    const annual = ok(await request(`${base}/income-statement?fiscalYearId=${period.fiscalYearId}&limit=1`, { session: accountant })); assert.deepEqual(annual.totals, all.totals); assert.ok(annual.rows[0].generalLedgerPeriods.length); ok(await request(profit.rows[0].generalLedgerHref, { session: accountant })); assert.equal((await request(`${base}/income-statement?${q}&limit=1&limit=2`, { session: accountant })).status, 400);
    const body = { journalEntryId: posted.id, allocations: [{ category: "operating", amount: "50.125" }], reason: "Explicit cash receipt purpose" };
    assert.equal((await call("/cash-classifications", body, reader)).status, 403); assert.equal((await call("/cash-classifications", body, { ...accountant, csrfToken: "bad-token" })).status, 403); assert.equal((await request(`${base}/cash-classifications`, { method: "POST", session: accountant, body })).status, 428);
    const classifyKey = key(), result = await call("/cash-classifications", body, accountant, classifyKey), classification = ok(result, 201).classification; assert.deepEqual(await call("/cash-classifications", body, accountant, classifyKey), result);
    assert.equal((await call(`/cash-classifications/${classification.id}/approve`, { expectedRevision: classification.revision, reason: "Escalate" })).status, 403);
    ok(await call(`/cash-classifications/${classification.id}/approve`, { expectedRevision: classification.revision, reason: "Independent gross cash review" }, owner));
    assert.equal(ok(await request(`${base}/cash-flow?${q}`, { session: accountant })).cash.operating, "50.125"); assert.equal(ok(await request(`${base}/cash-classifications/${classification.id}`, { session: accountant })).classification.snapshot.journalId, posted.id); assert.equal(ok(await request(`${base}/cash-classifications?${q}`, { session: accountant })).rows.length, 1);
    const reconciliation = ok(await request(`${base}/reconciliation?${q}`, { session: accountant })); assert.equal(reconciliation.ledgerReconciled, true); for (const name of ["receivables", "payables", "inventory", "fixedAssets", "expensesRevenue", "taxCurrencies", "cashBank"]) assert.ok(reconciliation.subledgers[name]); assert.equal(reconciliation.fullyReconciled, false); assert.ok(reconciliation.warnings.length);
    const closeBody = { periodId: period.id, reason: "Freeze exact GL without estimating missing source balances", acknowledgeIncomplete: true };
    assert.equal((await call("/closes", { ...closeBody, acknowledgeIncomplete: false })).status, 409); const closeKey = key(), created = await call("/closes", closeBody, accountant, closeKey), close = ok(created, 201).close; assert.deepEqual(await call("/closes", closeBody, accountant, closeKey), created);
    assert.equal((await call(`/closes/${close.id}/approve`, { expectedRevision: close.revision, reason: "Escalate" })).status, 403); const approved = ok(await call(`/closes/${close.id}/approve`, { expectedRevision: close.revision, reason: "Independent acknowledgement of source gaps" }, owner)).close;
    assert.equal((await call(`/closes/${close.id}/seal`, { expectedRevision: approved.revision, reason: "Escalate" })).status, 403);
    for (const p of await prisma.accountingPeriod.findMany({ where: { startDate: { lt: period.startDate }, status: "open" } })) ok(await request("/api/accounting-settings/lock", { method: "POST", session: owner, key: key(), body: { id: p.id, reason: "Chronological locks before statement seal" } }));
    const journalCount = await prisma.journalEntry.count(), sealKey = key(), sealBody = { expectedRevision: approved.revision, reason: "Seal approved reporting snapshot and period lock" }, sealedResult = await call(`/closes/${close.id}/seal`, sealBody, owner, sealKey), sealed = ok(sealedResult).close; assert.equal(sealed.status, "sealed"); assert.deepEqual(await call(`/closes/${close.id}/seal`, sealBody, owner, sealKey), sealedResult); assert.equal(await prisma.journalEntry.count(), journalCount);
    assert.equal((await request(`/api/journals/${pending.id}/post`, { method: "POST", session: accountant, key: key(), body: { expectedRevision: pending.revision } })).status, 409); assert.equal(ok(await request(`${base}/closes/${close.id}`, { session: accountant })).close.snapshot.journalFingerprint, sealed.snapshot.journalFingerprint); assert.equal(ok(await request(`${base}/income-statement?${q}`, { session: accountant })).period.status, "locked"); assert.deepEqual(await store.loadDatabase(), before);
  } finally { await stop(); child = primary.child; baseUrl = primary.baseUrl; }
});

function key() { return crypto.randomBytes(20).toString("hex"); }
function browserClient(session, token) {
  const source = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
  const code = source.slice(source.indexOf("async function api("), source.indexOf("function setView("));
  const calls = [];
  const context = { authenticationEpoch: 0, AbortSignal, csrfToken: token, currentUser: { id: session.payload.user.id }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
    async fetch(url, request) {
      calls.push({ url, request: structuredClone(request) });
      return fetch(`${baseUrl}${url}`, { ...request, headers: { ...request.headers, cookie: session.cookie } });
    },
  };
  vm.createContext(context); vm.runInContext(code, context);
  return { context, calls };
}
function stock(db) { return db.medicines.find(m => m.id === medicineId).stock; }
function cash(db) { return db.bankAccounts.find(a => a.id === "acct-cashbox").currentBalance; }
function saleBody(quantity, bonus) { return { customerId, date: "2026-09-13", dueDate: "2026-09-13", paymentMethod: "Cash", items: [{ medicineId, quantity, unitPrice: 10 }], bonusItems: bonus ? [{ medicineId, quantity: bonus }] : [], deliveryStatus: "Ready", allowExpiredOverride: false, notes: "Regression", initialPaymentAmount: 0, initialPaymentMethod: "Cash", accountId: "acct-cashbox" }; }
function editBody(quantity, bonus) { const { initialPaymentAmount, initialPaymentMethod, accountId, ...body } = saleBody(quantity, bonus); return body; }
function write(url, body, method = "POST", requestKey = key()) { return request(url, { method, session: admin, key: requestKey, body }); }
async function login(email) { const result = await request("/api/login", { method: "POST", body: { email, password } }); assert.equal(result.status, 200); return { ...result, cookie: result.cookie, csrfToken: result.payload.csrfToken }; }
async function request(url, options = {}) {
  const headers = {};
  if (options.session) { headers.cookie = options.session.cookie; headers["X-CSRF-Token"] = options.session.csrfToken; }
  if (options.key) headers["Idempotency-Key"] = options.key;
  if (options.body !== undefined || options.raw !== undefined) headers["Content-Type"] = "application/json";
  const result = await fetch(`${options.baseUrl || baseUrl}${url}`, { method: options.method || "GET", headers, signal: options.signal, body: options.raw !== undefined ? options.raw : options.body === undefined ? undefined : JSON.stringify(options.body) });
  const payload = await result.json();
  return { status: result.status, payload, cookie: (result.headers.get("set-cookie") || "").split(";")[0] };
}
async function start(url, mode = "test") {
  const port = await new Promise((resolve, reject) => { const s = net.createServer(); s.once("error", reject); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, DATABASE_URL: url, NODE_ENV: mode, PORT: String(port), HOST: "127.0.0.1", ALNAWAA_DATA_DIR: dataDir, ALNAWAA_SECURE_COOKIES: mode === "production" ? "true" : "false", ALNAWAA_ENABLE_HSTS: "true", ALNAWAA_ALLOW_JSON_FALLBACK: "false", ALNAWAA_BACKUP_SIGNING_KEY: "b".repeat(64), ALNAWAA_SESSION_SIGNING_KEY: "s".repeat(64), ALNAWAA_BOOTSTRAP_ADMIN_EMAIL: url ? "" : "write-owner@example.org", ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD: url ? "" : password }, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", c => { serverLogs += c; }); child.stderr.on("data", c => { serverLogs += c; });
  for (let attempt = 0; attempt < 200; attempt++) { try { if ((await fetch(`${baseUrl}/api/health`)).ok) return; } catch {} if (child.exitCode !== null) break; await new Promise(r => setTimeout(r, 50)); }
  throw new Error(`Server failed to start: ${serverLogs}`);
}
async function stop() { if (!child || child.exitCode !== null) return; const exited = new Promise(r => child.once("exit", r)); child.kill("SIGTERM"); await exited; child = null; }

pgTest("AC15 authenticated APIs enforce independent activation, exact approval, replay authorization and immutable audit", async()=>{
 // Earlier isolated API scenarios restore the original server after direct DB fixture edits.
 await stop();await start(isolatedDatabaseUrl,'production');admin=await login('write-owner@example.org');
 const base='/api/accounting-controls';
 assert.equal((await request(base)).status,401);
 const createdControlSales=await write('/api/users',{name:'Control API Sales',email:'controls-sales@example.org',role:'Sales',status:'Active',password});assert.equal(createdControlSales.status,201,JSON.stringify(createdControlSales.payload));const controlsSales=await login('controls-sales@example.org');assert.equal((await request(base,{session:controlsSales})).status,403);
 const reviewerEmail='controls-reviewer@example.org';assert.equal((await write('/api/users',{name:'Control checker',email:reviewerEmail,role:'Admin',status:'Active',password})).status,201);const reviewer=await login(reviewerEmail);
 const proposal={denials:[],reason:'Explicit strict synthetic API policy'};
 assert.equal((await request(`${base}/policies`,{method:'POST',session:admin,body:proposal})).status,428);
 assert.equal((await request(`${base}/policies`,{method:'POST',session:{...admin,csrfToken:'bad-token'},key:key(),body:proposal})).status,403);
 const policy=(await write(`${base}/policies`,proposal)).payload.policy;
 assert.equal((await write(`${base}/policies/${policy.id}/activate`,{expectedRevision:policy.revision,reason:'Self activation rejected'})).status,409);
 const activate=async p=>request(`${base}/policies/${p.id}/activate`,{method:'POST',session:reviewer,key:key(),body:{expectedRevision:p.revision,reason:'Independent activation'}});
 assert.equal((await activate(policy)).status,200);
 const fy=(await write('/api/accounting-settings/fiscal-years',{code:'CONTROL-2035',startDate:'2035-01-01',endDate:'2035-12-31'})).payload.record;
 const period=await write('/api/accounting-settings/periods',{fiscalYearId:fy.id,code:'CONTROL-2035-01',startDate:'2035-01-01',endDate:'2035-01-31'});assert.equal(period.status,200);
 const asset=(await write('/api/ledger-accounts',{code:'CONTROL-API-A',name:'Control asset',type:'asset',reason:'Synthetic account'})).payload.account;
 const income=(await write('/api/ledger-accounts',{code:'CONTROL-API-I',name:'Control income',type:'income',reason:'Synthetic account'})).payload.account;
 const journal=(await write('/api/journals',{postingDate:'2035-01-02',description:'Controlled API journal',lines:[{accountId:asset.id,debit:'7.001'},{accountId:income.id,credit:'7.001'}]})).payload.journal;
 assert.equal((await write(`/api/journals/${journal.id}/post`,{expectedRevision:journal.revision})).status,409);
 const approved=await request(`${base}/journal-approvals`,{method:'POST',session:reviewer,key:key(),body:{journalId:journal.id,kind:'manual',reason:'Independent review'}});assert.equal(approved.status,201);
 const postKey=key(),posted=await write(`/api/journals/${journal.id}/post`,{expectedRevision:journal.revision},'POST',postKey);assert.equal(posted.status,200);
 const denied=(await write(`${base}/policies`,{denials:[{role:'Admin',permission:'journals.post'}],reason:'Restrict posting for replay verification'})).payload.policy;assert.equal((await activate(denied)).status,200);
 assert.equal((await write(`/api/journals/${journal.id}/post`,{expectedRevision:journal.revision},'POST',postKey)).status,403);
 const restored=(await write(`${base}/policies`,proposal)).payload.policy;assert.equal((await activate(restored)).status,200);assert.deepEqual((await write(`/api/journals/${journal.id}/post`,{expectedRevision:journal.revision},'POST',postKey)).payload,posted.payload);
 const audit=await request(`${base}?kind=audit&entityType=JournalEntry&entityId=${journal.id}`,{session:admin});assert.equal(audit.status,200);assert.ok(audit.payload.events.some(e=>e.approvalId===approved.payload.approval.id&&e.requestPath===`/api/journals/${journal.id}/post`&&e.actorVerified&&e.afterJson.includes('posted')));
 assert.equal((await request('/api/journals/'+journal.id,{method:'DELETE',session:admin,key:key(),body:{expectedRevision:posted.payload.journal.revision}})).status,409);
});

pgTest("Task C operational projections and report outputs enforce current permissions", async t => {
  const putVisibility = async (role, hiddenFeatures) => {
    const result = await write("/api/feature-visibility", { role, hiddenFeatures }, "PATCH");
    assert.equal(result.status, 200, JSON.stringify(result.payload));
  };
  const users = { Admin: admin };
  for (const role of ["Manager", "Accountant", "Pharmacist", "Sales"]) {
    const email = `task-c-${role.toLowerCase()}@example.org`;
    assert.equal((await write("/api/users", { name: role, email, role, status: "Active", password })).status, 201);
    users[role] = await login(email);
  }
  const approvedBatch = await prisma.medicine.findFirst({ where: { sku: "HTTP-IA", batch: "HTTP-IA" } });
  assert.ok(approvedBatch?.stock >= 2, "the AC10 case leaves a reviewed opening and stock for these trades");
  const today = new Date().toISOString().slice(0, 10);
  const fixtureSale = { ...saleBody(1, 0), date: today, dueDate: today, items: [{ medicineId: approvedBatch.id, quantity: 1, unitPrice: 10 }] };
  const adminSale = await write("/api/sales", fixtureSale);
  assert.equal(adminSale.status, 201, JSON.stringify(adminSale.payload));
  const salesSale = await request("/api/sales", { method: "POST", session: users.Sales, key: key(), body: fixtureSale });
  assert.equal(salesSale.status, 201, JSON.stringify(salesSale.payload));
  const bootstrap = async (session, role = "Manager") => {
    const result = await request("/api/bootstrap", { session });
    assert.equal(result.status, 200, role);
    return result.payload;
  };
  assert.equal((await request("/api/bootstrap")).status, 401);
  const expected = {
    Admin: ["ready", "ready", "ready", true],
    Manager: ["ready", "ready", "ready", true],
    Accountant: ["ready", "ready", "unauthorized", true],
    Pharmacist: ["unauthorized", "unauthorized", "ready", false],
    Sales: ["unauthorized", "unauthorized", "unauthorized", false],
  };
  for (const [role, session] of Object.entries(users)) {
    const data = await bootstrap(session, role), coverage = data.financialCoverage;
    assert.deepEqual([coverage.purchases, coverage.expenses, coverage.inventory, coverage.organizationWide], expected[role]);
    if (!coverage.organizationWide) {
      assert.equal(data.sales.some(sale => sale.id === adminSale.payload.sale.id), false);
      if (role === "Sales") assert.ok(data.sales.some(sale => sale.id === salesSale.payload.sale.id));
      assert.ok(data.sales.every(sale => sale.createdBy === session.payload.user.id));
      assert.ok(data.sales.every(sale => [...sale.items, ...sale.bonusItems].every(item => !Object.hasOwn(item, "unitCost"))));
      assert.deepEqual(data.bankAccounts, []);
      assert.deepEqual(data.accountTransactions, []);
      assert.ok(data.paymentAccounts.every(account => Object.keys(account).sort().join(",") === "id,name"));
      assert.equal(Object.hasOwn(data.dashboardPeriodTotals, "netProfit"), false);
    }
    if (role !== "Admin") assert.equal((await request("/api/export", { session })).status, 403);
  }
  const manager = users.Manager;
  const statementPath = `/api/customers/${adminSale.payload.sale.customerId}/statement`;
  const otherStatement = await fetch(`${baseUrl}${statementPath}.pdf`, {
    headers: { cookie: users.Pharmacist.cookie },
  });
  assert.equal(otherStatement.status, 403);
  const allowedPdf = await fetch(`${baseUrl}${statementPath}.pdf`, {
    headers: { cookie: manager.cookie },
  });
  assert.equal(allowedPdf.status, 200);
  assert.equal(Buffer.from(await allowedPdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  const adminExport = await request("/api/export", {session: admin});
  assert.equal(adminExport.status, 200, JSON.stringify(adminExport.payload));
  await putVisibility("Manager", ["reports", "payroll"]);
  const limitedPayroll = await bootstrap(manager);
  assert.equal(limitedPayroll.financialCoverage.expenses, "ready");
  assert.equal(limitedPayroll.financialCoverage.reportExpenses, "unauthorized");
  assert.equal(limitedPayroll.financialCoverage.partnerSales, "unauthorized");
  assert.ok(limitedPayroll.expenses.every(expense => expense.source !== "salary"));
  await putVisibility("Manager", []);

    const recordedCost = adminSale.payload.sale.items[0].unitCost;
    assert.ok(Number.isFinite(recordedCost) && recordedCost > 0);
    const hidden = ["sales", "purchases", "inventory", "expenses", "payroll", "banking", "partners", "customerDebts"];
  await putVisibility("Manager", hidden);
  try {
    assert.equal((await request(statementPath, { session: manager })).status, 403);
    const deniedPdf = await fetch(`${baseUrl}${statementPath}.pdf`, {
      headers: { cookie: manager.cookie },
    });
    assert.equal(deniedPdf.status, 403);
    const limited = await bootstrap(manager);
    for (const key of ["purchases","expenses","salaryPayments","bankAccounts","accountTransactions","partners","supplierPayments"]) {
      assert.deepEqual(limited[key], [], key);
    }
    assert.equal(limited.financialCoverage.reportSales, "unauthorized");
    assert.ok(limited.sales.length, "invoice access survives hidden sales");
    assert.ok(limited.sales.every(sale => sale.items.every(item => !Object.hasOwn(item,"unitCost"))));
    assert.ok(limited.paymentAccounts.length, "invoice payment lookup survives hidden banking");
    assert.equal((await request("/api/dashboard/metrics?view=operations&widget=ops.purchase-total", { session: manager })).status, 403);
    assert.equal((await request("/api/purchases", { method:"POST", session:manager, key:key(), body:{} })).status, 403);
  } finally {
    await putVisibility("Manager", []);
  }

  await t.test("Task C browser print, CSV and invoice permissions", async () => {
  const { startChrome } = require("./helpers/headless-chrome");
  const browser = await startChrome();
  try {
    await browser.call("Page.navigate", { url: baseUrl });
    await browser.wait("Boolean(document.getElementById('loginEmail'))");
    await browser.evaluate(`document.getElementById('loginEmail').value='task-c-manager@example.org';document.getElementById('loginPassword').value=${JSON.stringify(password)};document.getElementById('loginForm').requestSubmit()`);
    await browser.wait("!document.querySelector('#appShell').classList.contains('hidden')");
    await browser.evaluate(`setView("reports"); window.print=()=>{window.capturedPrint=elements.printArea.textContent}; downloadText=(...args)=>{window.capturedCsv=args[1]}`);
    const invoiceId = JSON.stringify(adminSale.payload.sale.id);
    assert.equal(await browser.evaluate(`state.sales.find(sale=>sale.id===${invoiceId}).items[0].unitCost`), recordedCost);
    await putVisibility("Manager", hidden);
    await browser.evaluate("printReportView()");
    await browser.wait("Boolean(window.capturedPrint)");
    assert.match(await browser.evaluate("window.capturedPrint"), /Restricted/);
    assert.match(await browser.evaluate("document.querySelector('#financialReport').textContent"), /Profit and loss\s*Restricted/);
    await browser.evaluate("exportReportCsv()");
    await browser.wait("Boolean(window.capturedCsv)");
    assert.match(await browser.evaluate("window.capturedCsv"), /Restricted/);
    await browser.evaluate(`selectedInvoiceId=${invoiceId}; window.capturedPrint=null; printSelectedInvoice("internal")`);
    assert.match(await browser.evaluate("window.capturedPrint"), /Gross profit\s*Restricted/);
    await putVisibility("Manager", [...hidden, "reports"]);
    await browser.evaluate("window.capturedPrint=null; printReportView()");
    assert.equal(await browser.evaluate("window.capturedPrint"), null);
  } finally {
    await putVisibility("Manager", []);
    await browser.close();
  }
  });
});

pgTest("Task E exact invoice amounts and payment dates commit atomically", async () => {
  const batch = await prisma.medicine.findFirstOrThrow({ where: { sku: "HTTP-IA", batch: "HTTP-IA" } });
  const closed = await prisma.accountingPeriod.findFirstOrThrow({ where: { status: "locked" } });
  const before = await store.loadDatabase();
  const paymentDate = "2025-12-30";
  const invoiceDate = new Date().toISOString().slice(0, 10);
  const body = { ...saleBody(1, 0), date: invoiceDate, dueDate: invoiceDate, items: [{ medicineId: batch.id, quantity: 1, unitPrice: "10.0005" }],
    initialPaymentAmount: "0.1005", initialPaymentDate: paymentDate };
  const requestKey = key();
  assert.equal((await write("/api/sales", { ...body, initialPaymentDate: "2025-02-29" }, "POST", requestKey)).status, 400);
  const barred = await write("/api/sales", { ...body, initialPaymentDate: closed.startDate.toISOString().slice(0, 10) }, "POST", requestKey);
  assert.equal(barred.status, 409, JSON.stringify(barred.payload));
  assert.match(barred.payload.error, /closed accounting period/);
  assert.deepEqual(await store.loadDatabase(), before);
  const purchaseBody = { supplierId, medicineId: batch.id, quantity: 2, unitCost: "99999999999.999",
    date: invoiceDate, paidAmount: 0, invoiceNumber: "TASK-E" };
  assert.equal((await write("/api/purchases", purchaseBody)).status, 400);
  assert.deepEqual(await store.loadDatabase(), before);
  const sale = await write("/api/sales", body, "POST", requestKey);
  assert.equal(sale.status, 201, JSON.stringify(sale.payload));
  assert.equal(sale.payload.sale.total, 10.001);
  assert.equal(sale.payload.sale.remainingBalance, 9.9);
  assert.deepEqual(await write("/api/sales", body, "POST", requestKey), sale);
  const purchase = await write("/api/purchases", { ...purchaseBody, quantity: 1, unitCost: "1.0005",
    paidAmount: "0.1005", initialPaymentDate: paymentDate });
  assert.equal(purchase.status, 201, JSON.stringify(purchase.payload));
  assert.equal(purchase.payload.purchase.total, 1.001);
  assert.equal(purchase.payload.purchase.remainingBalance, 0.9);
  const after = await store.loadDatabase();
  const receipt = after.customerPayments.find(payment => payment.saleId === sale.payload.sale.id);
  const voucher = after.supplierPayments.find(payment => payment.purchaseId === purchase.payload.purchase.id);
  for (const payment of [receipt, voucher]) {
    assert.equal(payment.date, paymentDate);
    assert.equal(payment.amount, 0.101);
    assert.equal(after.accountTransactions.find(posting => posting.id === payment.accountTransactionId).date, paymentDate);
  }
  assert.equal(cash(after), cash(before));
  assert.deepEqual(after.customerPayments.filter(payment => payment.id !== receipt.id), before.customerPayments);
  const bank = await write("/api/bank-accounts", { name: "Task E MAX LYD", type: "Bank", openingBalance: "99999999999.999" });
  assert.equal(bank.status, 201, JSON.stringify(bank.payload));
  const account = await prisma.bankAccount.findUniqueOrThrow({ where: { id: bank.payload.account.id } });
  assert.equal(account.currentBalance.toFixed(3), "99999999999.999");
  const beforeAdjustment = await store.loadDatabase();
  const adjustment = await write(`/api/bank-accounts/${account.id}`, { adjustmentAmount: "0.001", reason: "Overflow check", date: invoiceDate }, "PATCH");
  assert.equal(adjustment.status, 400);
  assert.deepEqual(await store.loadDatabase(), beforeAdjustment);

});

async function trustedSaleBody() {
  const batch = await prisma.medicine.findFirstOrThrow({ where: { sku: "HTTP-IA", batch: "HTTP-IA" } });
  const date = new Date().toISOString().slice(0, 10);
  if (batch.stock < 1) {
    const purchase = await write("/api/purchases", { supplierId, medicineId: batch.id, quantity: 5,
      unitCost: 5, date, paidAmount: 0, invoiceNumber: `TRUSTED-${key()}` });
    assert.equal(purchase.status, 201, JSON.stringify(purchase.payload));
  }
  return { ...saleBody(1, 0), date, dueDate: date, items: [{ medicineId: batch.id, quantity: 1, unitPrice: 10 }] };
}

/** @param {string} saleId @returns {Promise<import("../lib/backend-contracts").InvoiceBirthFact[]>} */
function creationFacts(saleId) {
  return prisma.$queryRaw`SELECT "sourceType", "sourceId", "fieldPath", "sourceRevision", "evidenceRevision", value
    FROM "InvoiceCreationFact" WHERE "saleId" = ${saleId} ORDER BY "sourceType", "sourceId", "fieldPath"`;
}

pgTest("Trusted invoice ingestion captures field facts once on idempotent replay", async () => {
  const body = await trustedSaleBody();
  const requestKey = key();
  const created = await write("/api/sales", body, "POST", requestKey);
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const id = created.payload.sale.id, facts = await creationFacts(id);
  assert.equal(facts.length, 5);
  assert.equal(new Set(facts.map(row => row.sourceRevision)).size, 1);
  assert.ok(facts.every(row => row.evidenceRevision === 1));
  assert.equal(facts.find(row => row.sourceType === "sale" && row.fieldPath === "total").value, 10);
  assert.deepEqual(await write("/api/sales", body, "POST", requestKey), created);
  assert.deepEqual(await creationFacts(id), facts);
});

pgTest("Trusted customer payment ingestion links receipt and cash movement", async () => {
  const sale = await write("/api/sales", await trustedSaleBody());
  assert.equal(sale.status, 201, JSON.stringify(sale.payload));
  const id = sale.payload.sale.id;
  const body = { amount: "1.275", date: "2025-12-30", method: "Cash", accountId: "acct-cashbox" };
  const requestKey = key();
  const payment = await write(`/api/sales/${id}/payments`, body, "POST", requestKey);
  assert.equal(payment.status, 201, JSON.stringify(payment.payload));
  const receipt = await prisma.customerPayment.findUniqueOrThrow({ where: { id: payment.payload.payment.id } });
  const facts = await creationFacts(id);
  assert.ok(facts.some(row => row.sourceType === "account-transaction" && row.sourceId === receipt.accountTransactionId && row.value === 1.275));
  assert.ok(facts.some(row => row.sourceType === "customer-payment" && row.sourceId === receipt.id && row.value === "2025-12-30"));
  assert.deepEqual(await write(`/api/sales/${id}/payments`, body, "POST", requestKey), payment);
  assert.deepEqual(await creationFacts(id), facts);
});

pgTest("Trusted ingestion rejects stale revisions and rolls back source and facts", async () => {
  const sale = await write("/api/sales", await trustedSaleBody());
  assert.equal(sale.status, 201, JSON.stringify(sale.payload));
  const id = sale.payload.sale.id;
  const original = await prisma.sale.findUniqueOrThrow({ where: { id } });
  const attempted = `${id}-stale`;
  const before = await creationFacts(id);
  await assert.rejects(prisma.$transaction(async tx => {
    const request = await tx.idempotencyKey.create({ data: { userId: "synthetic", method: "POST", path: "/api/sales",
      key: key(), requestHash: "synthetic", status: "completed", responseBody: { sale: { id: attempted } } } });
    const intent = JSON.stringify({ revision: 0, requestId: request.id, sources: [{ kind: "sale", id: attempted }] });
    await tx.$queryRaw`SELECT set_config('alnawaa.invoice_creation', ${intent}, true)`;
    await tx.sale.create({data: {...original, id: attempted, invoiceNumber: `${original.invoiceNumber}-stale`}});
  }), /Invoice creation provenance conflict/);
  assert.equal(await prisma.sale.findUnique({ where: { id: attempted } }), null);
  assert.deepEqual(await creationFacts(attempted), []);
  assert.deepEqual(await creationFacts(id), before);
});

pgTest("Trusted ingestion never promotes legacy sources and rejects forged certification fields", async () => {
  const created = await write("/api/sales", await trustedSaleBody());
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const recorded = await prisma.sale.findUniqueOrThrow({ where: { id: created.payload.sale.id } });
  const legacy = await prisma.sale.create({data: {...recorded, id: `${recorded.id}-legacy`, invoiceNumber: `${recorded.invoiceNumber}-legacy`}});
  assert.deepEqual(await creationFacts(legacy.id), []);
  const denied = await write(`/api/sales/${legacy.id}/payments`, { amount: 1, sourceRevision: 1, verified: true });
  assert.equal(denied.status, 400);
  assert.deepEqual(await creationFacts(legacy.id), []);
  const restricted = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  restricted.searchParams.set("schema", schema);
  const runtime = new PrismaClient({datasourceUrl: restricted.href});
  try {
    await assert.rejects(runtime.$executeRaw`DELETE FROM "InvoiceCreationFact"`, /permission denied/);
    await assert.rejects(runtime.$queryRaw`SELECT invoice_capture_creation()`, /permission denied/);
    await runtime.$transaction(async tx => {
      const intent = JSON.stringify({ revision: recorded.sortOrder, sources: [{ kind: "sale", id: legacy.id }] });
      await tx.$queryRaw`SELECT set_config('alnawaa.invoice_creation', ${intent}, true)`;
      await tx.sale.update({ where: { id: legacy.id }, data: { notes: "Legacy update" } });
    });
    assert.deepEqual(await creationFacts(legacy.id), []);
  } finally {
    await runtime.$disconnect();
  }
});

pgTest("Trusted invoice creation facts roll back after deferred capture", async () => {
  const body = await trustedSaleBody();
  const before = await store.loadDatabase();
  const factsBefore = await prisma.$queryRaw`SELECT count(*)::int AS count FROM "InvoiceCreationFact"`;
  const requestKey = key();
  await prisma.$executeRaw`CREATE FUNCTION fixture_reject_creation_fact() RETURNS trigger
    LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Forced rollback after creation fact capture'; END $$`;
  await prisma.$executeRaw`CREATE TRIGGER fixture_reject_creation_fact AFTER INSERT ON "InvoiceCreationFact"
    FOR EACH ROW EXECUTE FUNCTION fixture_reject_creation_fact()`;
  try {
    const failed = await write("/api/sales", body, "POST", requestKey);
    assert.equal(failed.status, 500, JSON.stringify(failed.payload));
    assert.deepEqual(await store.loadDatabase(), before);
    assert.deepEqual(await prisma.$queryRaw`SELECT count(*)::int AS count FROM "InvoiceCreationFact"`, factsBefore);
    assert.equal(await prisma.idempotencyKey.count({where: {key: requestKey}}), 0);
  } finally {
    await prisma.$executeRaw`DROP TRIGGER fixture_reject_creation_fact ON "InvoiceCreationFact"`;
    await prisma.$executeRaw`DROP FUNCTION fixture_reject_creation_fact()`;
  }
  const retried = await write("/api/sales", body, "POST", requestKey);
  assert.equal(retried.status, 201, JSON.stringify(retried.payload));
  assert.equal((await creationFacts(retried.payload.sale.id)).length, 5);
});


pgTest("Direct runtime SQL preserves creation fact privacy and cannot override historical quarantine", async () => {
  const invoice = await write("/api/sales", await trustedSaleBody());
  assert.equal(invoice.status, 201, JSON.stringify(invoice.payload));
  const id = invoice.payload.sale.id;
  const recorded = await prisma.sale.findUniqueOrThrow({where: {id}});
  const facts = await creationFacts(id);
  const restricted = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  restricted.searchParams.set("schema", schema);
  const runtime = new PrismaClient({datasourceUrl: restricted.href});
  try {
    await assert.rejects(runtime.$executeRaw`UPDATE "InvoiceCreationFact" SET "sourceRevision" = 2`, /permission denied/);
    await assert.rejects(runtime.$executeRaw`INSERT INTO "InvoiceCreationFact" ("sourceType", "sourceId", "fieldPath", "sourceRevision", "evidenceRevision", "saleId", value)
      VALUES ('sale', ${id}, 'synthetic', 2, 1, ${id}, '42'::jsonb)`, /permission denied/);
    const direct = await runtime.sale.create({data: {...recorded, id: `${id}-direct`, invoiceNumber: `${recorded.invoiceNumber}-direct`}});
    assert.deepEqual(await creationFacts(direct.id), []);
    const hash = crypto.createHash("sha256").update("synthetic missing date").digest("hex");
    await prisma.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
      ("sourceType","sourceId","fieldPath","revision","status","originalPresent","evidenceReference","evidenceHash","observerId")
      VALUES ('sale', ${id}, 'date', 1, 'missing', false, 'synthetic observation', ${hash}, 'fixture-owner')`;
    await assert.rejects(runtime.sale.update({where: {id}, data: {notes: "blocked by historical evidence"}}),
      /Historical invoice evidence requires review/);
    assert.deepEqual(await creationFacts(id), facts);
    assert.deepEqual(await prisma.$queryRaw`SELECT auto_source('sale', ${id})->>'review' AS review`,
      [{review: "Historical invoice evidence requires review"}]);
  } finally {
    await runtime.$disconnect();
  }
});

/** @param {"unitCost" | "date" | "total"} field */
async function invoiceWithPaymentEvidence(field) {
  const created = await write("/api/sales", await trustedSaleBody());
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const id = created.payload.sale.id;
  const line = await prisma.saleItem.findFirstOrThrow({where: {saleId: id}});
  const sourceId = field === "unitCost" ? line.id : id;
  const type = field === "unitCost" ? "sale-item" : "sale";
  const digest = crypto.createHash("sha256").update(`${sourceId}:${field}`).digest("hex");
  await prisma.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence"
    ("sourceType","sourceId","fieldPath","revision","status","originalPresent","evidenceReference","evidenceHash","observerId")
    VALUES (${type}, ${sourceId}, ${field}, 1, 'missing', false, 'synthetic historical gap', ${digest}, 'fixture-owner')`;
  return id;
}

pgTest("Payment integrity permits amount-only recording and atomic replay despite an unresolved line cost", async () => {
  const id = await invoiceWithPaymentEvidence("unitCost");
  const body = { amount: "2.275", date: "2025-12-30", method: "Cash", accountId: "acct-cashbox" };
  const before = await store.loadDatabase();
  const requestKey = key();
  const paid = await write(`/api/sales/${id}/payments`, body, "POST", requestKey);
  assert.equal(paid.status, 201, JSON.stringify(paid.payload));
  assert.deepEqual(await write(`/api/sales/${id}/payments`, body, "POST", requestKey), paid);
  const after = await store.loadDatabase();
  const invoice = after.sales.find(row => row.id === id);
  assert.equal(invoice.totalPaid, 2.275);
  assert.equal(invoice.remainingBalance, 7.725);
  assert.equal(after.customerPayments.length, before.customerPayments.length + 1);
  assert.equal(after.accountTransactions.length, before.accountTransactions.length + 1);
  assert.deepEqual(await prisma.$queryRaw`SELECT auto_source('sale', ${id})->>'review' AS review`,
    [{review: "Historical invoice evidence requires review"}]);
  assert.equal((await write(`/api/sales/${id}`, editBody(2, 0), "PUT")).status, 409);
});

pgTest("Payment integrity rejects required historical date and total gaps without leaving partial state", async () => {
  for (const field of ["date", "total"]) {
    const id = await invoiceWithPaymentEvidence(field);
    const before = await store.loadDatabase();
    const facts = await creationFacts(id);
    const requestKey = key();
    const result = await write(`/api/sales/${id}/payments`, {amount: 1, date: "2025-12-30"}, "POST", requestKey);
    assert.equal(result.status, 409, JSON.stringify(result.payload));
    assert.deepEqual(await store.loadDatabase(), before);
    assert.deepEqual(await creationFacts(id), facts);
    assert.equal(await prisma.idempotencyKey.count({where: {key: requestKey}}), 0);
  }
});

pgTest("Payment integrity rejects restricted direct balance changes and malformed payment commands", async () => {
  const id = await invoiceWithPaymentEvidence("unitCost");
  const restricted = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  restricted.searchParams.set("schema", schema);
  const runtime = new PrismaClient({datasourceUrl: restricted.href});
  const email = "historical-payment-sales@example.org";
  const createdUser = await write("/api/users", {name: "Synthetic payment outsider", email, password, role: "Sales", status: "Active"});
  assert.equal(createdUser.status, 201, JSON.stringify(createdUser.payload));
  const restrictedSession = await login(email);
  const before = await store.loadDatabase();
  try {
    await assert.rejects(runtime.sale.update({where: {id}, data: {totalPaid: "1", remainingBalance: "9", paymentStatus: "PartiallyPaid"}}),
      /payment balance mismatch/);
    const invoice = await prisma.sale.findUniqueOrThrow({where: {id}});
    await assert.rejects(runtime.$transaction(async tx => {
      await tx.sale.update({where: {id}, data: {totalPaid: "1", remainingBalance: "9", paymentStatus: "PartiallyPaid"}});
      await tx.customerPayment.create({data: {id: `${id}-mismatched`, saleId: id, customerId: invoice.customerId,
        invoiceNumber: "WRONG-INVOICE", invoiceTotal: "10", receiptNumber: `WRONG-${id}`, date: new Date("2025-12-30"),
        amount: "1", method: "Cash", bankAccountId: "acct-cashbox", bankAccountName: "Cash", createdAt: new Date()}});
    }), /payment source mismatch/);
    for (const body of [{amount: 1, date: "2025-02-29"}, {amount: -1, date: "2025-12-30"}, {amount: 11, date: "2025-12-30"}]) {
      assert.equal((await write(`/api/sales/${id}/payments`, body)).status, 400);
    }
    const unauthorized = await request(`/api/sales/${id}/payments`, {method: "POST", body: {amount: 1}, session: restrictedSession, key: key()});
    assert.equal(unauthorized.status, 403);
    assert.deepEqual(await store.loadDatabase(), before);
  } finally {
    await runtime.$disconnect();
  }
});

pgTest("Payment integrity rejects a stale serializable source view after evidence commits", async () => {
  const id = await invoiceWithPaymentEvidence("unitCost");
  const restricted = new URL(process.env.ALNAWAA_ACCEPTANCE_RUNTIME_URL ?? "");
  restricted.searchParams.set("schema", schema);
  const runtime = new PrismaClient({datasourceUrl: restricted.href});
  const hash = crypto.createHash("sha256").update("later date observation").digest("hex");
  try {
    await assert.rejects(runtime.$transaction(async tx => {
      await tx.sale.findUniqueOrThrow({where: {id}});
      await prisma.$executeRaw`INSERT INTO "HistoricalInvoiceEvidence" ("sourceType","sourceId","fieldPath","revision",
        status,"originalPresent","evidenceReference","evidenceHash","observerId")
        VALUES ('sale',${id},'date',1,'missing',false,'concurrent synthetic observation',${hash},'fixture-owner')`;
      await tx.sale.update({where: {id}, data: {totalPaid: "1", remainingBalance: "9", paymentStatus: "PartiallyPaid"}});
    }, {isolationLevel: "Serializable"}), /could not serialize|write conflict/i);
    assert.equal((await prisma.sale.findUniqueOrThrow({where: {id}})).totalPaid.toFixed(3), "0.000");
    assert.equal((await write(`/api/sales/${id}/payments`, {amount: 1, date: "2025-12-30"})).status, 409);
  } finally {
    await runtime.$disconnect();
  }
});

pgTest("Initial PostgreSQL import rejects raw incomplete receipts before any database transaction", async () => {
  const snapshot = await store.loadDatabase();
  const before = await prisma.importBatch.count();
  const input = structuredClone(snapshot);
  const payment = input.customerPayments[0];
  assert.ok(payment);
  delete payment.date;
  await assert.rejects(initializeEmptyPostgresDatabase(prisma, input), error =>
    error.statusCode === 422 && error.integrity.issues.some(fact =>
      fact.source.id === payment.id && fact.fieldPath === "date" && fact.originalKind === "absent"));
  assert.deepEqual(await store.loadDatabase(), snapshot);
  assert.equal(await prisma.importBatch.count(), before);
});
