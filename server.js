const { classifyHistoricalImport, summarizeHistoricalImport, preparePostgresHistoricalImport } = require("./lib/historical-import");
const { OPERATIONAL_COLLECTIONS, validateLegacySnapshot } = require("./lib/operational-snapshot");
const { moneyNumber, roundMoney, sumMoney, multiplyMoney, unitMoney, requiredMillimes, amountNumber } = require("./lib/operational-money");
const { writeAutomaticPosting } = require("./lib/automatic-posting-write");
const { readAutomaticPosting } = require("./lib/automatic-posting-reports");
const { runAutomaticPostingCycle } = require("./lib/automatic-posting-worker");
const { writeAccountingControls } = require("./lib/accounting-controls-write");
const { readAccountingControls } = require("./lib/accounting-controls-reports");
const { assertAccountingRequest } = require("./lib/accounting-controls");
const historicalReview = require("./lib/historical-review-queue");
const { isPayrollExpense, isOperatingExpense, validateExpenseType } = require("./public/expense-policy");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");
require("dotenv").config();

const { getPrisma } = require("./lib/prisma");
const { readAccountingSettings, writeAccountingSettings } = require("./lib/accounting-settings");
const { readAccountingCalendar } = require("./lib/accounting-calendar");
const { readLedgerAccounts, writeLedgerAccount } = require("./lib/ledger-accounts");
const { readLedgerAccountCapabilities } = require("./lib/ledger-account-capabilities");
const { accountErrorCode } = require("./lib/ledger-account-errors");
const { readJournalEntries, writeJournalEntry } = require("./lib/journal-entries");
const { readGeneralLedger, readGeneralLedgerAccounts, readTrialBalance } = require("./lib/accounting-reports");
const { readReceivables } = require("./lib/receivables-reports");
const { writeReceivable, readReceivableWorkflows } = require("./lib/receivables-write");
const { readPayables } = require("./lib/payables-reports");
const { writePayable, readPayableWorkflows } = require("./lib/payables-write");
const { writeCashBank, writeCashSettlement } = require("./lib/cash-bank-write");
const { readCashBank } = require("./lib/cash-bank-reports");
const { writeSalesAccounting, writeSalesPayment } = require("./lib/sales-accounting-write");
const { readSalesAccounting } = require("./lib/sales-accounting-reports");
const { readSaleAttributionSelection, validateWarehouseLines } = require("./lib/sales-analytics-attribution");
const { salesAnalyticsResponse } = require("./lib/sales-analytics-http");
const SALES_ANALYTICS_ENABLED = process.env.ALNAWAA_ENABLE_SALES_ANALYTICS === "true";
const { writePurchaseAccounting, writePurchasePayment } = require("./lib/purchase-accounting-write");
const { readPurchaseAccounting } = require("./lib/purchase-accounting-reports");
const { writeInventoryAccounting } = require("./lib/inventory-accounting-write");
const { readInventoryAccounting } = require("./lib/inventory-accounting-reports");
const { writeFixedAssets } = require("./lib/fixed-assets-write");
const { readFixedAssets } = require("./lib/fixed-assets-reports");
const { writeExpensesRevenue } = require("./lib/expenses-revenue-write");
const { readExpensesRevenue } = require("./lib/expenses-revenue-reports");
const { writeTaxCurrencies } = require("./lib/tax-currencies-write");
const { readTaxCurrencies } = require("./lib/tax-currencies-reports");
const { readFinancialStatements } = require("./lib/financial-statements-reports");
const { writeFinancialStatements } = require("./lib/financial-statements-write");
const { createPostgresStore } = require("./lib/postgres-store");
const { calculateCustomerStatement } = require("./lib/customer-statement");
const { renderCustomerStatementPdf, statementFilename } = require("./lib/customer-statement-pdf");
const { buildCustomerStatementTemplateLayout } = require("./lib/customer-statement-template");
const { calculateDashboardPeriodTotals } = require("./lib/dashboard-period-totals");
const { readDashboard } = require("./lib/dashboard-read");
const { validateReferences, findDuplicateTopLevelIds } = require("./lib/import-validation");
const {
  MAX_COLLECTION_LENGTH,
  isPlainObject,
  assertPlainObject,
  assertSafeJson,
  assertRecordId,
  decodeRecordId,
  assertEmail,
  assertPassword,
  isDisallowedPassword,
  timingSafeTextEqual,
  redactSensitiveText,
  createSignedBackup,
  verifySignedBackup,
  createRateLimiter,
} = require("./lib/security");

const PORT = Number(process.env.PORT || 4280);
const HOST = process.env.HOST || "127.0.0.1";
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.ALNAWAA_DATA_DIR ? path.resolve(process.env.ALNAWAA_DATA_DIR) : path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "database.json");
const SAFETY_BACKUP_DIR = process.env.ALNAWAA_BACKUP_DIR ? path.resolve(process.env.ALNAWAA_BACKUP_DIR) : path.join(DATA_DIR, "backups");
const SESSION_COOKIE = "alnawaa_session";
const CURRENT_SCHEMA_VERSION = 9;
const SESSION_TTL_MS = boundedEnvironmentNumber("ALNAWAA_SESSION_TTL_MS", 8 * 60 * 60 * 1000, 15 * 60 * 1000, 24 * 60 * 60 * 1000);
// Plain HTTP is expected only for loopback development. Production still
// defaults to Secure and validateRuntimeConfiguration rejects an explicit
// attempt to disable it. Local HTTPS can opt back in with "true".
const SECURE_COOKIES = process.env.ALNAWAA_SECURE_COOKIES === undefined
  ? IS_PRODUCTION
  : process.env.ALNAWAA_SECURE_COOKIES !== "false";
const BACKUP_SIGNING_KEY = process.env.ALNAWAA_BACKUP_SIGNING_KEY || "";
const CONFIGURED_SESSION_SIGNING_KEY = process.env.ALNAWAA_SESSION_SIGNING_KEY || "";
const SESSION_SIGNING_KEY = CONFIGURED_SESSION_SIGNING_KEY || crypto.randomBytes(32).toString("hex");
const MAX_REQUEST_BODY_BYTES = boundedEnvironmentNumber("ALNAWAA_MAX_REQUEST_BODY_BYTES", 1_000_000, 32_768, 2_000_000);
const MAX_IMPORT_BODY_BYTES = boundedEnvironmentNumber("ALNAWAA_MAX_IMPORT_BODY_BYTES", 2_000_000, 32_768, 5_000_000);
const MAX_BOOTSTRAP_RECORDS = boundedEnvironmentNumber("ALNAWAA_MAX_BOOTSTRAP_RECORDS", 5_000, 100, 10_000);
/** @typedef {import("./lib/backend-contracts").ApiRequest} ApiRequest */
/** @typedef {import("./lib/backend-contracts").JsonObject} JsonObject */
/** @typedef {import("./lib/backend-contracts").OperationalUser} OperationalUser */
/** @typedef {import("./lib/backend-contracts").JsonValue} JsonValue */
/** @typedef {import("./lib/backend-contracts").ActiveSession} ActiveSession */
/** @typedef {import("./lib/backend-contracts").SessionChanges} SessionChanges */
/** @typedef {import("node:http").ServerResponse} ServerResponse */

/** @type {Map<string, ActiveSession>} */
const sessions = new Map();
// Request-local state is used only to bind an idempotent HTTP response to the
// exact PostgreSQL write that produced it.  It must never be global: concurrent
// requests can be executing on different asynchronous call chains.
/** @typedef {Awaited<ReturnType<typeof loadDatabase>>} OperationalState */
/** @typedef {import("./lib/backend-contracts").PersistenceOptions} PersistenceOptions */
/** @type {AsyncLocalStorage<import("./lib/backend-contracts").RequestContext<OperationalState>>} */
const requestContextStorage = new AsyncLocalStorage();
const apiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 240 });
const loginRateLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 12 });
const sensitiveRateLimiter = createRateLimiter({ windowMs: 60_000, max: 12 });
let activeRequests = 0;
let saveQueue = Promise.resolve();
let mutationQueue = Promise.resolve();
/** @type {{kind: "json"} | ReturnType<typeof createPostgresStore>} */
let activeStorage = { kind: "json" };
let historicalJsonReadOnly = false;
/** @type {Awaited<ReturnType<typeof loadDatabase>>} */
let persistedDb = null;

/** @satisfies {Record<import("@prisma/client").UserRole, string[]>} */
const permissionsByRole = {
  Admin: ["all"],
  Manager: [
    "inventory",
    "sales",
    "purchases",
    "reports",
    "partners",
    "viewAccounting",
    "viewExpenses",
    "viewBankAccounts",
    "createPaymentReceipts",
    "printPaymentReceipts",
    "viewFinancialDashboard",
    "viewProfitReports",
    "managePricing",
  ],
  Pharmacist: ["inventory", "sales", "reports", "printPaymentReceipts"],
  Sales: ["sales", "manageCustomers", "createPaymentReceipts", "printPaymentReceipts"],
  Accountant: [
    "reports",
    "payments",
    "purchases",
    "viewAccounting",
    "manageAccounting",
    "manageJournalDrafts",
    "postJournals",
    "createARDocuments",
    "postARDocuments",
    "allocateARPayments",
    "createAPDocuments",
    "postAPDocuments",
    "allocateAPPayments",
    "createCashBank",
    "postCashBank",
    "reconcileCashBank",
    "createSalesAccounting",
    "postSalesAccounting",
    "createPurchaseAccounting",
    "postPurchaseAccounting",
    "adjustInventoryAccounting",
    "postInventoryAccounting",
    "viewFixedAssets",
    "createFixedAssets",
    "postFixedAssets",
    "viewFinancialStatements",
    "classifyFinancialCashFlows",
    "createFinancialCloses",
    "viewTaxCurrencies",
    "createTaxCurrencies",
    "postTaxCurrencies",
    "viewExpensesRevenue",
    "createExpensesRevenue",
    "postExpensesRevenue",
    "viewExpenses",
    "manageExpenses",
    "viewBankAccounts",
    "manageBankAccounts",
    "createPaymentReceipts",
    "printPaymentReceipts",
    "viewFinancialDashboard",
    "viewProfitReports",
  ],
};

const featureCatalog = [
  { key: "dashboard", label: "Dashboard", permissions: [] },
  { key: "inventory", label: "Inventory", permissions: ["inventory"] },
  { key: "sales", label: "Sales", permissions: ["sales"] },
  { key: "invoices", label: "Invoices", permissions: ["sales", "createPaymentReceipts", "printPaymentReceipts"] },
  { key: "customerDebts", label: "Customer Debts", permissions: ["sales", "createPaymentReceipts", "viewAccounting"] },
  { key: "purchases", label: "Purchases", permissions: ["purchases"] },
  { key: "suppliers", label: "Suppliers", permissions: ["partners", "purchases"] },
  { key: "customers", label: "Customers", permissions: ["partners", "sales"] },
  { key: "medicalReps", label: "Medical Reps", permissions: ["partners"] },
  { key: "partners", label: "Partners", permissions: ["partners"] },
  { key: "users", label: "Users", permissions: ["all"] },
  { key: "reports", label: "Reports", permissions: ["reports", "viewProfitReports"] },
  { key: "accounting", label: "Accounting", permissions: ["viewAccounting", "manageAccounting", "viewFinancialDashboard"] },
  { key: "expenses", label: "Expenses", permissions: ["viewExpenses", "manageExpenses"] },
  { key: "vendors", label: "Vendors", permissions: ["viewExpenses", "manageExpenses"] },
  { key: "payroll", label: "Payroll", permissions: ["viewExpenses", "manageExpenses"] },
  { key: "banking", label: "Banking", permissions: ["viewBankAccounts", "manageBankAccounts"] },
  { key: "settings", label: "Settings", permissions: ["all"] },
];
const featureKeys = featureCatalog.map((feature) => feature.key);

const expenseCategories = [
  "Office rent",
  "Worker housing rent",
  "Salaries",
  "Petty cash",
  "Fuel",
  "Delivery expenses",
  "Utilities",
  "Maintenance",
  "Other expenses",
];

/** @type {Partial<Record<string, string>>} */
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

/** @typedef {{kind: "committed-read", snapshot: OperationalState} | {kind: "mutation-draft", snapshot: OperationalState}} OperationalRequestState */
/** @type {AsyncLocalStorage<OperationalRequestState>} */
const operationalSnapshot = new AsyncLocalStorage();

/** @type {Promise<Awaited<ReturnType<typeof loadDatabase>>> | null} */
let committedRefresh = null;

function requestDatabase() {
  return operationalSnapshot.getStore()?.snapshot ?? persistedDb;
}

/** @param {ReturnType<typeof createPostgresStore>} storage */
async function reloadCommittedDatabase(storage) {
  const snapshot = await storage.loadDatabase();
  if (snapshot.settings.storageRevision >= persistedDb.settings.storageRevision) persistedDb = snapshot;
  return persistedDb;
}

async function refreshCommittedDatabase(force = false) {
  if (activeStorage.kind !== "postgres") return persistedDb;
  const storage = activeStorage;
  if (force) return reloadCommittedDatabase(storage);
  const revision = await storage.getRevision();
  if (revision <= persistedDb.settings.storageRevision) return persistedDb;
  if (!committedRefresh) {
    committedRefresh = reloadCommittedDatabase(storage).finally(() => { committedRefresh = null; });
  }
  const snapshot = await committedRefresh;
  // A coalesced read may have started before our revision probe saw a peer commit.
  return snapshot.settings.storageRevision >= revision ? snapshot : reloadCommittedDatabase(storage);
}

const server = http.createServer((request, response) => {
  applySecurityHeaders(request, response);
  if (activeRequests >= 100) {
    response.setHeader("Retry-After", "1");
    sendJson(response, 503, { error: "Server is busy. Please retry shortly." });
    return;
  }
  activeRequests += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    activeRequests = Math.max(activeRequests - 1, 0);
  };
  response.once("finish", release);
  response.once("close", release);
  requestContextStorage.run({ request }, () => {
    handleRequest(request, response).catch((error) => {
      if (error.retryAfterSeconds) response.setHeader("Retry-After", String(error.retryAfterSeconds));
      if (!error.statusCode && /(?:Expense\/revenue|Tax\/currency) constraint:/.test(error.message)) {
        sendJson(response, 409, { error: "Expense/payroll source conflicts with accounting ownership, immutable history or a concurrent accounting request. Reload and retry safely." });
        return;
      }
      if (error.statusCode) {
        const accountCode = ["POST", "PATCH", "DELETE"].includes(request.method ?? "")
          && /^\/api\/ledger-accounts(?:\/[^/?]+)?(?:\?.*)?$/.test(request.url ?? "")
          ? accountErrorCode(error) : undefined;
        sendJson(response, error.statusCode, { error: error.message,
          ...(error.code === "CSRF_TOKEN_INVALID" ? { code: error.code } : accountCode ? { code: accountCode } : {}) });
        return;
      }
      const analyticsPath = request.url?.split("?", 1)[0];
      if (analyticsPath === "/api/sales-analytics" || analyticsPath === "/api/sales-analytics/export") {
        logError("sales_analytics_request_failed", new Error("Sales analytics unavailable"), { method: request.method, path: analyticsPath });
      } else logError("request_failed", error, { method: request.method, path: request.url });
      sendJson(response, 500, { error: "Server error", detail: "The ERP server could not finish this request." });
    });
  });
});

server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 100;

let fatalShutdownStarted = false;
/** @param {string} event @param {unknown} error */
function terminateAfterFatalError(event, error) {
  if (fatalShutdownStarted) return;
  fatalShutdownStarted = true;
  logError(event, error);
  const forceExit = setTimeout(() => process.exit(1), 5_000);
  forceExit.unref();
  server.close(() => process.exit(1));
}

process.on("uncaughtException", (error) => terminateAfterFatalError("uncaught_exception", error));
process.on("unhandledRejection", (error) => terminateAfterFatalError("unhandled_rejection", error));

startServer().catch((error) => {
  logError("startup_failed", error);
  process.exitCode = 1;
});

async function startServer() {
  validateRuntimeConfiguration();
  const initial = await loadDatabase();
  const rotatedAdminId = historicalJsonReadOnly ? null : applyConfiguredAdminPassword(initial);
  persistedDb = initial;
  if (rotatedAdminId) await saveDatabase(initial, { sessionChanges: { revokeUserId: rotatedAdminId } });
  ensureUsableAdmin(persistedDb);
  server.listen(PORT, HOST, () => {
    const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
    console.log(`AlnawaaERP Official is running at http://${displayHost}:${PORT}`);
    console.log(`Storage: ${activeStorage.kind}`);
    if (activeStorage.kind === "postgres") {
      const timer = setInterval(() => {
        const work = async () => {
          const result = await runAutomaticPostingCycle(getPrisma());
          if (result.posted) await refreshCommittedDatabase(true);
        };
        const queued = mutationQueue.then(work, work);
        mutationQueue = queued.catch(error => logError("automatic_accounting_cycle_failed", error));
      }, 10000);
      timer.unref();
      server.once("close", () => clearInterval(timer));
    }
  });
}

function validateRuntimeConfiguration() {
  if (!IS_PRODUCTION) return;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required when NODE_ENV=production.");
  if (process.env.ALNAWAA_ALLOW_JSON_FALLBACK === "true") throw new Error("JSON fallback is forbidden when NODE_ENV=production.");
  if (!SECURE_COOKIES) throw new Error("Secure cookies are required when NODE_ENV=production.");
  if (process.env.ALNAWAA_ENABLE_HSTS !== "true") throw new Error("HSTS must be enabled when NODE_ENV=production.");
  if (BACKUP_SIGNING_KEY.length < 32) throw new Error("ALNAWAA_BACKUP_SIGNING_KEY must be at least 32 characters in production.");
  if (CONFIGURED_SESSION_SIGNING_KEY.length < 32) throw new Error("ALNAWAA_SESSION_SIGNING_KEY must be at least 32 characters in production.");
  if (!['127.0.0.1', '::1', 'localhost'].includes(HOST)) {
    throw new Error("Production ERP must bind to loopback and be served through the configured TLS reverse proxy.");
  }
}

function requireRequestContext() {
  const context = requestContextStorage.getStore();
  if (!context) throw new Error("The API request is missing its persistence context.");
  return context;
}

