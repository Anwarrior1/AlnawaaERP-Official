const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { reserveIdempotencyKey, completeIdempotencyKey, persistDatabaseChanges } = require("../lib/postgres-store");
const { normalizeDatabase } = require("../lib/json-normalize");
const { compareDatabaseContent, compareFinancialAggregates } = require("../lib/import-validation");
const { redactSensitiveText } = require("../lib/security");

const ROOT = path.resolve(__dirname, "..");
const ADMIN_EMAIL = "owner@example.org";
const ADMIN_PASSWORD = `Admin!A${crypto.randomUUID().replaceAll("-", "")}`;
const SALES_PASSWORD = `Sales!A${crypto.randomUUID().replaceAll("-", "")}`;
const NEW_ADMIN_PASSWORD = `Rotate!A${crypto.randomUUID().replaceAll("-", "")}`;
let dataDir;
let baseUrl;
let processHandle;
/** @type {Awaited<ReturnType<typeof login>>} */
let admin;
let salesA;
let salesB;
let medicineId;

before(async () => {
  dataDir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-security-test-"));
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  processHandle = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: "",
      PORT: String(port),
      HOST: "127.0.0.1",
      ALNAWAA_DATA_DIR: dataDir,
      ALNAWAA_BACKUP_SIGNING_KEY: "0123456789abcdefghijklmnopqrstuvwxyzABCDEF",
      ALNAWAA_SESSION_SIGNING_KEY: "0123456789abcdefghijklmnopqrstuvwxyzABCDEF",
      ALNAWAA_BOOTSTRAP_ADMIN_EMAIL: ADMIN_EMAIL,
      ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD: ADMIN_PASSWORD,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForHealth();
});

