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
let admin;
let salesA;
let salesB;
let medicineId;

before(async () => {
  dataDir = fs.mkdtempSync("/private/tmp/alnawaa-security-test-");
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  processHandle = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      HOST: "127.0.0.1",
      ALNAWAA_DATA_DIR: dataDir,
      ALNAWAA_SECURE_COOKIES: "false",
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

test("authentication is required and sessions use protected cookie attributes", async () => {
  const anonymous = await request("/api/bootstrap");
  assert.equal(anonymous.status, 401);

  admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  assert.equal(admin.status, 200);
  assert.match(admin.setCookie, /HttpOnly/);
  assert.match(admin.setCookie, /SameSite=Strict/);
  assert.match(admin.setCookie, /Priority=High/);
  assert.ok(admin.csrfToken);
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
      async create({ data }) {
        const compound = `${data.userId}:${data.method}:${data.path}:${data.key}`;
        if (rows.has(compound)) {
          const error = new Error("Unique constraint");
          error.code = "P2002";
          throw error;
        }
        const row = { id: `idem-${rows.size + 1}`, status: "processing", ...data };
        rows.set(compound, row);
        return row;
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
        await callback(transactionClient);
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
        await callback(transactionClient);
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
        await callback(transactionClient);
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

function transactionClientFor(state, noOpModel, options = {}) {
  const compound = (input) => `${input.userId}:${input.method}:${input.path}:${input.key}`;
  return new Proxy({}, {
    get(_target, name) {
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
          async create({ data }) {
            const key = compound(data);
            if (state.idempotency.has(key)) {
              const error = new Error("Unique constraint");
              error.code = "P2002";
              throw error;
            }
            const row = { id: `idem-${state.idempotency.size + 1}`, status: "processing", ...data };
            state.idempotency.set(key, row);
            return row;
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

async function login(email, password) {
  const response = await request("/api/login", { method: "POST", body: { email, password } });
  assert.equal(response.status, 200);
  return { ...response, cookie: cookieValue(response.setCookie), csrfToken: response.payload.csrfToken };
}

async function request(pathname, options = {}) {
  const method = options.method || "GET";
  const headers = {};
  if (options.cookie || options.session?.cookie) headers.cookie = options.cookie || options.session.cookie;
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