/** @param {ApiRequest} request @param {ServerResponse} response */
async function handleRequest(request, response) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host || "localhost"}`);

  if (url.pathname.startsWith("/api/")) {
    enforceRateLimit(request, apiRateLimiter, "api");
    if (url.pathname === "/api/health") {
      await handleApi(request, response, url);
      return;
    }
    // Export is a GET with an audit write and must use the same writer queue.
    if (!isStateChangingMethod(request.method) && !(request.method === "GET" && url.pathname === "/api/export")) {
      const snapshot = await refreshCommittedDatabase();
      await operationalSnapshot.run({ kind: "committed-read", snapshot }, () => handleApi(request, response, url));
      return;
    }
    const runMutation = async () => {
      const base = await refreshCommittedDatabase();
      const draft = JSON.parse(JSON.stringify(base));
      const requestContext = requireRequestContext();
      requestContext.persistenceBase = base;
      await operationalSnapshot.run({ kind: "mutation-draft", snapshot: draft }, async () => {
        try {
          await handleApi(request, response, url);
          if (requestContext?.commitPromise) await requestContext.commitPromise;
        } catch (error) {
          if (error instanceof Error && "code" in error && error.code === "IDEMPOTENCY_REPLAY"
            && "responseCode" in error && typeof error.responseCode === "number" && "responseBody" in error) {
            await refreshCommittedDatabase(true);
            sendJsonDirect(response, error.responseCode, error.responseBody);
            return;
          }
          if (error instanceof Error && "reloadDatabase" in error && error.reloadDatabase) await refreshCommittedDatabase(true);
          throw error;
        }
      });
    };
    const queued = mutationQueue.then(runMutation, runMutation);
    mutationQueue = queued.catch(() => {});
    await queued;
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  serveStatic(url.pathname, response);
}

/** @param {ApiRequest} request @param {ServerResponse} response @param {URL} url */
async function handleApi(request, response, url) {
  if (url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, name: "AlnawaaERP Official" });
    return;
  }

  if (url.pathname === "/api/login" && request.method === "POST") {
    enforceRateLimit(request, loginRateLimiter, "login");
    const body = await readJsonBody(request, { maxBytes: 32_768 });
    assertAllowedKeys(body, ["email", "password"]);
    const user = requestDatabase().users.find((item) => item.email.toLowerCase() === String(body.email || "").toLowerCase());
    const credential = user || loginDummyCredential();
    const password = String(body.password || "");
    const validPassword = verifyPassword(password, credential);
    if (!user || isDisallowedPassword(password) || !validPassword || user.status !== "Active") {
      sendJson(response, 401, { error: "Invalid login" });
      return;
    }

    if (!historicalJsonReadOnly && needsPasswordUpgrade(user)) {
      setUserPassword(user, password);
      addAudit(user, "security:password-hash-upgrade", "Credential upgraded after successful login");
      await saveDatabase(requestDatabase());
    }
    loginRateLimiter.reset(rateLimitKey(request, "login"));
    const session = await createSession(user.id);
    setSessionCookie(response, session.token);
    sendJson(response, 200, { user: sanitizeUser(user), csrfToken: session.csrfToken });
    return;
  }

  const currentSession = await getCurrentSession(request, url.pathname !== "/api/historical-review");
  const currentUser = currentSession ? currentUserForSession(currentSession) : null;
  if (!currentSession || !currentUser) {
    sendJson(response, 401, { error: "Authentication required" });
    return;
  }
  if (isStateChangingMethod(request.method)) enforceCsrf(request, currentSession);

  if (url.pathname === "/api/logout" && request.method === "POST") {
    await revokeSession(currentSession.token);
    clearSessionCookie(response);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (historicalJsonReadOnly && (isStateChangingMethod(request.method) || url.pathname === "/api/export")) {
    throwError("Historical cost evidence requires read-only inspection", 409);
  }

  if (url.pathname === "/api/me" && request.method === "GET") {
    sendJson(response, 200, { user: sanitizeUser(currentUser), csrfToken: currentSession.csrfToken });
    return;
  }

  const dashboardRoute = url.pathname.match(/^\/api\/dashboard\/(layout|metrics|drill-down)$/);
  if (dashboardRoute) {
    if (request.method !== "GET") throwError("Method not allowed", 405);
    requireFeature(currentUser, "dashboard");
    const prisma = activeStorage.kind === "postgres" ? getPrisma() : null;
    const result = await readDashboard(dashboardRoute[1], url.searchParams, {
      source: requestDatabase(),
      prisma,
      user: currentUser,
      organizationWide: hasOrganizationWideRecordAccess(currentUser),
      canUseFeature: (feature) => canAccessFeature(currentUser, feature),
      hasPermission: (permission) => hasPermission(currentUser, permission),
      async canReadPosted(route) {
        if (!prisma) return true;
        try {
          await assertAccountingRequest(prisma, currentUser, "GET", route);
          return true;
        } catch (error) {
          if (error instanceof Error && "statusCode" in error && error.statusCode === 403) return false;
          throw error;
        }
      },
      readStatement: readFinancialStatements,
    });
    sendJson(response, 200, result);
    return;
  }

  if (url.pathname === "/api/me/account" && request.method === "PATCH") {
    const body = await readJsonBody(request);
    const updatedUser = updateOwnAccount(currentUser, body);
    const nextSession = buildSession(updatedUser.id);
    await saveDatabase(requestDatabase(), {
      sessionChanges: {
        revokeUserId: updatedUser.id,
        createSession: persistentSessionData(nextSession),
        localSession: nextSession,
      },
    });
    setSessionCookie(response, nextSession.token);
    sendJson(response, 200, { user: sanitizeUser(updatedUser), csrfToken: nextSession.csrfToken });
    return;
  }

  if (url.pathname === "/api/historical-review") {
    if (!historicalReview.enabled(process.env) || activeStorage.kind !== "postgres") {
      throwError("Historical review is unavailable", 404);
    }
    requireFeature(currentUser, "accounting");
    if (currentUser.role !== "Admin") throwError("Historical review requires an administrator", 403);
    requirePermission(currentUser, "all");
    response.setHeader("Cache-Control", "no-store");
    if (!["GET", "POST"].includes(request.method || "")) throwError("Method not allowed", 405);
    const directory = historicalReview.reviewDirectory(process.env.ALNAWAA_HISTORICAL_REVIEW_DIR, ROOT);
    const mode = url.searchParams.get("mode");
    if (mode !== null && mode !== "proposals") throwError("Invalid historical review view", 400);
    const cases = await historicalReview.readCases(getPrisma(), { includeProposals: mode === "proposals" });
    if (request.method === "GET") {
      const offset = Number(url.searchParams.get("offset") || "0");
      if (!Number.isSafeInteger(offset) || offset < 0) throwError("Invalid review offset", 400);
      const page = cases.slice(offset, offset + 50).map(item => {
        const decision = historicalReview.readDecision(directory, item.key);
        return { ...item, status: decision ? (decision.sourceVersion === item.sourceVersion ? decision.action : "source-changed") : "pending", decision };
      });
      sendJson(response, 200, { cases: page, nextOffset: offset + 50 < cases.length ? offset + 50 : null,
        csrfToken: currentSession.csrfToken });
    } else {
      const input = await readJsonBody(request);
      assertAllowedKeys(input, ["key", "sourceVersion", "action", "reason", "classification", "evidenceReference"]);
      const item = cases.find(candidate => candidate.key === input.key);
      if (!item) throwError("Historical review case is no longer available", 409);
      const decision = historicalReview.recordDecision(directory, item, input, currentUser);
      sendJson(response, 200, { decision });
    }
    return;
  }

  if (activeStorage.kind === "postgres") await assertAccountingRequest(getPrisma(), currentUser, request.method, url.pathname);

  if (activeStorage.kind === "postgres" && isStateChangingMethod(request.method) && requiresIdempotency(url.pathname)) {
    const key = request.headers["idempotency-key"];
    if (typeof key !== "string" || !/^[A-Za-z0-9_-]{16,160}$/.test(key)) {
      throwError("A valid Idempotency-Key is required for this operation", 428);
    }
    const requestContext = requireRequestContext();
    // Parse once before routing, including legitimate bodyless writes. Keep the
    // tighter limits used by void/restore routes when sharing the parser promise.
    const maxBytes = url.pathname === "/api/import" ? MAX_IMPORT_BODY_BYTES
      : request.method === "DELETE" || url.pathname === "/api/reset" ? 32_768
      : MAX_REQUEST_BODY_BYTES;
    await readJsonBody(request, { maxBytes });
    requestContext.idempotency = {
      userId: currentUser.id,
      method: request.method,
      path: url.pathname,
      key,
      requestHash: canonicalRequestBodyHash(request),
    };
    // This is read-only. Reservation/completion still occur together with the
    // mutation in the serializable transaction. Routes reauthorize any replay.
    requestContext.replay = await activeStorage.findIdempotency({
      ...requestContext.idempotency,
      legacyEmptyBodyHash: request.__alnawaaBodyBytes === 0
        ? crypto.createHash("sha256").update("{}").digest("hex") : undefined,
    });
  }

  if (url.pathname === "/api/automatic-posting" || url.pathname.startsWith("/api/automatic-posting/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Automatic posting requires PostgreSQL", 503);
    const base = "/api/automatic-posting", operation = url.pathname.match(/^\/api\/automatic-posting\/operations\/([^/]+)(?:\/(prepare))?$/), plan = url.pathname.match(/^\/api\/automatic-posting\/plans\/([^/]+)\/(approve|void|reverse|execute)$/), policy = url.pathname.match(/^\/api\/automatic-posting\/policies\/([^/]+)\/(activate|void)$/);
    if (request.method === "GET") {
      for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate automatic posting filter", 400);
      const kind = operation && !operation[2] ? "operation" : ({ [base]: "status", [`${base}/policies`]: "policies", [`${base}/operations`]: "operations", [`${base}/legacy-review`]: "legacy-review", [`${base}/reconciliation`]: "reconciliation" })[url.pathname];
      if (!kind) throwError("Unknown automatic posting report", 404);
      const query = Object.fromEntries(url.searchParams); if (query.kind || query.operationId) throwError("Use the canonical report route", 400);
      const result = await readAutomaticPosting(getPrisma(), currentUser, { ...query, kind, ...(operation ? { operationId: decodeRecordId(operation[1], "Canonical operation id") } : {}) });
      sendJson(response, 200, {
        ...result,
        ...(kind === "legacy-review" && currentUser.role === "Admin" && hasPermission(currentUser, "all") && historicalReview.enabled(process.env)
          ? { historicalReviewQueue: true } : {}),
      });
    } else {
      if (request.method !== "POST") throwError("Unsupported automatic posting operation", 405);
      const action = url.pathname === `${base}/policies` ? "propose-policy" : policy ? `${policy[2] === "activate" ? "activate" : "void"}-policy` : operation?.[2] ? "prepare" : plan?.[2];
      if (!action) throwError("Unknown automatic posting operation", 405);
      const id = action === "propose-policy" ? undefined : policy ? decodeRecordId(policy[1], "Policy id") : operation ? decodeRecordId(operation[1], "Canonical operation id") : decodeRecordId(plan[1], "Canonical plan id");
      const input = await readJsonBody(request);
      authorizeReturnAttribution(input, currentUser, action === "prepare");
      const result = await writeAutomaticPosting(getPrisma(), action, input, currentUser, requireRequestContext().idempotency, id);
      sendJson(response, result.statusCode, result.body);
    }
    return;
  }

  if (url.pathname === "/api/accounting-controls" || url.pathname.startsWith("/api/accounting-controls/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, request.method === "GET" ? "viewAccounting" : "all");
    if (activeStorage.kind !== "postgres") throwError("Accounting controls require PostgreSQL", 503);
    if (request.method === "GET" && url.pathname === "/api/accounting-controls") {
      for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate control filter", 400);
      sendJson(response, 200, await readAccountingControls(getPrisma(), currentUser, Object.fromEntries(url.searchParams)));
    } else {
      const match = url.pathname.match(/^\/api\/accounting-controls\/(policies|journal-approvals|reversals|reopenings)(?:\/([^/]+)\/(activate|approve|execute|apply|void))?$/);
      if (request.method !== "POST" || !match) throwError("Unsupported accounting control route", 405);
      const noun = { policies: "policy", "journal-approvals": "journal-approval", reversals: "reversal", reopenings: "reopen" }[match[1]];
      const action = match[3] ? `${match[3]}-${noun}` : { policy: "propose-policy", "journal-approval": "approve-journal", reversal: "request-reversal", reopen: "request-reopen" }[noun];
      const result = await writeAccountingControls(getPrisma(), action, await readJsonBody(request), currentUser, requireRequestContext().idempotency, match[2] ? decodeRecordId(match[2], "Control request id") : undefined);
      sendJson(response, result.statusCode, result.body);
    }
    return;
  }

  if (url.pathname === "/api/receivables" || url.pathname.startsWith("/api/receivables/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Receivables accounting requires PostgreSQL", 503);
    const workflow = url.pathname.match(/^\/api\/receivables\/workflows(?:\/([^/]+)(?:\/(approve|post|void))?)?$/);
    if (request.method === "GET" && workflow && !workflow[2]) {
      const cursor = url.searchParams.get("cursor");
      if ([...url.searchParams.keys()].some(key => key !== "cursor") || url.searchParams.getAll("cursor").length > 1) throwError("Unsupported workflow filter", 400);
      sendJson(response, 200, await readReceivableWorkflows(getPrisma(), workflow[1] ? decodeRecordId(workflow[1], "AR workflow id") : undefined, cursor || undefined));
      return;
    }
    if (request.method !== "GET") {
      const create = url.pathname.match(/^\/api\/receivables\/(invoices|receipts|credit-notes|adjustments)$/);
      const reverse = url.pathname.match(/^\/api\/receivables\/documents\/([^/]+)\/reverse$/);
      let action = request.method === "PUT" && url.pathname === "/api/receivables/configuration" ? "configure"
        : request.method === "POST" && create ? "create" : request.method === "POST" && workflow?.[1] && workflow[2] ? workflow[2]
        : request.method === "POST" && url.pathname === "/api/receivables/allocations" ? "allocate"
        : request.method === "POST" && url.pathname === "/api/receivables/references" ? "adopt" : request.method === "POST" && reverse ? "reverse" : "";
      if (!action) throwError("Unsupported AR write operation", 405);
      requirePermission(currentUser, ({ configure: "configureAR", create: "createARDocuments", approve: "approveARDocuments", post: "postARDocuments", void: "reverseARDocuments", reverse: "reverseARDocuments", allocate: "allocateARPayments", adopt: "approveARDocuments" })[action]);
      const body = { ...await readJsonBody(request) };
      let kind;
      if (create) {
        kind = ({ invoices: "invoice", receipts: "payment", "credit-notes": "credit-note" })[create[1]];
        if (create[1] === "adjustments") {
          if (body.kind !== "debit-adjustment" && body.kind !== "credit-adjustment") throwError("Adjustment kind must be debit-adjustment or credit-adjustment", 400);
          kind = body.kind; delete body.kind;
        }
      }
      const id = reverse ? decodeRecordId(reverse[1], "AR document id") : workflow?.[1] ? decodeRecordId(workflow[1], "AR workflow id") : undefined;
      const result = await writeReceivable(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, id, kind);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    if (activeStorage.kind !== "postgres") throwError("Receivables accounting requires PostgreSQL", 503);
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate AR filter", 400);
    const match = url.pathname.match(/^\/api\/receivables\/(configuration|aging|legacy|reconciliation)$/);
    const statement = url.pathname.match(/^\/api\/receivables\/customers\/([^/]+)\/statement$/);
    const source = url.pathname.match(/^\/api\/receivables\/sources\/([^/]+)\/([^/]+)$/);
    if (!match && !statement && !source) throwError("Unknown receivables report", 404);
    let sourceId;
    if (source) { try { sourceId = decodeURIComponent(source[2]); } catch { throwError("Invalid source id", 400); } }
    sendJson(response, 200, await readReceivables(getPrisma(), match ? match[1] : statement ? "statement" : "source",
      Object.fromEntries(url.searchParams), statement ? decodeRecordId(statement[1], "Customer id") : sourceId, source?.[1]));
    return;
  }

  if (url.pathname === "/api/payables" || url.pathname.startsWith("/api/payables/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Payables accounting requires PostgreSQL", 503);
    const workflow = url.pathname.match(/^\/api\/payables\/workflows(?:\/([^/]+)(?:\/(approve|post|void))?)?$/);
    if (request.method === "GET" && workflow && !workflow[2]) {
      const cursor = url.searchParams.get("cursor");
      if ([...url.searchParams.keys()].some(key => key !== "cursor") || url.searchParams.getAll("cursor").length > 1) throwError("Unsupported workflow filter", 400);
      sendJson(response, 200, await readPayableWorkflows(getPrisma(), workflow[1] ? decodeRecordId(workflow[1], "AP workflow id") : undefined, cursor || undefined));
      return;
    }
    if (request.method !== "GET") {
      const create = url.pathname.match(/^\/api\/payables\/(invoices|payments|debit-notes|adjustments)$/);
      const reverse = url.pathname.match(/^\/api\/payables\/documents\/([^/]+)\/reverse$/);
      let action = request.method === "PUT" && url.pathname === "/api/payables/configuration" ? "configure"
        : request.method === "POST" && create ? "create" : request.method === "POST" && workflow?.[1] && workflow[2] ? workflow[2]
        : request.method === "POST" && url.pathname === "/api/payables/allocations" ? "allocate"
        : request.method === "POST" && url.pathname === "/api/payables/references" ? "adopt" : request.method === "POST" && reverse ? "reverse" : "";
      if (!action) throwError("Unsupported AP write operation", 405);
      requirePermission(currentUser, ({ configure: "configureAP", create: "createAPDocuments", approve: "approveAPDocuments", post: "postAPDocuments", void: "reverseAPDocuments", reverse: "reverseAPDocuments", allocate: "allocateAPPayments", adopt: "approveAPDocuments" })[action]);
      const body = { ...await readJsonBody(request) };
      let kind;
      if (create) {
        kind = ({ invoices: "invoice", payments: "payment", "debit-notes": "debit-note" })[create[1]];
        if (create[1] === "adjustments") {
          if (body.kind !== "credit-adjustment" && body.kind !== "debit-adjustment") throwError("Adjustment kind must be credit-adjustment or debit-adjustment", 400);
          kind = body.kind; delete body.kind;
        }
      }
      const id = reverse ? decodeRecordId(reverse[1], "AP document id") : workflow?.[1] ? decodeRecordId(workflow[1], "AP workflow id") : undefined;
      const result = await writePayable(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, id, kind);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    if (activeStorage.kind !== "postgres") throwError("Payables accounting requires PostgreSQL", 503);
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate AP filter", 400);
    const match = url.pathname.match(/^\/api\/payables\/(configuration|aging|legacy|reconciliation)$/);
    const statement = url.pathname.match(/^\/api\/payables\/suppliers\/([^/]+)\/statement$/);
    const source = url.pathname.match(/^\/api\/payables\/sources\/([^/]+)\/([^/]+)$/);
    if (!match && !statement && !source) throwError("Unknown payables report", 404);
    let sourceId;
    if (source) { try { sourceId = decodeURIComponent(source[2]); } catch { throwError("Invalid source id", 400); } }
    sendJson(response, 200, await readPayables(getPrisma(), match ? match[1] : statement ? "statement" : "source",
      Object.fromEntries(url.searchParams), statement ? decodeRecordId(statement[1], "Supplier id") : sourceId, source?.[1]));
    return;
  }

  if (url.pathname === "/api/cash-bank" || url.pathname.startsWith("/api/cash-bank/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    requirePermission(currentUser, "viewBankAccounts");
    if (activeStorage.kind !== "postgres") throwError("Cash/bank accounting requires PostgreSQL", 503);
    const base = "/api/cash-bank";
    const movement = url.pathname.match(/^\/api\/cash-bank\/movements\/([^/]+)(?:\/(approve|post|void))?$/);
    const reconciliation = url.pathname.match(/^\/api\/cash-bank\/reconciliations\/([^/]+)(?:\/(matches|complete|void))?$/);
    const reverse = url.pathname.match(/^\/api\/cash-bank\/journals\/([^/]+)\/reverse$/);
    const settlement = url.pathname.match(/^\/api\/cash-bank\/(customer-receipts|supplier-payments)(?:\/([^/]+)\/(approve|post|void))?$/);
    if (request.method !== "GET") {
      if (request.method !== "POST") throwError("Unsupported cash/bank operation", 405);
      const action = settlement ? settlement[3] || "create" : url.pathname === `${base}/mappings` ? "mapping" : url.pathname === `${base}/movements` ? "create"
        : movement?.[2] || (reverse ? "reverse" : url.pathname === `${base}/reconciliations` ? "create-reconciliation" : reconciliation?.[2] ? ({ matches: "match", complete: "complete-reconciliation", void: "void-reconciliation" })[reconciliation[2]] : "");
      const permission = ({ mapping: "configureCashBank", create: "createCashBank", approve: "approveCashBank", post: "postCashBank", void: "reverseCashBank", reverse: "reverseCashBank", "create-reconciliation": "reconcileCashBank", match: "reconcileCashBank", "complete-reconciliation": "approveBankReconciliation", "void-reconciliation": "reverseCashBank" })[action];
      if (!permission) throwError("Unsupported cash/bank operation", 405);
      requirePermission(currentUser, permission);
      const body = { ...await readJsonBody(request) };
      let result;
      if (settlement) {
        const side = settlement[1] === "customer-receipts" ? "customer" : "supplier";
        const suffix = side === "customer" ? "ARDocuments" : "APDocuments";
        requirePermission(currentUser, ({ create: "create", approve: "approve", post: "post", void: "reverse" })[action] + suffix);
        result = await writeCashSettlement(getPrisma(), side, action, body, currentUser, requireRequestContext().idempotency, settlement[2] ? decodeRecordId(settlement[2], "Settlement id") : undefined);
      } else {
        const rawId = movement?.[1] || reconciliation?.[1] || reverse?.[1];
        result = await writeCashBank(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, rawId ? decodeRecordId(rawId, "Cash/bank record id") : undefined);
      }
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate cash/bank filter", 400);
    const account = url.pathname.match(/^\/api\/cash-bank\/accounts\/([^/]+)\/(ledger|unreconciled)$/);
    const source = url.pathname.match(/^\/api\/cash-bank\/sources\/([^/]+)\/([^/]+)$/);
    const action = url.pathname === `${base}/mappings` ? "mappings" : url.pathname === `${base}/movements` ? "movements" : movement && !movement[2] ? "movement"
      : url.pathname === `${base}/reconciliations` ? "reconciliations" : reconciliation && !reconciliation[2] ? "reconciliation" : account?.[2] || (source ? "source" : "");
    if (!action) throwError("Unknown cash/bank report", 404);
    let id = movement?.[1] || reconciliation?.[1] || account?.[1] || source?.[2];
    if (id) { try { id = source ? decodeURIComponent(id) : decodeRecordId(id, "Cash/bank record id"); } catch { throwError("Invalid cash/bank record id", 400); } }
    sendJson(response, 200, await readCashBank(getPrisma(), action, Object.fromEntries(url.searchParams), id, source?.[1]));
    return;
  }

  if (url.pathname === "/api/sales-analytics" || url.pathname === "/api/sales-analytics/export") {
    if (request.method !== "GET") throwError("Method not allowed", 405);
    if (!SALES_ANALYTICS_ENABLED || activeStorage.kind !== "postgres") throwError("Sales analytics unavailable", 404);
    for (const feature of ["sales", "reports", "accounting"]) requireFeature(currentUser, feature);
    if (!["Admin", "Manager"].includes(currentUser.role)) throwError("Sales analytics access denied", 403);
    const result = await salesAnalyticsResponse(getPrisma(), url.searchParams, {
      userId: currentUser.id, tokenHash: sessionTokenHash(currentSession.token), exporting: url.pathname.endsWith("/export"),
    });
    if (!result.contentType) sendJson(response, 200, result.body);
    else {
      response.writeHead(200, {
        "Content-Type": result.contentType, "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Content-Length": result.body.length, "Cache-Control": "no-store",
      });
      response.end(result.body);
    }
    return;
  }

  if (url.pathname === "/api/sales-accounting" || url.pathname.startsWith("/api/sales-accounting/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Sales accounting requires PostgreSQL", 503);
    const base = "/api/sales-accounting";
    const workflow = url.pathname.match(/^\/api\/sales-accounting\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    const invoice = url.pathname.match(/^\/api\/sales-accounting\/invoices\/([^/]+)(?:\/(payments))?$/);
    const payment = url.pathname.match(/^\/api\/sales-accounting\/payments\/([^/]+)\/(approve|post|void|reverse)$/);
    if (request.method !== "GET") {
      const create = url.pathname.match(/^\/api\/sales-accounting\/(invoices|returns|credit-notes)$/);
      const action = request.method === "PUT" && url.pathname === `${base}/configuration` ? "configure" : request.method === "POST" ? workflow?.[2] || payment?.[2] || (create || invoice?.[2] ? "create" : "") : "";
      const permission = ({ configure: "configureSalesAccounting", create: "createSalesAccounting", approve: "approveSalesAccounting", post: "postSalesAccounting", void: "voidSalesAccounting", reverse: "reverseSalesAccounting" })[action];
      if (!permission) throwError("Unsupported sales accounting operation", 405);
      requirePermission(currentUser, permission);
      const body = { ...await readJsonBody(request) };
      let result;
      if (payment || invoice?.[2]) {
        requirePermission(currentUser, ({ create: "createARDocuments", approve: "approveARDocuments", post: "postARDocuments", void: "reverseARDocuments", reverse: "reverseARDocuments" })[action]);
        requirePermission(currentUser, ({ create: "createCashBank", approve: "approveCashBank", post: "postCashBank", void: "reverseCashBank", reverse: "reverseCashBank" })[action]);
        result = await writeSalesPayment(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, decodeRecordId(payment?.[1] || invoice[1], "Sales payment/invoice id"));
      } else {
        const kind = create ? ({ invoices: "invoice", returns: "return", "credit-notes": "credit-note" })[create[1]] : undefined;
        result = await writeSalesAccounting(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Sales workflow id") : undefined, kind);
      }
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate sales accounting filter", 400);
    const action = url.pathname === `${base}/configuration` ? "configuration" : url.pathname === `${base}/workflows` ? "workflows" : url.pathname === `${base}/reconciliation` ? "reconciliation" : workflow && !workflow[2] ? "workflow" : invoice && !invoice[2] ? "invoice" : "";
    if (!action) throwError("Unknown sales accounting report", 404);
    sendJson(response, 200, await readSalesAccounting(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Sales workflow id") : invoice ? decodeRecordId(invoice[1], "Sales invoice id") : undefined));
    return;
  }

  if (url.pathname === "/api/purchase-accounting" || url.pathname.startsWith("/api/purchase-accounting/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Purchase accounting requires PostgreSQL", 503);
    const base = "/api/purchase-accounting";
    const workflow = url.pathname.match(/^\/api\/purchase-accounting\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    const invoice = url.pathname.match(/^\/api\/purchase-accounting\/invoices\/([^/]+)(?:\/(payments))?$/);
    const payment = url.pathname.match(/^\/api\/purchase-accounting\/payments\/([^/]+)\/(approve|post|void|reverse)$/);
    if (request.method !== "GET") {
      const create = url.pathname.match(/^\/api\/purchase-accounting\/(invoices|returns|debit-notes)$/);
      const action = request.method === "PUT" && url.pathname === `${base}/configuration` ? "configure" : request.method === "POST" ? workflow?.[2] || payment?.[2] || (create || invoice?.[2] ? "create" : "") : "";
      const permission = ({ configure: "configurePurchaseAccounting", create: "createPurchaseAccounting", approve: "approvePurchaseAccounting", post: "postPurchaseAccounting", void: "voidPurchaseAccounting", reverse: "reversePurchaseAccounting" })[action];
      if (!permission) throwError("Unsupported purchase accounting operation", 405);
      requirePermission(currentUser, permission);
      const body = { ...await readJsonBody(request) };
      let result;
      if (payment || invoice?.[2]) {
        requirePermission(currentUser, ({ create: "createAPDocuments", approve: "approveAPDocuments", post: "postAPDocuments", void: "reverseAPDocuments", reverse: "reverseAPDocuments" })[action]);
        requirePermission(currentUser, ({ create: "createCashBank", approve: "approveCashBank", post: "postCashBank", void: "reverseCashBank", reverse: "reverseCashBank" })[action]);
        result = await writePurchasePayment(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, decodeRecordId(payment?.[1] || invoice[1], "Purchase payment/invoice id"));
      } else {
        const kind = create ? ({ invoices: "invoice", returns: "return", "debit-notes": "debit-note" })[create[1]] : undefined;
        result = await writePurchaseAccounting(getPrisma(), action, body, currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Purchase workflow id") : undefined, kind);
      }
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate purchase accounting filter", 400);
    const action = url.pathname === `${base}/configuration` ? "configuration" : url.pathname === `${base}/workflows` ? "workflows" : url.pathname === `${base}/reconciliation` ? "reconciliation" : workflow && !workflow[2] ? "workflow" : invoice && !invoice[2] ? "invoice" : "";
    if (!action) throwError("Unknown purchase accounting report", 404);
    sendJson(response, 200, await readPurchaseAccounting(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Purchase workflow id") : invoice ? decodeRecordId(invoice[1], "Purchase invoice id") : undefined));
    return;
  }

  if (url.pathname === "/api/inventory-accounting" || url.pathname.startsWith("/api/inventory-accounting/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (activeStorage.kind !== "postgres") throwError("Inventory accounting requires PostgreSQL", 503);
    const base = "/api/inventory-accounting";
    const workflow = url.pathname.match(/^\/api\/inventory-accounting\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    if (request.method !== "GET") {
      const action = request.method === "PUT" && url.pathname === `${base}/configuration` ? "configure" : request.method === "POST" ? workflow?.[2] || (url.pathname === `${base}/movements` ? "create" : "") : "";
      const permission = ({ configure: "configureInventoryAccounting", create: "adjustInventoryAccounting", approve: "approveInventoryAccounting", post: "postInventoryAccounting", void: "voidInventoryAccounting", reverse: "reverseInventoryAccounting" })[action];
      if (!permission) throwError("Unsupported inventory accounting operation", 405);
      requirePermission(currentUser, permission);
      const input = await readJsonBody(request);
      authorizeReturnAttribution(input, currentUser, action === "post");
      const result = await writeInventoryAccounting(getPrisma(), action, input, currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Inventory workflow id") : undefined);
      // Physical inventory writes share storageRevision with operational persistence.
      // Refresh this worker so its next operational write cannot reuse stale stock.
      if (["post", "reverse"].includes(action)) await refreshCommittedDatabase(true);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate inventory accounting filter", 400);
    const action = workflow && !workflow[2] ? "workflow" : ({ [`${base}/configuration`]: "configuration", [`${base}/workflows`]: "workflows", [`${base}/ledger`]: "ledger", [`${base}/valuation`]: "valuation", [`${base}/reconciliation`]: "reconciliation", [`${base}/stock-events`]: "stock-events" })[url.pathname];
    if (!action) throwError("Unknown inventory accounting report", 404);
    sendJson(response, 200, await readInventoryAccounting(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Inventory workflow id") : undefined));
    return;
  }

  if (url.pathname === "/api/financial-statements" || url.pathname.startsWith("/api/financial-statements/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    requirePermission(currentUser, "viewFinancialStatements");
    if (activeStorage.kind !== "postgres") throwError("Financial statements require PostgreSQL", 503);
    const base = "/api/financial-statements";
    const classification = url.pathname.match(/^\/api\/financial-statements\/cash-classifications\/([^/]+)(?:\/(approve|void))?$/);
    const close = url.pathname.match(/^\/api\/financial-statements\/closes\/([^/]+)(?:\/(approve|seal|void))?$/);
    if (request.method !== "GET") {
      const action = request.method === "PUT" && url.pathname === `${base}/configuration` ? "configure" : request.method === "POST" ? classification?.[2] ? `${classification[2]}-classification` : close?.[2] ? `${close[2]}-close` : ({ [`${base}/cash-classifications`]: "classify", [`${base}/closes`]: "create-close" })[url.pathname] : null;
      const permission = ({ configure: "configureFinancialStatements", classify: "classifyFinancialCashFlows", "create-close": "createFinancialCloses", "approve-classification": "approveFinancialCashFlows", "void-classification": "voidFinancialCashFlows", "approve-close": "approveFinancialCloses", "seal-close": "sealFinancialPeriods", "void-close": "voidFinancialCloses" })[action];
      if (!permission) throwError("Unsupported financial statement operation", 405);
      requirePermission(currentUser, permission);
      const id = classification ? decodeRecordId(classification[1], "Cash classification id") : close ? decodeRecordId(close[1], "Period close id") : undefined;
      const result = await writeFinancialStatements(getPrisma(), action, await readJsonBody(request), currentUser, requireRequestContext().idempotency, id);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate financial statement filter", 400);
    const action = classification && !classification[2] ? "classification" : close && !close[2] ? "close" : ({ [base]: "configuration", [`${base}/configuration`]: "configuration", [`${base}/income-statement`]: "income-statement", [`${base}/profit-loss`]: "income-statement", [`${base}/balance-sheet`]: "balance-sheet", [`${base}/cash-flow`]: "cash-flow", [`${base}/earnings-review`]: "earnings-review", [`${base}/trial-balance`]: "trial-balance", [`${base}/general-ledger`]: "general-ledger", [`${base}/reconciliation`]: "reconciliation", [`${base}/cash-classifications`]: "classifications", [`${base}/closes`]: "closes" })[url.pathname];
    if (!action) throwError("Unknown financial statement report", 404);
    sendJson(response, 200, await readFinancialStatements(getPrisma(), action, Object.fromEntries(url.searchParams), classification ? decodeRecordId(classification[1], "Cash classification id") : close ? decodeRecordId(close[1], "Period close id") : undefined, currentUser));
    return;
  }

  if (url.pathname === "/api/tax-currencies" || url.pathname.startsWith("/api/tax-currencies/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    requirePermission(currentUser, "viewTaxCurrencies");
    if (activeStorage.kind !== "postgres") throwError("Tax/currency accounting requires PostgreSQL", 503);
    const base = "/api/tax-currencies";
    const workflow = url.pathname.match(/^\/api\/tax-currencies\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    const document = url.pathname.match(/^\/api\/tax-currencies\/documents\/([^/]+)(?:\/(events|void))?$/);
    if (request.method !== "GET") {
      const action = request.method === "PUT" && url.pathname === `${base}/configuration` ? "configure" : request.method === "POST" ? workflow?.[2] || (document?.[2] === "void" ? "cancel-document" : ({ [`${base}/currencies`]: "currency", [`${base}/exchange-rates`]: "exchange-rate", [`${base}/tax-codes`]: "tax-code", [`${base}/tax-rates`]: "tax-rate", [`${base}/documents`]: "register", [`${base}/workflows`]: "create" })[url.pathname]) : null;
      const permission = ({ configure: "configureTaxCurrencies", currency: "configureTaxCurrencies", "exchange-rate": "configureTaxCurrencies", "tax-code": "configureTaxCurrencies", "tax-rate": "configureTaxCurrencies", register: "createTaxCurrencies", create: "createTaxCurrencies", approve: "approveTaxCurrencies", post: "postTaxCurrencies", void: "voidTaxCurrencies", "cancel-document": "voidTaxCurrencies", reverse: "reverseTaxCurrencies" })[action];
      if (!permission) throwError("Unsupported tax/currency operation", 405);
      requirePermission(currentUser, permission);
      const result = await writeTaxCurrencies(getPrisma(), action, await readJsonBody(request), currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Tax/currency workflow id") : document ? decodeRecordId(document[1], "Tax document id") : undefined);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate tax/currency filter", 400);
    const action = workflow && !workflow[2] ? "workflow" : document && document[2] !== "void" ? document[2] || "document" : ({ [base]: "documents", [`${base}/configuration`]: "configuration", [`${base}/currencies`]: "currencies", [`${base}/exchange-rates`]: "exchange-rates", [`${base}/tax-codes`]: "tax-codes", [`${base}/tax-rates`]: "tax-rates", [`${base}/quote`]: "quote", [`${base}/documents`]: "documents", [`${base}/workflows`]: "workflows", [`${base}/tax-report`]: "tax-report", [`${base}/fx-report`]: "fx-report", [`${base}/reconciliation`]: "reconciliation" })[url.pathname];
    if (!action) throwError("Unknown tax/currency report", 404);
    sendJson(response, 200, await readTaxCurrencies(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Tax/currency workflow id") : document ? decodeRecordId(document[1], "Tax document id") : undefined, currentUser));
    return;
  }

  if (url.pathname === "/api/expenses-revenue" || url.pathname.startsWith("/api/expenses-revenue/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    requirePermission(currentUser, "viewExpensesRevenue");
    if (activeStorage.kind !== "postgres") throwError("Expenses/revenue accounting requires PostgreSQL", 503);
    const base = "/api/expenses-revenue";
    const workflow = url.pathname.match(/^\/api\/expenses-revenue\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    const document = url.pathname.match(/^\/api\/expenses-revenue\/documents\/([^/]+)(?:\/(schedule|events))?$/);
    if (request.method !== "GET") {
      const action = request.method === "POST" ? workflow?.[2] || ({ [`${base}/classifications`]: "classify", [`${base}/documents`]: "register", [`${base}/workflows`]: "create" })[url.pathname] : null;
      const permission = ({ classify: "configureExpensesRevenue", register: "createExpensesRevenue", create: "createExpensesRevenue", approve: "approveExpensesRevenue", post: "postExpensesRevenue", void: "voidExpensesRevenue", reverse: "reverseExpensesRevenue" })[action];
      if (!permission) throwError("Unsupported expense/revenue operation", 405);
      requirePermission(currentUser, permission);
      const result = await writeExpensesRevenue(getPrisma(), action, await readJsonBody(request), currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Expense/revenue workflow id") : undefined);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate expense/revenue filter", 400);
    const action = workflow && !workflow[2] ? "workflow" : document ? document[2] || "document" : ({ [base]: "documents", [`${base}/classifications`]: "classifications", [`${base}/documents`]: "documents", [`${base}/workflows`]: "workflows", [`${base}/subledger`]: "subledger", [`${base}/reconciliation`]: "reconciliation" })[url.pathname];
    if (!action) throwError("Unknown expense/revenue report", 404);
    sendJson(response, 200, await readExpensesRevenue(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Expense/revenue workflow id") : document ? decodeRecordId(document[1], "Document id") : undefined, currentUser));
    return;
  }

  if (url.pathname === "/api/fixed-assets" || url.pathname.startsWith("/api/fixed-assets/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    requirePermission(currentUser, "viewFixedAssets");
    if (activeStorage.kind !== "postgres") throwError("Fixed assets require PostgreSQL", 503);
    const base = "/api/fixed-assets";
    const workflow = url.pathname.match(/^\/api\/fixed-assets\/workflows\/([^/]+)(?:\/(approve|post|void|reverse))?$/);
    const asset = url.pathname.match(/^\/api\/fixed-assets\/assets\/([^/]+)(?:\/(schedule|events))?$/);
    if (request.method !== "GET") {
      const action = request.method === "POST" ? workflow?.[2] || ({ [`${base}/categories`]: "category", [`${base}/assets`]: "register", [`${base}/workflows`]: "create" })[url.pathname] : null;
      const permission = ({ category: "configureFixedAssets", register: "createFixedAssets", create: "createFixedAssets", approve: "approveFixedAssets", post: "postFixedAssets", void: "voidFixedAssets", reverse: "reverseFixedAssets" })[action];
      if (!permission) throwError("Unsupported fixed asset operation", 405);
      requirePermission(currentUser, permission);
      const result = await writeFixedAssets(getPrisma(), action, await readJsonBody(request), currentUser, requireRequestContext().idempotency, workflow ? decodeRecordId(workflow[1], "Asset workflow id") : undefined);
      sendJson(response, result.statusCode, result.body);
      return;
    }
    for (const key of url.searchParams.keys()) if (url.searchParams.getAll(key).length > 1) throwError("Duplicate fixed asset filter", 400);
    const action = workflow && !workflow[2] ? "workflow" : asset ? asset[2] || "asset" : ({ [base]: "register", [`${base}/assets`]: "register", [`${base}/categories`]: "categories", [`${base}/workflows`]: "workflows", [`${base}/reconciliation`]: "reconciliation" })[url.pathname];
    if (!action) throwError("Unknown fixed asset report", 404);
    sendJson(response, 200, await readFixedAssets(getPrisma(), action, Object.fromEntries(url.searchParams), workflow ? decodeRecordId(workflow[1], "Asset workflow id") : asset ? decodeRecordId(asset[1], "Asset id") : undefined, currentUser));
    return;
  }

  if (["/api/general-ledger", "/api/general-ledger/options", "/api/trial-balance"].includes(url.pathname)) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, "viewAccounting");
    if (request.method !== "GET") throwError("Accounting reports are read-only", 405);
    if (activeStorage.kind !== "postgres") throwError("Accounting reports require PostgreSQL storage", 503);
    for (const key of url.searchParams.keys()) {
      if (url.searchParams.getAll(key).length > 1) throwError("Duplicate accounting report filter", 400);
    }
    if (url.pathname === "/api/general-ledger/options") {
      if (url.searchParams.size) throwError("Unsupported accounting report filter", 400);
      sendJson(response, 200, await readGeneralLedgerAccounts(getPrisma()));
      return;
    }
    const query = Object.fromEntries(url.searchParams);
    sendJson(response, 200, await (url.pathname === "/api/general-ledger" ? readGeneralLedger : readTrialBalance)(getPrisma(), query));
    return;
  }

  if (url.pathname === "/api/journals" || url.pathname.startsWith("/api/journals/")) {
    requireFeature(currentUser, "accounting");
    if (activeStorage.kind !== "postgres") throwError("Journals require PostgreSQL storage", 503);
    const match = url.pathname.match(/^\/api\/journals(?:\/([^/]+)(?:\/(post|reverse))?)?$/);
    if (!match) throwError("Unsupported journal route", 404);
    const id = match[1] ? decodeRecordId(match[1], "Journal id") : undefined;
    const action = request.method === "GET" && !match[2] ? "read"
      : request.method === "POST" && !id ? "create" : request.method === "POST" && match[2] ? match[2]
      : request.method === "PUT" && id && !match[2] ? "update" : request.method === "DELETE" && id && !match[2] ? "delete" : "";
    if (!action) throwError("Unsupported journal operation", 405);
    requirePermission(currentUser, action === "read" ? "viewAccounting" : action === "post" ? "postJournals"
      : action === "reverse" ? "reverseJournals" : "manageJournalDrafts");
    if (action === "read") {
      const cursor = url.searchParams.get("cursor");
      sendJson(response, 200, await readJournalEntries(getPrisma(), id, cursor ? decodeRecordId(cursor, "Journal cursor") : undefined));
    } else {
      const result = await writeJournalEntry(getPrisma(), action, await readJsonBody(request), currentUser,
        requireRequestContext().idempotency, id);
      sendJson(response, result.statusCode, result.body);
    }
    return;
  }

  if (url.pathname === "/api/ledger-accounts" || url.pathname.startsWith("/api/ledger-accounts/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, request.method === "GET" ? "viewAccounting" : "manageAccounting");
    if (activeStorage.kind !== "postgres") throwError("Ledger accounts require PostgreSQL storage", 503);
    const suffix = url.pathname.slice("/api/ledger-accounts".length);
    const capabilityMatch = suffix.match(/^\/([^/]+)\/capabilities$/);
    if (request.method === "GET" && (suffix === "/capabilities" || capabilityMatch)) {
      if ([...url.searchParams].length) throwError("Unsupported account capability filter", 400);
      const accountId = capabilityMatch ? decodeRecordId(capabilityMatch[1], "Ledger account id") : undefined;
      sendJson(response, 200, await readLedgerAccountCapabilities(getPrisma(), currentUser, accountId, { hasPermission }));
      return;
    }
    const id = suffix && suffix !== "/seed-defaults" ? decodeRecordId(suffix.slice(1), "Ledger account id") : undefined;
    if (request.method === "GET" && suffix !== "/seed-defaults") {
      sendJson(response, 200, await readLedgerAccounts(getPrisma(), id));
      return;
    }
    const action = request.method === "POST" && !suffix ? "create"
      : request.method === "POST" && suffix === "/seed-defaults" ? "seed-defaults"
      : request.method === "PATCH" && id ? "update" : request.method === "DELETE" && id ? "delete" : "";
    if (!action) throwError("Unsupported ledger account operation", 405);
    const result = await writeLedgerAccount(getPrisma(), action, await readJsonBody(request), currentUser,
      requireRequestContext().idempotency, id);
    sendJson(response, result.statusCode, result.body);
    return;
  }

  if (url.pathname === "/api/accounting-settings" || url.pathname.startsWith("/api/accounting-settings/")) {
    requireFeature(currentUser, "accounting");
    requirePermission(currentUser, request.method === "GET" ? "viewAccounting" : "all");
    if (activeStorage.kind !== "postgres") throwError("Accounting settings require PostgreSQL storage", 503);
    if (url.pathname === "/api/accounting-settings/calendar" && request.method === "GET") {
      sendJson(response, 200, await readAccountingCalendar(getPrisma(), url.searchParams));
      return;
    }
    if (url.pathname === "/api/accounting-settings" && request.method === "GET") {
      sendJson(response, 200, await readAccountingSettings(getPrisma()));
      return;
    }
    const action = url.pathname === "/api/accounting-settings" && request.method === "PUT" ? "configure"
      : request.method === "POST" ? url.pathname.slice("/api/accounting-settings/".length) : "";
    if (!["configure", "fiscal-years", "periods", "lock", "policy-versions"].includes(action)) {
      throwError("Unsupported accounting settings operation; reopening is unavailable", 405);
    }
    const result = await writeAccountingSettings(getPrisma(), action, await readJsonBody(request), currentUser,
      requireRequestContext().idempotency);
    sendJson(response, result.statusCode, result.body);
    return;
  }

  if (url.pathname === "/api/bootstrap" && request.method === "GET") {
    enforceRateLimit(request, sensitiveRateLimiter, "bootstrap");
    response.setHeader("Cache-Control", "no-store");
    const data = sanitizeDatabase(requestDatabase(), currentUser);
    const warehouses = SALES_ANALYTICS_ENABLED && activeStorage.kind === "postgres" &&
      canAccessFeature(currentUser, "sales") && canAccessFeature(currentUser, "inventory") && hasPermission(currentUser, "sales")
      ? await getPrisma().$queryRaw`SELECT id, name FROM "SalesAnalyticsWarehouse" WHERE active ORDER BY name, id LIMIT 100` : [];
    sendJson(response, 200, { ...data, salesAnalyticsWarehouses: warehouses });
    return;
  }

  const customerStatementMatch = url.pathname.match(/^\/api\/customers\/([^/]+)\/statement(\.pdf)?$/);
  if (customerStatementMatch && request.method === "GET") {
    enforceRateLimit(request, sensitiveRateLimiter, "customer-statement");
    requireFeature(currentUser, "customerDebts");
    const customerId = decodeRecordId(customerStatementMatch[1], "Customer id");
    const customer = requestDatabase().customers.find((item) => item.id === customerId);
    if (!customer) return sendJson(response, 404, { error: "Customer not found" });

    const authorizedSales = scopedOperationalRecords(requestDatabase().sales, currentUser);
    if (!hasOrganizationWideRecordAccess(currentUser)
      && requestDatabase().sales.some((sale) => sale.customerId === customer.id)
      && !authorizedSales.some((sale) => sale.customerId === customer.id)) {
      throwError("You are not authorized to access this customer statement", 403);
    }
    const authorizedSaleIds = new Set(authorizedSales.map((sale) => sale.id));
    const authorizedPayments = requestDatabase().customerPayments.filter((payment) => authorizedSaleIds.has(payment.saleId));
    const statement = calculateCustomerStatement({
      customer,
      sales: authorizedSales,
      payments: authorizedPayments,
      from: url.searchParams.get("from") || "",
      to: url.searchParams.get("to") || "",
    });

    if (!customerStatementMatch[2]) {
      response.setHeader("Cache-Control", "no-store");
      sendJson(response, 200, { statement: { ...statement, presentation: buildCustomerStatementTemplateLayout(statement, requestDatabase().settings, undefined, { textScale: url.searchParams.get("textScale") ?? 1 }) } });
      return;
    }

    const pdf = await renderCustomerStatementPdf(statement, requestDatabase().settings, { textScale: url.searchParams.get("textScale") ?? 1 });
    const filename = statementFilename(statement);
    response.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Content-Disposition": `attachment; filename="customer-statement.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    });
    response.end(pdf);
    return;
  }

  if (url.pathname === "/api/export" && request.method === "GET") {
    enforceRateLimit(request, sensitiveRateLimiter, "export");
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const data = exportableDatabase(requestDatabase());
    const preflight = classifyHistoricalImport(data);
    if (preflight.state === "unresolved") {
      sendJson(response, 422, {error: "Historical import requires complete invoice and payment evidence", integrity: summarizeHistoricalImport(preflight)});
      return;
    }
    const payload = createSignedBackup(data, BACKUP_SIGNING_KEY);
    addAudit(currentUser, "backup:export", "Signed backup exported");
    await saveDatabase(requestDatabase());
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="AlnawaaERP-backup-${dateOnly()}.json"`,
      "Cache-Control": "no-store",
    });
    response.end(JSON.stringify(payload, null, 2));
    return;
  }

  if (url.pathname === "/api/import" && request.method === "POST") {
    enforceRateLimit(request, sensitiveRateLimiter, "import");
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const body = await readJsonBody(request, { maxBytes: MAX_IMPORT_BODY_BYTES });
    assertAllowedKeys(body, ["backup", "confirmation", "currentPassword"]);
    requireDestructiveRestoreAuthorization(body, currentUser, "RESTORE");
    replayIdempotentRequest(currentUser);
    const verifiedBackup = verifySignedBackup(body.backup, BACKUP_SIGNING_KEY);
    const preflight = classifyHistoricalImport(verifiedBackup);
    if (preflight.state === "unresolved") {
      sendJson(response, 422, { error: "Historical import requires complete invoice and payment evidence", integrity: summarizeHistoricalImport(preflight) });
      return;
    }
    const restored = importedDatabase(preflight.snapshot, requestDatabase());
    createSafetyBackup("before-import", requestDatabase());
    addAuditTo(restored, currentUser, "backup:import", "Signed backup restored");
    await saveDatabase(restored, {
      allowDestructiveFinancialHistoryReplace: true,
      sessionChanges: { revokeAllExceptTokenHash: sessionTokenHash(currentSession.token) },
    });
    sendJson(response, 200, sanitizeDatabase(restored, currentUser));
    return;
  }

  if (url.pathname === "/api/reset" && request.method === "POST") {
    enforceRateLimit(request, sensitiveRateLimiter, "reset");
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const body = await readJsonBody(request, { maxBytes: 32_768 });
    assertAllowedKeys(body, ["confirmation", "currentPassword"]);
    requireDestructiveRestoreAuthorization(body, currentUser, "RESET");
    replayIdempotentRequest(currentUser);
    createSafetyBackup("before-reset", requestDatabase());
    const resetDatabase = emptyDatabaseForReset(currentUser);
    addAuditTo(resetDatabase, currentUser, "system:reset", "Empty system reset after safety backup");
    await saveDatabase(resetDatabase, {
      allowDestructiveFinancialHistoryReplace: true,
      sessionChanges: { revokeAllExceptTokenHash: sessionTokenHash(currentSession.token) },
    });
    sendJson(response, 200, sanitizeDatabase(resetDatabase, currentUser));
    return;
  }

  if (url.pathname === "/api/medicines" && request.method === "POST") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    requirePermission(currentUser, "managePricing");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "sku", "category", "batch", "productionDate", "supplierId", "location", "stock", "reorderLevel", "cost", "price", "expiry"]);
    const medicine = normalizeMedicine(body);
    requestDatabase().medicines.push(medicine);
    addAudit(currentUser, "medicine:create", medicine.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { medicine });
    return;
  }

  const medicineMatch = url.pathname.match(/^\/api\/medicines\/([^/]+)$/);
  if (medicineMatch && request.method === "PUT") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    replayIdempotentRequest(currentUser);
    const existing = requestDatabase().medicines.find((item) => item.id === decodeRecordId(medicineMatch[1], "Medicine id"));
    if (!existing) return sendJson(response, 404, { error: "Medicine not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "sku", "category", "batch", "productionDate", "supplierId", "location", "stock", "reorderLevel", "cost", "price", "expiry"]);
    if ((optionalMoney(body.cost)) !== existing.cost || (optionalMoney(body.price)) !== existing.price) {
      requirePermission(currentUser, "managePricing");
    }
    Object.assign(existing, normalizeMedicine(body, existing.id, existing.createdAt));
    addAudit(currentUser, "medicine:update", existing.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicine: existing });
    return;
  }

  if (medicineMatch && request.method === "DELETE") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    replayIdempotentRequest(currentUser);
    const medicine = deleteMedicine(decodeRecordId(medicineMatch[1], "Medicine id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicine });
    return;
  }

  if (url.pathname === "/api/suppliers" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "suppliers");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "email", "address", "type"]);
    const supplier = normalizePartner(body, "supplier");
    requestDatabase().suppliers.push(supplier);
    addAudit(currentUser, "supplier:create", supplier.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { supplier });
    return;
  }

  const supplierMatch = url.pathname.match(/^\/api\/suppliers\/([^/]+)$/);
  if (supplierMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "suppliers");
    replayIdempotentRequest(currentUser);
    const supplier = deleteSupplier(decodeRecordId(supplierMatch[1], "Supplier id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { supplier });
    return;
  }

  if (url.pathname === "/api/customers" && request.method === "POST") {
    requireAnyPermission(currentUser, ["partners", "manageCustomers"]);
    requireFeature(currentUser, "customers");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "email", "address", "type", "creditLimit", "medicalRepId"]);
    requireCustomerCreditAuthority(currentUser, null, body);
    const customer = normalizePartner(body, "customer");
    requestDatabase().customers.push(customer);
    addAudit(currentUser, "customer:create", customer.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { customer });
    return;
  }

  const customerMatch = url.pathname.match(/^\/api\/customers\/([^/]+)$/);
  if (customerMatch && request.method === "PUT") {
    requireAnyPermission(currentUser, ["partners", "manageCustomers"]);
    requireFeature(currentUser, "customers");
    replayIdempotentRequest(currentUser);
    const customer = requestDatabase().customers.find((item) => item.id === decodeRecordId(customerMatch[1], "Customer id"));
    if (!customer) return sendJson(response, 404, { error: "Customer not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "email", "address", "type", "creditLimit", "medicalRepId"]);
    requireCustomerCreditAuthority(currentUser, customer, body);
    Object.assign(customer, normalizePartner(body, "customer", customer));
    for (const receipt of requestDatabase().deliveryReceipts.filter((item) => item.customerId === customer.id)) {
      receipt.customerName = customer.name;
      receipt.customerType = customer.type || receipt.customerType || "Customer";
    }
    addAudit(currentUser, "customer:update", customer.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { customer });
    return;
  }

  if (customerMatch && request.method === "DELETE") {
    requireAnyPermission(currentUser, ["partners", "manageCustomers"]);
    requireFeature(currentUser, "customers");
    replayIdempotentRequest(currentUser);
    const customer = deleteCustomer(decodeRecordId(customerMatch[1], "Customer id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { customer });
    return;
  }

  if (url.pathname === "/api/medical-reps" && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    sendJson(response, 200, { medicalReps: requestDatabase().medicalReps });
    return;
  }

  if (url.pathname === "/api/medical-reps" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "territory", "customerIds"]);
    const customerIds = validatedMedicalRepCustomerIds(body.customerIds || []);
    const medicalRep = normalizeMedicalRep(body);
    requestDatabase().medicalReps.push(medicalRep);
    assignCustomersToMedicalRep(medicalRep.id, customerIds);
    addAudit(currentUser, "medical-rep:create", medicalRep.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { medicalRep });
    return;
  }

  const medicalRepCustomerMatch = url.pathname.match(/^\/api\/medical-reps\/([^/]+)\/customers\/([^/]+)$/);
  if (medicalRepCustomerMatch && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    replayIdempotentRequest(currentUser);
    const medicalRep = requireMedicalRep(decodeRecordId(medicalRepCustomerMatch[1], "Medical rep id"));
    const customer = requireCustomer(decodeRecordId(medicalRepCustomerMatch[2], "Customer id"));
    customer.medicalRepId = medicalRep.id;
    addAudit(currentUser, "medical-rep:assign-customer", `${medicalRep.name}: ${customer.name}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicalRep, customer });
    return;
  }

  if (medicalRepCustomerMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    replayIdempotentRequest(currentUser);
    const medicalRep = requireMedicalRep(decodeRecordId(medicalRepCustomerMatch[1], "Medical rep id"));
    const customer = requireCustomer(decodeRecordId(medicalRepCustomerMatch[2], "Customer id"));
    if (customer.medicalRepId === medicalRep.id) customer.medicalRepId = "";
    addAudit(currentUser, "medical-rep:remove-customer", `${medicalRep.name}: ${customer.name}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicalRep, customer });
    return;
  }

  const medicalRepMatch = url.pathname.match(/^\/api\/medical-reps\/([^/]+)$/);
  if (medicalRepMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    replayIdempotentRequest(currentUser);
    const medicalRep = requireMedicalRep(decodeRecordId(medicalRepMatch[1], "Medical rep id"));
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "territory", "customerIds"]);
    const customerIds = Array.isArray(body.customerIds) ? validatedMedicalRepCustomerIds(body.customerIds) : null;
    Object.assign(medicalRep, normalizeMedicalRep(body, medicalRep));
    if (customerIds) assignCustomersToMedicalRep(medicalRep.id, customerIds);
    addAudit(currentUser, "medical-rep:update", medicalRep.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicalRep });
    return;
  }

  if (medicalRepMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    replayIdempotentRequest(currentUser);
    const medicalRep = deleteMedicalRep(decodeRecordId(medicalRepMatch[1], "Medical rep id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { medicalRep });
    return;
  }

  if (url.pathname === "/api/partners" && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    sendJson(response, 200, {
      partners: requestDatabase().partners,
      partnerProductLinks: requestDatabase().partnerProductLinks,
    });
    return;
  }

  if (url.pathname === "/api/partners" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name"]);
    const partner = normalizeProfitPartner(body);
    ensureUniqueProfitPartnerName(partner.name);
    requestDatabase().partners.push(partner);
    addAudit(currentUser, "partner:create", partner.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { partner });
    return;
  }

  const profitPartnerMatch = url.pathname.match(/^\/api\/partners\/([^/]+)$/);
  if (profitPartnerMatch && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = requestDatabase().partners.find((item) => item.id === decodeRecordId(profitPartnerMatch[1], "Partner id"));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    sendJson(response, 200, {
      partner,
      partnerProductLinks: requestDatabase().partnerProductLinks.filter((link) => link.partnerId === partner.id),
    });
    return;
  }

  if (profitPartnerMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const partner = requestDatabase().partners.find((item) => item.id === decodeRecordId(profitPartnerMatch[1], "Partner id"));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name"]);
    const updatedPartner = normalizeProfitPartner(body, partner);
    ensureUniqueProfitPartnerName(updatedPartner.name, partner.id);
    Object.assign(partner, updatedPartner);
    addAudit(currentUser, "partner:update", partner.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { partner });
    return;
  }

  if (profitPartnerMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const result = deleteProfitPartner(decodeRecordId(profitPartnerMatch[1], "Partner id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, result);
    return;
  }

  const partnerProductLinksMatch = url.pathname.match(/^\/api\/partners\/([^/]+)\/product-links$/);
  if (partnerProductLinksMatch && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const partner = requestDatabase().partners.find((item) => item.id === decodeRecordId(partnerProductLinksMatch[1], "Partner id"));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["medicineId", "percentage"]);
    const link = normalizePartnerProductLink(body, partner.id);
    requestDatabase().partnerProductLinks.push(link);
    addAudit(currentUser, "partner-product-link:create", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { link });
    return;
  }

  const partnerProductLinkMatch = url.pathname.match(/^\/api\/partners\/([^/]+)\/product-links\/([^/]+)$/);
  if (partnerProductLinkMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const partner = requestDatabase().partners.find((item) => item.id === decodeRecordId(partnerProductLinkMatch[1], "Partner id"));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const link = requestDatabase().partnerProductLinks.find((item) => item.id === decodeRecordId(partnerProductLinkMatch[2], "Product link id") && item.partnerId === partner.id);
    if (!link) return sendJson(response, 404, { error: "Partner product link not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["medicineId", "percentage"]);
    Object.assign(link, normalizePartnerProductLink(body, partner.id, link));
    addAudit(currentUser, "partner-product-link:update", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { link });
    return;
  }

  if (partnerProductLinkMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    replayIdempotentRequest(currentUser);
    const partner = requestDatabase().partners.find((item) => item.id === decodeRecordId(partnerProductLinkMatch[1], "Partner id"));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const index = requestDatabase().partnerProductLinks.findIndex((item) => item.id === decodeRecordId(partnerProductLinkMatch[2], "Product link id") && item.partnerId === partner.id);
    if (index === -1) return sendJson(response, 404, { error: "Partner product link not found" });
    const [link] = requestDatabase().partnerProductLinks.splice(index, 1);
    addAudit(currentUser, "partner-product-link:delete", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { link });
    return;
  }

  if (url.pathname === "/api/vendors" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "type", "notes"]);
    const vendor = normalizeVendor(body);
    ensureUniqueVendorName(vendor.name);
    requestDatabase().vendors.push(vendor);
    addAudit(currentUser, "vendor:create", vendor.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { vendor });
    return;
  }

  const vendorMatch = url.pathname.match(/^\/api\/vendors\/([^/]+)$/);
  if (vendorMatch && request.method === "PUT") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    replayIdempotentRequest(currentUser);
    const vendor = requestDatabase().vendors.find((item) => item.id === decodeRecordId(vendorMatch[1], "Vendor id"));
    if (!vendor) return sendJson(response, 404, { error: "Vendor not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "phone", "type", "notes"]);
    const updatedVendor = normalizeVendor(body, vendor);
    ensureUniqueVendorName(updatedVendor.name, vendor.id);
    Object.assign(vendor, updatedVendor);
    addAudit(currentUser, "vendor:update", vendor.name);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { vendor });
    return;
  }

  if (vendorMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    replayIdempotentRequest(currentUser);
    const result = deleteVendor(decodeRecordId(vendorMatch[1], "Vendor id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, result);
    return;
  }

  if (url.pathname === "/api/users" && request.method === "POST") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "users");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "email", "role", "status", "password"]);
    if (!body.name || !body.email || !body.role || !body.password) {
      return sendJson(response, 400, { error: "Name, email, role, and password are required" });
    }
    if (!isOperationalRole(body.role)) return sendJson(response, 400, { error: "Invalid role" });
    if (body.status !== undefined && body.status !== "Active" && body.status !== "Suspended") return sendJson(response, 400, { error: "Invalid user status" });
    if (requestDatabase().users.some((user) => user.email.toLowerCase() === String(body.email).toLowerCase())) {
      return sendJson(response, 409, { error: "A user with this email already exists" });
    }
    const user = createUser({
      name: cleanText(body.name),
      email: assertEmail(body.email),
      role: body.role,
      status: body.status === "Suspended" ? "Suspended" : "Active",
      password: String(body.password),
    });
    requestDatabase().users.push(user);
    addAudit(currentUser, "user:create", user.email);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { user: sanitizeUser(user) });
    return;
  }

  const userMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch && request.method === "DELETE") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "users");
    replayIdempotentRequest(currentUser);
    const targetId = decodeRecordId(userMatch[1], "User id");
    const targetIndex = requestDatabase().users.findIndex((user) => user.id === targetId);
    if (targetIndex === -1) return sendJson(response, 404, { error: "User not found" });

    const targetUser = requestDatabase().users[targetIndex];
    if (targetUser.id === currentUser.id) {
      return sendJson(response, 400, { error: "You cannot delete the account you are currently using" });
    }

    const activeAdminCount = requestDatabase().users.filter((user) => user.role === "Admin" && user.status === "Active" && hasUsableCredentials(user)).length;
    if (targetUser.role === "Admin" && targetUser.status === "Active" && activeAdminCount <= 1) {
      return sendJson(response, 400, { error: "At least one admin account must remain" });
    }

    requestDatabase().users.splice(targetIndex, 1);
    addAudit(currentUser, "user:delete", targetUser.email);
    await saveDatabase(requestDatabase(), { sessionChanges: { revokeUserId: targetUser.id } });
    sendJson(response, 200, { user: sanitizeUser(targetUser) });
    return;
  }

  if (url.pathname === "/api/purchases" && request.method === "POST") {
    requirePermission(currentUser, "purchases");
    requireFeature(currentUser, "purchases");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["supplierId", "medicineId", "quantity", "unitCost", "date", "paidAmount", "initialPaymentDate", "paymentMethod", "accountId", "invoiceNumber"]);
    const purchase = createPurchase(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { purchase });
    return;
  }

  const purchaseMatch = url.pathname.match(/^\/api\/purchases\/([^/]+)$/);
  if (purchaseMatch && request.method === "DELETE") {
    requirePermission(currentUser, "purchases");
    requireFeature(currentUser, "purchases");
    replayIdempotentRequest(currentUser);
    const purchase = deletePurchase(decodeRecordId(purchaseMatch[1], "Purchase id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { purchase });
    return;
  }

  const purchasePaymentMatch = url.pathname.match(/^\/api\/purchases\/([^/]+)\/payments$/);
  if (purchasePaymentMatch && request.method === "POST") {
    requirePermission(currentUser, "manageAccounting");
    requireAnyFeature(currentUser, ["purchases", "accounting"]);
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["amount", "date", "method", "accountId", "notes"]);
    const payment = createSupplierPayment(decodeRecordId(purchasePaymentMatch[1], "Purchase id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { payment });
    return;
  }

  const supplierPaymentMatch = url.pathname.match(/^\/api\/supplier-payments\/([^/]+)$/);
  if (supplierPaymentMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageAccounting");
    requireAnyFeature(currentUser, ["purchases", "accounting"]);
    replayIdempotentRequest(currentUser);
    const payment = deleteSupplierPayment(decodeRecordId(supplierPaymentMatch[1], "Supplier payment id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { payment });
    return;
  }

  if (url.pathname === "/api/sales" && request.method === "POST") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "sales");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["customerId", "date", "dueDate", "paymentMethod", "items", "bonusItems", "deliveryStatus", "allowExpiredOverride", "notes", "initialPaymentAmount", "initialPaymentDate", "initialPaymentMethod", "accountId", "representativeId", "warehouseLines"]);
    const postgres = activeStorage.kind === "postgres";
    if (Object.hasOwn(body, "representativeId") && !SALES_ANALYTICS_ENABLED) throwError("Sales analytics unavailable", 404);
    if (Object.hasOwn(body, "warehouseLines")) {
      if (!SALES_ANALYTICS_ENABLED || !postgres) throwError("Sales analytics unavailable", 404);
      requireFeature(currentUser, "inventory");
    }
    const attribution = readSaleAttributionSelection(body, { postgres,
      maySelectRep: canAccessFeature(currentUser, "medicalReps"), reps: requestDatabase().medicalReps });
    const result = createSale(body, currentUser);
    const warehouseLines = validateWarehouseLines(body.warehouseLines, result.sale);
    const salesAnalyticsAttribution = postgres && SALES_ANALYTICS_ENABLED ? { saleId: result.sale.id, actorId: currentUser.id,
      representativeId: attribution?.representativeId ?? null, warehouseLines } : undefined;
    await saveDatabase(requestDatabase(), { invoiceCreationSources: result.creationSources, salesAnalyticsAttribution });
    sendJson(response, 201, sanitizeSaleResponse({ sale: result.sale, creditLimitWarning: result.creditLimitWarning }, currentUser));
    return;
  }

  const saleMatch = url.pathname.match(/^\/api\/sales\/([^/]+)$/);
  if (saleMatch && request.method === "PUT") {
    requirePermission(currentUser, "sales");
    requireAnyFeature(currentUser, ["sales", "invoices"]);
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["customerId", "date", "dueDate", "paymentMethod", "items", "bonusItems", "deliveryStatus", "allowExpiredOverride", "notes", "representativeId"]);
    readSaleAttributionSelection(body, { editing: true });
    const result = updateSale(decodeRecordId(saleMatch[1], "Sale id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, sanitizeSaleResponse(result, currentUser));
    return;
  }

  if (saleMatch && request.method === "DELETE") {
    requirePermission(currentUser, "sales");
    requireAnyFeature(currentUser, ["sales", "invoices"]);
    replayIdempotentRequest(currentUser);
    const sale = deleteSale(decodeRecordId(saleMatch[1], "Sale id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, sanitizeSaleResponse({ sale }, currentUser));
    return;
  }

  const saleBonusMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/bonus-items\/(\d+)$/);
  if (saleBonusMatch && request.method === "PUT") {
    requirePermission(currentUser, "reports");
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "reports");
    requireFeature(currentUser, "sales");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["invoiceId", "customerId", "medicineId", "quantity", "date"]);
    const result = updateSaleBonusItem(
      decodeRecordId(saleBonusMatch[1], "Sale id"),
      Number(saleBonusMatch[2]),
      body,
      currentUser,
    );
    await saveDatabase(requestDatabase());
    sendJson(response, 200, sanitizeSaleResponse(result, currentUser));
    return;
  }

  if (saleBonusMatch && request.method === "DELETE") {
    requirePermission(currentUser, "reports");
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "reports");
    requireFeature(currentUser, "sales");
    replayIdempotentRequest(currentUser);
    const result = deleteSaleBonusItem(
      decodeRecordId(saleBonusMatch[1], "Sale id"),
      Number(saleBonusMatch[2]),
      currentUser,
    );
    await saveDatabase(requestDatabase());
    sendJson(response, 200, sanitizeSaleResponse(result, currentUser));
    return;
  }

  const paymentMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/payments$/);
  if (paymentMatch && request.method === "POST") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireAnyFeature(currentUser, ["invoices", "customerDebts"]);
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["amount", "date", "method", "accountId", "notes"]);
    const payment = createCustomerPayment(decodeRecordId(paymentMatch[1], "Sale id"), body, currentUser);
    await saveDatabase(requestDatabase(), { invoiceCreationSources: [{ kind: "customer-payment", id: payment.id }] });
    sendJson(response, 201, { payment });
    return;
  }

  const customerPaymentMatch = url.pathname.match(/^\/api\/customer-payments\/([^/]+)$/);
  if (customerPaymentMatch && request.method === "DELETE") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireAnyFeature(currentUser, ["invoices", "customerDebts"]);
    replayIdempotentRequest(currentUser);
    const payment = deleteCustomerPayment(decodeRecordId(customerPaymentMatch[1], "Payment id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { payment });
    return;
  }

  const deliveryMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/delivery-receipts$/);
  if (deliveryMatch && request.method === "POST") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "invoices");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["date", "customerType", "receiverName", "receiverPhone", "deliveryPerson", "notes"]);
    const receipt = createDeliveryReceipt(decodeRecordId(deliveryMatch[1], "Sale id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { receipt });
    return;
  }

  const deliveryReceiptMatch = url.pathname.match(/^\/api\/delivery-receipts\/([^/]+)$/);
  if (deliveryReceiptMatch && request.method === "DELETE") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "invoices");
    replayIdempotentRequest(currentUser);
    const receipt = deleteDeliveryReceipt(decodeRecordId(deliveryReceiptMatch[1], "Delivery receipt id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { receipt });
    return;
  }

  const legacyPaymentMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/payment$/);
  if (legacyPaymentMatch && request.method === "PATCH") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireFeature(currentUser, "invoices");
    replayIdempotentRequest(currentUser);
    const sale = requestDatabase().sales.find((item) => item.id === decodeRecordId(legacyPaymentMatch[1], "Sale id"));
    if (!sale) return sendJson(response, 404, { error: "Invoice not found" });
    requireOperationalRecordAccess(currentUser, sale, "invoice");
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["paymentStatus"]);
    /** @type {import("./lib/backend-contracts").InvoiceCreationSource[]} */
    const creationSources = [];
    if (body.paymentStatus === "Paid" && remainingBalance(sale) > 0) {
      const payment = createCustomerPayment(sale.id, {
        amount: remainingBalance(sale),
        method: "Cash",
        accountId: defaultCashAccount().id,
        notes: "Marked paid from invoice",
      }, currentUser);
      creationSources.push({ kind: "customer-payment", id: payment.id });
    } else {
      recalculateSalePaymentStatus(sale);
    }
    addAudit(currentUser, "payment:update", `${sale.invoiceNumber} -> ${sale.paymentStatus}`);
    await saveDatabase(requestDatabase(), { invoiceCreationSources: creationSources });
    sendJson(response, 200, sanitizeSaleResponse({ sale }, currentUser));
    return;
  }

  if (url.pathname === "/api/expenses" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "expenses");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["date", "vendorId", "description", "amount", "method", "accountId", "notes", "expense_type", "reason"]);
    const expense = createExpense(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { expense });
    return;
  }

  const expenseMatch = url.pathname.match(/^\/api\/expenses\/([^/]+)$/);
  if (expenseMatch && request.method === "PUT") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "expenses");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["date", "vendorId", "description", "amount", "method", "accountId", "notes", "expense_type", "reason"]);
    await assertExpenseAccountingMutable(decodeRecordId(expenseMatch[1], "Expense id"));
    const expense = updateExpense(decodeRecordId(expenseMatch[1], "Expense id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { expense });
    return;
  }
  if (expenseMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "expenses");
    replayIdempotentRequest(currentUser);
    await assertExpenseAccountingMutable(decodeRecordId(expenseMatch[1], "Expense id"));
    const expense = deleteExpense(decodeRecordId(expenseMatch[1], "Expense id"), currentUser, { reason: await readVoidReason(request) });
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { expense });
    return;
  }

  if (url.pathname === "/api/salaries" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "payroll");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["employeeName", "month", "baseSalary", "deductions", "bonuses", "advances", "netPaidAmount", "accountId", "notes"]);
    const salary = createSalaryPayment(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { salary });
    return;
  }

  const salaryMatch = url.pathname.match(/^\/api\/salaries\/([^/]+)$/);
  if (salaryMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "payroll");
    replayIdempotentRequest(currentUser);
    const salary = deleteSalaryPayment(decodeRecordId(salaryMatch[1], "Salary id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { salary });
    return;
  }

  if (url.pathname === "/api/withdrawals" && request.method === "POST") {
    requirePermission(currentUser, "manageAccounting");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["date", "type", "amount", "withdrawnBy", "accountId", "reason", "notes"]);
    const withdrawal = createWithdrawal(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { withdrawal });
    return;
  }

  const withdrawalMatch = url.pathname.match(/^\/api\/withdrawals\/([^/]+)$/);
  if (withdrawalMatch && request.method === "PUT") {
    requirePermission(currentUser, "manageAccounting");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["date", "type", "amount", "withdrawnBy", "accountId", "reason", "notes"]);
    const withdrawal = updateWithdrawal(decodeRecordId(withdrawalMatch[1], "Withdrawal id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { withdrawal });
    return;
  }
  if (withdrawalMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageAccounting");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const withdrawal = deleteWithdrawal(decodeRecordId(withdrawalMatch[1], "Withdrawal id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { withdrawal });
    return;
  }

  if (url.pathname === "/api/bank-accounts" && request.method === "POST") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["name", "type", "openingBalance"]);
    const account = createBankAccount(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { account });
    return;
  }

  const bankAccountMatch = url.pathname.match(/^\/api\/bank-accounts\/([^/]+)$/);
  if (bankAccountMatch && request.method === "PATCH") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["adjustmentAmount", "reason", "date"]);
    const account = adjustBankAccount(decodeRecordId(bankAccountMatch[1], "Bank account id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { account });
    return;
  }

  if (bankAccountMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const account = deleteBankAccount(decodeRecordId(bankAccountMatch[1], "Bank account id"), currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { account });
    return;
  }

  if (url.pathname === "/api/internal-transfers" && request.method === "POST") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["fromAccountId", "toAccountId", "amount", "date", "notes"]);
    const transfer = createInternalTransfer(body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 201, { transfer });
    return;
  }

  const internalTransferMatch = url.pathname.match(/^\/api\/internal-transfers\/([^/]+)$/);
  if (internalTransferMatch && request.method === "PUT") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["fromAccountId", "toAccountId", "amount", "date", "notes"]);
    const transfer = updateInternalTransfer(decodeRecordId(internalTransferMatch[1], "Transfer id"), body, currentUser);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { transfer });
    return;
  }
  if (internalTransferMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    replayIdempotentRequest(currentUser);
    const transfer = deleteInternalTransfer(decodeRecordId(internalTransferMatch[1], "Transfer id"), currentUser, await readVoidReason(request));
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { transfer });
    return;
  }

  const moduleMatch = url.pathname.match(/^\/api\/modules\/([^/]+)$/);
  if (moduleMatch && request.method === "PATCH") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    replayIdempotentRequest(currentUser);
    const key = cleanText(moduleMatch[1]);
    if (!(key in requestDatabase().modules)) return sendJson(response, 404, { error: "Module not found" });
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["enabled"]);
    if (typeof body.enabled !== "boolean") return sendJson(response, 400, { error: "Enabled must be a boolean" });
    requestDatabase().modules[key] = Boolean(body.enabled);
    addAudit(currentUser, "module:update", `${key} ${requestDatabase().modules[key] ? "on" : "off"}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, { modules: requestDatabase().modules });
    return;
  }

  if (url.pathname === "/api/feature-visibility" && request.method === "PATCH") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    replayIdempotentRequest(currentUser);
    const body = await readJsonBody(request);
    assertAllowedKeys(body, ["role", "hiddenFeatures"]);
    const role = cleanText(body.role || "");
    if (!isOperationalRole(role)) return sendJson(response, 400, { error: "Invalid role" });
    if (role === "Admin") return sendJson(response, 400, { error: "Admin features cannot be hidden" });
    if (!Array.isArray(body.hiddenFeatures) || body.hiddenFeatures.length > featureKeys.length) return sendJson(response, 400, { error: "Invalid feature visibility list" });
    const hiddenFeatures = body.hiddenFeatures;
    if (!hiddenFeatures.every((feature) => typeof feature === "string")) return sendJson(response, 400, { error: "Invalid feature visibility list" });
    requestDatabase().featureVisibility[role] = [...new Set(hiddenFeatures.filter((feature) => featureKeys.includes(feature) && feature !== "dashboard"))];
    addAudit(currentUser, "feature-visibility:update", `${role}: ${requestDatabase().featureVisibility[role].join(", ") || "all default"}`);
    await saveDatabase(requestDatabase());
    sendJson(response, 200, {
      featureVisibility: requestDatabase().featureVisibility,
      roleFeatureDefaults: roleFeatureDefaults(),
    });
    return;
  }

  // Route validation precedes the durable idempotency reservation.
  sendJson(response, 404, { error: "API route not found" });
}