after(async () => {
  if (processHandle && !processHandle.killed) processHandle.kill("SIGTERM");
  if (processHandle) await new Promise((resolve) => processHandle.once("exit", resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("banking edits reconcile existing withdrawal and transfer postings atomically", async () => {
  const session = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const accounts = [];
  for (const name of ["Banking Edit A", "Banking Edit B", "Banking Edit C"]) {
    const created = await request("/api/bank-accounts", { method: "POST", session, body: { name, type: "Bank", openingBalance: 1000 } });
    assert.equal(created.status, 201);accounts.push(created.payload.account.id);
  }
  const read = () => JSON.parse(fs.readFileSync(path.join(dataDir, "database.json")));
  const balances = () => accounts.map(id => read().bankAccounts.find(a => a.id === id).currentBalance);
  const password = `Manager!A${crypto.randomUUID().replaceAll("-", "")}`;
  assert.equal((await request("/api/users", { method: "POST", session, body: { name: "Banking Read Only", email: "banking-read@example.org", role: "Manager", status: "Active", password } })).status, 201);
  const readOnly = await login("banking-read@example.org", password);
  const withdrawalBody = { date: "2026-09-13", type: "Other withdrawals", amount: 100, withdrawnBy: "Test", accountId: accounts[0], reason: "Original", notes: "Original" };
  const withdrawalResponse = await request("/api/withdrawals", { method: "POST", session, body: withdrawalBody });
  assert.equal(withdrawalResponse.status, 201);
  const withdrawal = withdrawalResponse.payload.withdrawal, withdrawalUrl = `/api/withdrawals/${withdrawal.id}`;
  const withdrawalCount = read().withdrawals.length, postingCount = read().accountTransactions.length;
  assert.deepEqual(balances(), [900, 1000, 1000]);
  for (const method of ["PUT", "DELETE"]) assert.equal((await request(withdrawalUrl, { method, session: readOnly, body: { ...withdrawalBody, reason: "Forbidden" } })).status, 403);
  assert.equal((await request(withdrawalUrl, { method: "PUT", session, body: { ...withdrawalBody, amount: 70 } })).status, 200);
  assert.deepEqual(balances(), [930, 1000, 1000]);
  const changes = { ...withdrawalBody, date: "2026-09-14", amount: 70, accountId: accounts[1], type: "Cash withdrawals", withdrawnBy: "Edited", reason: "Updated", notes: "Updated" };
  for (let i=0;i<2;i++) assert.equal((await request(withdrawalUrl, { method: "PUT", session, body: changes })).status, 200);
  assert.deepEqual(balances(), [1000, 930, 1000]);
  assert.equal(read().withdrawals.length, withdrawalCount);assert.equal(read().accountTransactions.length, postingCount);
  assert.equal(read().withdrawals.find(w => w.id === withdrawal.id).accountTransactionId, withdrawal.accountTransactionId);
  const beforeInvalidWithdrawal = read();
  assert.equal((await request(withdrawalUrl, { method: "PUT", session, body: { ...changes, amount: -1 } })).status, 400);
  assert.deepEqual(read(), beforeInvalidWithdrawal);
  assert.equal((await request(withdrawalUrl, { method: "DELETE", session, body: {} })).status, 400);
  assert.equal((await request(withdrawalUrl, { method: "DELETE", session, body: { reason: "Regression void" } })).status, 200);
  assert.deepEqual(balances(), [1000, 1000, 1000]);
  const transferBody = { fromAccountId: accounts[0], toAccountId: accounts[1], amount: 200, date: "2026-09-13", notes: "Original" };
  const transferResponse = await request("/api/internal-transfers", { method: "POST", session, body: transferBody });
  assert.equal(transferResponse.status, 201);
  const transfer = transferResponse.payload.transfer, url = `/api/internal-transfers/${transfer.id}`;
  const transferCount = read().internalTransfers.length, transferPostingCount = read().accountTransactions.length;
  assert.deepEqual(balances(), [800, 1200, 1000]);
  for (const method of ["PUT", "DELETE"]) assert.equal((await request(url, { method, session: readOnly, body: { ...transferBody, reason: "Forbidden" } })).status, 403);
  assert.equal((await request(url, { method: "PUT", session, body: { ...transferBody, amount: 150 } })).status, 200);
  assert.deepEqual(balances(), [850, 1150, 1000]);
  const transferChanges = { ...transferBody, fromAccountId: accounts[1], toAccountId: accounts[2], amount: 50.125, notes: "Edited", date: "2026-09-14" };
  for (let i=0;i<2;i++) assert.equal((await request(url, { method: "PUT", session, body: transferChanges })).status, 200);
  assert.deepEqual(balances(), [1000, 949.875, 1050.125]);
  assert.equal(read().internalTransfers.length, transferCount);assert.equal(read().accountTransactions.length, transferPostingCount);
  const updated = read().internalTransfers.find(t => t.id === transfer.id);
  assert.equal(updated.transferNumber, transfer.transferNumber);assert.equal(updated.outTransactionId, transfer.outTransactionId);assert.equal(updated.inTransactionId, transfer.inTransactionId);
  const postings = read().accountTransactions.filter(t => t.sourceId === transfer.id && !t.reversed);
  assert.equal(postings.length, 2);assert.equal(postings.reduce((sum,t)=>sum+t.amount,0),0);
  for (const invalid of [{ ...transferChanges, toAccountId: accounts[1] }, { ...transferChanges, toAccountId: "acct-missing" }, { ...transferChanges, amount: 0 }]) {
    const before = read();assert.equal((await request(url, { method: "PUT", session, body: invalid })).status, 400);assert.deepEqual(read(),before);
  }
  assert.equal((await request(url, { method: "DELETE", session, body: {} })).status, 400);
  assert.equal((await request(url, { method: "DELETE", session, body: { reason: "Regression void" } })).status, 200);
  assert.deepEqual(balances(), [1000, 1000, 1000]);
});

test("expense edits reconcile the existing posting and retain financial protections", async () => {
  const session = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const vendor = await request("/api/vendors", { method: "POST", session, body: { name: "Edit Vendor", phone: "0910000001", type: "Other", notes: "" } });
  assert.equal(vendor.status, 201);
  const replacementVendor = await request("/api/vendors", { method: "POST", session, body: { name: "Replacement Edit Vendor", phone: "0910000002", type: "Other", notes: "" } });
  assert.equal(replacementVendor.status, 201);
  const account = await request("/api/bank-accounts", { method: "POST", session, body: { name: "Edit Bank", type: "Bank", openingBalance: 1000 } });
  assert.equal(account.status, 201);
  const managerPassword = `Manager!A${crypto.randomUUID().replaceAll("-", "")}`;
  assert.equal((await request("/api/users", { method: "POST", session, body: { name: "Expense Read Only", email: "expense-read@example.org", role: "Manager", status: "Active", password: managerPassword } })).status, 201);
  const readOnly = await login("expense-read@example.org", managerPassword);
  assert.ok(!(await request("/api/bootstrap", { session: readOnly })).payload.permissions.includes("manageExpenses"));
  for (const vendorId of ["", vendor.payload.vendor.id]) {
    const body = { expense_type: "VARIABLE", date: "2026-09-13", vendorId, description: "Before edit", amount: 12.5, method: "Cash", accountId: "acct-cashbox", notes: "Original" };
    const created = await request("/api/expenses", { method: "POST", session, body });
    assert.equal(created.status, 201);
    const expense = created.payload.expense;
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "PUT", session: readOnly, body })).status, 403);
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "DELETE", session: readOnly, body: { reason: "Unauthorized" } })).status, 403);
    const before = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json")));
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "PUT", session, body })).status, 400);
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "PUT", session: { ...session, csrfToken: "invalid" }, body: { ...body, reason: "Denied" } })).status, 403);
    const changes = { ...body, reason: "Verified expense correction", vendorId: vendorId ? replacementVendor.payload.vendor.id : "", date: "2026-09-14", description: "Edited expense", amount: 25.125, accountId: account.payload.account.id, method: "Bank Transfer", notes: "Updated" };
    for (let i = 0; i < 2; i++) {
      const updated = await request(`/api/expenses/${expense.id}`, { method: "PUT", session, body: changes });
      assert.equal(updated.status, 200);
      assert.equal(updated.payload.expense.id, expense.id);
      assert.equal(updated.payload.expense.accountTransactionId, expense.accountTransactionId);
      assert.equal(updated.payload.expense.expenseNumber, expense.expenseNumber);
    }
    const after = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json")));
    assert.equal(after.expenses.length, before.expenses.length);
    assert.equal(after.accountTransactions.length, before.accountTransactions.length);
    const postings = after.accountTransactions.filter(t => t.sourceId === expense.id && !t.reversed);
    assert.equal(postings.length, 1);
    assert.equal(postings[0].amount, -25.125);
    assert.equal(postings[0].accountId, changes.accountId);
    assert.equal(after.expenses.find(e => e.id === expense.id).vendorId || "", changes.vendorId);
    assert.equal(after.bankAccounts.find(a => a.id === "acct-cashbox").currentBalance, before.bankAccounts.find(a => a.id === "acct-cashbox").currentBalance + 12.5);
    const invalid = await request(`/api/expenses/${expense.id}`, { method: "PUT", session, body: { ...changes, amount: -1 } });
    assert.equal(invalid.status, 400);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, "database.json"))).expenses.find(e => e.id === expense.id).amount, 25.125);
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "DELETE", session, body: {} })).status, 400);
    assert.equal((await request(`/api/expenses/${expense.id}`, { method: "DELETE", session, body: { reason: "Expense edit regression void" } })).status, 200);
    const deleted = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json")));
    assert.ok(deleted.expenses.some(e => e.id === expense.id), "Voiding retains the original expense row");
    assert.ok(deleted.financialVoids.some(v => v.entityType === "expense" && v.entityId === expense.id && v.snapshot.amount === 25.125));
    assert.ok(deleted.auditLogs.some(a => a.action === "expense:update" && a.detail.includes("Verified expense correction")));
    assert.equal(deleted.bankAccounts.find(a => a.id === changes.accountId).currentBalance, 1000);
  }
  const salary = await request("/api/salaries", { method: "POST", session, body: { employeeName: "Protected Edit Salary", month: "2026-08", baseSalary: 100, deductions: 0, bonuses: 0, advances: 0, netPaidAmount: 100, accountId: "acct-cashbox", notes: "" } });
  assert.equal(salary.status, 201);
  const protectedEdit = await request(`/api/expenses/${salary.payload.salary.expenseId}`, { method: "PUT", session, body: { date: "2026-09-13", description: "Invalid payroll edit", amount: 50, accountId: "acct-cashbox" } });
  assert.equal(protectedEdit.status, 409);
  assert.equal((await request(`/api/salaries/${salary.payload.salary.id}`, { method: "DELETE", session, body: { reason: "Clean up isolated salary fixture" } })).status, 200);
});

