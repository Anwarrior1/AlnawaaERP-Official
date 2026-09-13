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
let prisma, store, child, baseUrl, dataDir, admin, sales, medicineId, customerId, supplierId;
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
  dataDir = fs.mkdtempSync("/private/tmp/alnawaa-write-regression-");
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
  const context = { csrfToken: "old-token", currentUser: { id: "usr-owner" }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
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
    const context = { csrfToken: "old-token", currentUser: { id: "usr-owner" }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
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

function key() { return crypto.randomBytes(20).toString("hex"); }
function browserClient(session, token) {
  const source = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
  const code = source.slice(source.indexOf("async function api("), source.indexOf("function setView("));
  const calls = [];
  const context = { csrfToken: token, currentUser: { id: session.payload.user.id }, pendingIdempotencyKeys: new Map(), Date, globalThis: { crypto }, showLogin() {},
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
  const result = await fetch(`${options.baseUrl || baseUrl}${url}`, { method: options.method || "GET", headers, body: options.raw !== undefined ? options.raw : options.body === undefined ? undefined : JSON.stringify(options.body) });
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