/** @param {string} requestPath @param {ServerResponse} response */
function serveStatic(requestPath, response) {
  let safePath;
  try {
    safePath = requestPath === "/" ? "/index.html" : decodeURIComponent(requestPath);
  } catch {
    sendJson(response, 400, { error: "Invalid request path" });
    return;
  }
  if (safePath.includes("\\") || safePath.includes("\0")) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }
  const filePath = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    if (safePath.startsWith("/assets/") || safePath.startsWith("/fonts/")) {
      sendJson(response, 404, { error: "Asset not found" });
      return;
    }
    const indexPath = path.join(PUBLIC_DIR, "index.html");
    response.writeHead(200, { "Content-Type": mimeTypes[".html"] });
    response.end(fs.readFileSync(indexPath));
    return;
  }

  const ext = path.extname(filePath);
  response.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  response.end(fs.readFileSync(filePath));
}

async function loadDatabase() {
  if (!process.env.DATABASE_URL) {
    activeStorage = { kind: "json" };
    console.log("DATABASE_URL is not set. Using JSON storage.");
    return loadJsonDatabase();
  }

  try {
    const prisma = getPrisma();
    const postgresStorage = createPostgresStore(prisma);
    if (!(await postgresStorage.isReady())) {
      if (process.env.ALNAWAA_ALLOW_JSON_FALLBACK === "true") {
        activeStorage = { kind: "json" };
        console.warn("PostgreSQL import is not validated; explicitly using JSON fallback.");
        return loadJsonDatabase();
      }
      throw new Error("PostgreSQL import is not validated. Set ALNAWAA_ALLOW_JSON_FALLBACK=true only for an intentional local fallback.");
    }

    const postgresDb = await postgresStorage.loadDatabase();
    activeStorage = postgresStorage;
    console.log("PostgreSQL import marker is valid. Using PostgreSQL storage.");
    return postgresDb;
  } catch (error) {
    if (process.env.ALNAWAA_ALLOW_JSON_FALLBACK === "true") {
      activeStorage = { kind: "json" };
      logError("postgres_unavailable_using_explicit_json_fallback", error);
      return loadJsonDatabase();
    }
    throw error;
  }
}