test("authentication is required and sessions use protected cookie attributes", async () => {
  const anonymous = await request("/api/bootstrap");
  assert.equal(anonymous.status, 401);

  admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  assert.equal(admin.status, 200);
  assert.match(admin.setCookie, /HttpOnly/);
  assert.match(admin.setCookie, /SameSite=Strict/);
  assert.match(admin.setCookie, /Priority=High/);
  assert.doesNotMatch(admin.setCookie, /;\s*Secure(?:;|$)/);
  assert.ok(admin.csrfToken);
});

test("operational security validates JSON objects and declared user roles at the transport boundary", async () => {
  const malformed = await request("/api/login", { method: "POST", body: ["not an object"] });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.payload.error, "A JSON object is required");

  const invalidRole = await request("/api/users", {
    method: "POST",
    session: admin,
    body: {
      name: "Unsupported role",
      email: "unsupported-role@example.org",
      role: "Contractor",
      password: SALES_PASSWORD,
    },
  });
  assert.equal(invalidRole.status, 400);
  assert.equal(invalidRole.payload.error, "Invalid role");
});

test("server recalculates price authority and prevents cross-user invoice access", async () => {
  const supplier = await request("/api/suppliers", {
    method: "POST",
    session: admin,
    body: { name: "Test Supplier", phone: "0910000000", email: "", address: "", type: "Supplier" },
  });
  assert.equal(supplier.status, 201);

  const medicine = await request("/api/medicines", {
    method: "POST",
    session: admin,
    body: {
      name: "Test Medicine", sku: "TEST-001", category: "Test", batch: "B-1", productionDate: "2026-01-01",
      supplierId: supplier.payload.supplier.id, location: "Shelf", stock: 20, reorderLevel: 1, cost: 5, price: 10, expiry: "2027-01-01",
    },
  });
  assert.equal(medicine.status, 201);
  medicineId = medicine.payload.medicine.id;

  const firstPurchase = await request("/api/purchases", {
    method: "POST",
    session: admin,
    body: {
      supplierId: supplier.payload.supplier.id, medicineId, quantity: 1, unitCost: 5,
      date: "2026-09-03", paidAmount: 0, paymentMethod: "Cash", accountId: "acct-cashbox", invoiceNumber: "SUP-TEST-001",
    },
  });
  assert.equal(firstPurchase.status, 201);
  const duplicatePurchase = await request("/api/purchases", {
    method: "POST",
    session: admin,
    body: {
      supplierId: supplier.payload.supplier.id, medicineId, quantity: 1, unitCost: 5,
      date: "2026-09-03", paidAmount: 0, paymentMethod: "Cash", accountId: "acct-cashbox", invoiceNumber: "sup-test-001",
    },
  });
  assert.equal(duplicatePurchase.status, 409);

  for (const [name, email] of [["Sales A", "sales-a@example.org"], ["Sales B", "sales-b@example.org"]]) {
    const created = await request("/api/users", {
      method: "POST",
      session: admin,
      body: { name, email, role: "Sales", status: "Active", password: SALES_PASSWORD },
    });
    assert.equal(created.status, 201);
  }
  salesA = await login("sales-a@example.org", SALES_PASSWORD);
  salesB = await login("sales-b@example.org", SALES_PASSWORD);

  const customer = await request("/api/customers", {
    method: "POST",
    session: salesA,
    body: { name: "Sales A Customer", phone: "0910000001", email: "", address: "", type: "Customer", creditLimit: 0, medicalRepId: "" },
  });
  assert.equal(customer.status, 201);

  const tamperedPrice = await request("/api/sales", {
    method: "POST",
    session: salesA,
    body: saleBody(customer.payload.customer.id, 1),
  });
  assert.equal(tamperedPrice.status, 403);

  const sale = await request("/api/sales", {
    method: "POST",
    session: salesA,
    body: saleBody(customer.payload.customer.id, 10),
  });
  assert.equal(sale.status, 201);
  assert.equal(Object.hasOwn(sale.payload.sale.items[0], "unitCost"), false);

  const salesBootstrap = await request("/api/bootstrap", { session: salesA });
  assert.equal(salesBootstrap.status, 200);
  assert.equal(Object.hasOwn(salesBootstrap.payload.sales[0].items[0], "unitCost"), false);

  const creditEscalation = await request(`/api/customers/${customer.payload.customer.id}`, {
    method: "PUT",
    session: salesA,
    body: { name: "Sales A Customer", phone: "0910000001", email: "", address: "", type: "Customer", creditLimit: 100, medicalRepId: "" },
  });
  assert.equal(creditEscalation.status, 403);

  const bankDiversion = await request(`/api/sales/${sale.payload.sale.id}/payments`, {
    method: "POST",
    session: salesA,
    body: { amount: 1, date: "2026-09-03", method: "Bank Transfer", accountId: "acct-al-nouran", notes: "Unauthorized account" },
  });
  assert.equal(bankDiversion.status, 403);

  const idor = await request(`/api/sales/${sale.payload.sale.id}/payments`, {
    method: "POST",
    session: salesB,
    body: { amount: 1, date: "2026-09-03", method: "Cash", accountId: "acct-cashbox", notes: "Unauthorized attempt" },
  });
  assert.equal(idor.status, 403);

  const statementIdor = await request(`/api/customers/${customer.payload.customer.id}/statement`, { session: salesB });
  assert.equal(statementIdor.status, 403);

  const invalidStatementRange = await request(
    `/api/customers/${customer.payload.customer.id}/statement?from=2026-09-04&to=2026-09-03`,
    { session: salesA },
  );
  assert.equal(invalidStatementRange.status, 400);

  const authorizedStatement = await request(`/api/customers/${customer.payload.customer.id}/statement`, { session: salesA });
  assert.equal(authorizedStatement.status, 200);
  assert.equal(authorizedStatement.payload.statement.customer.id, customer.payload.customer.id);
  assert.equal(authorizedStatement.payload.statement.totals.closingBalance, "10.000");
  assert.equal(authorizedStatement.payload.statement.presentation.version, "approved-1-v1");
  const pdfResponse = await fetch(`${baseUrl}/api/customers/${customer.payload.customer.id}/statement.pdf`, {
    headers: { Cookie: salesA.cookie },
  });
  assert.equal(pdfResponse.status, 200);
  assert.match(pdfResponse.headers.get("content-type"), /application\/pdf/);
  assert.equal(Buffer.from(await pdfResponse.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  const templateResponse = await fetch(`${baseUrl}/assets/customer-statement-1.png`);
  assert.equal(templateResponse.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await templateResponse.arrayBuffer()), fs.readFileSync(path.join(ROOT, "refs/1.png")));
  for (const name of ["statement-regular.ttf", "statement-bold.ttf"]) {
    const font = await fetch(`${baseUrl}/assets/${name}`);
    assert.equal(font.status, 200);
    assert.equal(font.headers.get("content-type"), "font/ttf");
  }
  assert.equal((await fetch(`${baseUrl}/assets/missing-statement.png`)).status, 404);
  for (const fontName of ["cairo-statement-regular.ttf", "cairo-statement-semibold.ttf"]) {
    const font = await fetch(`${baseUrl}/fonts/${fontName}`);
    assert.equal(font.status, 200);
    assert.equal(font.headers.get("content-type"), "font/ttf");
    assert.deepEqual(Buffer.from(await font.arrayBuffer()), fs.readFileSync(path.join(ROOT, "public/fonts", fontName)));
  }
  assert.equal((await fetch(`${baseUrl}/fonts/missing-cairo.ttf`)).status, 404);
});

test("financial voids require a reason and preserve an immutable snapshot", async () => {
  const salary = await request("/api/salaries", {
    method: "POST",
    session: admin,
    body: {
      employeeName: "Payroll Test", month: "2026-09", baseSalary: 15, deductions: 0, bonuses: 0, advances: 0,
      netPaidAmount: 15, accountId: "acct-cashbox", notes: "",
    },
  });
  assert.equal(salary.status, 201);
  const duplicateSalary = await request("/api/salaries", {
    method: "POST",
    session: admin,
    body: {
      employeeName: "payroll test", month: "2026-09", baseSalary: 15, deductions: 0, bonuses: 0, advances: 0,
      netPaidAmount: 15, accountId: "acct-cashbox", notes: "",
    },
  });
  assert.equal(duplicateSalary.status, 409);

  const expense = await request("/api/expenses", {
    method: "POST",
    session: admin,
    body: { date: "2026-09-03", vendorId: "", description: "Test expense", amount: 15, method: "Cash", accountId: "acct-cashbox", notes: "" },
  });
  assert.equal(expense.status, 201);

  const missingReason = await request(`/api/expenses/${expense.payload.expense.id}`, { method: "DELETE", session: admin });
  assert.equal(missingReason.status, 400);

  const voided = await request(`/api/expenses/${expense.payload.expense.id}`, {
    method: "DELETE",
    session: admin,
    body: { reason: "Incorrect test entry" },
  });
  assert.equal(voided.status, 200);

  const rawDb = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json"), "utf8"));
  const voidRecord = rawDb.financialVoids.find((item) => item.entityType === "expense" && item.entityId === expense.payload.expense.id);
  assert.ok(voidRecord);
  assert.equal(voidRecord.reason, "Incorrect test entry");
  assert.equal(voidRecord.snapshot.amount, 15);
  assert.equal(rawDb.expenses.some((item) => item.id === expense.payload.expense.id), false);
});

test("salary payments reject client net-amount tampering and debit the server-calculated amount", async () => {
  const tampered = await request("/api/salaries", {
    method: "POST",
    session: admin,
    body: {
      employeeName: "Tamper Resistant Payroll", month: "2026-10", baseSalary: 100, deductions: 5, bonuses: 20, advances: 10,
      netPaidAmount: 1, accountId: "acct-cashbox", notes: "",
    },
  });
  assert.equal(tampered.status, 400);

  const calculated = await request("/api/salaries", {
    method: "POST",
    session: admin,
    body: {
      employeeName: "Tamper Resistant Payroll", month: "2026-10", baseSalary: 100, deductions: 5, bonuses: 20, advances: 10,
      accountId: "acct-cashbox", notes: "",
    },
  });
  assert.equal(calculated.status, 201);
  assert.equal(calculated.payload.salary.netPaidAmount, 105);

  const snapshot = await request("/api/bootstrap", { session: admin });
  const linkedExpense = snapshot.payload.expenses.find((expense) => expense.id === calculated.payload.salary.expenseId);
  assert.ok(linkedExpense);
  assert.equal(linkedExpense.amount, 105);
});

test("an invalid backup is rejected before it can change operational data", async () => {
  const before = await request("/api/bootstrap", { session: admin });
  assert.equal(before.status, 200);
  const rejected = await request("/api/import", {
    method: "POST",
    session: admin,
    body: {
      confirmation: "RESTORE",
      currentPassword: ADMIN_PASSWORD,
      backup: { format: "alnawaa-backup-v2", exportedAt: "2026-09-03T00:00:00.000Z", data: {} },
    },
  });
  assert.equal(rejected.status, 400);
  const after = await request("/api/bootstrap", { session: admin });
  assert.equal(after.status, 200);
  assert.equal(after.payload.sales.length, before.payload.sales.length);
  assert.equal(after.payload.expenses.length, before.payload.expenses.length);
});

test("password change revokes the previous session", async () => {
  const previousCookie = admin.cookie;
  const changed = await request("/api/me/account", {
    method: "PATCH",
    session: admin,
    body: { email: "", currentPassword: ADMIN_PASSWORD, newPassword: NEW_ADMIN_PASSWORD },
  });
  assert.equal(changed.status, 200);
  assert.ok(changed.setCookie);

  const oldSession = await request("/api/bootstrap", { cookie: previousCookie });
  assert.equal(oldSession.status, 401);
  admin = { ...admin, cookie: cookieValue(changed.setCookie), csrfToken: changed.payload.csrfToken };
  const replacementSession = await request("/api/bootstrap", { session: admin });
  assert.equal(replacementSession.status, 200);
});

test("production mode fails closed when required configuration is absent", async () => {
  const result = await runNode(["server.js"], { NODE_ENV: "production", DATABASE_URL: "" });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr + result.stdout, /DATABASE_URL is required/);
});