function loadJsonDatabase() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const fresh = initialDatabase();
    saveJsonDatabase(fresh);
    return fresh;
  }

  try {
    const loaded = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    validateLegacySnapshot(loaded);
    assertSafeJson(loaded);
    const prepared = preparePostgresHistoricalImport(loaded);
    const snapshot = migrateDatabase(prepared.snapshot);
    if (prepared.evidence.length) {
      validateImportedDatabase(snapshot);
      historicalJsonReadOnly = true;
    }
    return snapshot;
  } catch (error) {
    throw new Error(`Failed to read database.json without modifying it: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

/**
 * @param {Record<string, unknown>} value
 * @returns {asserts value is (JsonObject & {settings: JsonObject})}
 */
function validateSerializedSnapshot(value) {
  assertPlainObject(value.settings, "The persistence snapshot is missing its settings.");
  assertSafeJson(value);
}

/** @param {OperationalState} nextDb @param {Omit<PersistenceOptions, "idempotency">} [options] */
async function saveDatabase(nextDb, options = {}) {
  if (historicalJsonReadOnly) throwError("Historical cost evidence requires read-only inspection", 409);
  migrateDatabase(nextDb);
  updateAccountBalances(nextDb);
  const snapshot = assertPlainObject(JSON.parse(JSON.stringify(nextDb)));
  validateSerializedSnapshot(snapshot);
  const requestContext = requestContextStorage.getStore();
  if (activeStorage.kind === "postgres" && requestContext?.idempotency) {
    if (requestContext.stagedWrite) throw new Error("An idempotent request may commit only one database mutation.");
    requestContext.stagedWrite = {
      snapshot,
      nextDb,
      base: requestContext.persistenceBase ?? persistedDb,
      options: {
        ...options,
        idempotency: {
          ...requestContext.idempotency,
          requestHash: canonicalRequestBodyHash(requestContext.request),
        },
      },
    };
    return;
  }
  const write = async () => {
    if (activeStorage.kind === "postgres") {
      const result = await activeStorage.saveDatabase(snapshot, requestContext?.persistenceBase ?? persistedDb, options);
      snapshot.settings.storageRevision = result.storageRevision;
      nextDb.settings.storageRevision = result.storageRevision;
      if (result.storageRevision >= persistedDb.settings.storageRevision) persistedDb = snapshot;
      return result;
    }
    saveJsonDatabase(snapshot);
    persistedDb = snapshot;
    applyLocalSessionChanges(options.sessionChanges);
  };
  const queued = saveQueue.then(write, write);
  saveQueue = queued.then(() => {}, () => {});
  await queued;
}

function saveJsonDatabase(nextDb) {
  migrateDatabase(nextDb);
  updateAccountBalances(nextDb);
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const temporaryPath = `${DB_PATH}.${process.pid}.${crypto.randomBytes(8).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(nextDb, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(temporaryPath, DB_PATH);
    try { fs.chmodSync(DB_PATH, 0o600); } catch { /* file mode is best effort on Windows */ }
  } finally {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
  }
}

/** @param {unknown} input @param {OperationalState} previousDb */
function importedDatabase(input, previousDb) {
  const source = assertPlainObject(input, "Backup file must contain a JSON object");
  assertSafeJson(source);
  validateLegacySnapshot(source);
  const requiredArrays = ["suppliers", "customers", "medicines", "purchases", "sales"];
  const missingKey = requiredArrays.find((key) => !Array.isArray(source[key]));
  if (!source.settings || typeof source.settings !== "object" || missingKey) {
    throwError("This file does not look like an AlnawaaERP backup", 400);
  }
  for (const [key, value] of Object.entries(source)) {
    if (Array.isArray(value) && value.length > MAX_COLLECTION_LENGTH) throwError(`Backup collection ${key} is too large`, 413);
  }
  const nextDb = migrateDatabase(JSON.parse(JSON.stringify(source)));
  validateImportedDatabase(nextDb);
  // Authentication and authorization policy are never restored from a data backup.
  nextDb.users = previousDb.users.map((user) => ({ ...user }));
  nextDb.featureVisibility = JSON.parse(JSON.stringify(previousDb.featureVisibility));
  nextDb.modules = JSON.parse(JSON.stringify(previousDb.modules));
  nextDb.auditLogs = previousDb.auditLogs.map((entry) => ({ ...entry }));
  // Restore is a controlled replacement of operational data, never a way to
  // rewind the append-only financial void ledger to an earlier backup.
  nextDb.financialVoids = previousDb.financialVoids.map((entry) => ({ ...entry }));
  if (!nextDb.users.some((user) => user.role === "Admin" && user.status === "Active" && hasUsableCredentials(user))) {
    throwError("The current system must retain an active administrator", 409);
  }
  return nextDb;
}

/** @param {JsonObject} body @param {unknown} currentUser @param {string} confirmation */
function requireDestructiveRestoreAuthorization(body, currentUser, confirmation) {
  if (IS_PRODUCTION && process.env.ALNAWAA_ENABLE_DESTRUCTIVE_RESTORE !== "true") {
    throwError("Destructive restore is disabled in production. Enable it only for a controlled maintenance window.", 403);
  }
  if (body.confirmation !== confirmation) throwError(`${confirmation} confirmation is required`, 400);
  if (!verifyPassword(String(body.currentPassword || ""), currentUser)) {
    throwError("Current administrator password is required", 401);
  }
}

function exportableDatabase(source) {
  const exported = JSON.parse(JSON.stringify(source));
  exported.users = (source.users || []).map(sanitizeUser);
  exported.auditLogs = [];
  delete exported.featureVisibility;
  return exported;
}

function createSafetyBackup(reason, source) {
  if (!/^[a-z-]{3,40}$/.test(reason)) throw new Error("Invalid safety-backup reason");
  fs.mkdirSync(SAFETY_BACKUP_DIR, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(SAFETY_BACKUP_DIR, 0o700); } catch { /* best effort */ }
  const filename = `${new Date().toISOString().replace(/[:.]/g, "-")}-${reason}.json`;
  const filePath = path.join(SAFETY_BACKUP_DIR, filename);
  const descriptor = fs.openSync(filePath, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, JSON.stringify(exportableDatabase(source), null, 2), "utf8");
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  addAudit({ id: "system", name: "System" }, "backup:safety-copy", filename);
  return filePath;
}

function emptyDatabaseForReset(currentUser) {
  const empty = initialDatabase();
  empty.settings = JSON.parse(JSON.stringify(requestDatabase().settings));
  empty.modules = JSON.parse(JSON.stringify(requestDatabase().modules));
  empty.featureVisibility = JSON.parse(JSON.stringify(requestDatabase().featureVisibility));
  empty.users = requestDatabase().users.map((user) => ({ ...user }));
  empty.auditLogs = requestDatabase().auditLogs.map((entry) => ({ ...entry }));
  if (!empty.users.some((user) => user.id === currentUser.id)) throwError("Current account cannot be preserved", 409);
  return empty;
}

function validateImportedDatabase(source) {
  const collections = ["suppliers", "customers", "medicalReps", "partners", "partnerProductLinks", "medicines", "purchases", "sales", "customerPayments", "deliveryReceipts", "supplierPayments", "vendors", "expenses", "salaryPayments", "withdrawals", "bankAccounts", "accountTransactions", "internalTransfers"];
  const ids = new Set();
  for (const key of collections) {
    const records = source[key] || [];
    if (!Array.isArray(records) || records.length > MAX_COLLECTION_LENGTH) throwError(`Backup collection ${key} is invalid`, 400);
    for (const record of records) {
      assertPlainObject(record, `Backup ${key} record is invalid`);
      assertRecordId(record.id, `Backup ${key} id`);
      if (ids.has(record.id)) throwError("Backup contains duplicate record ids", 400);
      ids.add(record.id);
    }
  }
  const medicineIds = new Set(source.medicines.map((item) => item.id));
  const customerIds = new Set(source.customers.map((item) => item.id));
  const supplierIds = new Set(source.suppliers.map((item) => item.id));
  for (const medicine of source.medicines) {
    if (!supplierIds.has(medicine.supplierId)) throwError("Backup medicine references an unknown supplier", 400);
  }
  for (const sale of source.sales) {
    if (!customerIds.has(sale.customerId) || !Array.isArray(sale.items) || sale.items.length > 100) throwError("Backup sale is invalid", 400);
    for (const item of [...sale.items, ...(sale.bonusItems || [])]) {
      if (!medicineIds.has(item.medicineId) || !positiveNumber(item.quantity)) throwError("Backup sale item is invalid", 400);
    }
  }
  const referenceErrors = validateReferences(source);
  const duplicateIds = findDuplicateTopLevelIds(source);
  if (referenceErrors.length || duplicateIds.length) {
    throwError("Backup contains invalid references or duplicate record IDs", 400);
  }
}

/**
 * @param {unknown} user
 * @returns {user is import("./lib/backend-contracts").PasswordCredential}
 */
function hasUsableCredentials(user) {
  return Boolean(isPlainObject(user) && typeof user.passwordHash === "string"
    && typeof user.salt === "string"
    && /^[a-f0-9]{32}$/i.test(user.salt)
    && (isScryptPasswordHash(user.passwordHash) || /^[a-f0-9]{64}$/i.test(String(user.passwordHash || "")))
  );
}

function initialDatabase() {
  const now = new Date().toISOString();
  return migrateDatabase({
    settings: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      storageRevision: 1,
      bootstrapAdminConfiguredAt: "",
      companyName: "alnawaa",
      companySubtitle: "مجموعة النوى الطبية",
      companyDetails: "Tripoli - Ben Ashour Street",
      companyPhone: "+218 091 069 3900",
      companyPhoneAlt: "+218 092 069 3900",
      companyEmail: "INFO@ALNAWAA.COM",
      companyAddress: "Tripoli - Ben Ashour Street",
      companyAddressArabic: "طرابلس - شارع بن عاشور",
      currency: "LYD",
      nextInvoice: 1001,
      nextDeliveryReceipt: 1001,
      nextPaymentReceipt: 1001,
      nextSupplierPayment: 1001,
      nextExpense: 1001,
      nextTransfer: 1001,
    },
    modules: {
      barcode: true,
      payments: true,
      delivery: true,
      accounting: true,
    },
    featureVisibility: defaultFeatureVisibility(),
    suppliers: [],
    customers: [],
    medicalReps: [],
    partners: [],
    partnerProductLinks: [],
    medicines: [],
    purchases: [],
    sales: [],
    customerPayments: [],
    deliveryReceipts: [],
    supplierPayments: [],
    expenseCategories: [...expenseCategories],
    vendors: [],
    expenses: [],
    salaryPayments: [],
    withdrawals: [],
    bankAccounts: defaultAccounts(now),
    accountTransactions: [],
    internalTransfers: [],
    users: [],
    auditLogs: [],
    financialVoids: [],
  });
}

function migrateDatabase(source) {
  const dbToMigrate = source || {};
  dbToMigrate.settings = {
    schemaVersion: 1,
    companyName: "alnawaa",
    companySubtitle: "مجموعة النوى الطبية",
    companyDetails: "Tripoli - Ben Ashour Street",
    companyPhone: "+218 091 069 3900",
    companyPhoneAlt: "+218 092 069 3900",
    companyEmail: "INFO@ALNAWAA.COM",
    companyAddress: "Tripoli - Ben Ashour Street",
    companyAddressArabic: "طرابلس - شارع بن عاشور",
    currency: "LYD",
    nextInvoice: 1001,
    nextDeliveryReceipt: 1001,
    nextPaymentReceipt: 1001,
    nextSupplierPayment: 1001,
    nextExpense: 1001,
    nextTransfer: 1001,
    storageRevision: 1,
    bootstrapAdminConfiguredAt: "",
    ...dbToMigrate.settings,
  };
  dbToMigrate.modules = {
    barcode: true,
    payments: true,
    delivery: true,
    accounting: true,
    ...(dbToMigrate.modules || {}),
  };
  dbToMigrate.featureVisibility = normalizeFeatureVisibility(dbToMigrate.featureVisibility);

  for (const key of OPERATIONAL_COLLECTIONS) {
    if (!Array.isArray(dbToMigrate[key])) dbToMigrate[key] = [];
  }
  if (!Array.isArray(dbToMigrate.expenseCategories) || !dbToMigrate.expenseCategories.length) {
    dbToMigrate.expenseCategories = [...expenseCategories];
  }

  if (!dbToMigrate.bankAccounts.length) {
    dbToMigrate.bankAccounts = defaultAccounts(new Date().toISOString());
  }

  for (const supplier of dbToMigrate.suppliers) {
    supplier.type = supplier.type || "Supplier";
    supplier.email = supplier.email || "";
    supplier.address = supplier.address || "";
    supplier.createdAt = supplier.createdAt || new Date().toISOString();
  }

  for (const customer of dbToMigrate.customers) {
    customer.type = customer.type || "Customer";
    customer.email = customer.email || "";
    customer.address = customer.address || "";
    customer.creditLimit = moneyNumber(customer.creditLimit) ?? 0;
    customer.createdAt = customer.createdAt || new Date().toISOString();
  }

  for (const medicalRep of dbToMigrate.medicalReps) normalizeMedicalRepRecord(medicalRep);
  const medicalRepIds = new Set(dbToMigrate.medicalReps.map((medicalRep) => medicalRep.id));
  for (const customer of dbToMigrate.customers) {
    customer.medicalRepId = medicalRepIds.has(cleanText(customer.medicalRepId)) ? cleanText(customer.medicalRepId) : "";
  }

  for (const partner of dbToMigrate.partners) {
    normalizeProfitPartnerRecord(partner);
    if (Array.isArray(partner.productLinks)) {
      for (const link of partner.productLinks) {
        dbToMigrate.partnerProductLinks.push({
          ...link,
          partnerId: partner.id,
        });
      }
      delete partner.productLinks;
    }
  }

  for (const link of dbToMigrate.partnerProductLinks) {
    normalizePartnerProductLinkRecord(link);
  }
  const partnerProductPairs = new Set();
  dbToMigrate.partnerProductLinks = dbToMigrate.partnerProductLinks.filter((link) => {
    if (!link.partnerId || !link.medicineId || !link.percentage || link.percentage > 100) return false;
    if (!dbToMigrate.partners.some((partner) => partner.id === link.partnerId)) return false;
    if (!dbToMigrate.medicines.some((medicine) => medicine.id === link.medicineId)) return false;
    const key = `${link.partnerId}:${link.medicineId}`;
    if (partnerProductPairs.has(key)) return false;
    partnerProductPairs.add(key);
    return true;
  });

  for (const vendor of dbToMigrate.vendors) {
    normalizeVendorRecord(vendor);
  }

  for (const medicine of dbToMigrate.medicines) {
    medicine.productionDate = medicine.productionDate || "";
    medicine.expiry = medicine.expiry || "";
    medicine.stock = nonNegativeNumber(medicine.stock);
    medicine.reorderLevel = nonNegativeNumber(medicine.reorderLevel);
    medicine.cost = moneyNumber(medicine.cost) ?? 0;
    medicine.price = moneyNumber(medicine.price) ?? 0;
    medicine.createdAt = medicine.createdAt || new Date().toISOString();
  }

  for (const purchase of dbToMigrate.purchases) {
    purchase.date = coerceDateOnly(purchase.date) || dateOnly();
    purchase.total = moneyNumber(purchase.total) ?? multiplyMoney(purchase.unitCost || 0, purchase.quantity || 0);
    purchase.paidAmount = moneyNumber(purchase.paidAmount) ?? 0;
    purchase.remainingBalance = Math.max(sumMoney([purchase.total, -purchase.paidAmount]), 0);
    purchase.paymentStatus = purchase.remainingBalance <= 0 ? "Paid" : purchase.paidAmount > 0 ? "Partially Paid" : "Unpaid";
    purchase.createdAt = purchase.createdAt || new Date().toISOString();
  }

  for (const sale of dbToMigrate.sales) {
    sale.date = coerceDateOnly(sale.date) || dateOnly();
    const existingItems = Array.isArray(sale.items) ? sale.items : [];
    sale.items = existingItems.length ? existingItems : saleItemsFromLegacySale(sale, dbToMigrate);
    for (const item of sale.items) {
      const medicine = dbToMigrate.medicines.find((entry) => entry.id === item.medicineId);
      item.name = item.name || item.medicineName || item.productName || medicine?.name || "";
      item.sku = item.sku || medicine?.sku || "";
      item.batch = item.batch || medicine?.batch || "";
      item.productionDate = item.productionDate || medicine?.productionDate || "";
      item.expiry = item.expiry || medicine?.expiry || "";
      item.unitCost = moneyNumber(item.unitCost);
      item.unitPrice = moneyNumber(item.unitPrice) ?? medicine?.price ?? 0;
      item.quantity = positiveNumber(item.quantity);
      item.lineTotal = moneyNumber(item.lineTotal) ?? multiplyMoney(item.unitPrice, item.quantity);
    }
    sale.bonusItems = Array.isArray(sale.bonusItems) ? sale.bonusItems : [];
    for (const item of sale.bonusItems) {
      const medicine = dbToMigrate.medicines.find((entry) => entry.id === item.medicineId);
      item.name = item.name || medicine?.name || "";
      item.sku = item.sku || medicine?.sku || "";
      item.batch = item.batch || medicine?.batch || "";
      item.productionDate = item.productionDate || medicine?.productionDate || "";
      item.expiry = item.expiry || medicine?.expiry || "";
      item.unitCost = moneyNumber(item.unitCost);
      item.unitPrice = 0;
      item.quantity = positiveNumber(item.quantity);
      item.lineTotal = 0;
      item.isBonus = true;
    }
    sale.total = moneyNumber(sale.total) ?? sumMoney(sale.items.map(item => item.lineTotal));
    sale.paymentReceiptIds = Array.isArray(sale.paymentReceiptIds) ? sale.paymentReceiptIds : [];
    sale.deliveryReceiptIds = Array.isArray(sale.deliveryReceiptIds) ? sale.deliveryReceiptIds : [];
    sale.createdAt = sale.createdAt || new Date().toISOString();
    recalculateSalePaymentStatus(sale, dbToMigrate);
    const firstPayment = dbToMigrate.customerPayments.find((payment) => payment.saleId === sale.id);
    sale.paymentMethod = cleanText(sale.paymentMethod || firstPayment?.method || (sale.remainingBalance > 0 ? "Credit / On Account" : "Cash"));
    sale.dueDate = coerceDateOnly(sale.dueDate || sale.date) || sale.date;
  }

  for (const receipt of dbToMigrate.deliveryReceipts) {
    receipt.items = Array.isArray(receipt.items) ? receipt.items : [];
    receipt.bonusItems = Array.isArray(receipt.bonusItems) ? receipt.bonusItems : [];
    receipt.date = coerceDateOnly(receipt.date) || dateOnly();
    receipt.createdAt = receipt.createdAt || new Date().toISOString();
  }

  for (const payment of dbToMigrate.customerPayments) {
    payment.date = coerceDateOnly(payment.date);
    payment.amount = moneyNumber(payment.amount) ?? 0;
    payment.invoiceTotal = moneyNumber(payment.invoiceTotal) ?? 0;
    payment.totalPaidSoFar = moneyNumber(payment.totalPaidSoFar);
    payment.remainingBalance = moneyNumber(payment.remainingBalance);
    payment.createdAt = payment.createdAt || new Date().toISOString();
  }

  for (const expense of dbToMigrate.expenses) {
    expense.date = coerceDateOnly(expense.date) || dateOnly();
    expense.description = cleanText(expense.description || expense.category || expense.notes || "Expense");
    expense.category = cleanText(expense.category || (expense.source === "salary" ? "Salaries" : "Other expenses"));
    if (!dbToMigrate.expenseCategories.includes(expense.category)) dbToMigrate.expenseCategories.push(expense.category);
    const vendorId = vendorIdForExpense(dbToMigrate, expense);
    if (vendorId) expense.vendorId = vendorId;
    else delete expense.vendorId;
    delete expense.vendorName;
    delete expense.paidTo;
    expense.amount = moneyNumber(expense.amount) ?? 0;
    expense.source = expense.source || "expense";
    expense.createdAt = expense.createdAt || new Date().toISOString();
  }
  dbToMigrate.vendors = dbToMigrate.vendors.filter((vendor) => !isLegacySystemVendorId(vendor.id));

  for (const account of dbToMigrate.bankAccounts) {
    account.openingBalance = moneyNumber(account.openingBalance) ?? 0;
    account.currentBalance = signedMoneyNumber(account.currentBalance) ?? account.openingBalance;
    account.totalDeposits = moneyNumber(account.totalDeposits) ?? 0;
    account.totalWithdrawals = moneyNumber(account.totalWithdrawals) ?? 0;
    account.depositAdjustment = signedMoneyNumber(account.depositAdjustment) ?? 0;
    account.withdrawalAdjustment = signedMoneyNumber(account.withdrawalAdjustment) ?? 0;
    account.balanceAdjustment = signedMoneyNumber(account.balanceAdjustment) ?? 0;
    account.active = account.active !== false;
  }

  dbToMigrate.settings.schemaVersion = CURRENT_SCHEMA_VERSION;
  updateAccountBalances(dbToMigrate);
  return dbToMigrate;
}

/**
 * @param {Record<string, unknown>} sale
 * @param {{medicines: Record<string, unknown>[]}} source
 */
function saleItemsFromLegacySale(sale, source) {
  const medicineId = cleanText(sale.medicineId || sale.productId || sale.itemId || "");
  if (!medicineId) return [];
  const quantity = positiveNumber(sale.quantity ?? sale.qty ?? sale.units);
  if (!quantity) return [];

  const medicine = source.medicines.find((entry) => entry.id === medicineId);
  const saleTotal = moneyNumber(sale.lineTotal ?? sale.total);
  const derivedUnitPrice = saleTotal && quantity ? unitMoney(saleTotal, quantity) : null;
  const unitPrice = moneyNumber(sale.unitPrice ?? sale.price ?? sale.sellingPrice) ?? derivedUnitPrice ?? moneyNumber(medicine?.price) ?? 0;

  return [{
    medicineId,
    name: cleanText(sale.name || sale.medicineName || sale.productName || medicine?.name || ""),
    sku: cleanText(sale.sku || medicine?.sku || ""),
    batch: cleanText(sale.batch || medicine?.batch || ""),
    productionDate: cleanText(sale.productionDate || medicine?.productionDate || ""),
    expiry: cleanText(sale.expiry || medicine?.expiry || ""),
    quantity,
    unitPrice,
    unitCost: moneyNumber(sale.unitCost ?? sale.cost),
    lineTotal: multiplyMoney(unitPrice, quantity),
  }];
}

function defaultAccounts(createdAt) {
  return [
    accountSeed("acct-cashbox", "Main Cashbox", "Cashbox", 0, createdAt),
    accountSeed("acct-al-nouran", "Al Nouran Bank", "Bank", 0, createdAt),
    accountSeed("acct-jumhouria", "Jumhouria Bank", "Bank", 0, createdAt),
  ];
}

function accountSeed(id, name, type, openingBalance, createdAt) {
  return {
    id,
    name,
    type,
    openingBalance,
    currentBalance: openingBalance,
    totalDeposits: 0,
    totalWithdrawals: 0,
    depositAdjustment: 0,
    withdrawalAdjustment: 0,
    balanceAdjustment: 0,
    active: true,
    createdAt,
  };
}

/** @returns {Record<string, string[]>} */
function defaultFeatureVisibility() {
  return Object.fromEntries(Object.keys(permissionsByRole).map((role) => [role, []]));
}

/** @param {unknown} source */
function normalizeFeatureVisibility(source = {}) {
  const normalized = defaultFeatureVisibility();
  for (const role of Object.keys(permissionsByRole)) {
    const value = isPlainObject(source) ? source[role] : undefined;
    const hidden = Array.isArray(value) ? value : [];
    normalized[role] = [...new Set(hidden.filter((feature) => typeof feature === "string" && featureKeys.includes(feature) && feature !== "dashboard"))];
  }
  normalized.Admin = [];
  return normalized;
}

function roleFeatureDefaults() {
  return Object.fromEntries(Object.keys(permissionsByRole).map((role) => [
    role,
    featureCatalog.filter((feature) => hasBaseFeatureAccess(role, feature.key)).map((feature) => feature.key),
  ]));
}

/** @param {unknown} role @returns {role is keyof typeof permissionsByRole} */
function isOperationalRole(role) {
  return typeof role === "string" && Object.hasOwn(permissionsByRole, role);
}

/** @param {unknown} role @param {string} featureKey */
function hasBaseFeatureAccess(role, featureKey) {
  if (role === "Admin") return true;
  const feature = featureCatalog.find((item) => item.key === featureKey);
  if (!feature) return false;
  if (!feature.permissions.length) return true;
  const allowed = isOperationalRole(role) ? permissionsByRole[role] : [];
  return feature.permissions.some((permission) => allowed.includes("all") || allowed.includes(permission));
}

/** @param {{role: unknown} | null | undefined} user @param {string} featureKey */
function canAccessFeature(user, featureKey, source = requestDatabase()) {
  if (!user) return false;
  if (user.role === "Admin" || hasPermission(user, "all")) return true;
  if (!isOperationalRole(user.role) || !hasBaseFeatureAccess(user.role, featureKey)) return false;
  const hidden = source.featureVisibility?.[user.role] || [];
  return !hidden.includes(featureKey);
}

/** @param {{role: unknown}} user @param {string} featureKey */
function requireFeature(user, featureKey) {
  if (!canAccessFeature(user, featureKey)) throwError("This feature is hidden for your role", 403);
}

/** @param {{role: unknown}} user @param {readonly string[]} featureList */
function requireAnyFeature(user, featureList) {
  if (!featureList.some((feature) => canAccessFeature(user, feature))) {
    throwError("This feature is hidden for your role", 403);
  }
}

function deleteMedicine(medicineId, currentUser) {
  const index = requestDatabase().medicines.findIndex((item) => item.id === medicineId);
  if (index === -1) throwError("Medicine batch not found", 404);

  const medicine = requestDatabase().medicines[index];
  const usedInSales = requestDatabase().sales.some((sale) => [...(sale.items || []), ...(sale.bonusItems || [])].some((item) => item.medicineId === medicine.id));
  const usedInPurchases = requestDatabase().purchases.some((purchase) => purchase.medicineId === medicine.id);
  if (usedInSales || usedInPurchases) {
    throwError("This medicine batch is used in invoices or purchases. Delete those records first.", 400);
  }
  if (requestDatabase().partnerProductLinks.some((link) => link.medicineId === medicine.id)) {
    throwError("This medicine batch is linked to a partner. Remove the partner link first.", 400);
  }

  requestDatabase().medicines.splice(index, 1);
  addAudit(currentUser, "medicine:delete", `${medicine.name} ${medicine.batch}`);
  return medicine;
}

function deleteSupplier(supplierId, currentUser) {
  const index = requestDatabase().suppliers.findIndex((item) => item.id === supplierId);
  if (index === -1) throwError("Supplier not found", 404);

  const supplier = requestDatabase().suppliers[index];
  if (requestDatabase().medicines.some((medicine) => medicine.supplierId === supplier.id) || requestDatabase().purchases.some((purchase) => purchase.supplierId === supplier.id)) {
    throwError("This supplier is used by medicines or purchases. Delete those records first.", 400);
  }
  if (requestDatabase().supplierPayments.some((payment) => payment.supplierId === supplier.id)) {
    throwError("This supplier has payment vouchers. Delete those vouchers first.", 400);
  }

  requestDatabase().suppliers.splice(index, 1);
  addAudit(currentUser, "supplier:delete", supplier.name);
  return supplier;
}

function deleteCustomer(customerId, currentUser) {
  const index = requestDatabase().customers.findIndex((item) => item.id === customerId);
  if (index === -1) throwError("Customer not found", 404);

  const customer = requestDatabase().customers[index];
  if (requestDatabase().sales.some((sale) => sale.customerId === customer.id) || requestDatabase().customerPayments.some((payment) => payment.customerId === customer.id)) {
    throwError("This customer has invoices or payment receipts. Delete those records first.", 400);
  }
  if (requestDatabase().deliveryReceipts.some((receipt) => receipt.customerId === customer.id)) {
    throwError("This customer has delivery receipts. Delete those receipts first.", 400);
  }

  requestDatabase().customers.splice(index, 1);
  addAudit(currentUser, "customer:delete", customer.name);
  return customer;
}

function deleteMedicalRep(medicalRepId, currentUser) {
  const index = requestDatabase().medicalReps.findIndex((item) => item.id === medicalRepId);
  if (index === -1) throwError("Medical rep not found", 404);
  const medicalRep = requestDatabase().medicalReps[index];
  for (const customer of requestDatabase().customers) {
    if (customer.medicalRepId === medicalRep.id) customer.medicalRepId = "";
  }
  requestDatabase().medicalReps.splice(index, 1);
  addAudit(currentUser, "medical-rep:delete", medicalRep.name);
  return medicalRep;
}

function deleteProfitPartner(partnerId, currentUser) {
  const index = requestDatabase().partners.findIndex((item) => item.id === partnerId);
  if (index === -1) throwError("Partner not found", 404);

  const partner = requestDatabase().partners[index];
  const deletedLinkIds = requestDatabase().partnerProductLinks
    .filter((link) => link.partnerId === partner.id)
    .map((link) => link.id);
  requestDatabase().partnerProductLinks = requestDatabase().partnerProductLinks.filter((link) => link.partnerId !== partner.id);
  requestDatabase().partners.splice(index, 1);
  addAudit(currentUser, "partner:delete", partner.name);
  return { partner, deletedLinkIds };
}

function deleteVendor(vendorId, currentUser) {
  const index = requestDatabase().vendors.findIndex((item) => item.id === vendorId);
  if (index === -1) throwError("Vendor not found", 404);

  const vendor = requestDatabase().vendors[index];
  if (requestDatabase().expenses.some((expense) => expense.vendorId === vendor.id)) {
    vendor.active = false;
    addAudit(currentUser, "vendor:deactivate", vendor.name);
    return { vendor, deactivated: true };
  }

  requestDatabase().vendors.splice(index, 1);
  addAudit(currentUser, "vendor:delete", vendor.name);
  return { vendor, deleted: true };
}

function createPurchase(body, currentUser) {
  const medicineId = assertRecordId(body.medicineId, "Medicine id");
  const supplierId = assertRecordId(body.supplierId, "Supplier id");
  const medicine = requestDatabase().medicines.find((item) => item.id === medicineId);
  const supplier = requestDatabase().suppliers.find((item) => item.id === supplierId);
  if (!medicine || !supplier) throwError("Valid medicine and supplier are required", 400);

  const quantity = positiveNumber(body.quantity);
  const unitCost = moneyNumber(body.unitCost);
  if (!quantity || unitCost === null) throwError("Valid quantity and unit cost are required", 400);

  const paidAmount = optionalMoney(body.paidAmount);
  const total = multiplyMoney(unitCost, quantity);
  if (paidAmount > total) throwError("Paid amount cannot exceed purchase total", 400);
  const invoiceNumber = cleanText(body.invoiceNumber || "");
  if (invoiceNumber && requestDatabase().purchases.some((item) => item.supplierId === supplier.id
    && String(item.invoiceNumber || "").toLowerCase() === invoiceNumber.toLowerCase())) {
    throwError("A purchase with this supplier invoice number already exists", 409);
  }

  const purchase = {
    id: newId("pur"),
    invoiceNumber,
    date: normalizeDateOnly(body.date),
    supplierId: supplier.id,
    medicineId: medicine.id,
    quantity,
    unitCost,
    total,
    paidAmount: 0,
    remainingBalance: total,
    paymentStatus: "Unpaid",
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };

  medicine.stock += quantity;
  medicine.cost = unitCost;
  medicine.supplierId = supplier.id;
  requestDatabase().purchases.push(purchase);

  if (paidAmount > 0) {
    createSupplierPayment(purchase.id, {
      amount: paidAmount,
      date: initialPaymentDate(body.initialPaymentDate),
      method: body.paymentMethod || "Cash",
      accountId: body.accountId || defaultCashAccount().id,
      notes: "Initial purchase payment",
    }, currentUser);
  }

  recalculatePurchasePaymentStatus(purchase);
  addAudit(currentUser, "purchase:create", `${medicine.name} x ${quantity}`);
  return purchase;
}

function deletePurchase(purchaseId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().purchases.findIndex((item) => item.id === purchaseId);
  if (index === -1) throwError("Purchase invoice not found", 404);

  const purchase = requestDatabase().purchases[index];
  const medicine = requestDatabase().medicines.find((item) => item.id === purchase.medicineId);
  if (medicine && medicine.stock < purchase.quantity) {
    throwError("This purchase cannot be deleted because some of its stock may already be sold.", 400);
  }

  const payments = requestDatabase().supplierPayments.filter((payment) => payment.purchaseId === purchase.id);
  for (const payment of payments) {
    recordFinancialVoid("supplier-payment", payment, currentUser, reason, payment.voucherNumber);
    reverseAccountTransaction(payment.accountTransactionId);
  }
  requestDatabase().supplierPayments = requestDatabase().supplierPayments.filter((payment) => payment.purchaseId !== purchase.id);

  if (medicine) medicine.stock -= purchase.quantity;
  requestDatabase().purchases.splice(index, 1);
  recordFinancialVoid("purchase", purchase, currentUser, reason, purchase.invoiceNumber || purchase.id);
  addAudit(currentUser, "purchase:void", purchase.invoiceNumber || purchase.id);
  return purchase;
}

/** @param {JsonObject} body @param {OperationalUser} currentUser */
function createSale(body, currentUser) {
  const customerId = assertRecordId(body.customerId, "Customer id");
  const customer = requestDatabase().customers.find((/** @type {{id: string, name: string}} */ item) => item.id === customerId);
  if (!customer) throwError("Valid customer is required", 400);

  const items = normalizeSaleItems(body.items, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride === true,
    skipInventoryValidation: true,
  });
  const bonusItems = normalizeBonusItems(body.bonusItems, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride === true,
  });
  validateSaleInventory([...items, ...bonusItems]);
  const total = sumMoney(items.map(item => item.lineTotal));
  const initialPayment = optionalMoney(body.initialPaymentAmount);
  if (initialPayment > total) throwError("Amount paid now cannot exceed invoice total", 400);
  const remainingAfterInitialPayment = Math.max(sumMoney([total, -initialPayment]), 0);
  const paymentMethod = normalizePaymentMethod(body.paymentMethod, remainingAfterInitialPayment > 0 ? "Credit / On Account" : "Cash");
  const dueDate = remainingAfterInitialPayment > 0 ? normalizeDateOnly(body.dueDate) : coerceDateOnly(body.dueDate || "") || "";
  const creditLimitWarning = customerCreditLimitWarning(customer.id, remainingAfterInitialPayment);
  const sale = {
    id: newId("sale"),
    invoiceNumber: `INV-${requestDatabase().settings.nextInvoice++}`,
    date: normalizeDateOnly(body.date),
    dueDate,
    customerId: customer.id,
    items,
    bonusItems,
    total,
    totalPaid: 0,
    remainingBalance: total,
    paymentStatus: "Unpaid",
    paymentMethod,
    deliveryStatus: typeof body.deliveryStatus === "string" && ["Ready", "Scheduled", "Delivered"].includes(body.deliveryStatus) ? body.deliveryStatus : "Ready",
    notes: cleanText(body.notes || ""),
    paymentReceiptIds: [],
    deliveryReceiptIds: [],
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  deductSaleItemsFromInventory([...items, ...bonusItems]);
  requestDatabase().sales.push(sale);

  /** @type {import("./lib/backend-contracts").InvoiceCreationSource[]} */
  const creationSources = [{ kind: "sale", id: sale.id }];
  if (initialPayment > 0) {
    const payment = createCustomerPayment(sale.id, {
      amount: initialPayment,
      date: initialPaymentDate(body.initialPaymentDate),
      method: normalizePaymentMethod(body.initialPaymentMethod, paymentMethod === "Credit / On Account" ? "Cash" : paymentMethod),
      accountId: body.accountId || defaultCashAccount().id,
      notes: "Initial invoice payment",
    }, currentUser);
    creationSources.push({ kind: "customer-payment", id: payment.id });
  }

  recalculateSalePaymentStatus(sale);
  addAudit(currentUser, "sale:create", `${sale.invoiceNumber} ${customer.name}`);
  return { sale, creditLimitWarning, creationSources };
}