test("production mode refuses insecure session cookies", async () => {
  const result = await runNode(["server.js"], {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
    ALNAWAA_SECURE_COOKIES: "false",
    ALNAWAA_ENABLE_HSTS: "true",
    ALNAWAA_BACKUP_SIGNING_KEY: "0123456789abcdefghijklmnopqrstuvwxyzABCDEF",
    ALNAWAA_SESSION_SIGNING_KEY: "FEDCBAzyxwvutsrqponmlkjihgfedcba9876543210",
  });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr + result.stdout, /Secure cookies are required/);
});

test("operational error messages redact credentials and bearer tokens", () => {
  const redacted = redactSensitiveText("connection postgresql://erp:SuperSecret@db.example/erp password=anotherSecret bearer abc.def.ghi");
  assert.equal(redacted.includes("SuperSecret"), false);
  assert.equal(redacted.includes("anotherSecret"), false);
  assert.equal(redacted.includes("abc.def.ghi"), false);
  assert.match(redacted, /\[REDACTED\]/);
});

test("durable idempotency permits only one concurrent financial request key", async () => {
  const rows = new Map();
  const prisma = {
    idempotencyKey: {
      async deleteMany() {},
      async createMany({ data: [data], skipDuplicates }) {
        assert.equal(skipDuplicates, true);
        const compound = `${data.userId}:${data.method}:${data.path}:${data.key}`;
        if (rows.has(compound)) return { count: 0 };
        const row = { id: `idem-${rows.size + 1}`, status: "processing", ...data };
        rows.set(compound, row);
        return { count: 1 };
      },
      async findUnique({ where }) {
        const key = where.userId_method_path_key;
        return rows.get(`${key.userId}:${key.method}:${key.path}:${key.key}`) || null;
      },
      async update({ where, data }) {
        const row = [...rows.values()].find((item) => item.id === where.id);
        Object.assign(row, data);
        return row;
      },
      async updateMany({ where, data }) {
        const row = [...rows.values()].find((item) => item.id === where.id && item.status === where.status);
        if (row) Object.assign(row, data);
        return { count: row ? 1 : 0 };
      },
    },
  };
  const input = { userId: "usr-1", method: "POST", path: "/api/sales", key: "a".repeat(32), requestHash: "request" };
  const settled = await Promise.allSettled([reserveIdempotencyKey(prisma, input), reserveIdempotencyKey(prisma, input)]);
  assert.equal(settled.filter((item) => item.status === "fulfilled").length, 1);
  const rejected = settled.find((item) => item.status === "rejected");
  assert.equal(rejected.reason.statusCode, 409);
  const created = settled.find((item) => item.status === "fulfilled").value;
  await completeIdempotencyKey(prisma, created.id, 201, { sale: { id: "sale-1" } });
  const replay = await reserveIdempotencyKey(prisma, input);
  assert.equal(replay.state, "completed");
  assert.equal(replay.responseCode, 201);
  assert.deepEqual(replay.responseBody, { sale: { id: "sale-1" } });
  await assert.rejects(
    () => reserveIdempotencyKey(prisma, { ...input, requestHash: "different-canonical-body" }),
    (error) => error.statusCode === 409,
  );
});