function updateSale(saleId, body, currentUser) {
  const sale = requestDatabase().sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  requireOperationalRecordAccess(currentUser, sale, "invoice");
  if (requestDatabase().customerPayments.some((payment) => payment.saleId === sale.id)
    || requestDatabase().deliveryReceipts.some((receipt) => receipt.saleId === sale.id)) {
    throwError("A paid or delivered invoice cannot be edited. Void it with a reason and create a correcting invoice instead.", 409);
  }

  const customerId = assertRecordId(body.customerId, "Customer id");
  const customer = requestDatabase().customers.find((item) => item.id === customerId);
  if (!customer) throwError("Valid customer is required", 400);

  const restoredQuantities = quantitiesByMedicine([...(sale.items || []), ...(sale.bonusItems || [])]);
  const items = normalizeSaleItems(body.items, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride === true,
    availableAdjustments: restoredQuantities,
    skipInventoryValidation: true,
  });
  const bonusItems = normalizeBonusItems(body.bonusItems, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride === true,
  });
  validateSaleInventory([...items, ...bonusItems], restoredQuantities);
  const total = sumMoney(items.map(item => item.lineTotal));
  const paid = sumMoney(requestDatabase().customerPayments.filter(payment => payment.saleId === sale.id).map(payment => payment.amount));
  if (paid > total) {
    throwError(`Invoice total cannot be lower than recorded payments of ${paid}. Delete or adjust payments first.`, 400);
  }

  restoreSaleItemsToInventory([...(sale.items || []), ...(sale.bonusItems || [])]);
  deductSaleItemsFromInventory([...items, ...bonusItems]);

  sale.customerId = customer.id;
  sale.date = normalizeDateOnly(body.date, sale.date || dateOnly());
  sale.dueDate = total > paid ? normalizeDateOnly(body.dueDate, sale.dueDate || sale.date) : coerceDateOnly(body.dueDate || sale.dueDate || "") || "";
  sale.paymentMethod = normalizePaymentMethod(body.paymentMethod, sale.paymentMethod || (total > paid ? "Credit / On Account" : "Cash"));
  sale.items = items;
  sale.bonusItems = bonusItems;
  sale.total = total;
  sale.deliveryStatus = ["Ready", "Scheduled", "Delivered"].includes(body.deliveryStatus) ? body.deliveryStatus : sale.deliveryStatus || "Ready";
  sale.notes = cleanText(body.notes || "");
  sale.updatedBy = currentUser.id;
  sale.updatedAt = new Date().toISOString();
  syncSaleLinkedDocuments(sale, customer);
  recalculateSalePaymentStatus(sale);
  const creditLimitWarning = customerCreditLimitWarning(customer.id, sale.remainingBalance, { excludeSaleId: sale.id });

  addAudit(currentUser, "sale:update", `${sale.invoiceNumber} ${customer.name}`);
  return { sale, creditLimitWarning };
}

function saleBonusRecord(saleId, bonusIndex, currentUser) {
  const sale = requestDatabase().sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  requireOperationalRecordAccess(currentUser, sale, "invoice");
  if (requestDatabase().customerPayments.some((payment) => payment.saleId === sale.id)
    || requestDatabase().deliveryReceipts.some((receipt) => receipt.saleId === sale.id)) {
    throwError("Bonus lines on a paid or delivered invoice cannot be changed. Void the invoice and create a correction instead.", 409);
  }
  if (!Number.isInteger(bonusIndex) || bonusIndex < 0 || !sale.bonusItems?.[bonusIndex]) {
    throwError("Bonus record not found", 404);
  }
  return { sale, bonus: sale.bonusItems[bonusIndex] };
}

function updateSaleBonusItem(saleId, bonusIndex, body, currentUser) {
  const { sale: sourceSale, bonus: previousBonus } = saleBonusRecord(saleId, bonusIndex, currentUser);
  const targetSaleId = assertRecordId(cleanText(body.invoiceId || saleId), "Invoice id");
  const targetSale = requestDatabase().sales.find((item) => item.id === targetSaleId);
  if (!targetSale) throwError("Selected invoice not found", 404);
  requireOperationalRecordAccess(currentUser, targetSale, "invoice");

  const customerId = assertRecordId(body.customerId, "Customer id");
  const customer = requestDatabase().customers.find((item) => item.id === customerId);
  if (!customer) throwError("Valid customer / company is required", 400);
  const medicineId = assertRecordId(body.medicineId, "Medicine id");
  const medicine = requestDatabase().medicines.find((item) => item.id === medicineId);
  if (!medicine) throwError("Valid bonus product is required", 400);
  const quantity = positiveNumber(body.quantity);
  if (!quantity) throwError("Valid bonus quantity is required", 400);
  const invoiceDate = normalizeDateOnly(body.date, targetSale.date || dateOnly());

  if (medicine.id !== previousBonus.medicineId && isExpired(medicine.expiry) && currentUser.role !== "Admin") {
    throwError(`${medicine.name} batch ${medicine.batch} is expired and cannot be added as a bonus`, 409);
  }

  const previousQuantity = Number(previousBonus.quantity || 0);
  const available = Number(medicine.stock || 0)
    + (medicine.id === previousBonus.medicineId ? previousQuantity : 0);
  if (available < quantity) {
    throwError(`${medicine.name} batch ${medicine.batch} only has ${available} units available`, 409);
  }

  const previousMedicine = requestDatabase().medicines.find((item) => item.id === previousBonus.medicineId);
  if (previousMedicine) previousMedicine.stock += previousQuantity;
  medicine.stock -= quantity;

  sourceSale.bonusItems.splice(bonusIndex, 1);
  const updatedBonus = {
    medicineId: medicine.id,
    name: medicine.name,
    sku: medicine.sku,
    batch: medicine.batch,
    productionDate: medicine.productionDate || "",
    expiry: medicine.expiry || "",
    quantity,
    unitPrice: 0,
    unitCost: medicine.cost,
    lineTotal: 0,
    isBonus: true,
  };

  targetSale.bonusItems = Array.isArray(targetSale.bonusItems) ? targetSale.bonusItems : [];
  let targetBonusIndex;
  if (sourceSale.id === targetSale.id) {
    sourceSale.bonusItems.splice(bonusIndex, 0, updatedBonus);
    targetBonusIndex = bonusIndex;
  } else {
    targetSale.bonusItems.push(updatedBonus);
    targetBonusIndex = targetSale.bonusItems.length - 1;
  }

  targetSale.customerId = customer.id;
  targetSale.date = invoiceDate;
  targetSale.updatedBy = currentUser.id;
  targetSale.updatedAt = new Date().toISOString();
  syncSaleLinkedDocuments(targetSale, customer);

  if (sourceSale.id !== targetSale.id) {
    sourceSale.updatedBy = currentUser.id;
    sourceSale.updatedAt = new Date().toISOString();
    const sourceCustomer = requestDatabase().customers.find((item) => item.id === sourceSale.customerId);
    if (sourceCustomer) syncSaleLinkedDocuments(sourceSale, sourceCustomer);
  }

  addAudit(currentUser, "sale-bonus:update", `${sourceSale.invoiceNumber} -> ${targetSale.invoiceNumber} ${medicine.name} x${quantity}`);
  return { sale: targetSale, sourceSaleId: sourceSale.id, bonusIndex: targetBonusIndex };
}