test("atomic idempotency completes with the financial mutation and replays without a second write", async () => {
  const state = { revision: 1, accountWrites: 0, idempotency: new Map(), transactionCalls: 0 };
  const noOpModel = { deleteMany: async () => {}, upsert: async () => {}, createMany: async () => {} };
  const transactionClient = transactionClientFor(state, noOpModel);
  const prisma = {
    async $transaction(callback) {
      state.transactionCalls += 1;
      const snapshot = JSON.parse(JSON.stringify({ revision: state.revision, accountWrites: state.accountWrites, idempotency: [...state.idempotency.entries()] }));
      try {
        return await callback(transactionClient);
      } catch (error) {
        state.revision = snapshot.revision;
        state.accountWrites = snapshot.accountWrites;
        state.idempotency = new Map(snapshot.idempotency);
        throw error;
      }
    },
  };
  const previous = normalizeDatabase({});
  const next = normalizeDatabase({});
  next.bankAccounts[0].openingBalance = 12;
  const idempotency = {
    userId: "usr-1", method: "POST", path: "/api/expenses", key: "b".repeat(32), requestHash: "canonical-body-hash",
    responseCode: 201, responseBody: { expense: { id: "exp-1" } },
  };

  await persistDatabaseChanges(prisma, next, previous, { idempotency });
  assert.equal(state.accountWrites, 3);
  assert.equal(state.revision, 2);
  const saved = [...state.idempotency.values()][0];
  assert.equal(saved.status, "completed");
  assert.deepEqual(saved.responseBody, idempotency.responseBody);

  await assert.rejects(
    () => persistDatabaseChanges(prisma, next, previous, { idempotency }),
    (error) => error.code === "IDEMPOTENCY_REPLAY" && error.responseCode === 201,
  );
  assert.equal(state.accountWrites, 3);
  assert.equal(state.revision, 2);
});

test("a failed idempotent financial write leaves no reservation or partial state and can retry", async () => {
  const state = { revision: 1, accountWrites: 0, idempotency: new Map(), sessions: [] };
  const noOpModel = { deleteMany: async () => {}, upsert: async () => {}, createMany: async () => {} };
  const behavior = { failAccountWrite: true };
  const transactionClient = transactionClientFor(state, noOpModel, behavior);
  const prisma = {
    async $transaction(callback) {
      const snapshot = JSON.parse(JSON.stringify({ revision: state.revision, accountWrites: state.accountWrites, idempotency: [...state.idempotency.entries()] }));
      try {
        return await callback(transactionClient);
      } catch (error) {
        state.revision = snapshot.revision;
        state.accountWrites = snapshot.accountWrites;
        state.idempotency = new Map(snapshot.idempotency);
        throw error;
      }
    },
  };
  const previous = normalizeDatabase({});
  const next = normalizeDatabase({});
  next.bankAccounts[0].openingBalance = 12;
  const idempotency = {
    userId: "usr-1", method: "POST", path: "/api/expenses", key: "d".repeat(32), requestHash: "crash-retry-body",
    responseCode: 201, responseBody: { expense: { id: "exp-retry" } },
  };
  await assert.rejects(() => persistDatabaseChanges(prisma, next, previous, { idempotency }), /simulated account write failure/);
  assert.equal(state.revision, 1);
  assert.equal(state.idempotency.size, 0);

  behavior.failAccountWrite = false;
  await persistDatabaseChanges(prisma, next, previous, { idempotency });
  assert.equal(state.revision, 2);
  assert.equal([...state.idempotency.values()][0].status, "completed");
});

test("unresolved idempotency records fail closed and password/session changes roll back together", async () => {
  const state = {
    revision: 1,
    idempotency: new Map([["usr-1:POST:/api/salaries:" + "c".repeat(32), {
      id: "legacy-processing", userId: "usr-1", method: "POST", path: "/api/salaries", key: "c".repeat(32), requestHash: "body", status: "processing",
    }]]),
    sessions: [{ id: "old-session", userId: "usr-1", tokenHash: "old", revokedAt: null, expiresAt: new Date("2030-01-01") }],
  };
  const noOpModel = { deleteMany: async () => {}, upsert: async () => {}, createMany: async () => {} };
  const transactionClient = transactionClientFor(state, noOpModel, { failSessionCreate: true });
  const prisma = {
    async $transaction(callback) {
      const snapshot = JSON.parse(JSON.stringify({ revision: state.revision, idempotency: [...state.idempotency.entries()], sessions: state.sessions }));
      try {
        return await callback(transactionClient);
      } catch (error) {
        state.revision = snapshot.revision;
        state.idempotency = new Map(snapshot.idempotency);
        state.sessions = snapshot.sessions.map((session) => ({ ...session, expiresAt: new Date(session.expiresAt) }));
        throw error;
      }
    },
  };
  const previous = normalizeDatabase({});
  const next = normalizeDatabase({});
  const unresolved = {
    userId: "usr-1", method: "POST", path: "/api/salaries", key: "c".repeat(32), requestHash: "body",
    responseCode: 201, responseBody: { salary: { id: "sal-1" } },
  };
  await assert.rejects(
    () => persistDatabaseChanges(prisma, next, previous, { idempotency: unresolved }),
    (error) => error.code === "IDEMPOTENCY_UNCERTAIN" && error.statusCode === 409,
  );
  assert.equal(state.revision, 1);
  assert.equal(state.idempotency.get(`usr-1:POST:/api/salaries:${"c".repeat(32)}`).status, "uncertain");

  await assert.rejects(
    () => persistDatabaseChanges(prisma, next, previous, {
      sessionChanges: {
        revokeUserId: "usr-1",
        createSession: { userId: "usr-1", tokenHash: "replacement", expiresAt: new Date("2030-01-02") },
      },
    }),
    /simulated session create failure/,
  );
  assert.equal(state.revision, 1);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].revokedAt, null);
});

test("migration validation detects same-count financial value corruption", () => {
  const expected = normalizeDatabase({});
  const actual = JSON.parse(JSON.stringify(expected));
  expected.expenses.push({ id: "exp-check", date: "2026-09-03", amount: 10, category: "Other expenses", description: "Check", source: "expense" });
  actual.expenses.push({ id: "exp-check", date: "2026-09-03", amount: 999, category: "Other expenses", description: "Check", source: "expense" });
  expected.accountTransactions.push({ id: "txn-check", accountId: "acct-cashbox", date: "2026-09-03", amount: -10, type: "withdrawal" });
  actual.accountTransactions.push({ id: "txn-check", accountId: "acct-cashbox", date: "2026-09-03", amount: -999, type: "withdrawal" });
  assert.equal(expected.expenses.length, actual.expenses.length);
  assert.ok(compareDatabaseContent(expected, actual).some((mismatch) => mismatch.key === "expenses"));
  assert.ok(compareFinancialAggregates(expected, actual).some((mismatch) => mismatch.key === "expensesTotal"));
  assert.ok(compareFinancialAggregates(expected, actual).some((mismatch) => mismatch.key === "accountMovementNet"));
});

test("a failed targeted persistence transaction does not commit a partial revision", async () => {
  const state = { revision: 1, committed: false };
  const noOpModel = { deleteMany: async () => {}, upsert: async () => {}, createMany: async () => {} };
  const transactionClient = new Proxy({}, {
    get(_target, name) {
      if (name === "$queryRaw") return inventoryAuditContextQuery;
      if (name === "companySettings") {
        return {
          async updateMany({ where }) {
            if (where.storageRevision !== state.revision) return { count: 0 };
            state.revision += 1;
            return { count: 1 };
          },
          async update() {},
        };
      }
      if (name === "bankAccount") {
        return { ...noOpModel, upsert: async () => { throw new Error("simulated write failure"); } };
      }
      return noOpModel;
    },
  });
  const prisma = {
    async $transaction(callback) {
      const beforeRevision = state.revision;
      try {
        await callback(transactionClient);
        state.committed = true;
      } catch (error) {
        state.revision = beforeRevision;
        throw error;
      }
    },
  };
  const previous = normalizeDatabase({});
  const next = normalizeDatabase({});
  next.bankAccounts[0].openingBalance = 12;
  await assert.rejects(() => persistDatabaseChanges(prisma, next, previous), /simulated write failure/);
  assert.equal(state.revision, 1);
  assert.equal(state.committed, false);
});