function deleteSaleBonusItem(saleId, bonusIndex, currentUser) {
  const { sale, bonus } = saleBonusRecord(saleId, bonusIndex, currentUser);
  const medicine = requestDatabase().medicines.find((item) => item.id === bonus.medicineId);
  if (medicine) medicine.stock += Number(bonus.quantity || 0);
  sale.bonusItems.splice(bonusIndex, 1);
  sale.updatedBy = currentUser.id;
  sale.updatedAt = new Date().toISOString();
  const customer = requestDatabase().customers.find((item) => item.id === sale.customerId);
  if (customer) syncSaleLinkedDocuments(sale, customer);
  addAudit(currentUser, "sale-bonus:delete", `${sale.invoiceNumber} ${bonus.name} x${bonus.quantity}`);
  return { sale, bonus };
}

function deleteSale(saleId, currentUser, reason = "Administrative void") {
  const saleIndex = requestDatabase().sales.findIndex((item) => item.id === saleId);
  if (saleIndex === -1) throwError("Invoice not found", 404);

  const sale = requestDatabase().sales[saleIndex];
  requireOperationalRecordAccess(currentUser, sale, "invoice");
  restoreSaleItemsToInventory([...(sale.items || []), ...(sale.bonusItems || [])]);

  const payments = requestDatabase().customerPayments.filter((payment) => payment.saleId === sale.id);
  for (const payment of payments) {
    recordFinancialVoid("customer-payment", payment, currentUser, reason, payment.receiptNumber);
    reverseAccountTransaction(payment.accountTransactionId);
  }
  for (const receipt of requestDatabase().deliveryReceipts.filter((receipt) => receipt.saleId === sale.id)) {
    recordFinancialVoid("delivery-receipt", receipt, currentUser, reason, receipt.receiptNumber);
  }
  requestDatabase().customerPayments = requestDatabase().customerPayments.filter((payment) => payment.saleId !== sale.id);
  requestDatabase().deliveryReceipts = requestDatabase().deliveryReceipts.filter((receipt) => receipt.saleId !== sale.id);
  requestDatabase().sales.splice(saleIndex, 1);
  recordFinancialVoid("sale", sale, currentUser, reason, sale.invoiceNumber);
  addAudit(currentUser, "sale:void", sale.invoiceNumber);
  return sale;
}

function normalizeSaleItems(rawItems, currentUser, options = {}) {
  const items = [];
  const sourceItems = Array.isArray(rawItems) ? rawItems : [];
  if (!sourceItems.length) throwError("At least one sale item is required", 400);
  if (sourceItems.length > 100) throwError("Too many sale items", 400);

  for (const item of sourceItems) {
    assertPlainObject(item, "Sale item is invalid");
    const medicineId = assertRecordId(item.medicineId, "Medicine id");
    const medicine = requestDatabase().medicines.find((entry) => entry.id === medicineId);
    if (!medicine) throwError("Sale includes an unknown medicine batch", 400);
    const quantity = positiveNumber(item.quantity);
    const unitPrice = item.unitPrice === undefined || item.unitPrice === "" ? medicine.price : moneyNumber(item.unitPrice);
    if (!quantity || unitPrice === null || unitPrice <= 0) throwError("Valid quantity and a price greater than zero are required", 400);
    if (roundMoney(unitPrice) !== roundMoney(medicine.price) && !hasPermission(currentUser, "managePricing")) {
      throwError("Only an authorized manager may override the configured medicine price", 403);
    }
    if (isExpired(medicine.expiry) && !(options.allowExpiredOverride && currentUser.role === "Admin")) {
      throwError(`${medicine.name} batch ${medicine.batch} is expired and cannot be sold without admin override`, 409);
    }

    items.push({
      medicineId: medicine.id,
      name: medicine.name,
      sku: medicine.sku,
      batch: medicine.batch,
      productionDate: medicine.productionDate || "",
      expiry: medicine.expiry || "",
      quantity,
      unitPrice,
      unitCost: medicine.cost,
      lineTotal: multiplyMoney(unitPrice, quantity),
    });
  }

  if (!options.skipInventoryValidation) validateSaleInventory(items, options.availableAdjustments);

  return items;
}

function normalizeBonusItems(rawItems, currentUser, options = {}) {
  const items = [];
  const sourceItems = Array.isArray(rawItems) ? rawItems : [];
  if (sourceItems.length > 100) throwError("Too many bonus items", 400);

  for (const item of sourceItems) {
    assertPlainObject(item, "Bonus item is invalid");
    const medicineId = assertRecordId(item.medicineId, "Medicine id");
    const medicine = requestDatabase().medicines.find((entry) => entry.id === medicineId);
    if (!medicine) throwError("Bonus includes an unknown medicine batch", 400);
    const quantity = positiveNumber(item.quantity);
    if (!quantity) throwError("Valid bonus quantity is required", 400);
    if (isExpired(medicine.expiry) && !(options.allowExpiredOverride && currentUser.role === "Admin")) {
      throwError(`${medicine.name} batch ${medicine.batch} is expired and cannot be added as a bonus without admin override`, 409);
    }

    items.push({
      medicineId: medicine.id,
      name: medicine.name,
      sku: medicine.sku,
      batch: medicine.batch,
      productionDate: medicine.productionDate || "",
      expiry: medicine.expiry || "",
      quantity,
      unitPrice: 0,
      unitCost: medicine.cost,
      lineTotal: 0,
      isBonus: true,
    });
  }

  return items;
}

function validateSaleInventory(items, availableAdjustments) {
  const requiredQuantities = quantitiesByMedicine(items);
  for (const [medicineId, requiredQuantity] of requiredQuantities.entries()) {
    const medicine = requestDatabase().medicines.find((entry) => entry.id === medicineId);
    const available = medicine.stock + Number(availableAdjustments?.get(medicineId) || 0);
    if (available < requiredQuantity) {
      throwError(`${medicine.name} batch ${medicine.batch} only has ${available} units available`, 409);
    }
  }
}

function quantitiesByMedicine(items) {
  return items.reduce((totals, item) => {
    totals.set(item.medicineId, (totals.get(item.medicineId) || 0) + Number(item.quantity || 0));
    return totals;
  }, new Map());
}

function restoreSaleItemsToInventory(items) {
  for (const item of items) {
    const medicine = requestDatabase().medicines.find((entry) => entry.id === item.medicineId);
    if (medicine) medicine.stock += Number(item.quantity || 0);
  }
}

function deductSaleItemsFromInventory(items) {
  for (const item of items) {
    const medicine = requestDatabase().medicines.find((entry) => entry.id === item.medicineId);
    medicine.stock -= Number(item.quantity || 0);
  }
}

function syncSaleLinkedDocuments(sale, customer) {
  const deliveryItems = sale.items.map((item) => ({
    medicineId: item.medicineId,
    name: item.name,
    batch: item.batch,
    expiry: item.expiry,
    quantity: item.quantity,
  }));
  const bonusDeliveryItems = (sale.bonusItems || []).map((item) => ({
    medicineId: item.medicineId,
    name: item.name,
    batch: item.batch,
    expiry: item.expiry,
    quantity: item.quantity,
    isBonus: true,
  }));

  for (const payment of requestDatabase().customerPayments.filter((item) => item.saleId === sale.id)) {
    payment.customerId = customer.id;
    payment.invoiceTotal = sale.total;
    payment.remainingBalance = Math.max(sumMoney([sale.total, -(payment.totalPaidSoFar || payment.amount || 0)]), 0);
  }

  for (const receipt of requestDatabase().deliveryReceipts.filter((item) => item.saleId === sale.id)) {
    receipt.customerId = customer.id;
    receipt.customerName = customer.name;
    receipt.total = sale.total;
    receipt.items = deliveryItems.map((item) => ({ ...item }));
    receipt.bonusItems = bonusDeliveryItems.map((item) => ({ ...item }));
  }
}