async function inventoryAuditContextQuery(strings, ...values) {
  if (strings.join("?") === "SELECT to_regprocedure('ac_context(text,text,text,text,jsonb,text)') IS NOT NULL AS installed") return [{ installed: false }];
  assert.match(strings.join("?"), /set_config\('alnawaa\.inventory_context'/);
  const context = JSON.parse(values[0]);
  assert.equal(context.origin, "operational-persistence");
  assert.equal(Object.hasOwn(context, "requestHash"), false);
  return [{ set_config: values[0] }];
}

function transactionClientFor(state, noOpModel, options = {}) {
  const compound = (input) => `${input.userId}:${input.method}:${input.path}:${input.key}`;
  return new Proxy({}, {
    get(_target, name) {
      if (name === "$queryRaw") return inventoryAuditContextQuery;
      if (name === "companySettings") {
        return {
          async updateMany({ where }) {
            if (where.storageRevision !== state.revision) return { count: 0 };
            state.revision += 1;
            return { count: 1 };
          },
          async update() {},
        };
      }
      if (name === "bankAccount") {
        return {
          ...noOpModel,
          async upsert() {
            if (options.failAccountWrite) throw new Error("simulated account write failure");
            state.accountWrites = (state.accountWrites || 0) + 1;
          },
        };
      }
      if (name === "idempotencyKey") {
        return {
          async createMany({ data: [data], skipDuplicates }) {
            assert.equal(skipDuplicates, true);
            const key = compound(data);
            if (state.idempotency.has(key)) return { count: 0 };
            const row = { id: `idem-${state.idempotency.size + 1}`, status: "processing", ...data };
            state.idempotency.set(key, row);
            return { count: 1 };
          },
          async findUnique({ where }) {
            return state.idempotency.get(compound(where.userId_method_path_key)) || null;
          },
          async updateMany({ where, data }) {
            const row = [...state.idempotency.values()].find((item) => item.id === where.id && (!where.status || item.status === where.status));
            if (row) Object.assign(row, data);
            return { count: row ? 1 : 0 };
          },
        };
      }
      if (name === "session") {
        return {
          async updateMany({ where, data }) {
            const matching = state.sessions.filter((session) => {
              if (where.userId && session.userId !== where.userId) return false;
              if (where.revokedAt === null && session.revokedAt !== null) return false;
              if (where.tokenHash?.not !== undefined && session.tokenHash === where.tokenHash.not) return false;
              if (where.id?.in && !where.id.in.includes(session.id)) return false;
              return true;
            });
            matching.forEach((session) => Object.assign(session, data));
            return { count: matching.length };
          },
          async deleteMany() { return { count: 0 }; },
          async findMany() { return state.sessions.filter((session) => session.revokedAt === null).map((session) => ({ id: session.id })); },
          async create({ data }) {
            if (options.failSessionCreate) throw new Error("simulated session create failure");
            state.sessions.push({ id: `session-${state.sessions.length + 1}`, revokedAt: null, ...data });
          },
        };
      }
      return noOpModel;
    },
  });
}

test("Task D JSON rename failure leaves the committed bank state intact and permits retry", async () => {
  const session = await login(ADMIN_EMAIL, NEW_ADMIN_PASSWORD);
  const file = path.join(dataDir, "database.json");
  const saved = file + ".task-d";
  const read = async () => {
    const result = await request("/api/bootstrap", { session });
    assert.equal(result.status, 200);
    return result.payload;
  };
  const before = await read();
  const payment = { date: "2026-09-03", description: "Task D fixture expense", amount: 1,
    accountId: "acct-cashbox", method: "Cash", notes: "" };
  fs.renameSync(file, saved);
  fs.mkdirSync(file);
  try {
    const failed = await request("/api/expenses", { method: "POST", session, body: payment });
    assert.equal(failed.status, 500);
    assert.deepEqual(await read(), before);
  } finally {
    fs.rmdirSync(file);
    fs.renameSync(saved, file);
  }
  const committed = await request("/api/expenses", { method: "POST", session, body: payment });
  assert.equal(committed.status, 201, JSON.stringify(committed.payload));
  const after = await read();
  assert.equal(after.expenses.length, before.expenses.length + 1);
  assert.equal(after.accountTransactions.length, before.accountTransactions.length + 1);
  const cash = result => result.bankAccounts.find(account => account.id === "acct-cashbox").currentBalance;
  assert.equal(cash(after), cash(before) - 1);
  assert.ok(JSON.parse(fs.readFileSync(file, "utf8")).expenses.some(expense => expense.id === committed.payload.expense.id));
});

function saleBody(customerId, unitPrice) {
  return {
    customerId,
    date: "2026-09-03",
    dueDate: "2026-09-03",
    paymentMethod: "Cash",
    items: [{ medicineId, quantity: 1, unitPrice }],
    bonusItems: [],
    deliveryStatus: "Ready",
    allowExpiredOverride: false,
    notes: "",
    initialPaymentAmount: 0,
    initialPaymentMethod: "Cash",
    accountId: "acct-cashbox",
  };
}

/** @param {string} email @param {string} password */
async function login(email, password) {
  const response = await request("/api/login", { method: "POST", body: { email, password } });
  assert.equal(response.status, 200);
  const csrfToken = response.payload.csrfToken;
  assert.equal(typeof csrfToken, "string");
  return { ...response, cookie: cookieValue(response.setCookie), csrfToken };
}

/**
 * @param {string} pathname
 * @param {{method?: string, cookie?: string, session?: {cookie: string, csrfToken: string}, body?: unknown}} [options]
 */
async function request(pathname, options = {}) {
  const method = options.method || "GET";
  /** @type {Record<string, string>} */
  const headers = {};
  const cookie = options.cookie || options.session?.cookie;
  if (cookie) headers.cookie = cookie;
  if (options.session?.csrfToken && ["POST", "PUT", "PATCH", "DELETE"].includes(method) && pathname !== "/api/login") {
    headers["x-csrf-token"] = options.session.csrfToken;
  }
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload = await response.json();
  return { status: response.status, payload, setCookie: response.headers.get("set-cookie") || "" };
}

/** @param {string} setCookie */
function cookieValue(setCookie) {
  return setCookie.split(";")[0];
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const { port } = listener.address();
      listener.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForHealth() {
  let lastError;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw lastError || new Error("ERP did not start");
}

async function runNode(args, extraEnv) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (code) => resolve({ code, stdout, stderr }));
  });
}