/** @param {string} saleId @param {JsonObject} body @param {OperationalUser} currentUser */
function createCustomerPayment(saleId, body, currentUser) {
  const sale = requestDatabase().sales.find((/** @type {import("./lib/backend-contracts").PaymentInvoice} */ item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  requireOperationalRecordAccess(currentUser, sale, "invoice");
  const customer = requestDatabase().customers.find((/** @type {{id: string, name: string}} */ item) => item.id === sale.customerId);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Payment amount must be greater than zero", 400);
  const remaining = remainingBalance(sale);
  if (amount > remaining) throwError(`Payment cannot exceed remaining balance of ${remaining}`, 400);
  const account = requirePaymentAccount(body.accountId || defaultCashAccount().id, currentUser);
  const receiptNumber = `RCPT-${requestDatabase().settings.nextPaymentReceipt++}`;

  const payment = {
    id: newId("pay"),
    receiptNumber,
    date: normalizeDateOnly(body.date),
    saleId: sale.id,
    customerId: sale.customerId,
    invoiceNumber: sale.invoiceNumber,
    invoiceTotal: sale.total,
    amount,
    method: cleanText(body.method || "Cash"),
    bankAccountId: account.id,
    bankAccountName: account.name,
    notes: cleanText(body.notes || ""),
    receivedBy: currentUser.name,
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
    totalPaidSoFar: 0,
    remainingBalance: 0,
    accountTransactionId: "",
  };

  const totalPaidSoFar = sumMoney([amount, ...requestDatabase().customerPayments.filter((/** @type {{saleId: string}} */ item) => item.saleId === sale.id).map((/** @type {{amount: number}} */ item) => item.amount)]);
  payment.totalPaidSoFar = totalPaidSoFar;
  payment.remainingBalance = Math.max(sumMoney([sale.total, -totalPaidSoFar]), 0);
  payment.accountTransactionId = addAccountTransaction({
    accountId: account.id,
    date: payment.date,
    type: "deposit",
    source: "customer_payment",
    sourceId: payment.id,
    description: `${receiptNumber} ${customer?.name || ""} ${sale.invoiceNumber}`.trim(),
    amount,
    createdBy: currentUser.id,
  });

  requestDatabase().customerPayments.push(payment);
  sale.paymentReceiptIds.push(payment.id);
  recalculateSalePaymentStatus(sale);
  addAudit(currentUser, "customer-payment:create", `${receiptNumber} ${sale.invoiceNumber}`);
  return payment;
}

function deleteCustomerPayment(paymentId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().customerPayments.findIndex((item) => item.id === paymentId);
  if (index === -1) throwError("Payment receipt not found", 404);

  const payment = requestDatabase().customerPayments[index];
  const saleForAuthorization = requestDatabase().sales.find((item) => item.id === payment.saleId);
  requireOperationalRecordAccess(currentUser, saleForAuthorization || payment, "payment receipt");
  reverseAccountTransaction(payment.accountTransactionId);
  requestDatabase().customerPayments.splice(index, 1);
  recordFinancialVoid("customer-payment", payment, currentUser, reason, payment.receiptNumber);

  const sale = requestDatabase().sales.find((item) => item.id === payment.saleId);
  if (sale) {
    sale.paymentReceiptIds = (sale.paymentReceiptIds || []).filter((id) => id !== payment.id);
    recalculateSalePaymentStatus(sale);
  }

  addAudit(currentUser, "customer-payment:void", payment.receiptNumber);
  return payment;
}

function createDeliveryReceipt(saleId, body, currentUser) {
  const sale = requestDatabase().sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  requireOperationalRecordAccess(currentUser, sale, "invoice");
  const customer = requestDatabase().customers.find((item) => item.id === sale.customerId);
  const receipt = {
    id: newId("del"),
    receiptNumber: `GDR-${requestDatabase().settings.nextDeliveryReceipt++}`,
    saleId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    date: normalizeDateOnly(body.date),
    customerId: sale.customerId,
    customerName: customer?.name || "",
    customerType: cleanText(body.customerType || customer?.type || "Customer"),
    receiverName: cleanText(body.receiverName || ""),
    receiverPhone: cleanText(body.receiverPhone || ""),
    deliveryPerson: cleanText(body.deliveryPerson || currentUser.name),
    notes: cleanText(body.notes || ""),
    total: sale.total,
    items: sale.items.map((item) => ({
      medicineId: item.medicineId,
      name: item.name,
      batch: item.batch,
      expiry: item.expiry,
      quantity: item.quantity,
    })),
    bonusItems: (sale.bonusItems || []).map((item) => ({
      medicineId: item.medicineId,
      name: item.name,
      batch: item.batch,
      expiry: item.expiry,
      quantity: item.quantity,
      isBonus: true,
    })),
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  requestDatabase().deliveryReceipts.push(receipt);
  sale.deliveryReceiptIds.push(receipt.id);
  sale.deliveryStatus = "Delivered";
  addAudit(currentUser, "delivery-receipt:create", `${receipt.receiptNumber} ${sale.invoiceNumber}`);
  return receipt;
}

function deleteDeliveryReceipt(receiptId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().deliveryReceipts.findIndex((item) => item.id === receiptId);
  if (index === -1) throwError("Delivery receipt not found", 404);

  const receipt = requestDatabase().deliveryReceipts[index];
  const saleForAuthorization = requestDatabase().sales.find((item) => item.id === receipt.saleId);
  requireOperationalRecordAccess(currentUser, saleForAuthorization || receipt, "delivery receipt");
  requestDatabase().deliveryReceipts.splice(index, 1);
  recordFinancialVoid("delivery-receipt", receipt, currentUser, reason, receipt.receiptNumber);

  const sale = requestDatabase().sales.find((item) => item.id === receipt.saleId);
  if (sale) {
    sale.deliveryReceiptIds = (sale.deliveryReceiptIds || []).filter((id) => id !== receipt.id);
    if (!sale.deliveryReceiptIds.length && sale.deliveryStatus === "Delivered") sale.deliveryStatus = "Ready";
  }

  addAudit(currentUser, "delivery-receipt:void", receipt.receiptNumber);
  return receipt;
}

function createSupplierPayment(purchaseId, body, currentUser) {
  const purchase = requestDatabase().purchases.find((item) => item.id === purchaseId);
  if (!purchase) throwError("Purchase invoice not found", 404);
  const supplier = requestDatabase().suppliers.find((item) => item.id === purchase.supplierId);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Payment amount must be greater than zero", 400);
  if (amount > purchase.remainingBalance) throwError("Supplier payment cannot exceed remaining purchase balance", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const payment = {
    id: newId("spay"),
    voucherNumber: `SPV-${requestDatabase().settings.nextSupplierPayment++}`,
    date: normalizeDateOnly(body.date),
    purchaseId,
    supplierId: purchase.supplierId,
    supplierName: supplier?.name || "",
    amount,
    method: cleanText(body.method || "Cash"),
    bankAccountId: account.id,
    bankAccountName: account.name,
    notes: cleanText(body.notes || ""),
    paidBy: currentUser.name,
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  payment.accountTransactionId = addAccountTransaction({
    accountId: account.id,
    date: payment.date,
    type: "withdrawal",
    source: "supplier_payment",
    sourceId: payment.id,
    description: `${payment.voucherNumber} ${supplier?.name || ""}`.trim(),
    amount: -amount,
    createdBy: currentUser.id,
  });
  requestDatabase().supplierPayments.push(payment);
  purchase.paidAmount = sumMoney([purchase.paidAmount || 0, amount]);
  recalculatePurchasePaymentStatus(purchase);
  payment.totalPaidSoFar = purchase.paidAmount;
  payment.remainingBalance = purchase.remainingBalance;
  addAudit(currentUser, "supplier-payment:create", payment.voucherNumber);
  return payment;
}

function deleteSupplierPayment(paymentId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().supplierPayments.findIndex((item) => item.id === paymentId);
  if (index === -1) throwError("Supplier payment voucher not found", 404);

  const payment = requestDatabase().supplierPayments[index];
  reverseAccountTransaction(payment.accountTransactionId);
  requestDatabase().supplierPayments.splice(index, 1);
  recordFinancialVoid("supplier-payment", payment, currentUser, reason, payment.voucherNumber);

  const purchase = requestDatabase().purchases.find((item) => item.id === payment.purchaseId);
  if (purchase) {
    purchase.paidAmount = Math.max(sumMoney([purchase.paidAmount || 0, -payment.amount]), 0);
    recalculatePurchasePaymentStatus(purchase);
  }

  addAudit(currentUser, "supplier-payment:void", payment.voucherNumber);
  return payment;
}

async function assertExpenseAccountingMutable(id) {
  if (activeStorage.kind !== "postgres") return;
  const prisma = getPrisma();
  const [claim, alias, document] = await Promise.all([
    prisma.journalSourceClaim.findFirst({ where: { sourceType: "expense", sourceId: id } }),
    prisma.automaticSourceAlias.findFirst({ where: { sourceType: "expense", sourceId: id } }),
    prisma.expenseRevenueDocument.findFirst({ where: { sourceSnapshot: { path: ["expenseId"], equals: id } } }),
  ]);
  if (claim || alias || document) throwError("Posted expense is protected. Use Accounting > Expenses correction/reversal workflow; the original source remains unchanged.", 409);
}

function assertExpenseOperationalMutable(expense, payrollCorrection = false) {
  if ((requestDatabase().financialVoids || []).some(v => v.entityType === "expense" && v.entityId === expense.id)) throwError("Expense has already been voided", 409);
  if (!payrollCorrection && isPayrollExpense(expense, requestDatabase().salaryPayments)) throwError("Salary-linked expenses must be corrected through the protected payroll workflow", 409);
  if (expense.assetRoutingPending || expense.expenseRoute === "ASSET_PENDING") throwError("Expense awaits protected fixed asset routing", 409);
  const transaction = requestDatabase().accountTransactions.find(item => item.id === expense.accountTransactionId);
  if (!transaction || transaction.reversed || transaction.sourceId !== expense.id || transaction.amount !== -expense.amount
    || transaction.accountId !== expense.paidFromAccountId || transaction.date !== expense.date || transaction.type !== "withdrawal") {
    throwError("Expense posting is inconsistent; reconcile it before editing or voiding", 409);
  }
  return transaction;
}

function createExpense(body, currentUser, source = "expense") {
  const expense_type = source === "salary" ? null : validateExpenseType(body.expense_type);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Expense amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const vendor = body.vendorId ? requireVendor(body.vendorId, { allowInactive: source !== "expense" }) : null;
  const description = cleanText(body.description || body.category || "");
  if (!description) throwError("Expense description is required", 400);
  const category = cleanText(body.category || (source === "salary" ? "Salaries" : "Other expenses"));
  if (!requestDatabase().expenseCategories.includes(category)) requestDatabase().expenseCategories.push(category);
  const expense = {
    id: newId("exp"),
    expenseNumber: `EXP-${requestDatabase().settings.nextExpense++}`,
    expense_type,
    date: normalizeDateOnly(body.date),
    category,
    description,
    amount,
    method: cleanText(body.method || "Cash"),
    paidFromAccountId: account.id,
    paidFromAccountName: account.name,
    notes: cleanText(body.notes || ""),
    attachmentName: cleanText(body.attachmentName || ""),
    source,
    createdBy: currentUser.id,
    createdByName: currentUser.name,
    createdAt: new Date().toISOString(),
  };
  if (vendor) expense.vendorId = vendor.id;
  expense.accountTransactionId = addAccountTransaction({
    accountId: account.id,
    date: expense.date,
    type: "withdrawal",
    source,
    sourceId: expense.id,
    description: `${expense.expenseNumber} ${description}`,
    amount: -amount,
    createdBy: currentUser.id,
  });
  requestDatabase().expenses.push(expense);
  addAudit(currentUser, "expense:create", `${expense.expenseNumber} ${description}`);
  return expense;
}

function updateExpense(expenseId, body, currentUser) {
  const expense = requestDatabase().expenses.find((item) => item.id === expenseId);
  if (!expense) throwError("Expense not found", 404);
  const transaction = assertExpenseOperationalMutable(expense);
  const expense_type = validateExpenseType(body.expense_type);
  const reason = cleanText(body.reason || "");
  if (!reason || reason.length > 500) throwError("An edit reason of 1–500 characters is required", 400);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Expense amount must be greater than zero", 400);
  const account = requireAccount(body.accountId);
  const vendor = body.vendorId ? requireVendor(body.vendorId, { allowInactive: body.vendorId === expense.vendorId }) : null;
  const description = cleanText(body.description || "");
  if (!description) throwError("Expense description is required", 400);
  const date = normalizeDateOnly(body.date);
  const before = JSON.stringify({ ...expense, posting: { ...transaction } });
  Object.assign(expense, { date, description, amount, expense_type, vendorId: vendor?.id || "", method: cleanText(body.method || "Cash"),
    paidFromAccountId: account.id, paidFromAccountName: account.name, notes: cleanText(body.notes || ""),
    updatedBy: currentUser.id, updatedAt: new Date().toISOString() });
  if (vendor) expense.vendorId = vendor.id;
  // Amend the same posting, then derive both old/new account balances from the ledger.
  Object.assign(transaction, { accountId: account.id, accountName: account.name, date,
    description: `${expense.expenseNumber} ${description}`, amount: -amount });
  updateAccountBalances(requestDatabase());
  addAudit(currentUser, "expense:update", JSON.stringify({ document: expense.expenseNumber, reason, before: JSON.parse(before), after: expense, postingAfter: transaction }));
  return expense;
}

function deleteExpense(expenseId, currentUser, options = {}) {
  const index = requestDatabase().expenses.findIndex((item) => item.id === expenseId);
  if (index === -1) throwError("Expense not found", 404);

  const expense = requestDatabase().expenses[index];
  assertExpenseOperationalMutable(expense, Boolean(options.skipSalaryRemoval));
  const reason = cleanText(options.reason || "");
  if (!reason) throwError("A void reason is required", 400);
  // Retain both the source row and its pre-reversal audit snapshot.
  recordFinancialVoid("expense", expense, currentUser, reason, expense.expenseNumber);
  reverseAccountTransaction(expense.accountTransactionId);

  if (expense.source === "salary" && !options.skipSalaryRemoval) {
    for (const salary of requestDatabase().salaryPayments.filter((item) => item.expenseId === expense.id)) {
      recordFinancialVoid("salary-payment", salary, currentUser, options.reason || "Administrative void", `${salary.employeeName} ${salary.month}`);
      addAudit(currentUser, "salary:void", `${salary.employeeName} ${salary.month}`);
    }
    requestDatabase().salaryPayments = requestDatabase().salaryPayments.filter((salary) => salary.expenseId !== expense.id);
  }

  addAudit(currentUser, "expense:void", expense.expenseNumber);
  return expense;
}

function createSalaryPayment(body, currentUser) {
  const baseSalary = optionalMoney(body.baseSalary);
  const deductions = optionalMoney(body.deductions);
  const bonuses = optionalMoney(body.bonuses);
  const advances = optionalMoney(body.advances);
  if ([baseSalary, deductions, bonuses, advances].some((amount) => amount < 0)) {
    throwError("Salary components cannot be negative", 400);
  }
  const netPaid = sumMoney([baseSalary, bonuses, -deductions, -advances]);
  if (body.netPaidAmount !== undefined && body.netPaidAmount !== null && body.netPaidAmount !== "") {
    const submittedNetPaid = moneyNumber(body.netPaidAmount);
    if (submittedNetPaid === null || submittedNetPaid !== netPaid) {
      throwError("Net salary amount is calculated from the approved salary components and cannot be changed by the client", 400);
    }
  }
  if (netPaid <= 0) throwError("Net salary amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const employeeName = cleanText(body.employeeName || "");
  const month = normalizePayrollMonth(body.month || dateOnly().slice(0, 7));
  if (!employeeName) throwError("Employee name is required", 400);
  if (requestDatabase().salaryPayments.some((item) => item.month === month
    && String(item.employeeName || "").toLowerCase() === employeeName.toLowerCase())) {
    throwError("A salary payment for this employee and month already exists. Void it with a reason before recording a correction.", 409);
  }
  const salary = {
    id: newId("sal"),
    date: normalizeDateOnly(body.date),
    employeeName,
    month,
    baseSalary,
    deductions,
    bonuses,
    advances,
    netPaidAmount: netPaid,
    method: cleanText(body.method || "Cash"),
    paidFromAccountId: account.id,
    paidFromAccountName: account.name,
    notes: cleanText(body.notes || ""),
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  requestDatabase().salaryPayments.push(salary);
  const expense = createExpense({
    date: salary.date,
    category: "Salaries",
    description: `Salary payment for ${salary.employeeName} ${salary.month}`,
    amount: netPaid,
    method: salary.method,
    accountId: account.id,
    notes: `Salary payment for ${salary.employeeName} ${salary.month}`,
  }, currentUser, "salary");
  salary.expenseId = expense.id;
  addAudit(currentUser, "salary:create", `${salary.employeeName} ${salary.month}`);
  return salary;
}

function deleteSalaryPayment(salaryId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().salaryPayments.findIndex((item) => item.id === salaryId);
  if (index === -1) throwError("Salary payment not found", 404);

  const salary = requestDatabase().salaryPayments[index];
  if (salary.expenseId && requestDatabase().expenses.some((expense) => expense.id === salary.expenseId)) {
    deleteExpense(salary.expenseId, currentUser, { skipSalaryRemoval: true, reason });
  }
  requestDatabase().salaryPayments.splice(index, 1);
  recordFinancialVoid("salary-payment", salary, currentUser, reason, `${salary.employeeName} ${salary.month}`);
  addAudit(currentUser, "salary:void", `${salary.employeeName} ${salary.month}`);
  return salary;
}

function createWithdrawal(body, currentUser) {
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Withdrawal amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const withdrawal = {
    id: newId("wd"),
    date: normalizeDateOnly(body.date),
    type: cleanText(body.type || "Other withdrawals"),
    amount,
    withdrawnBy: cleanText(body.withdrawnBy || currentUser.name),
    accountId: account.id,
    accountName: account.name,
    reason: cleanText(body.reason || ""),
    notes: cleanText(body.notes || ""),
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  withdrawal.accountTransactionId = addAccountTransaction({
    accountId: account.id,
    date: withdrawal.date,
    type: "withdrawal",
    source: "withdrawal",
    sourceId: withdrawal.id,
    description: `${withdrawal.type} ${withdrawal.withdrawnBy}`,
    amount: -amount,
    createdBy: currentUser.id,
  });
  requestDatabase().withdrawals.push(withdrawal);
  addAudit(currentUser, "withdrawal:create", `${withdrawal.type} ${amount}`);
  return withdrawal;
}

function updateWithdrawal(withdrawalId, body, currentUser) {
  const withdrawal = requestDatabase().withdrawals.find(item => item.id === withdrawalId);
  if (!withdrawal) throwError("Withdrawal not found", 404);
  const posting = requireBankingPosting(withdrawal.accountTransactionId, withdrawal.id, "withdrawal", withdrawal.accountId, -withdrawal.amount);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Withdrawal amount must be greater than zero", 400);
  const account = requireAccount(body.accountId);
  const values = { date: normalizeDateOnly(body.date), amount, accountId: account.id, accountName: account.name,
    type: cleanText(body.type || "Other withdrawals"), withdrawnBy: cleanText(body.withdrawnBy || currentUser.name),
    reason: cleanText(body.reason || ""), notes: cleanText(body.notes || "") };
  const before = JSON.stringify({ ...withdrawal, posting: { ...posting } });
  Object.assign(withdrawal, values);
  Object.assign(posting, { date: values.date, accountId: account.id, accountName: account.name,
    amount: -amount, description: `${values.type} ${values.withdrawnBy}` });
  updateAccountBalances(requestDatabase());
  addAudit(currentUser, "withdrawal:update", `before=${before} after=${JSON.stringify({ ...withdrawal, posting })}`);
  return withdrawal;
}

function requireBankingPosting(id, sourceId, source, accountId, amount) {
  const posting = requestDatabase().accountTransactions.find(item => item.id === id);
  if (!posting || posting.reversed || posting.sourceId !== sourceId || posting.source !== source
    || posting.accountId !== accountId || posting.amount !== amount
    || posting.type !== (amount < 0 ? "withdrawal" : "deposit")) {
    throwError("Banking posting is inconsistent; reconcile it before editing", 409);
  }
  return posting;
}

function deleteWithdrawal(withdrawalId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().withdrawals.findIndex((item) => item.id === withdrawalId);
  if (index === -1) throwError("Withdrawal not found", 404);

  const withdrawal = requestDatabase().withdrawals[index];
  reverseAccountTransaction(withdrawal.accountTransactionId);
  requestDatabase().withdrawals.splice(index, 1);
  recordFinancialVoid("withdrawal", withdrawal, currentUser, reason, withdrawal.id);
  addAudit(currentUser, "withdrawal:void", `${withdrawal.type} ${withdrawal.amount}`);
  return withdrawal;
}

function createBankAccount(body, currentUser) {
  if (!body.name) throwError("Account name is required", 400);
  const account = {
    id: newId("acct"),
    name: cleanText(body.name),
    type: body.type === "Cashbox" ? "Cashbox" : "Bank",
    openingBalance: optionalMoney(body.openingBalance),
    currentBalance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    depositAdjustment: 0,
    withdrawalAdjustment: 0,
    balanceAdjustment: 0,
    active: true,
    createdAt: new Date().toISOString(),
  };
  requestDatabase().bankAccounts.push(account);
  updateAccountBalances(requestDatabase());
  addAudit(currentUser, "bank-account:create", account.name);
  return account;
}

function adjustBankAccount(accountId, body, currentUser) {
  const account = requestDatabase().bankAccounts.find((item) => item.id === accountId);
  if (!account) throwError("Bank account not found", 404);
  const amount = signedMoneyNumber(body.adjustmentAmount);
  const reason = cleanText(body.reason || "");
  if (amount === null || amount === 0) throwError("Enter a non-zero reconciliation adjustment", 400);
  if (!reason) throwError("A reconciliation reason is required", 400);

  const adjustmentId = newId("adj");
  addAccountTransaction({
    accountId: account.id,
    date: normalizeDateOnly(body.date),
    type: amount > 0 ? "deposit" : "withdrawal",
    source: "reconciliation_adjustment",
    sourceId: adjustmentId,
    description: `Reconciliation adjustment: ${reason}`,
    amount,
    createdBy: currentUser.id,
  });
  addAudit(currentUser, "bank-account:reconciliation-adjustment", `${account.name}: ${amount} (${reason})`);
  return account;
}

function deleteBankAccount(accountId, currentUser) {
  const index = requestDatabase().bankAccounts.findIndex((item) => item.id === accountId);
  if (index === -1) throwError("Bank account not found", 404);

  const account = requestDatabase().bankAccounts[index];
  if (["acct-cashbox", "acct-al-nouran", "acct-jumhouria"].includes(account.id)) {
    throwError("Default cashbox and bank accounts cannot be deleted.", 400);
  }
  if (requestDatabase().accountTransactions.some((transaction) => transaction.accountId === account.id && !transaction.reversed)) {
    throwError("This account has active transactions. Delete or reverse those records first.", 400);
  }

  requestDatabase().bankAccounts.splice(index, 1);
  addAudit(currentUser, "bank-account:delete", account.name);
  return account;
}

function createInternalTransfer(body, currentUser) {
  const from = requireAccount(body.fromAccountId);
  const to = requireAccount(body.toAccountId);
  if (from.id === to.id) throwError("Transfer accounts must be different", 400);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Transfer amount must be greater than zero", 400);
  const transfer = {
    id: newId("trf"),
    transferNumber: `TRF-${requestDatabase().settings.nextTransfer++}`,
    date: normalizeDateOnly(body.date),
    fromAccountId: from.id,
    fromAccountName: from.name,
    toAccountId: to.id,
    toAccountName: to.name,
    amount,
    notes: cleanText(body.notes || ""),
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  transfer.outTransactionId = addAccountTransaction({
    accountId: from.id,
    date: transfer.date,
    type: "withdrawal",
    source: "internal_transfer",
    sourceId: transfer.id,
    description: `${transfer.transferNumber} to ${to.name}`,
    amount: -amount,
    createdBy: currentUser.id,
  });
  transfer.inTransactionId = addAccountTransaction({
    accountId: to.id,
    date: transfer.date,
    type: "deposit",
    source: "internal_transfer",
    sourceId: transfer.id,
    description: `${transfer.transferNumber} from ${from.name}`,
    amount,
    createdBy: currentUser.id,
  });
  requestDatabase().internalTransfers.push(transfer);
  addAudit(currentUser, "transfer:create", `${from.name} -> ${to.name}`);
  return transfer;
}

function updateInternalTransfer(transferId, body, currentUser) {
  const transfer = requestDatabase().internalTransfers.find(item => item.id === transferId);
  if (!transfer) throwError("Internal transfer not found", 404);
  const out = requireBankingPosting(transfer.outTransactionId, transfer.id, "internal_transfer", transfer.fromAccountId, -transfer.amount);
  const incoming = requireBankingPosting(transfer.inTransactionId, transfer.id, "internal_transfer", transfer.toAccountId, transfer.amount);
  const from = requireAccount(body.fromAccountId), to = requireAccount(body.toAccountId);
  if (from.id === to.id) throwError("Transfer accounts must be different", 400);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Transfer amount must be greater than zero", 400);
  const date = normalizeDateOnly(body.date), notes = cleanText(body.notes || "");
  const before = JSON.stringify({ ...transfer, postings: [{ ...out }, { ...incoming }] });
  // All validation is complete before either side changes. The existing mutation
  // queue, rollback snapshot and storage transaction commit both sides together.
  Object.assign(transfer, { date, notes, amount, fromAccountId: from.id, fromAccountName: from.name,
    toAccountId: to.id, toAccountName: to.name });
  Object.assign(out, { date, accountId: from.id, accountName: from.name, amount: -amount,
    description: `${transfer.transferNumber} to ${to.name}` });
  Object.assign(incoming, { date, accountId: to.id, accountName: to.name, amount,
    description: `${transfer.transferNumber} from ${from.name}` });
  updateAccountBalances(requestDatabase());
  addAudit(currentUser, "transfer:update", `before=${before} after=${JSON.stringify({ ...transfer, postings: [out, incoming] })}`);
  return transfer;
}

function deleteInternalTransfer(transferId, currentUser, reason = "Administrative void") {
  const index = requestDatabase().internalTransfers.findIndex((item) => item.id === transferId);
  if (index === -1) throwError("Internal transfer not found", 404);

  const transfer = requestDatabase().internalTransfers[index];
  reverseAccountTransaction(transfer.outTransactionId);
  reverseAccountTransaction(transfer.inTransactionId);
  requestDatabase().internalTransfers.splice(index, 1);
  recordFinancialVoid("internal-transfer", transfer, currentUser, reason, transfer.transferNumber);
  addAudit(currentUser, "transfer:void", transfer.transferNumber);
  return transfer;
}

function addAccountTransaction({ accountId, date, type, source, sourceId, description, amount, createdBy }) {
  const account = requireAccount(accountId);
  const transaction = {
    id: newId("txn"),
    accountId: account.id,
    accountName: account.name,
    date: date || dateOnly(),
    type,
    source,
    sourceId,
    description: cleanText(description || source),
    amount: roundMoney(amount),
    createdBy,
    createdAt: new Date().toISOString(),
  };
  requestDatabase().accountTransactions.push(transaction);
  updateAccountBalances(requestDatabase());
  return transaction.id;
}

function reverseAccountTransaction(transactionId) {
  const transaction = requestDatabase().accountTransactions.find((item) => item.id === transactionId);
  if (!transaction) return;
  transaction.reversed = true;
  updateAccountBalances(requestDatabase());
}

function updateAccountBalances(source) {
  if (!source.bankAccounts) return;
  for (const account of source.bankAccounts) {
    const totals = accountTransactionTotals(source, account.id);
    const deposits = totals.deposits + requiredMillimes(account.depositAdjustment ?? 0);
    const withdrawals = totals.withdrawals + requiredMillimes(account.withdrawalAdjustment ?? 0);
    const positiveDeposits = deposits > 0n ? deposits : 0n;
    const positiveWithdrawals = withdrawals > 0n ? withdrawals : 0n;
    account.totalDeposits = amountNumber(positiveDeposits);
    account.totalWithdrawals = amountNumber(positiveWithdrawals);
    account.currentBalance = amountNumber(requiredMillimes(account.openingBalance ?? 0) + positiveDeposits
      - positiveWithdrawals + requiredMillimes(account.balanceAdjustment ?? 0));
  }
}

function accountTransactionTotals(source, accountId) {
  let deposits = 0n;
  let withdrawals = 0n;
  for (const item of source.accountTransactions ?? []) {
    if (item.accountId !== accountId || item.reversed) continue;
    const value = requiredMillimes(item.amount);
    if (value > 0n) deposits += value;
    else withdrawals -= value;
  }
  return { deposits, withdrawals };
}

function recalculateSalePaymentStatus(sale, source = requestDatabase()) {
  const paid = sumMoney((source.customerPayments || []).filter(payment => payment.saleId === sale.id).map(payment => payment.amount));
  sale.totalPaid = paid;
  sale.remainingBalance = Math.max(sumMoney([sale.total || 0, -sale.totalPaid]), 0);
  if (sale.remainingBalance <= 0 && sale.total > 0) sale.paymentStatus = "Paid";
  else if (sale.totalPaid > 0) sale.paymentStatus = "Partially Paid";
  else sale.paymentStatus = "Unpaid";
}

function recalculatePurchasePaymentStatus(purchase) {
  purchase.paidAmount = roundMoney(purchase.paidAmount || 0);
  purchase.remainingBalance = Math.max(sumMoney([purchase.total || 0, -purchase.paidAmount]), 0);
  if (purchase.remainingBalance <= 0 && purchase.total > 0) purchase.paymentStatus = "Paid";
  else if (purchase.paidAmount > 0) purchase.paymentStatus = "Partially Paid";
  else purchase.paymentStatus = "Unpaid";
}

function remainingBalance(sale) {
  recalculateSalePaymentStatus(sale);
  return sale.remainingBalance;
}

function defaultCashAccount() {
  const account = requestDatabase().bankAccounts.find((item) => item.id === "acct-cashbox") || requestDatabase().bankAccounts.find((item) => item.type === "Cashbox") || requestDatabase().bankAccounts[0];
  if (!account) throwError("No cashbox or bank account is configured", 400);
  return account;
}

function requireAccount(id) {
  const accountId = assertRecordId(id, "Bank account id");
  const account = requestDatabase().bankAccounts.find((item) => item.id === accountId && item.active !== false);
  if (!account) throwError("Valid cashbox or bank account is required", 400);
  return account;
}

function requirePaymentAccount(id, currentUser) {
  const account = requireAccount(id);
  if (!hasPermission(currentUser, "viewBankAccounts") && account.type !== "Cashbox") {
    throwError("Your role may record customer payments only to a cashbox account", 403);
  }
  return account;
}

function normalizePaymentMethod(value, fallback = "Cash") {
  const method = cleanText(value || fallback);
  const aliases = {
    Credit: "Credit / On Account",
    "On Account": "Credit / On Account",
    "Credit/On Account": "Credit / On Account",
  };
  const normalized = aliases[method] || method;
  return ["Cash", "Bank Transfer", "Cheque", "Other", "Credit / On Account"].includes(normalized) ? normalized : fallback;
}

function normalizePayrollMonth(value) {
  const month = cleanText(value);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throwError("Salary month must use YYYY-MM format", 400);
  }
  return month;
}

function customerOutstandingBalance(customerId, options = {}) {
  return sumMoney(requestDatabase().sales
    .filter(sale => sale.customerId === customerId && sale.id !== options.excludeSaleId)
    .map(sale => remainingBalance(sale)));
}

function customerCreditLimitWarning(customerId, additionalDebt = 0, options = {}) {
  const customer = requestDatabase().customers.find((item) => item.id === customerId);
  const creditLimit = moneyNumber(customer?.creditLimit) ?? 0;
  if (!customer || creditLimit <= 0 || additionalDebt <= 0) return null;
  const currentOutstanding = customerOutstandingBalance(customerId, options);
  const projectedOutstanding = sumMoney([currentOutstanding, additionalDebt]);
  if (projectedOutstanding <= creditLimit) return null;
  return {
    customerId,
    customerName: customer.name,
    creditLimit,
    currentOutstanding,
    addedDebt: roundMoney(additionalDebt),
    projectedOutstanding,
    exceededBy: sumMoney([projectedOutstanding, -creditLimit]),
  };
}

function normalizeMedicine(body, existingId, existingCreatedAt) {
  const required = ["name", "sku", "category", "batch", "supplierId", "expiry"];
  for (const field of required) {
    if (!String(body[field] || "").trim()) throwError(`${field} is required`, 400);
  }
  const supplierId = assertRecordId(body.supplierId, "Supplier id");
  if (!requestDatabase().suppliers.some((supplier) => supplier.id === supplierId)) {
    throwError("Valid supplier is required", 400);
  }
  return {
    id: existingId || newId("med"),
    name: cleanText(body.name),
    sku: cleanText(body.sku),
    category: cleanText(body.category),
    batch: cleanText(body.batch),
    productionDate: body.productionDate ? normalizeDateOnly(body.productionDate) : "",
    supplierId,
    location: cleanText(body.location || ""),
    stock: nonNegativeNumber(body.stock),
    reorderLevel: nonNegativeNumber(body.reorderLevel),
    cost: optionalMoney(body.cost),
    price: optionalMoney(body.price),
    expiry: normalizeDateOnly(body.expiry),
    createdAt: existingCreatedAt || body.createdAt || new Date().toISOString(),
  };
}

function normalizePartner(body, prefix, existing = {}) {
  if (!body.name || !body.phone) throwError("Name and phone are required", 400);
  const partner = {
    id: existing.id || newId(prefix === "supplier" ? "sup" : "cus"),
    name: cleanText(body.name),
    type: cleanText(body.type || existing.type || (prefix === "customer" ? "Customer" : "Supplier")),
    phone: cleanText(body.phone),
    email: body.email ? assertEmail(body.email) : "",
    address: cleanText(body.address || ""),
    createdAt: existing.createdAt || new Date().toISOString(),
  };
  if (prefix === "customer") {
    partner.creditLimit = optionalMoney(body.creditLimit);
    const rawMedicalRepId = body.medicalRepId ?? existing.medicalRepId ?? "";
    const medicalRepId = rawMedicalRepId ? assertRecordId(rawMedicalRepId, "Medical rep id") : "";
    if (medicalRepId && !requestDatabase().medicalReps.some((medicalRep) => medicalRep.id === medicalRepId)) {
      throwError("Selected medical rep was not found", 400);
    }
    partner.medicalRepId = medicalRepId;
  }
  return partner;
}

function requireCustomerCreditAuthority(currentUser, existing, body) {
  if (hasPermission(currentUser, "partners")) return;
  const requested = moneyNumber(body.creditLimit);
  const current = moneyNumber(existing?.creditLimit) ?? 0;
  const next = requested === null ? current : requested;
  if (next !== current || (!existing && next !== 0)) {
    throwError("Only an authorized manager may set or change a customer credit limit", 403);
  }
}

function normalizeMedicalRep(body, existing = {}) {
  const name = cleanText(body.name ?? existing.name ?? "");
  if (!name) throwError("Medical rep name is required", 400);
  return normalizeMedicalRepRecord({
    id: existing.id || newId("mrep"),
    name,
    phone: cleanText(body.phone ?? existing.phone ?? ""),
    territory: cleanText(body.territory ?? existing.territory ?? ""),
    createdAt: existing.createdAt || new Date().toISOString(),
  });
}

function normalizeMedicalRepRecord(medicalRep) {
  medicalRep.id = cleanText(medicalRep.id) || newId("mrep");
  medicalRep.name = cleanText(medicalRep.name || "Unnamed Medical Rep");
  medicalRep.phone = cleanText(medicalRep.phone || "");
  medicalRep.territory = cleanText(medicalRep.territory || medicalRep.area || "");
  medicalRep.createdAt = medicalRep.createdAt || new Date().toISOString();
  delete medicalRep.area;
  return medicalRep;
}

function assignCustomersToMedicalRep(medicalRepId, customerIds) {
  const requested = new Set(validatedMedicalRepCustomerIds(customerIds));
  for (const customer of requestDatabase().customers) {
    if (customer.medicalRepId === medicalRepId && !requested.has(customer.id)) customer.medicalRepId = "";
    if (requested.has(customer.id)) customer.medicalRepId = medicalRepId;
  }
}

function validatedMedicalRepCustomerIds(customerIds) {
  if (!Array.isArray(customerIds) || customerIds.length > 500) throwError("Customer selection is invalid", 400);
  const requestedIds = [...new Set(customerIds.map((id) => assertRecordId(id, "Customer id")))];
  const missingId = requestedIds.find((customerId) => !requestDatabase().customers.some((customer) => customer.id === customerId));
  if (missingId) throwError("One or more selected customers were not found", 400);
  return requestedIds;
}

function requireMedicalRep(medicalRepId) {
  const medicalRep = requestDatabase().medicalReps.find((item) => item.id === assertRecordId(medicalRepId, "Medical rep id"));
  if (!medicalRep) throwError("Medical rep not found", 404);
  return medicalRep;
}

function requireCustomer(customerId) {
  const customer = requestDatabase().customers.find((item) => item.id === assertRecordId(customerId, "Customer id"));
  if (!customer) throwError("Customer not found", 404);
  return customer;
}

function normalizeProfitPartner(body, existing = {}) {
  const name = cleanText(body.name || existing.name);
  if (!name) throwError("Partner name is required", 400);
  return normalizeProfitPartnerRecord({
    id: existing.id || newId("partner"),
    name,
    createdAt: existing.createdAt || new Date().toISOString(),
  });
}

function normalizeProfitPartnerRecord(partner) {
  partner.id = cleanText(partner.id) || newId("partner");
  partner.name = cleanText(partner.name || "Unnamed Partner");
  partner.createdAt = partner.createdAt || new Date().toISOString();
  delete partner.profit;
  delete partner.percentage;
  return partner;
}

function normalizePartnerProductLink(body, partnerId, existing = {}) {
  const medicineId = assertRecordId(body.medicineId || body.productId || existing.medicineId || "", "Medicine id");
  const medicine = requestDatabase().medicines.find((item) => item.id === medicineId);
  if (!medicine) throwError("Valid medicine is required", 400);
  const percentage = percentageNumber(body.percentage ?? existing.percentage);
  if (!percentage || percentage <= 0 || percentage > 100) throwError("Partner percentage must be between 0 and 100", 400);
  const duplicate = requestDatabase().partnerProductLinks.find((link) => link.partnerId === partnerId && link.medicineId === medicine.id && link.id !== existing.id);
  if (duplicate) throwError("This product is already linked to this partner", 409);
  return normalizePartnerProductLinkRecord({
    id: existing.id || newId("plink"),
    partnerId,
    medicineId: medicine.id,
    percentage,
    createdAt: existing.createdAt || new Date().toISOString(),
  });
}

function normalizePartnerProductLinkRecord(link) {
  link.id = cleanText(link.id) || newId("plink");
  link.partnerId = cleanText(link.partnerId || "");
  link.medicineId = cleanText(link.medicineId || link.productId || "");
  link.percentage = percentageNumber(link.percentage);
  link.createdAt = link.createdAt || new Date().toISOString();
  delete link.productId;
  delete link.profit;
  return link;
}

function ensureUniqueProfitPartnerName(name, partnerId = "") {
  const normalized = String(name || "").trim().toLowerCase();
  if (!normalized) throwError("Partner name is required", 400);
  if (requestDatabase().partners.some((partner) => partner.id !== partnerId && partner.name.toLowerCase() === normalized)) {
    throwError("A partner with this name already exists", 409);
  }
}

function normalizeVendor(body, existing = {}) {
  const name = cleanText(body.name || existing.name);
  if (!name) throwError("Vendor name is required", 400);
  return normalizeVendorRecord({
    id: existing.id || newId("ven"),
    name,
    phone: body.phone ?? existing.phone ?? "",
    type: body.type ?? body.activity ?? existing.type ?? "",
    notes: body.notes ?? existing.notes ?? "",
    active: body.active === undefined ? existing.active !== false : body.active !== false,
    createdAt: existing.createdAt || new Date().toISOString(),
  });
}

function normalizeVendorRecord(vendor) {
  vendor.id = cleanText(vendor.id) || newId("ven");
  vendor.name = cleanText(vendor.name || "Unnamed Vendor");
  vendor.phone = cleanText(vendor.phone || "");
  vendor.type = cleanText(vendor.type || vendor.activity || "");
  vendor.notes = cleanText(vendor.notes || "");
  vendor.active = vendor.active !== false;
  vendor.createdAt = vendor.createdAt || new Date().toISOString();
  delete vendor.activity;
  return vendor;
}

function ensureUniqueVendorName(name, vendorId = "") {
  const normalized = String(name || "").trim().toLowerCase();
  if (!normalized) throwError("Vendor name is required", 400);
  if (requestDatabase().vendors.some((vendor) => vendor.id !== vendorId && vendor.name.toLowerCase() === normalized)) {
    throwError("A vendor with this name already exists", 409);
  }
}

function requireVendor(vendorId, options = {}) {
  const id = assertRecordId(vendorId, "Vendor id");
  const vendor = requestDatabase().vendors.find((item) => item.id === id);
  if (!vendor) throwError("Vendor is required", 400);
  if (vendor.active === false && !options.allowInactive) {
    throwError("This vendor is inactive. Reactivate it or choose another vendor.", 400);
  }
  return vendor;
}

function vendorIdForExpense(source, expense) {
  const existingVendorId = cleanText(expense.vendorId || "");
  if (existingVendorId && !isLegacySystemVendorId(existingVendorId) && source.vendors.some((vendor) => vendor.id === existingVendorId)) {
    return existingVendorId;
  }

  const vendorName = cleanText(expense.vendorName || expense.paidTo || "");
  if (vendorName) {
    const existing = source.vendors.find((vendor) => vendor.name.toLowerCase() === vendorName.toLowerCase());
    if (existing) return existing.id;
    const vendor = normalizeVendorRecord({
      id: newId("ven"),
      name: vendorName,
      phone: "",
      type: "Imported",
      notes: "Created automatically from legacy expense paid-to text.",
      active: true,
      createdAt: new Date().toISOString(),
    });
    source.vendors.push(vendor);
    return vendor.id;
  }

  return "";
}

function isLegacySystemVendorId(id) {
  return ["ven-unassigned", "ven-payroll"].includes(String(id || ""));
}

/** @param {{role: unknown}} user @param {string} permission */
function requirePermission(user, permission) {
  if (!hasPermission(user, permission)) throwError("You do not have permission for this action", 403);
}

/** @param {{role: unknown}} user @param {readonly string[]} permissions */
function requireAnyPermission(user, permissions) {
  if (!permissions.some((permission) => hasPermission(user, permission))) {
    throwError("You do not have permission for this action", 403);
  }
}

/** @param {{role: unknown}} user @param {string} permission */
function hasPermission(user, permission) {
  const allowed = isOperationalRole(user.role) ? permissionsByRole[user.role] : [];
  return allowed.includes("all") || allowed.includes(permission);
}

/** @param {string} name @param {number} fallback @param {number} min @param {number} max */
function boundedEnvironmentNumber(name, fallback, min, max) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= min && value <= max ? Math.floor(value) : fallback;
}

/** @param {ApiRequest} request @param {ServerResponse} response */
function applySecurityHeaders(request, response) {
  response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  if (process.env.ALNAWAA_ENABLE_HSTS === "true") {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (request.url?.startsWith("/api/")) response.setHeader("Cache-Control", "no-store");
}

/** @param {ApiRequest} request @param {string} scope */
function rateLimitKey(request, scope) {
  const remoteAddress = request.socket.remoteAddress || "unknown";
  // The production listener is loopback-only. In that deployment, Nginx is
  // the trusted peer and supplies the browser address; never trust this header
  // from a non-loopback connection.
  const forwarded = isLoopbackAddress(remoteAddress) ? firstForwardedAddress(request.headers["x-forwarded-for"]) : "";
  return `${scope}:${forwarded || remoteAddress}`;
}

/** @param {string} address */
function isLoopbackAddress(address) {
  return ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(String(address || "").toLowerCase());
}

/** @param {string | string[] | undefined} value */
function firstForwardedAddress(value) {
  if (typeof value !== "string") return "";
  const address = value.split(",", 1)[0].trim();
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(address)) {
    return address.split(".").every((part) => Number(part) <= 255) ? address : "";
  }
  return /^[a-f0-9:]{2,45}$/i.test(address) ? address.toLowerCase() : "";
}

/** @param {ApiRequest} request @param {ReturnType<typeof createRateLimiter>} limiter @param {string} scope */
function enforceRateLimit(request, limiter, scope) {
  const key = rateLimitKey(request, scope);
  const result = limiter.consume(key);
  if (result.allowed) return;
  throw Object.assign(new Error("Too many requests. Please retry shortly."), {
    statusCode: 429, retryAfterSeconds: result.retryAfterSeconds,
  });
}

/** @param {string | undefined} method @returns {method is "POST" | "PUT" | "PATCH" | "DELETE"} */
function isStateChangingMethod(method) {
  return method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
}

/** @param {string} pathname */
function requiresIdempotency(pathname) {
  return !["/api/login", "/api/logout", "/api/me/account"].includes(pathname);
}

/** @param {ApiRequest} request */
function assertSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throwError("Invalid request origin", 403);
  }
  const host = request.headers.host;
  if (!host || parsed.host !== host) throwError("Cross-origin request denied", 403);
}

/** @param {ApiRequest} request @param {ActiveSession} session */
function enforceCsrf(request, session) {
  assertSameOrigin(request);
  const token = request.headers["x-csrf-token"];
  if (!timingSafeTextEqual(token, session.csrfToken)) {
    throw Object.assign(new Error("Invalid request token"), { statusCode: 403, code: "CSRF_TOKEN_INVALID" });
  }
}

/** @param {string} userId */
async function createSession(userId) {
  const session = buildSession(userId);
  if (activeStorage.kind === "postgres") {
    await activeStorage.createSession(persistentSessionData(session));
    return session;
  }
  applyLocalSessionChanges({ createSession: persistentSessionData(session), localSession: session });
  return session;
}

/** @param {string} userId @returns {ActiveSession} */
function buildSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  return {
    token,
    userId,
    csrfToken: csrfTokenForSession(token),
    createdAt: new Date(now).toISOString(),
    expiresAt: now + SESSION_TTL_MS,
  };
}

/** @param {ActiveSession} session @returns {import("./lib/backend-contracts").SessionCreation} */
function persistentSessionData(session) {
  return {
    tokenHash: sessionTokenHash(session.token),
    userId: session.userId,
    expiresAt: new Date(session.expiresAt),
  };
}

/** @param {SessionChanges} [changes] */
function applyLocalSessionChanges(changes = {}) {
  if (!changes || activeStorage.kind === "postgres") return;
  if (changes.revokeUserId) {
    for (const [token, session] of sessions.entries()) {
      if (session.userId === changes.revokeUserId) sessions.delete(token);
    }
  }
  if (changes.revokeAllExceptTokenHash !== undefined) {
    for (const token of sessions.keys()) {
      if (sessionTokenHash(token) !== changes.revokeAllExceptTokenHash) sessions.delete(token);
    }
  }
  if (!changes.createSession) return;
  const session = changes.localSession;
  if (!session?.token) throw new Error("Local session creation requires its raw token.");
  cleanupSessions();
  const userSessions = [...sessions.values()]
    .filter((item) => item.userId === session.userId)
    .sort((a, b) => a.expiresAt - b.expiresAt);
  while (userSessions.length >= 5) {
    const oldest = userSessions.shift();
    if (oldest) sessions.delete(oldest.token);
  }
  if (sessions.size >= 10_000) cleanupSessions(true);
  sessions.set(session.token, session);
}

/** @param {ApiRequest} request @param {boolean} [revokeExpired] @returns {Promise<ActiveSession | null>} */
async function getCurrentSession(request, revokeExpired = true) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  if (activeStorage.kind === "postgres") {
    const session = await activeStorage.getSession(sessionTokenHash(token));
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      if (revokeExpired && session && !session.revokedAt) await activeStorage.revokeSession(sessionTokenHash(token));
      return null;
    }
    return {
      token,
      userId: session.userId,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.getTime(),
      csrfToken: csrfTokenForSession(token),
    };
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  return session;
}

/** @param {ActiveSession} session */
function currentUserForSession(session) {
  const user = requestDatabase().users.find((item) => item.id === session.userId);
  return user?.status === "Active" ? user : null;
}

/** @param {string} token */
async function revokeSession(token) {
  if (activeStorage.kind === "postgres") {
    await activeStorage.revokeSession(sessionTokenHash(token));
    return;
  }
  sessions.delete(token);
}

function cleanupSessions(force = false) {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt <= now || (force && sessions.size > 9_000)) sessions.delete(token);
  }
}

/** @param {string} token */
function sessionTokenHash(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

/** @param {string} token */
function csrfTokenForSession(token) {
  return crypto.createHmac("sha256", SESSION_SIGNING_KEY).update(`csrf:${token}`).digest("base64url");
}

/** @param {string} token */
function sessionCookie(token, maxAge = Math.floor(SESSION_TTL_MS / 1000)) {
  const flags = [`${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", "Priority=High", `Max-Age=${maxAge}`];
  if (SECURE_COOKIES) flags.push("Secure");
  return flags.join("; ");
}

/** @param {ServerResponse} response @param {string} token */
function setSessionCookie(response, token) {
  response.setHeader("Set-Cookie", sessionCookie(token));
}

/** @param {ServerResponse} response */
function clearSessionCookie(response) {
  response.setHeader("Set-Cookie", sessionCookie("", 0));
}

/** @param {ApiRequest} request @param {string} name */
function getCookie(request, name) {
  const cookieHeader = request.headers.cookie || "";
  const cookies = Object.fromEntries(
    cookieHeader
      .split(";")
      .map((cookie) => cookie.trim().split("="))
      .filter((pair) => pair.length === 2)
  );
  return cookies[name] || "";
}

/** @param {ApiRequest} request @param {{maxBytes?: number}} [options] @returns {Promise<JsonObject>} */
function readJsonBody(request, options = {}) {
  const maxBytes = options.maxBytes || MAX_REQUEST_BODY_BYTES;
  if (request.__alnawaaJsonBodyPromise) return request.__alnawaaJsonBodyPromise;
  const declaredLength = Number(request.headers["content-length"] || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return Promise.reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
  }
  request.__alnawaaJsonBodyPromise = new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let receivedBytes = 0;
    let settled = false;
    /** @param {unknown} error */
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    request.on("data", (chunk) => {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes) {
        request.destroy();
        fail(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (settled) return;
      request.__alnawaaBodyBytes = receivedBytes;
      if (receivedBytes === 0) {
        request.__alnawaaParsedBody = {};
        settled = true;
        return resolve({});
      }
      try {
        /** @type {unknown} */
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        const body = assertPlainObject(parsed);
        assertSafeJson(body);
        request.__alnawaaParsedBody = body;
        settled = true;
        resolve(body);
      } catch (error) {
        const invalidBody = error instanceof Error && "statusCode" in error && typeof error.statusCode === "number";
        fail(Object.assign(new Error(invalidBody ? error.message : "Invalid JSON"), { statusCode: invalidBody ? error.statusCode : 400 }));
      }
    });
    request.on("error", fail);
    request.on("aborted", () => fail(Object.assign(new Error("Request body was interrupted"), { statusCode: 400 })));
  });
  return request.__alnawaaJsonBodyPromise;
}

/** @param {ApiRequest} request */
async function readVoidReason(request) {
  const body = await readJsonBody(request, { maxBytes: 32_768 });
  assertAllowedKeys(body, ["reason"]);
  const reason = cleanText(body.reason || "");
  if (reason.length < 3) throwError("A void reason of at least 3 characters is required", 400);
  return reason;
}

/** @param {ServerResponse} response @param {number} statusCode @param {unknown} payload */
function sendJson(response, statusCode, payload) {
  if (response.writableEnded) return;
  const requestContext = requestContextStorage.getStore();
  if (requestContext?.stagedWrite) {
    if (requestContext.commitPromise) return;
    const stagedWrite = requestContext.stagedWrite;
    requestContext.stagedWrite = null;
    requestContext.commitPromise = commitIdempotentResponse(stagedWrite, response, statusCode, payload);
    return;
  }
  sendJsonDirect(response, statusCode, payload);
}

/** @param {import("./lib/backend-contracts").StagedWrite<OperationalState>} stagedWrite
 * @param {ServerResponse} response @param {number} statusCode @param {unknown} payload */
async function commitIdempotentResponse(stagedWrite, response, statusCode, payload) {
  const { snapshot, nextDb, base, options } = stagedWrite;
  const storage = activeStorage;
  if (storage.kind !== "postgres") throw new Error("A staged idempotent write requires PostgreSQL storage.");
  /** @type {JsonValue} */
  const persistedResponseBody = JSON.parse(JSON.stringify(payload));
  const write = async () => {
    const result = await storage.saveDatabase(snapshot, base, {
      ...options,
      idempotency: {
        ...options.idempotency,
        responseCode: statusCode,
        responseBody: persistedResponseBody,
      },
    });
    snapshot.settings.storageRevision = result.storageRevision;
    nextDb.settings.storageRevision = result.storageRevision;
    const revokedUserId = options.sessionChanges?.revokeUserId;
    const users = Array.isArray(snapshot.users) ? snapshot.users : [];
    if (revokedUserId && !users.some(user => isPlainObject(user) && user.id === revokedUserId)) {
      // PostgreSQL SetNull is authoritative. Publish only the database projection.
      await refreshCommittedDatabase(true);
    } else if (result.storageRevision >= persistedDb.settings.storageRevision) {
      persistedDb = snapshot;
    }
    return result;
  };
  const queued = saveQueue.then(write, write);
  saveQueue = queued.then(() => {}, () => {});
  await queued;
  sendJsonDirect(response, statusCode, payload);
}

/** @param {ServerResponse} response @param {number} statusCode @param {unknown} payload */
function sendJsonDirect(response, statusCode, payload) {
  if (response.writableEnded) return;
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

/** @param {ApiRequest} request */
function canonicalRequestBodyHash(request) {
  if (!request?.__alnawaaJsonBodyPromise) {
    throw new Error("Idempotent write did not parse its request body before persistence.");
  }
  // Middleware awaits the parser even for routes without a JSON body contract.
  // Keep existing JSON hashes compatible with already completed requests.
  // The route/method/user/key remain part of the unique database identity.
  if (!request.__alnawaaParsedBody) {
    throw new Error("Idempotent request body was not available for hashing.");
  }
  const identity = request.__alnawaaBodyBytes === 0 ? "alnawaa:empty-body:v1" : canonicalJson(request.__alnawaaParsedBody);
  return crypto.createHash("sha256").update(identity).digest("hex");
}

function replayIdempotentRequest(currentUser) {
  const context = requestContextStorage.getStore();
  const record = context?.replay;
  if (!record) return;
  // Called after the route's current RBAC/feature checks, before resource
  // existence/business validation. Deleted resources may only exist in the
  // authenticated user's stored response, which retains their ownership.
  if (!context.idempotency) throw new Error("A saved replay requires a validated request identity.");
  const requestPath = context.idempotency.path;
  const saleMatch = requestPath.match(/^\/api\/sales\/([^/]+)/);
  if (saleMatch || /^\/api\/(customer-payments|delivery-receipts)\//.test(requestPath)) {
    const payload = isPlainObject(record.responseBody) ? record.responseBody : null;
    const saved = payload?.sale || payload?.payment || payload?.receipt;
    const saleId = saleMatch ? decodeRecordId(saleMatch[1], "Sale id") : isPlainObject(saved) ? saved.saleId : undefined;
    const sale = requestDatabase().sales.find(item => item.id === saleId);
    requireOperationalRecordAccess(currentUser, sale || saved, "invoice or receipt");
    if (payload?.sale) requireOperationalRecordAccess(currentUser, payload.sale, "invoice");
  }
  const payload = record.responseBody;
  throw Object.assign(new Error("An identical completed request is being replayed."), {
    code: "IDEMPOTENCY_REPLAY", responseCode: record.responseCode,
    responseBody: isPlainObject(payload) && (payload.sale || payload.bonus) ? sanitizeSaleResponse(payload, currentUser) : payload,
  });
}

/** @param {JsonValue} value @returns {string} */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function operationalAccess(source, user) {
  const feature = key => canAccessFeature(user, key, source);
  const permission = key => hasPermission(user, key);
  const invoices = feature("invoices");
  const debts = feature("customerDebts");
  const purchases = feature("purchases") && permission("purchases");
  const reports = feature("reports");
  const sales = feature("sales");
  const reportSales = reports && (sales || (!hasBaseFeatureAccess(user.role, "sales") && invoices && permission("viewProfitReports")));
  return {
    invoices, debts, purchases, sales, reportSales,
    saleCosts: permission("viewProfitReports") && reportSales,
    inventory: feature("inventory") && permission("inventory"),
    suppliers: feature("suppliers"),
    customers: feature("customers"),
    partners: feature("partners"),
    expenses: feature("expenses") && permission("viewExpenses"),
    vendors: feature("vendors") || feature("expenses"),
    payroll: feature("payroll") && permission("viewExpenses"),
    banking: feature("banking") && permission("viewBankAccounts"),
  };
}

function sanitizeDatabase(source, user) {
  const access = operationalAccess(source, user);
  const feature = key => canAccessFeature(user, key, source);
  const availableFeatures = featureCatalog.filter(({ key }) => feature(key)).map(({ key }) => key);
  if (SALES_ANALYTICS_ENABLED && activeStorage.kind === "postgres" && ["Admin", "Manager"].includes(user.role) &&
      ["sales", "reports", "accounting"].every(feature)) availableFeatures.push("salesAnalytics");
  const scopedSales = scopedOperationalRecords(source.sales, user);
  const sales = access.sales || access.invoices || access.debts || access.reportSales ? scopedSales : [];
  const saleIds = new Set(boundedRecords(sales).map(sale => sale.id));
  const payments = access.invoices || access.debts
    ? source.customerPayments.filter(payment => saleIds.has(payment.saleId)) : [];
  const boundedPurchaseIds = new Set(access.purchases ? boundedRecords(source.purchases).map(purchase => purchase.id) : []);
  const supplierPayments = access.purchases
    ? source.supplierPayments.filter(payment => boundedPurchaseIds.has(payment.purchaseId)) : [];
  const voidedExpenses = new Set((source.financialVoids || []).filter(v => v.entityType === "expense").map(v => v.entityId));
  const expenses = access.expenses ? source.expenses
    .filter(expense => !voidedExpenses.has(expense.id) && isOperatingExpense(expense, source.salaryPayments)) : [];
  const eligiblePaymentLookup = access.sales || access.purchases || access.expenses || access.payroll ||
    ((access.invoices || access.debts) && hasPermission(user, "createPaymentReceipts"));
  const paymentAccounts = eligiblePaymentLookup ? source.bankAccounts
    .filter(account => account.active !== false && (hasPermission(user, "viewBankAccounts") || account.type === "Cashbox"))
    .map(({ id, name }) => ({ id, name })) : [];
  /** @param {...{length: number}} collections */
  const capped = (...collections) => collections.some(rows => rows.length > MAX_BOOTSTRAP_RECORDS);
  /** @param {boolean} allowed @param {boolean} incomplete @returns {import("./lib/backend-contracts").FinancialCoverage} */
  const coverage = (allowed, incomplete, available = true) => !allowed ? "unauthorized"
    : incomplete ? "incomplete" : !available ? "unavailable" : "ready";
  const financialCoverage = {
    reportSales: coverage(access.reportSales, capped(scopedSales)),
    sales: coverage(access.sales || access.invoices || access.debts, capped(sales)),
    receivables: coverage(access.debts, capped(payments, sales, source.customers)),
    purchases: coverage(access.purchases, capped(source.purchases)),
    payables: coverage(access.purchases, capped(supplierPayments, source.purchases, source.suppliers)),
    expenses: coverage(access.expenses, capped(expenses)),
    reportExpenses: coverage(access.expenses && access.payroll, capped(expenses)),
    payroll: coverage(access.payroll, capped(source.salaryPayments)),
    banking: coverage(access.banking, capped(source.bankAccounts)),
    withdrawals: coverage(access.banking, capped(source.withdrawals)),
    inventory: coverage(access.inventory, capped(source.medicines), source.medicines.every(medicine => Number.isFinite(medicine.cost))),
    partnerSales: coverage(access.partners && access.reportSales, capped(scopedSales, source.partnerProductLinks)),
    saleCosts: coverage(access.saleCosts, capped(scopedSales), scopedSales.every(sale =>
      [...(sale.items || []), ...(sale.bonusItems || [])].every(item => Number.isFinite(item.unitCost)))),
    organizationWide: hasOrganizationWideRecordAccess(user),
  };
  const legacyDashboardTotals = calculateDashboardPeriodTotals({
    through: currentMonthEnd(),
    sales: access.sales ? scopedSales : [],
    purchases: access.purchases ? source.purchases : [],
    customerPayments: payments,
    supplierPayments,
    expenses,
    salaryPayments: access.payroll ? source.salaryPayments : [],
    withdrawals: access.banking ? source.withdrawals : [],
  });
  const legacyAccess = {
    totalSales: access.sales, totalPurchases: access.purchases,
    paymentsReceived: financialCoverage.receivables === "ready",
    supplierPayments: financialCoverage.payables === "ready",
    expenses: access.expenses && access.payroll, salaries: access.payroll, withdrawals: access.banking,
    cogs: access.sales && financialCoverage.saleCosts === "ready",
    netProfit: access.sales && financialCoverage.saleCosts === "ready" && access.expenses && access.payroll,
  };
  for (const key of Object.keys(legacyDashboardTotals)) if (!legacyAccess[key]) delete legacyDashboardTotals[key];

  return {
    settings: source.settings,
    modules: source.modules,
    features: featureCatalog,
    featureVisibility: hasPermission(user, "all") ? source.featureVisibility : {},
    roleFeatureDefaults: hasPermission(user, "all") ? roleFeatureDefaults() : {},
    availableFeatures,
    suppliers: access.suppliers ? boundedRecords(source.suppliers)
      : access.purchases || access.inventory ? boundedRecords(source.suppliers).map(({ id, name }) => ({ id, name })) : [],
    customers: access.customers ? boundedRecords(source.customers)
      : sales.length || access.sales || access.debts || access.invoices || feature("medicalReps")
        ? boundedRecords(source.customers).map(({ id, name, medicalRepId }) => Object.assign(
          { id, name }, feature("medicalReps") ? { medicalRepId } : {})) : [],
    medicalReps: feature("medicalReps") ? boundedRecords(source.medicalReps) : [],
    salesAttributionAvailable: SALES_ANALYTICS_ENABLED && activeStorage.kind === "postgres" && access.sales && feature("medicalReps"),
    partners: access.partners ? boundedRecords(source.partners) : [],
    partnerProductLinks: access.partners ? boundedRecords(source.partnerProductLinks) : [],
    vendors: access.vendors ? boundedRecords(source.vendors) : [],
    medicines: access.inventory ? boundedRecords(source.medicines)
      : access.sales || access.purchases || access.partners ? boundedRecords(source.medicines).map(sanitizeMedicineForSales) : [],
    purchases: access.purchases ? boundedRecords(source.purchases) : [],
    sales: boundedRecords(sales).map(sale => sanitizeSaleForUser(sale, user, access)),
    users: feature("users") ? boundedRecords(source.users).map(sanitizeUser) : [],
    customerPayments: boundedRecords(payments),
    deliveryReceipts: access.invoices ? boundedRecords(source.deliveryReceipts.filter(receipt => saleIds.has(receipt.saleId))) : [],
    supplierPayments: boundedRecords(supplierPayments),
    expenseCategories: access.expenses ? boundedRecords(source.expenseCategories) : [],
    expenses: boundedRecords(expenses),
    salaryPayments: access.payroll ? boundedRecords(source.salaryPayments) : [],
    withdrawals: access.banking ? boundedRecords(source.withdrawals) : [],
    bankAccounts: access.banking ? boundedRecords(source.bankAccounts) : [],
    paymentAccounts: boundedRecords(paymentAccounts),
    accountTransactions: access.banking ? boundedRecords(source.accountTransactions) : [],
    internalTransfers: access.banking ? boundedRecords(source.internalTransfers) : [],
    dashboardPeriodTotals: legacyDashboardTotals,
    financialCoverage,
    permissions: isOperationalRole(user.role) ? permissionsByRole[user.role] : [],
    auditLogs: hasPermission(user, "all") ? source.auditLogs.slice(-50) : [],
  };
}

/** @param {{role: unknown} | null | undefined} user */
function hasOrganizationWideRecordAccess(user) {
  return user?.role === "Admin" || user?.role === "Manager" || user?.role === "Accountant";
}

function isOperationalRecordAuthorized(user, record) {
  return hasOrganizationWideRecordAccess(user) || Boolean(record?.createdBy && record.createdBy === user?.id);
}

function requireOperationalRecordAccess(user, record, label) {
  if (!record) throwError(`${label} not found`, 404);
  if (!isOperationalRecordAuthorized(user, record)) throwError(`You are not authorized to access this ${label}`, 403);
  return record;
}

function scopedOperationalRecords(records, user) {
  return hasOrganizationWideRecordAccess(user) ? records : records.filter((record) => isOperationalRecordAuthorized(user, record));
}

function boundedRecords(records) {
  if (!Array.isArray(records)) return [];
  return records.length <= MAX_BOOTSTRAP_RECORDS ? records : records.slice(-MAX_BOOTSTRAP_RECORDS);
}

function sanitizeMedicineForSales(medicine) {
  const { cost, supplierId, ...safeMedicine } = medicine;
  return safeMedicine;
}

function sanitizeSaleItemForUser(item, access) {
  if (access.saleCosts) return item;
  const { unitCost, ...safeItem } = item || {};
  return safeItem;
}

function sanitizeSaleForUser(sale, user, access = operationalAccess(requestDatabase(), user)) {
  if (access.saleCosts) return sale;
  return {
    ...sale,
    items: (sale?.items || []).map(item => sanitizeSaleItemForUser(item, access)),
    bonusItems: (sale?.bonusItems || []).map(item => sanitizeSaleItemForUser(item, access)),
  };
}

function sanitizeSaleResponse(result, user) {
  if (!result || typeof result !== "object") return result;
  const access = operationalAccess(requestDatabase(), user);
  const safeResult = { ...result };
  if (result.sale) safeResult.sale = sanitizeSaleForUser(result.sale, user, access);
  if (result.bonus) safeResult.bonus = sanitizeSaleItemForUser(result.bonus, access);
  if (result.creditLimitWarning && !(access.debts && hasOrganizationWideRecordAccess(user))) {
    safeResult.creditLimitWarning = null;
  }
  return safeResult;
}

/** @param {import("./lib/backend-contracts").PublicUser} user */
function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email,
    status: user.status,
  };
}

/** @param {import("./lib/backend-contracts").OperationalUser} user @param {JsonObject} body */
function updateOwnAccount(user, body) {
  assertAllowedKeys(body, ["email", "currentPassword", "newPassword"]);
  const email = body.email ? assertEmail(body.email) : "";
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");
  const wantsEmailChange = email && email !== user.email.toLowerCase();
  const wantsPasswordChange = Boolean(newPassword);

  if (!wantsEmailChange && !wantsPasswordChange) {
    throwError("Enter a new email or password to update your account", 400);
  }
  if (!verifyPassword(currentPassword, user) || isDisallowedPassword(currentPassword)) {
    throwError("Current password is incorrect", 401);
  }

  if (wantsEmailChange) {
    if (requestDatabase().users.some((item) => item.id !== user.id && item.email.toLowerCase() === email)) {
      throwError("Another user already has this email", 409);
    }
    user.email = email;
  }

  if (wantsPasswordChange) {
    assertPassword(newPassword, { email: email || user.email });
    setUserPassword(user, newPassword);
  }

  addAudit(user, "account:update", wantsEmailChange && wantsPasswordChange ? "email and password" : wantsEmailChange ? "email" : "password");
  return user;
}

/** @param {Omit<import("./lib/backend-contracts").PublicUser, "id"> & {id?: string, password: string}} input */
function createUser({ id, name, role, email, status, password }) {
  const normalizedEmail = assertEmail(email);
  assertPassword(password, { email: normalizedEmail });
  const salt = crypto.randomBytes(16).toString("hex");
  return {
    id: id ? assertRecordId(id, "User id") : newId("usr"),
    name: cleanText(name),
    role,
    email: normalizedEmail,
    status,
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
}

/** @param {import("./lib/backend-contracts").OperationalUser} user @param {string} password */
function setUserPassword(user, password) {
  assertPassword(password, { email: user.email });
  user.salt = crypto.randomBytes(16).toString("hex");
  user.passwordHash = hashPassword(password, user.salt);
}

/** @param {string} password @param {unknown} user */
function verifyPassword(password, user) {
  if (!hasUsableCredentials(user)) return false;
  const hash = passwordHashForVerification(password, user.salt, user.passwordHash);
  const calculated = Buffer.from(hash, "utf8");
  const stored = Buffer.from(user.passwordHash, "utf8");
  return calculated.length === stored.length && crypto.timingSafeEqual(calculated, stored);
}

/** @type {import("./lib/backend-contracts").PasswordCredential | undefined} */
let dummyCredential;

function loginDummyCredential() {
  if (!dummyCredential) {
    const salt = crypto.randomBytes(16).toString("hex");
    dummyCredential = { salt, passwordHash: hashPassword(crypto.randomBytes(32).toString("hex"), salt) };
  }
  return dummyCredential;
}

function applyConfiguredAdminPassword(source) {
  const emailValue = process.env.ALNAWAA_BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD;
  if (!emailValue && !password) return false;
  if (!emailValue || !password) {
    throw new Error("Set both ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD together.");
  }
  const email = assertEmail(emailValue);
  assertPassword(password, { email });
  source.settings = source.settings || {};
  if (source.settings.bootstrapAdminConfiguredAt) {
    throw new Error("Bootstrap administrator credentials were already consumed. Remove ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before restarting.");
  }
  let user = source.users.find((item) => item.email.toLowerCase() === email);
  if (!user) {
    if (source.users.some((item) => item.role === "Admin" && item.status === "Active" && hasUsableCredentials(item))) {
      throw new Error("Bootstrap administrator email does not match an existing administrator.");
    }
    user = createUser({
      name: cleanText(process.env.ALNAWAA_BOOTSTRAP_ADMIN_NAME || "Administrator"),
      role: "Admin",
      email,
      status: "Active",
      password,
    });
    source.users.push(user);
  } else {
    if (user.role !== "Admin") throw new Error("Bootstrap administrator must be an Admin user.");
    setUserPassword(user, password);
  }
  source.settings.bootstrapAdminConfiguredAt = new Date().toISOString();
  addAuditTo(source, user, "security:admin-password-rotation", "Administrator password rotated through startup configuration");
  console.log("Configured administrator password rotation was applied. Remove bootstrap administrator environment variables before the next start.");
  return user.id;
}

function ensureUsableAdmin(source) {
  if (source.users.some((user) => user.role === "Admin" && user.status === "Active" && hasUsableCredentials(user))) return;
  throw new Error("No active administrator with usable credentials exists. Configure ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before starting the ERP.");
}

/** @param {string} password @param {string} salt */
function hashPassword(password, salt) {
  const parameters = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
  const digest = crypto.scryptSync(String(password), salt, 32, parameters).toString("hex");
  return `scrypt$${parameters.N}$${parameters.r}$${parameters.p}$${digest}`;
}

/** @param {unknown} hash */
function isScryptPasswordHash(hash) {
  return /^scrypt\$32768\$8\$1\$[a-f0-9]{64}$/i.test(String(hash || ""));
}

/** @param {string} password @param {string} salt @param {string} storedHash */
function passwordHashForVerification(password, salt, storedHash) {
  if (isScryptPasswordHash(storedHash)) return hashPassword(password, salt);
  // Existing accounts used PBKDF2-SHA256 with 120,000 iterations. Keep this
  // verifier only for a seamless login-time upgrade; new passwords use scrypt.
  return crypto.pbkdf2Sync(String(password), salt, 120_000, 32, "sha256").toString("hex");
}

/** @param {unknown} user */
function needsPasswordUpgrade(user) {
  return hasUsableCredentials(user) && !isScryptPasswordHash(user.passwordHash);
}

function addAudit(user, action, detail) {
  addAuditTo(requestDatabase(), user, action, detail);
}

function addAuditTo(target, user, action, detail) {
  target.auditLogs.push({
    id: newId("log"),
    at: new Date().toISOString(),
    userId: user.id,
    userName: user.name,
    action,
    detail,
  });
}

function recordFinancialVoid(entityType, record, user, reason, documentNumber = "") {
  if (!record?.id) throwError("Financial record is invalid", 400);
  if (!Array.isArray(requestDatabase().financialVoids)) requestDatabase().financialVoids = [];
  if (requestDatabase().financialVoids.some((item) => item.entityType === entityType && item.entityId === record.id)) {
    throwError("This financial record has already been voided", 409);
  }
  requestDatabase().financialVoids.push({
    id: newId("void"),
    entityType: cleanText(entityType),
    entityId: record.id,
    documentNumber: cleanText(documentNumber || ""),
    reason: cleanText(reason),
    snapshot: JSON.parse(JSON.stringify(record)),
    voidedById: user?.id || "",
    voidedByName: user?.name || "",
    voidedAt: new Date().toISOString(),
  });
}

/** @param {string} event @param {unknown} error @param {Record<string, unknown>} [context] */
function logError(event, error, context = {}) {
  const message = cleanLogMessage((error instanceof Error || isPlainObject(error)) && error.message || "Unexpected error");
  /** @type {Record<string, string>} */
  const safeContext = {};
  for (const [key, value] of Object.entries(context)) {
    if (/password|token|cookie|secret|authorization|database_url/i.test(key)) continue;
    safeContext[key] = cleanLogMessage(value);
  }
  console.error(JSON.stringify({ level: "error", event, message, ...safeContext, at: new Date().toISOString() }));
}

/** @param {unknown} value */
function cleanLogMessage(value) {
  return redactSensitiveText(value).replace(/[\r\n\t]+/g, " ").slice(0, 500);
}

/** @param {string} message @param {number} statusCode @returns {never} */
function throwError(message, statusCode) {
  throw Object.assign(new Error(message), { statusCode });
}

function authorizeReturnAttribution(input, currentUser, supportedAction) {
  if (!Object.hasOwn(input, "returnAttribution")) return;
  if (!SALES_ANALYTICS_ENABLED || !supportedAction) throwError("Sales analytics unavailable", 404);
  requirePermission(currentUser, "sales");
  requireFeature(currentUser, "sales");
  requireFeature(currentUser, "inventory");
  assertPlainObject(input.returnAttribution);
  assertAllowedKeys(input.returnAttribution, ["representativeId", "warehouseLines"]);
  const rep = readSaleAttributionSelection(input.returnAttribution, { postgres: true,
    maySelectRep: canAccessFeature(currentUser, "medicalReps"), reps: requestDatabase().medicalReps });
  input.returnAttribution = { representativeId: rep?.representativeId ?? null, warehouseLines: input.returnAttribution.warehouseLines };
}

/** @template T @param {T} body @param {readonly string[]} allowedKeys */
function assertAllowedKeys(body, allowedKeys) {
  assertPlainObject(body);
  const allowed = new Set(allowedKeys);
  const unknown = Object.keys(body).find((key) => !allowed.has(key));
  if (unknown) throwError(`Unexpected field: ${unknown}`, 400);
  return body;
}

/** @param {unknown} value */
function cleanText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" && typeof value !== "number") throwError("Text value is invalid", 400);
  const text = String(value).normalize("NFKC").trim();
  if ([...text].some(character => {
    const code = character.charCodeAt(0);
    return code < 32 && code !== 9 && code !== 10 && code !== 13 || code === 127;
  })) throwError("Text contains invalid control characters", 400);
  return text.slice(0, 240);
}

/** @param {unknown} value */
function positiveNumber(value) {
  if (typeof value === "boolean" || value === null || value === "") return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 1_000_000) return 0;
  return Math.floor(number);
}

/** @param {unknown} value */
function nonNegativeNumber(value) {
  if (typeof value === "boolean" || value === null || value === "") return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1_000_000) return 0;
  return Math.floor(number);
}

/** @param {unknown} value */
function percentageNumber(value) {
  if (typeof value === "boolean" || value === null || value === "") return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.round(number * 100) / 100;
}

/** @param {unknown} value */
function signedMoneyNumber(value) {
  return moneyNumber(value, true);
}

/** @param {unknown} value */
function optionalMoney(value) {
  if (value === undefined || value === null || value === "") return 0;
  const amount = moneyNumber(value);
  if (amount === null) throwError("Valid non-negative LYD amount required", 400);
  return amount;
}

/** @param {unknown} value */
function initialPaymentDate(value) {
  if (value === undefined) return dateOnly(); // Legacy clients record payment at receipt time.
  const date = typeof value === "string" && value.length === 10 ? coerceDateOnly(value) : "";
  if (!date) throwError("Payment date must be a valid YYYY-MM-DD date", 400);
  return date;
}

function dateOnly() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonthEnd() {
  const [year, month] = dateOnly().split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** @param {unknown} value */
function normalizeDateOnly(value, fallback = dateOnly()) {
  const text = cleanText(value || "");
  if (!text) return fallback;
  const parsed = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throwError("Invoice date must be a valid YYYY-MM-DD date", 400);
  }
  return text;
}

function coerceDateOnly(value) {
  const text = String(value || "").slice(0, 10);
  const parsed = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    return "";
  }
  return text;
}

function daysUntil(dateText) {
  if (!dateText) return Infinity;
  const target = new Date(`${dateText}T00:00:00`);
  const now = new Date();
  const ms = target.getTime() - now.setHours(0, 0, 0, 0);
  return Math.ceil(ms / 86400000);
}

function isExpired(dateText) {
  return daysUntil(dateText) < 0;
}

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}