test("signed backup preflight rejects unresolved historical fields before restore and accepts a complete backup", async () => {
  const session = await login(ADMIN_EMAIL, NEW_ADMIN_PASSWORD);
  const exported = await request("/api/export", {session});
  assert.equal(exported.status, 200);
  const raw = structuredClone(exported.payload.data);
  raw.sales.push({id: "unresolved-restore-sale", date: "1900-02-29", total: "2.000",
    customerId: "no-fixture-customer", items: [{unitPrice: "2.000", unitCost: "0.000", lineTotal: "2.000"}]});
  const { createSignedBackup } = require("../lib/security");
  const backup = createSignedBackup(raw, "0123456789abcdefghijklmnopqrstuvwxyzABCDEF");
  const before = fs.readFileSync(path.join(dataDir, "database.json"));
  const body = {confirmation: "RESTORE", currentPassword: NEW_ADMIN_PASSWORD, backup};
  const unauthorized = await request("/api/import", {method: "POST", body});
  assert.equal(unauthorized.status, 401);
  assert.equal(unauthorized.payload.integrity, undefined);
  const tampered = structuredClone(backup);
  tampered.data.sales.at(-1).date = "2020-01-01";
  const badSignature = await request("/api/import", {method: "POST", session, body: {...body, backup: tampered}});
  assert.equal(badSignature.status, 403);
  assert.equal(badSignature.payload.integrity, undefined);
  const rejected = await request("/api/import", {method: "POST", session, body});
  assert.equal(rejected.status, 422, JSON.stringify(rejected.payload));
  assert.ok(rejected.payload.integrity.issues.some(fact => fact.source.id === "unresolved-restore-sale"
    && fact.fieldPath === "date" && fact.status === "invalid"));
  assert.ok(!JSON.stringify(rejected.payload).includes("1900-02-29"));
  assert.deepEqual(fs.readFileSync(path.join(dataDir, "database.json")), before);
  const restored = await request("/api/import", {method: "POST", session, body: {...body, backup: exported.payload}});
  assert.equal(restored.status, 200, JSON.stringify(restored.payload));
});

test("read-only legacy JSON exposes authorized invoice totals and withholds unknown cost metrics", async t => {
  const temp = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-read-only-cost-"));
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, "database.json"), "utf8"));
  raw.customers.push({id: "cost-inspection-customer", name: "Inspection client", phone: ""});
  raw.suppliers.push({id: "cost-inspection-supplier", name: "Inspection supplier", phone: ""});
  raw.medicines.push({id: "cost-inspection-medicine", name: "Inspection item", supplierId: "cost-inspection-supplier",
    stock: 100, price: 108, cost: 94});
  raw.sales.push({id: "cost-inspection-invoice", invoiceNumber: "INSPECT-COST", customerId: "cost-inspection-customer",
    date: "2025-03-01", total: 10, items: [{medicineId: "cost-inspection-medicine", quantity: 1,
      unitPrice: 10, lineTotal: 10, unitCost: "private invalid historical literal"}]});
  const file = path.join(temp, "database.json");
  const bytes = JSON.stringify(raw);
  fs.writeFileSync(file, bytes, {mode: 0o600});
  const oldUrl = baseUrl;
  const port = await freePort();
  const child = spawn(process.execPath, ["server.js"], {cwd: ROOT, env: {
    PATH: process.env.PATH, DATABASE_URL: "", NODE_ENV: "test", ALNAWAA_DATA_DIR: temp,
    PORT: String(port), HOST: "127.0.0.1"
  }, stdio: ["ignore", "pipe", "pipe"]});
  const exited = new Promise(resolve => child.once("exit", resolve));
  try {
    baseUrl = `http://127.0.0.1:${port}`;
    await waitForHealth();
    const unauthorized = await request("/api/bootstrap");
    assert.equal(unauthorized.status, 401);
    assert.ok(!JSON.stringify(unauthorized.payload).includes("cost-inspection-invoice"));
    const session = await login(ADMIN_EMAIL, NEW_ADMIN_PASSWORD);
    const result = await request("/api/bootstrap", {session});
    assert.equal(result.status, 200);
    const invoice = result.payload.sales.find(row => row.id === "cost-inspection-invoice");
    assert.equal(invoice.items[0].unitCost, null);
    assert.equal(invoice.total, 10);
    assert.equal(invoice.remainingBalance, 10);
    assert.equal(result.payload.financialCoverage.saleCosts, "unavailable");
    assert.equal(result.payload.dashboardPeriodTotals.cogs, undefined);
    assert.equal(result.payload.dashboardPeriodTotals.netProfit, undefined);
    assert.ok(!JSON.stringify(result.payload).includes("private invalid historical literal"));
    const statementPath = "/api/customers/cost-inspection-customer/statement";
    const statement = await request(statementPath, {session});
    assert.equal(statement.status, 200);
    assert.equal(statement.payload.statement.totals.closingBalance, "10.000");
    const pdf = await fetch(baseUrl + statementPath + ".pdf", {headers: {Cookie: session.cookie}});
    assert.equal(pdf.status, 200);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    assert.equal((await request("/api/sales/cost-inspection-invoice/payments", {
      method: "POST", session, body: {amount: 1, date: "2025-03-02"},
    })).status, 409);
    assert.equal((await request("/api/export", {session})).status, 409);
    const {startChrome, chromeAvailable} = require("./helpers/headless-chrome");
    await t.test("Chromium withholds cost in print and preserves recorded sales in CSV", {skip: !chromeAvailable}, async () => {
      const browser = await startChrome();
      try {
        await browser.call("Page.navigate", {url: baseUrl});
        await browser.wait("Boolean(document.getElementById('loginEmail'))");
        await browser.evaluate(`document.getElementById('loginEmail').value=${JSON.stringify(ADMIN_EMAIL)};
          document.getElementById('loginPassword').value=${JSON.stringify(NEW_ADMIN_PASSWORD)};
          document.getElementById('loginForm').requestSubmit()`);
        await browser.wait("!document.querySelector('#appShell').classList.contains('hidden')");
        await browser.evaluate(`setView("reports"); window.print=()=>{window.costPrint=elements.printArea.textContent};
          downloadText=(...args)=>{window.costCsv=args[1]}`);
        await browser.evaluate("printReportView()");
        assert.match(await browser.evaluate("window.costPrint"), /Gross profit\s*Not available/i);
        await browser.evaluate('selectedInvoiceId="cost-inspection-invoice"; printSelectedInvoice("internal")');
        assert.match(await browser.evaluate("window.costPrint"), /Gross profit\s*Not available/i);
        assert.match(await browser.evaluate("window.costPrint"), /INSPECT-COST/);
        await browser.evaluate("exportReportCsv()");
        assert.match(await browser.evaluate("window.costCsv"), /INSPECT-COST/);
        assert.doesNotMatch(await browser.evaluate("window.costCsv"), /private invalid|gross profit/i);
      } finally { await browser.close(); }
    });
    assert.equal((await request("/api/logout", {method: "POST", session})).status, 200);
    assert.equal(fs.readFileSync(file, "utf8"), bytes);
  } finally {
    baseUrl = oldUrl;
    if (child.exitCode === null) child.kill("SIGTERM");
    await exited;
    fs.rmSync(temp, {recursive: true, force: true});
  }
});
