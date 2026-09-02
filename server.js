const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
require("dotenv").config();

const { getPrisma } = require("./lib/prisma");
const { createPostgresStore } = require("./lib/postgres-store");

const PORT = Number(process.env.PORT || 4280);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.ALNAWAA_DATA_DIR ? path.resolve(process.env.ALNAWAA_DATA_DIR) : path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "database.json");
const SESSION_COOKIE = "alnawaa_session";
const CURRENT_SCHEMA_VERSION = 8;
const sessions = new Map();
let activeStorage = { kind: "json" };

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
  ],
  Pharmacist: ["inventory", "sales", "reports", "printPaymentReceipts"],
  Sales: ["sales", "partners", "createPaymentReceipts", "printPaymentReceipts"],
  Accountant: [
    "reports",
    "payments",
    "purchases",
    "viewAccounting",
    "manageAccounting",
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

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

let db = null;

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (error.statusCode) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }
    console.error(error);
    sendJson(response, 500, { error: "Server error", detail: "The ERP server could not finish this request." });
  });
});

startServer().catch((error) => {
  console.error("Failed to start AlnawaaERP Official.", error);
  process.exitCode = 1;
});

async function startServer() {
  db = await loadDatabase();
  server.listen(PORT, HOST, () => {
    const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
    console.log(`AlnawaaERP Official is running at http://${displayHost}:${PORT}`);
    console.log(`Storage: ${activeStorage.kind}`);
    console.log("Admin login: admin@alnawaaerp.com / admin123");
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (url.pathname.startsWith("/api/")) {
    await handleApi(request, response, url);
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  serveStatic(url.pathname, response);
}

async function handleApi(request, response, url) {
  if (url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, name: "AlnawaaERP Official" });
    return;
  }

  if (url.pathname === "/api/login" && request.method === "POST") {
    const body = await readJsonBody(request);
    const user = db.users.find((item) => item.email.toLowerCase() === String(body.email || "").toLowerCase());
    if (!user || !verifyPassword(body.password || "", user) || user.status !== "Active") {
      sendJson(response, 401, { error: "Invalid login" });
      return;
    }

    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { userId: user.id, createdAt: new Date().toISOString() });
    response.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800`);
    sendJson(response, 200, { user: sanitizeUser(user) });
    return;
  }

  const currentUser = getCurrentUser(request);
  if (!currentUser) {
    sendJson(response, 401, { error: "Authentication required" });
    return;
  }

  if (url.pathname === "/api/logout" && request.method === "POST") {
    const token = getCookie(request, SESSION_COOKIE);
    if (token) sessions.delete(token);
    response.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/me" && request.method === "GET") {
    sendJson(response, 200, { user: sanitizeUser(currentUser) });
    return;
  }

  if (url.pathname === "/api/me/account" && request.method === "PATCH") {
    const body = await readJsonBody(request);
    const updatedUser = updateOwnAccount(currentUser, body);
    await saveDatabase(db);
    sendJson(response, 200, { user: sanitizeUser(updatedUser) });
    return;
  }

  if (url.pathname === "/api/bootstrap" && request.method === "GET") {
    sendJson(response, 200, sanitizeDatabase(db, currentUser));
    return;
  }

  if (url.pathname === "/api/export" && request.method === "GET") {
    requirePermission(currentUser, "reports");
    requireFeature(currentUser, "reports");
    const payload = hasPermission(currentUser, "all") ? db : sanitizeDatabase(db, currentUser);
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="AlnawaaERP-backup-${dateOnly()}.json"`,
    });
    response.end(JSON.stringify(payload, null, 2));
    return;
  }

  if (url.pathname === "/api/import" && request.method === "POST") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const body = await readJsonBody(request);
    const restored = importedDatabase(body.backup || body, db, currentUser);
    db = restored;
    addAudit(currentUser, "backup:import", "JSON backup restored");
    await saveDatabase(db);
    sendJson(response, 200, sanitizeDatabase(db, currentUser));
    return;
  }

  if (url.pathname === "/api/reset" && request.method === "POST") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    db = initialDatabase();
    await saveDatabase(db);
    sendJson(response, 200, sanitizeDatabase(db, currentUser));
    return;
  }

  if (url.pathname === "/api/medicines" && request.method === "POST") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    const body = await readJsonBody(request);
    const medicine = normalizeMedicine(body);
    db.medicines.push(medicine);
    addAudit(currentUser, "medicine:create", medicine.name);
    await saveDatabase(db);
    sendJson(response, 201, { medicine });
    return;
  }

  const medicineMatch = url.pathname.match(/^\/api\/medicines\/([^/]+)$/);
  if (medicineMatch && request.method === "PUT") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    const existing = db.medicines.find((item) => item.id === decodeURIComponent(medicineMatch[1]));
    if (!existing) return sendJson(response, 404, { error: "Medicine not found" });
    const body = await readJsonBody(request);
    Object.assign(existing, normalizeMedicine(body, existing.id, existing.createdAt));
    addAudit(currentUser, "medicine:update", existing.name);
    await saveDatabase(db);
    sendJson(response, 200, { medicine: existing });
    return;
  }

  if (medicineMatch && request.method === "DELETE") {
    requirePermission(currentUser, "inventory");
    requireFeature(currentUser, "inventory");
    const medicine = deleteMedicine(decodeURIComponent(medicineMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { medicine });
    return;
  }

  if (url.pathname === "/api/suppliers" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "suppliers");
    const body = await readJsonBody(request);
    const supplier = normalizePartner(body, "supplier");
    db.suppliers.push(supplier);
    addAudit(currentUser, "supplier:create", supplier.name);
    await saveDatabase(db);
    sendJson(response, 201, { supplier });
    return;
  }

  const supplierMatch = url.pathname.match(/^\/api\/suppliers\/([^/]+)$/);
  if (supplierMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "suppliers");
    const supplier = deleteSupplier(decodeURIComponent(supplierMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { supplier });
    return;
  }

  if (url.pathname === "/api/customers" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "customers");
    const body = await readJsonBody(request);
    const customer = normalizePartner(body, "customer");
    db.customers.push(customer);
    addAudit(currentUser, "customer:create", customer.name);
    await saveDatabase(db);
    sendJson(response, 201, { customer });
    return;
  }

  const customerMatch = url.pathname.match(/^\/api\/customers\/([^/]+)$/);
  if (customerMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "customers");
    const customer = db.customers.find((item) => item.id === decodeURIComponent(customerMatch[1]));
    if (!customer) return sendJson(response, 404, { error: "Customer not found" });
    const body = await readJsonBody(request);
    Object.assign(customer, normalizePartner(body, "customer", customer));
    for (const receipt of db.deliveryReceipts.filter((item) => item.customerId === customer.id)) {
      receipt.customerName = customer.name;
      receipt.customerType = customer.type || receipt.customerType || "Customer";
    }
    addAudit(currentUser, "customer:update", customer.name);
    await saveDatabase(db);
    sendJson(response, 200, { customer });
    return;
  }

  if (customerMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "customers");
    const customer = deleteCustomer(decodeURIComponent(customerMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { customer });
    return;
  }

  if (url.pathname === "/api/medical-reps" && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    sendJson(response, 200, { medicalReps: db.medicalReps });
    return;
  }

  if (url.pathname === "/api/medical-reps" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    const body = await readJsonBody(request);
    const customerIds = validatedMedicalRepCustomerIds(body.customerIds || []);
    const medicalRep = normalizeMedicalRep(body);
    db.medicalReps.push(medicalRep);
    assignCustomersToMedicalRep(medicalRep.id, customerIds);
    addAudit(currentUser, "medical-rep:create", medicalRep.name);
    await saveDatabase(db);
    sendJson(response, 201, { medicalRep });
    return;
  }

  const medicalRepCustomerMatch = url.pathname.match(/^\/api\/medical-reps\/([^/]+)\/customers\/([^/]+)$/);
  if (medicalRepCustomerMatch && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    const medicalRep = requireMedicalRep(decodeURIComponent(medicalRepCustomerMatch[1]));
    const customer = requireCustomer(decodeURIComponent(medicalRepCustomerMatch[2]));
    customer.medicalRepId = medicalRep.id;
    addAudit(currentUser, "medical-rep:assign-customer", `${medicalRep.name}: ${customer.name}`);
    await saveDatabase(db);
    sendJson(response, 200, { medicalRep, customer });
    return;
  }

  if (medicalRepCustomerMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    const medicalRep = requireMedicalRep(decodeURIComponent(medicalRepCustomerMatch[1]));
    const customer = requireCustomer(decodeURIComponent(medicalRepCustomerMatch[2]));
    if (customer.medicalRepId === medicalRep.id) customer.medicalRepId = "";
    addAudit(currentUser, "medical-rep:remove-customer", `${medicalRep.name}: ${customer.name}`);
    await saveDatabase(db);
    sendJson(response, 200, { medicalRep, customer });
    return;
  }

  const medicalRepMatch = url.pathname.match(/^\/api\/medical-reps\/([^/]+)$/);
  if (medicalRepMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    const medicalRep = requireMedicalRep(decodeURIComponent(medicalRepMatch[1]));
    const body = await readJsonBody(request);
    const customerIds = Array.isArray(body.customerIds) ? validatedMedicalRepCustomerIds(body.customerIds) : null;
    Object.assign(medicalRep, normalizeMedicalRep(body, medicalRep));
    if (customerIds) assignCustomersToMedicalRep(medicalRep.id, customerIds);
    addAudit(currentUser, "medical-rep:update", medicalRep.name);
    await saveDatabase(db);
    sendJson(response, 200, { medicalRep });
    return;
  }

  if (medicalRepMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "medicalReps");
    const medicalRep = deleteMedicalRep(decodeURIComponent(medicalRepMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { medicalRep });
    return;
  }

  if (url.pathname === "/api/partners" && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    sendJson(response, 200, {
      partners: db.partners,
      partnerProductLinks: db.partnerProductLinks,
    });
    return;
  }

  if (url.pathname === "/api/partners" && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const body = await readJsonBody(request);
    const partner = normalizeProfitPartner(body);
    ensureUniqueProfitPartnerName(partner.name);
    db.partners.push(partner);
    addAudit(currentUser, "partner:create", partner.name);
    await saveDatabase(db);
    sendJson(response, 201, { partner });
    return;
  }

  const profitPartnerMatch = url.pathname.match(/^\/api\/partners\/([^/]+)$/);
  if (profitPartnerMatch && request.method === "GET") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = db.partners.find((item) => item.id === decodeURIComponent(profitPartnerMatch[1]));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    sendJson(response, 200, {
      partner,
      partnerProductLinks: db.partnerProductLinks.filter((link) => link.partnerId === partner.id),
    });
    return;
  }

  if (profitPartnerMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = db.partners.find((item) => item.id === decodeURIComponent(profitPartnerMatch[1]));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const body = await readJsonBody(request);
    const updatedPartner = normalizeProfitPartner(body, partner);
    ensureUniqueProfitPartnerName(updatedPartner.name, partner.id);
    Object.assign(partner, updatedPartner);
    addAudit(currentUser, "partner:update", partner.name);
    await saveDatabase(db);
    sendJson(response, 200, { partner });
    return;
  }

  if (profitPartnerMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const result = deleteProfitPartner(decodeURIComponent(profitPartnerMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, result);
    return;
  }

  const partnerProductLinksMatch = url.pathname.match(/^\/api\/partners\/([^/]+)\/product-links$/);
  if (partnerProductLinksMatch && request.method === "POST") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = db.partners.find((item) => item.id === decodeURIComponent(partnerProductLinksMatch[1]));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const body = await readJsonBody(request);
    const link = normalizePartnerProductLink(body, partner.id);
    db.partnerProductLinks.push(link);
    addAudit(currentUser, "partner-product-link:create", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(db);
    sendJson(response, 201, { link });
    return;
  }

  const partnerProductLinkMatch = url.pathname.match(/^\/api\/partners\/([^/]+)\/product-links\/([^/]+)$/);
  if (partnerProductLinkMatch && request.method === "PUT") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = db.partners.find((item) => item.id === decodeURIComponent(partnerProductLinkMatch[1]));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const link = db.partnerProductLinks.find((item) => item.id === decodeURIComponent(partnerProductLinkMatch[2]) && item.partnerId === partner.id);
    if (!link) return sendJson(response, 404, { error: "Partner product link not found" });
    const body = await readJsonBody(request);
    Object.assign(link, normalizePartnerProductLink(body, partner.id, link));
    addAudit(currentUser, "partner-product-link:update", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(db);
    sendJson(response, 200, { link });
    return;
  }

  if (partnerProductLinkMatch && request.method === "DELETE") {
    requirePermission(currentUser, "partners");
    requireFeature(currentUser, "partners");
    const partner = db.partners.find((item) => item.id === decodeURIComponent(partnerProductLinkMatch[1]));
    if (!partner) return sendJson(response, 404, { error: "Partner not found" });
    const index = db.partnerProductLinks.findIndex((item) => item.id === decodeURIComponent(partnerProductLinkMatch[2]) && item.partnerId === partner.id);
    if (index === -1) return sendJson(response, 404, { error: "Partner product link not found" });
    const [link] = db.partnerProductLinks.splice(index, 1);
    addAudit(currentUser, "partner-product-link:delete", `${partner.name}: ${link.medicineId}`);
    await saveDatabase(db);
    sendJson(response, 200, { link });
    return;
  }

  if (url.pathname === "/api/vendors" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    const body = await readJsonBody(request);
    const vendor = normalizeVendor(body);
    ensureUniqueVendorName(vendor.name);
    db.vendors.push(vendor);
    addAudit(currentUser, "vendor:create", vendor.name);
    await saveDatabase(db);
    sendJson(response, 201, { vendor });
    return;
  }

  const vendorMatch = url.pathname.match(/^\/api\/vendors\/([^/]+)$/);
  if (vendorMatch && request.method === "PUT") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    const vendor = db.vendors.find((item) => item.id === decodeURIComponent(vendorMatch[1]));
    if (!vendor) return sendJson(response, 404, { error: "Vendor not found" });
    const body = await readJsonBody(request);
    const updatedVendor = normalizeVendor(body, vendor);
    ensureUniqueVendorName(updatedVendor.name, vendor.id);
    Object.assign(vendor, updatedVendor);
    addAudit(currentUser, "vendor:update", vendor.name);
    await saveDatabase(db);
    sendJson(response, 200, { vendor });
    return;
  }

  if (vendorMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireAnyFeature(currentUser, ["vendors", "expenses"]);
    const result = deleteVendor(decodeURIComponent(vendorMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, result);
    return;
  }

  if (url.pathname === "/api/users" && request.method === "POST") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "users");
    const body = await readJsonBody(request);
    if (!body.name || !body.email || !body.role || !body.password) {
      return sendJson(response, 400, { error: "Name, email, role, and password are required" });
    }
    if (!permissionsByRole[body.role]) return sendJson(response, 400, { error: "Invalid role" });
    if (db.users.some((user) => user.email.toLowerCase() === String(body.email).toLowerCase())) {
      return sendJson(response, 409, { error: "A user with this email already exists" });
    }
    const user = createUser({
      name: cleanText(body.name),
      email: cleanText(body.email).toLowerCase(),
      role: body.role,
      status: body.status === "Suspended" ? "Suspended" : "Active",
      password: String(body.password),
    });
    db.users.push(user);
    addAudit(currentUser, "user:create", user.email);
    await saveDatabase(db);
    sendJson(response, 201, { user: sanitizeUser(user) });
    return;
  }

  const userMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch && request.method === "DELETE") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "users");
    const targetId = decodeURIComponent(userMatch[1]);
    const targetIndex = db.users.findIndex((user) => user.id === targetId);
    if (targetIndex === -1) return sendJson(response, 404, { error: "User not found" });

    const targetUser = db.users[targetIndex];
    if (targetUser.id === currentUser.id) {
      return sendJson(response, 400, { error: "You cannot delete the account you are currently using" });
    }

    const adminCount = db.users.filter((user) => user.role === "Admin").length;
    if (targetUser.role === "Admin" && adminCount <= 1) {
      return sendJson(response, 400, { error: "At least one admin account must remain" });
    }

    db.users.splice(targetIndex, 1);
    for (const [token, session] of sessions.entries()) {
      if (session.userId === targetUser.id) sessions.delete(token);
    }
    addAudit(currentUser, "user:delete", targetUser.email);
    await saveDatabase(db);
    sendJson(response, 200, { user: sanitizeUser(targetUser) });
    return;
  }

  if (url.pathname === "/api/purchases" && request.method === "POST") {
    requirePermission(currentUser, "purchases");
    requireFeature(currentUser, "purchases");
    const body = await readJsonBody(request);
    const purchase = createPurchase(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { purchase });
    return;
  }

  const purchaseMatch = url.pathname.match(/^\/api\/purchases\/([^/]+)$/);
  if (purchaseMatch && request.method === "DELETE") {
    requirePermission(currentUser, "purchases");
    requireFeature(currentUser, "purchases");
    const purchase = deletePurchase(decodeURIComponent(purchaseMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { purchase });
    return;
  }

  const purchasePaymentMatch = url.pathname.match(/^\/api\/purchases\/([^/]+)\/payments$/);
  if (purchasePaymentMatch && request.method === "POST") {
    requirePermission(currentUser, "manageAccounting");
    requireAnyFeature(currentUser, ["purchases", "accounting"]);
    const body = await readJsonBody(request);
    const payment = createSupplierPayment(decodeURIComponent(purchasePaymentMatch[1]), body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { payment });
    return;
  }

  const supplierPaymentMatch = url.pathname.match(/^\/api\/supplier-payments\/([^/]+)$/);
  if (supplierPaymentMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageAccounting");
    requireAnyFeature(currentUser, ["purchases", "accounting"]);
    const payment = deleteSupplierPayment(decodeURIComponent(supplierPaymentMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { payment });
    return;
  }

  if (url.pathname === "/api/sales" && request.method === "POST") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "sales");
    const body = await readJsonBody(request);
    const result = createSale(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, result);
    return;
  }

  const saleMatch = url.pathname.match(/^\/api\/sales\/([^/]+)$/);
  if (saleMatch && request.method === "PUT") {
    requirePermission(currentUser, "sales");
    requireAnyFeature(currentUser, ["sales", "invoices"]);
    const body = await readJsonBody(request);
    const result = updateSale(decodeURIComponent(saleMatch[1]), body, currentUser);
    await saveDatabase(db);
    sendJson(response, 200, result);
    return;
  }

  if (saleMatch && request.method === "DELETE") {
    requirePermission(currentUser, "sales");
    requireAnyFeature(currentUser, ["sales", "invoices"]);
    const sale = deleteSale(decodeURIComponent(saleMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { sale });
    return;
  }

  const saleBonusMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/bonus-items\/(\d+)$/);
  if (saleBonusMatch && request.method === "PUT") {
    requirePermission(currentUser, "reports");
    requireFeature(currentUser, "reports");
    const body = await readJsonBody(request);
    const result = updateSaleBonusItem(
      decodeURIComponent(saleBonusMatch[1]),
      Number(saleBonusMatch[2]),
      body,
      currentUser,
    );
    await saveDatabase(db);
    sendJson(response, 200, result);
    return;
  }

  if (saleBonusMatch && request.method === "DELETE") {
    requirePermission(currentUser, "reports");
    requireFeature(currentUser, "reports");
    const result = deleteSaleBonusItem(
      decodeURIComponent(saleBonusMatch[1]),
      Number(saleBonusMatch[2]),
      currentUser,
    );
    await saveDatabase(db);
    sendJson(response, 200, result);
    return;
  }

  const paymentMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/payments$/);
  if (paymentMatch && request.method === "POST") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireAnyFeature(currentUser, ["invoices", "customerDebts"]);
    const body = await readJsonBody(request);
    const payment = createCustomerPayment(decodeURIComponent(paymentMatch[1]), body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { payment });
    return;
  }

  const customerPaymentMatch = url.pathname.match(/^\/api\/customer-payments\/([^/]+)$/);
  if (customerPaymentMatch && request.method === "DELETE") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireAnyFeature(currentUser, ["invoices", "customerDebts"]);
    const payment = deleteCustomerPayment(decodeURIComponent(customerPaymentMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { payment });
    return;
  }

  const deliveryMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/delivery-receipts$/);
  if (deliveryMatch && request.method === "POST") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "invoices");
    const body = await readJsonBody(request);
    const receipt = createDeliveryReceipt(decodeURIComponent(deliveryMatch[1]), body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { receipt });
    return;
  }

  const deliveryReceiptMatch = url.pathname.match(/^\/api\/delivery-receipts\/([^/]+)$/);
  if (deliveryReceiptMatch && request.method === "DELETE") {
    requirePermission(currentUser, "sales");
    requireFeature(currentUser, "invoices");
    const receipt = deleteDeliveryReceipt(decodeURIComponent(deliveryReceiptMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { receipt });
    return;
  }

  const legacyPaymentMatch = url.pathname.match(/^\/api\/sales\/([^/]+)\/payment$/);
  if (legacyPaymentMatch && request.method === "PATCH") {
    requirePermission(currentUser, "createPaymentReceipts");
    requireFeature(currentUser, "invoices");
    const sale = db.sales.find((item) => item.id === decodeURIComponent(legacyPaymentMatch[1]));
    if (!sale) return sendJson(response, 404, { error: "Invoice not found" });
    const body = await readJsonBody(request);
    if (body.paymentStatus === "Paid" && remainingBalance(sale) > 0) {
      createCustomerPayment(sale.id, {
        amount: remainingBalance(sale),
        method: "Cash",
        accountId: defaultCashAccount().id,
        notes: "Marked paid from invoice",
      }, currentUser);
    } else {
      recalculateSalePaymentStatus(sale);
    }
    addAudit(currentUser, "payment:update", `${sale.invoiceNumber} -> ${sale.paymentStatus}`);
    await saveDatabase(db);
    sendJson(response, 200, { sale });
    return;
  }

  if (url.pathname === "/api/expenses" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "expenses");
    const body = await readJsonBody(request);
    const expense = createExpense(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { expense });
    return;
  }

  const expenseMatch = url.pathname.match(/^\/api\/expenses\/([^/]+)$/);
  if (expenseMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "expenses");
    const expense = deleteExpense(decodeURIComponent(expenseMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { expense });
    return;
  }

  if (url.pathname === "/api/salaries" && request.method === "POST") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "payroll");
    const body = await readJsonBody(request);
    const salary = createSalaryPayment(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { salary });
    return;
  }

  const salaryMatch = url.pathname.match(/^\/api\/salaries\/([^/]+)$/);
  if (salaryMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageExpenses");
    requireFeature(currentUser, "payroll");
    const salary = deleteSalaryPayment(decodeURIComponent(salaryMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { salary });
    return;
  }

  if (url.pathname === "/api/withdrawals" && request.method === "POST") {
    requirePermission(currentUser, "manageAccounting");
    requireFeature(currentUser, "banking");
    const body = await readJsonBody(request);
    const withdrawal = createWithdrawal(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { withdrawal });
    return;
  }

  const withdrawalMatch = url.pathname.match(/^\/api\/withdrawals\/([^/]+)$/);
  if (withdrawalMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageAccounting");
    requireFeature(currentUser, "banking");
    const withdrawal = deleteWithdrawal(decodeURIComponent(withdrawalMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { withdrawal });
    return;
  }

  if (url.pathname === "/api/bank-accounts" && request.method === "POST") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    const body = await readJsonBody(request);
    const account = createBankAccount(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { account });
    return;
  }

  const bankAccountMatch = url.pathname.match(/^\/api\/bank-accounts\/([^/]+)$/);
  if (bankAccountMatch && request.method === "PATCH") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    const body = await readJsonBody(request);
    const account = updateBankAccount(decodeURIComponent(bankAccountMatch[1]), body, currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { account });
    return;
  }

  if (bankAccountMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    const account = deleteBankAccount(decodeURIComponent(bankAccountMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { account });
    return;
  }

  if (url.pathname === "/api/internal-transfers" && request.method === "POST") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    const body = await readJsonBody(request);
    const transfer = createInternalTransfer(body, currentUser);
    await saveDatabase(db);
    sendJson(response, 201, { transfer });
    return;
  }

  const internalTransferMatch = url.pathname.match(/^\/api\/internal-transfers\/([^/]+)$/);
  if (internalTransferMatch && request.method === "DELETE") {
    requirePermission(currentUser, "manageBankAccounts");
    requireFeature(currentUser, "banking");
    const transfer = deleteInternalTransfer(decodeURIComponent(internalTransferMatch[1]), currentUser);
    await saveDatabase(db);
    sendJson(response, 200, { transfer });
    return;
  }

  const moduleMatch = url.pathname.match(/^\/api\/modules\/([^/]+)$/);
  if (moduleMatch && request.method === "PATCH") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const key = moduleMatch[1];
    if (!(key in db.modules)) return sendJson(response, 404, { error: "Module not found" });
    const body = await readJsonBody(request);
    db.modules[key] = Boolean(body.enabled);
    addAudit(currentUser, "module:update", `${key} ${db.modules[key] ? "on" : "off"}`);
    await saveDatabase(db);
    sendJson(response, 200, { modules: db.modules });
    return;
  }

  if (url.pathname === "/api/feature-visibility" && request.method === "PATCH") {
    requirePermission(currentUser, "all");
    requireFeature(currentUser, "settings");
    const body = await readJsonBody(request);
    const role = cleanText(body.role || "");
    if (!permissionsByRole[role]) return sendJson(response, 400, { error: "Invalid role" });
    if (role === "Admin") return sendJson(response, 400, { error: "Admin features cannot be hidden" });
    const hiddenFeatures = Array.isArray(body.hiddenFeatures) ? body.hiddenFeatures : [];
    db.featureVisibility[role] = [...new Set(hiddenFeatures.filter((feature) => featureKeys.includes(feature) && feature !== "dashboard"))];
    addAudit(currentUser, "feature-visibility:update", `${role}: ${db.featureVisibility[role].join(", ") || "all default"}`);
    await saveDatabase(db);
    sendJson(response, 200, {
      featureVisibility: db.featureVisibility,
      roleFeatureDefaults: roleFeatureDefaults(),
    });
    return;
  }

  sendJson(response, 404, { error: "API route not found" });
}

function serveStatic(requestPath, response) {
  const safePath = requestPath === "/" ? "/index.html" : decodeURIComponent(requestPath);
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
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
  const jsonDb = loadJsonDatabase();
  if (!process.env.DATABASE_URL) {
    activeStorage = { kind: "json" };
    console.log("DATABASE_URL is not set. Using JSON storage.");
    return jsonDb;
  }

  try {
    const prisma = getPrisma();
    const postgresStorage = createPostgresStore(prisma);
    if (!(await postgresStorage.isReady())) {
      activeStorage = { kind: "json" };
      console.log("PostgreSQL import has not been validated. Using JSON storage.");
      return jsonDb;
    }

    const postgresDb = await postgresStorage.loadDatabase();
    activeStorage = postgresStorage;
    console.log("PostgreSQL import marker is valid. Using PostgreSQL storage.");
    return postgresDb;
  } catch (error) {
    activeStorage = { kind: "json" };
    console.error("PostgreSQL storage is unavailable. Falling back to JSON storage.", error);
    return jsonDb;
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
    return migrateDatabase(loaded);
  } catch (error) {
    console.error("Failed to read database.json. The file was not modified.", error);
    return initialDatabase();
  }
}

async function saveDatabase(nextDb) {
  migrateDatabase(nextDb);
  updateAccountBalances(nextDb);
  if (activeStorage.kind === "postgres") {
    await activeStorage.saveDatabase(nextDb);
    return;
  }
  saveJsonDatabase(nextDb);
}

function saveJsonDatabase(nextDb) {
  migrateDatabase(nextDb);
  updateAccountBalances(nextDb);
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(nextDb, null, 2));
}

function importedDatabase(source, previousDb, currentUser) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throwError("Backup file must contain a JSON object", 400);
  }
  const requiredArrays = ["suppliers", "customers", "medicines", "purchases", "sales", "users"];
  const missingKey = requiredArrays.find((key) => !Array.isArray(source[key]));
  if (!source.settings || typeof source.settings !== "object" || missingKey) {
    throwError("This file does not look like an AlnawaaERP backup", 400);
  }

  const nextDb = migrateDatabase(JSON.parse(JSON.stringify(source)));
  delete nextDb.features;
  delete nextDb.availableFeatures;
  delete nextDb.roleFeatureDefaults;
  delete nextDb.permissions;

  preserveImportedUserCredentials(nextDb, previousDb, currentUser);
  if (!nextDb.users.some((user) => user.role === "Admin" && user.status === "Active" && hasUsableCredentials(user))) {
    const preservedAdmin = previousDb.users.find((user) => user.id === currentUser.id) || previousDb.users.find((user) => user.email === currentUser.email);
    if (preservedAdmin) nextDb.users.push({ ...preservedAdmin });
  }
  if (!nextDb.users.some((user) => user.role === "Admin" && user.status === "Active" && hasUsableCredentials(user))) {
    throwError("Backup must contain at least one active admin user", 400);
  }
  return nextDb;
}

function preserveImportedUserCredentials(nextDb, previousDb, currentUser) {
  for (const user of nextDb.users) {
    if (hasUsableCredentials(user)) continue;
    const previousUser = previousDb.users.find((item) => item.id === user.id) || previousDb.users.find((item) => item.email === user.email);
    if (!previousUser || !hasUsableCredentials(previousUser)) continue;
    user.salt = previousUser.salt;
    user.passwordHash = previousUser.passwordHash;
  }

  const sessionUser = nextDb.users.find((user) => user.id === currentUser.id) || nextDb.users.find((user) => user.email === currentUser.email);
  const previousSessionUser = previousDb.users.find((user) => user.id === currentUser.id);
  if (sessionUser && previousSessionUser && !hasUsableCredentials(sessionUser)) {
    sessionUser.salt = previousSessionUser.salt;
    sessionUser.passwordHash = previousSessionUser.passwordHash;
  }
}

function hasUsableCredentials(user) {
  return Boolean(user?.salt && typeof user.salt === "string" && /^[a-f0-9]{64}$/i.test(String(user.passwordHash || "")));
}

function initialDatabase() {
  const now = new Date().toISOString();
  return migrateDatabase({
    settings: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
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
    users: [
      createUser({ id: "usr-1", name: "Omar Alnawaa", role: "Admin", email: "admin@alnawaaerp.com", status: "Active", password: "admin123" }),
    ],
    auditLogs: [],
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

  for (const key of [
    "suppliers",
    "customers",
    "medicalReps",
    "partners",
    "partnerProductLinks",
    "medicines",
    "purchases",
    "sales",
    "users",
    "auditLogs",
    "customerPayments",
    "deliveryReceipts",
    "supplierPayments",
    "vendors",
    "expenses",
    "salaryPayments",
    "withdrawals",
    "bankAccounts",
    "accountTransactions",
    "internalTransfers",
  ]) {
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
    purchase.total = moneyNumber(purchase.total) ?? roundMoney((purchase.quantity || 0) * (purchase.unitCost || 0));
    purchase.paidAmount = moneyNumber(purchase.paidAmount) ?? 0;
    purchase.remainingBalance = roundMoney(Math.max(purchase.total - purchase.paidAmount, 0));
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
      item.unitCost = moneyNumber(item.unitCost) ?? medicine?.cost ?? 0;
      item.unitPrice = moneyNumber(item.unitPrice) ?? medicine?.price ?? 0;
      item.quantity = positiveNumber(item.quantity);
      item.lineTotal = roundMoney(item.quantity * item.unitPrice);
    }
    sale.bonusItems = Array.isArray(sale.bonusItems) ? sale.bonusItems : [];
    for (const item of sale.bonusItems) {
      const medicine = dbToMigrate.medicines.find((entry) => entry.id === item.medicineId);
      item.name = item.name || medicine?.name || "";
      item.sku = item.sku || medicine?.sku || "";
      item.batch = item.batch || medicine?.batch || "";
      item.productionDate = item.productionDate || medicine?.productionDate || "";
      item.expiry = item.expiry || medicine?.expiry || "";
      item.unitCost = moneyNumber(item.unitCost) ?? medicine?.cost ?? 0;
      item.unitPrice = 0;
      item.quantity = positiveNumber(item.quantity);
      item.lineTotal = 0;
      item.isBonus = true;
    }
    sale.total = roundMoney(sale.items.reduce((sum, item) => sum + item.lineTotal, 0));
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
    payment.date = coerceDateOnly(payment.date) || dateOnly();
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

function saleItemsFromLegacySale(sale, source) {
  const medicineId = cleanText(sale.medicineId || sale.productId || sale.itemId || "");
  if (!medicineId) return [];
  const quantity = positiveNumber(sale.quantity ?? sale.qty ?? sale.units);
  if (!quantity) return [];

  const medicine = source.medicines.find((entry) => entry.id === medicineId);
  const saleTotal = moneyNumber(sale.lineTotal ?? sale.total);
  const derivedUnitPrice = saleTotal && quantity ? roundMoney(saleTotal / quantity) : null;
  const unitPrice = moneyNumber(sale.unitPrice ?? sale.price ?? sale.sellingPrice) ?? derivedUnitPrice ?? medicine?.price ?? 0;

  return [{
    medicineId,
    name: cleanText(sale.name || sale.medicineName || sale.productName || medicine?.name || ""),
    sku: cleanText(sale.sku || medicine?.sku || ""),
    batch: cleanText(sale.batch || medicine?.batch || ""),
    productionDate: cleanText(sale.productionDate || medicine?.productionDate || ""),
    expiry: cleanText(sale.expiry || medicine?.expiry || ""),
    quantity,
    unitPrice,
    unitCost: moneyNumber(sale.unitCost ?? sale.cost) ?? medicine?.cost ?? 0,
    lineTotal: roundMoney(quantity * unitPrice),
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

function defaultFeatureVisibility() {
  return Object.fromEntries(Object.keys(permissionsByRole).map((role) => [role, []]));
}

function normalizeFeatureVisibility(source = {}) {
  const normalized = defaultFeatureVisibility();
  for (const role of Object.keys(permissionsByRole)) {
    const hidden = Array.isArray(source[role]) ? source[role] : [];
    normalized[role] = [...new Set(hidden.filter((feature) => featureKeys.includes(feature) && feature !== "dashboard"))];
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

function hasBaseFeatureAccess(role, featureKey) {
  if (role === "Admin") return true;
  const feature = featureCatalog.find((item) => item.key === featureKey);
  if (!feature) return false;
  if (!feature.permissions.length) return true;
  const allowed = permissionsByRole[role] || [];
  return feature.permissions.some((permission) => allowed.includes("all") || allowed.includes(permission));
}

function canAccessFeature(user, featureKey, source = db) {
  if (!user) return false;
  if (user.role === "Admin" || hasPermission(user, "all")) return true;
  if (!hasBaseFeatureAccess(user.role, featureKey)) return false;
  const hidden = source.featureVisibility?.[user.role] || [];
  return !hidden.includes(featureKey);
}

function requireFeature(user, featureKey) {
  if (!canAccessFeature(user, featureKey)) throwError("This feature is hidden for your role", 403);
}

function requireAnyFeature(user, featureList) {
  if (!featureList.some((feature) => canAccessFeature(user, feature))) {
    throwError("This feature is hidden for your role", 403);
  }
}

function deleteMedicine(medicineId, currentUser) {
  const index = db.medicines.findIndex((item) => item.id === medicineId);
  if (index === -1) throwError("Medicine batch not found", 404);

  const medicine = db.medicines[index];
  const usedInSales = db.sales.some((sale) => [...(sale.items || []), ...(sale.bonusItems || [])].some((item) => item.medicineId === medicine.id));
  const usedInPurchases = db.purchases.some((purchase) => purchase.medicineId === medicine.id);
  if (usedInSales || usedInPurchases) {
    throwError("This medicine batch is used in invoices or purchases. Delete those records first.", 400);
  }
  if (db.partnerProductLinks.some((link) => link.medicineId === medicine.id)) {
    throwError("This medicine batch is linked to a partner. Remove the partner link first.", 400);
  }

  db.medicines.splice(index, 1);
  addAudit(currentUser, "medicine:delete", `${medicine.name} ${medicine.batch}`);
  return medicine;
}

function deleteSupplier(supplierId, currentUser) {
  const index = db.suppliers.findIndex((item) => item.id === supplierId);
  if (index === -1) throwError("Supplier not found", 404);

  const supplier = db.suppliers[index];
  if (db.medicines.some((medicine) => medicine.supplierId === supplier.id) || db.purchases.some((purchase) => purchase.supplierId === supplier.id)) {
    throwError("This supplier is used by medicines or purchases. Delete those records first.", 400);
  }
  if (db.supplierPayments.some((payment) => payment.supplierId === supplier.id)) {
    throwError("This supplier has payment vouchers. Delete those vouchers first.", 400);
  }

  db.suppliers.splice(index, 1);
  addAudit(currentUser, "supplier:delete", supplier.name);
  return supplier;
}

function deleteCustomer(customerId, currentUser) {
  const index = db.customers.findIndex((item) => item.id === customerId);
  if (index === -1) throwError("Customer not found", 404);

  const customer = db.customers[index];
  if (db.sales.some((sale) => sale.customerId === customer.id) || db.customerPayments.some((payment) => payment.customerId === customer.id)) {
    throwError("This customer has invoices or payment receipts. Delete those records first.", 400);
  }
  if (db.deliveryReceipts.some((receipt) => receipt.customerId === customer.id)) {
    throwError("This customer has delivery receipts. Delete those receipts first.", 400);
  }

  db.customers.splice(index, 1);
  addAudit(currentUser, "customer:delete", customer.name);
  return customer;
}

function deleteMedicalRep(medicalRepId, currentUser) {
  const index = db.medicalReps.findIndex((item) => item.id === medicalRepId);
  if (index === -1) throwError("Medical rep not found", 404);
  const medicalRep = db.medicalReps[index];
  for (const customer of db.customers) {
    if (customer.medicalRepId === medicalRep.id) customer.medicalRepId = "";
  }
  db.medicalReps.splice(index, 1);
  addAudit(currentUser, "medical-rep:delete", medicalRep.name);
  return medicalRep;
}

function deleteProfitPartner(partnerId, currentUser) {
  const index = db.partners.findIndex((item) => item.id === partnerId);
  if (index === -1) throwError("Partner not found", 404);

  const partner = db.partners[index];
  const deletedLinkIds = db.partnerProductLinks
    .filter((link) => link.partnerId === partner.id)
    .map((link) => link.id);
  db.partnerProductLinks = db.partnerProductLinks.filter((link) => link.partnerId !== partner.id);
  db.partners.splice(index, 1);
  addAudit(currentUser, "partner:delete", partner.name);
  return { partner, deletedLinkIds };
}

function deleteVendor(vendorId, currentUser) {
  const index = db.vendors.findIndex((item) => item.id === vendorId);
  if (index === -1) throwError("Vendor not found", 404);

  const vendor = db.vendors[index];
  if (db.expenses.some((expense) => expense.vendorId === vendor.id)) {
    vendor.active = false;
    addAudit(currentUser, "vendor:deactivate", vendor.name);
    return { vendor, deactivated: true };
  }

  db.vendors.splice(index, 1);
  addAudit(currentUser, "vendor:delete", vendor.name);
  return { vendor, deleted: true };
}

function createPurchase(body, currentUser) {
  const medicine = db.medicines.find((item) => item.id === body.medicineId);
  const supplier = db.suppliers.find((item) => item.id === body.supplierId);
  if (!medicine || !supplier) throwError("Valid medicine and supplier are required", 400);

  const quantity = positiveNumber(body.quantity);
  const unitCost = moneyNumber(body.unitCost);
  if (!quantity || unitCost === null) throwError("Valid quantity and unit cost are required", 400);

  const paidAmount = moneyNumber(body.paidAmount) ?? 0;
  const total = roundMoney(quantity * unitCost);
  if (paidAmount > total) throwError("Paid amount cannot exceed purchase total", 400);

  const purchase = {
    id: newId("pur"),
    invoiceNumber: cleanText(body.invoiceNumber || ""),
    date: body.date || dateOnly(),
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
  db.purchases.push(purchase);

  if (paidAmount > 0) {
    createSupplierPayment(purchase.id, {
      amount: paidAmount,
      method: body.paymentMethod || "Cash",
      accountId: body.accountId || defaultCashAccount().id,
      notes: "Initial purchase payment",
    }, currentUser);
  }

  recalculatePurchasePaymentStatus(purchase);
  addAudit(currentUser, "purchase:create", `${medicine.name} x ${quantity}`);
  return purchase;
}

function deletePurchase(purchaseId, currentUser) {
  const index = db.purchases.findIndex((item) => item.id === purchaseId);
  if (index === -1) throwError("Purchase invoice not found", 404);

  const purchase = db.purchases[index];
  const medicine = db.medicines.find((item) => item.id === purchase.medicineId);
  if (medicine && medicine.stock < purchase.quantity) {
    throwError("This purchase cannot be deleted because some of its stock may already be sold.", 400);
  }

  const payments = db.supplierPayments.filter((payment) => payment.purchaseId === purchase.id);
  for (const payment of payments) {
    reverseAccountTransaction(payment.accountTransactionId);
  }
  db.supplierPayments = db.supplierPayments.filter((payment) => payment.purchaseId !== purchase.id);

  if (medicine) medicine.stock -= purchase.quantity;
  db.purchases.splice(index, 1);
  addAudit(currentUser, "purchase:delete", purchase.invoiceNumber || purchase.id);
  return purchase;
}

function createSale(body, currentUser) {
  const customer = db.customers.find((item) => item.id === body.customerId);
  if (!customer) throwError("Valid customer is required", 400);

  const items = normalizeSaleItems(body.items, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride,
    skipInventoryValidation: true,
  });
  const bonusItems = normalizeBonusItems(body.bonusItems, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride,
  });
  validateSaleInventory([...items, ...bonusItems]);
  const total = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const initialPayment = moneyNumber(body.initialPaymentAmount) ?? 0;
  if (initialPayment > total) throwError("Amount paid now cannot exceed invoice total", 400);
  const remainingAfterInitialPayment = roundMoney(Math.max(total - initialPayment, 0));
  const paymentMethod = normalizePaymentMethod(body.paymentMethod, remainingAfterInitialPayment > 0 ? "Credit / On Account" : "Cash");
  const dueDate = remainingAfterInitialPayment > 0 ? normalizeDateOnly(body.dueDate) : coerceDateOnly(body.dueDate || "") || "";
  const creditLimitWarning = customerCreditLimitWarning(customer.id, remainingAfterInitialPayment);
  const sale = {
    id: newId("sale"),
    invoiceNumber: `INV-${db.settings.nextInvoice++}`,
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
    deliveryStatus: ["Ready", "Scheduled", "Delivered"].includes(body.deliveryStatus) ? body.deliveryStatus : "Ready",
    notes: cleanText(body.notes || ""),
    paymentReceiptIds: [],
    deliveryReceiptIds: [],
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };
  deductSaleItemsFromInventory([...items, ...bonusItems]);
  db.sales.push(sale);

  if (initialPayment > 0) {
    createCustomerPayment(sale.id, {
      amount: initialPayment,
      method: normalizePaymentMethod(body.initialPaymentMethod, paymentMethod === "Credit / On Account" ? "Cash" : paymentMethod),
      accountId: body.accountId || defaultCashAccount().id,
      notes: "Initial invoice payment",
    }, currentUser);
  }

  recalculateSalePaymentStatus(sale);
  addAudit(currentUser, "sale:create", `${sale.invoiceNumber} ${customer.name}`);
  return { sale, creditLimitWarning };
}

function updateSale(saleId, body, currentUser) {
  const sale = db.sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);

  const customer = db.customers.find((item) => item.id === body.customerId);
  if (!customer) throwError("Valid customer is required", 400);

  const restoredQuantities = quantitiesByMedicine([...(sale.items || []), ...(sale.bonusItems || [])]);
  const items = normalizeSaleItems(body.items, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride,
    availableAdjustments: restoredQuantities,
    skipInventoryValidation: true,
  });
  const bonusItems = normalizeBonusItems(body.bonusItems, currentUser, {
    allowExpiredOverride: body.allowExpiredOverride,
  });
  validateSaleInventory([...items, ...bonusItems], restoredQuantities);
  const total = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const paid = roundMoney(db.customerPayments.filter((payment) => payment.saleId === sale.id).reduce((sum, payment) => sum + payment.amount, 0));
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

function saleBonusRecord(saleId, bonusIndex) {
  const sale = db.sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  if (!Number.isInteger(bonusIndex) || bonusIndex < 0 || !sale.bonusItems?.[bonusIndex]) {
    throwError("Bonus record not found", 404);
  }
  return { sale, bonus: sale.bonusItems[bonusIndex] };
}

function updateSaleBonusItem(saleId, bonusIndex, body, currentUser) {
  const { sale: sourceSale, bonus: previousBonus } = saleBonusRecord(saleId, bonusIndex);
  const targetSaleId = cleanText(body.invoiceId || saleId);
  const targetSale = db.sales.find((item) => item.id === targetSaleId);
  if (!targetSale) throwError("Selected invoice not found", 404);

  const customer = db.customers.find((item) => item.id === body.customerId);
  if (!customer) throwError("Valid customer / company is required", 400);
  const medicine = db.medicines.find((item) => item.id === body.medicineId);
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

  const previousMedicine = db.medicines.find((item) => item.id === previousBonus.medicineId);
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
    const sourceCustomer = db.customers.find((item) => item.id === sourceSale.customerId);
    if (sourceCustomer) syncSaleLinkedDocuments(sourceSale, sourceCustomer);
  }

  addAudit(currentUser, "sale-bonus:update", `${sourceSale.invoiceNumber} -> ${targetSale.invoiceNumber} ${medicine.name} x${quantity}`);
  return { sale: targetSale, sourceSaleId: sourceSale.id, bonusIndex: targetBonusIndex };
}

function deleteSaleBonusItem(saleId, bonusIndex, currentUser) {
  const { sale, bonus } = saleBonusRecord(saleId, bonusIndex);
  const medicine = db.medicines.find((item) => item.id === bonus.medicineId);
  if (medicine) medicine.stock += Number(bonus.quantity || 0);
  sale.bonusItems.splice(bonusIndex, 1);
  sale.updatedBy = currentUser.id;
  sale.updatedAt = new Date().toISOString();
  const customer = db.customers.find((item) => item.id === sale.customerId);
  if (customer) syncSaleLinkedDocuments(sale, customer);
  addAudit(currentUser, "sale-bonus:delete", `${sale.invoiceNumber} ${bonus.name} x${bonus.quantity}`);
  return { sale, bonus };
}

function deleteSale(saleId, currentUser) {
  const saleIndex = db.sales.findIndex((item) => item.id === saleId);
  if (saleIndex === -1) throwError("Invoice not found", 404);

  const sale = db.sales[saleIndex];
  restoreSaleItemsToInventory([...(sale.items || []), ...(sale.bonusItems || [])]);

  const payments = db.customerPayments.filter((payment) => payment.saleId === sale.id);
  for (const payment of payments) {
    reverseAccountTransaction(payment.accountTransactionId);
  }
  db.customerPayments = db.customerPayments.filter((payment) => payment.saleId !== sale.id);
  db.deliveryReceipts = db.deliveryReceipts.filter((receipt) => receipt.saleId !== sale.id);
  db.sales.splice(saleIndex, 1);
  addAudit(currentUser, "sale:delete", sale.invoiceNumber);
  return sale;
}

function normalizeSaleItems(rawItems, currentUser, options = {}) {
  const items = [];
  const sourceItems = Array.isArray(rawItems) ? rawItems : [];
  if (!sourceItems.length) throwError("At least one sale item is required", 400);

  for (const item of sourceItems) {
    const medicine = db.medicines.find((entry) => entry.id === item.medicineId);
    if (!medicine) throwError("Sale includes an unknown medicine batch", 400);
    const quantity = positiveNumber(item.quantity);
    const unitPrice = item.unitPrice === undefined || item.unitPrice === "" ? medicine.price : moneyNumber(item.unitPrice);
    if (!quantity || unitPrice === null) throwError("Valid quantity and price are required", 400);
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
      lineTotal: roundMoney(quantity * unitPrice),
    });
  }

  if (!options.skipInventoryValidation) validateSaleInventory(items, options.availableAdjustments);

  return items;
}

function normalizeBonusItems(rawItems, currentUser, options = {}) {
  const items = [];
  const sourceItems = Array.isArray(rawItems) ? rawItems : [];

  for (const item of sourceItems) {
    const medicine = db.medicines.find((entry) => entry.id === item.medicineId);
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
    const medicine = db.medicines.find((entry) => entry.id === medicineId);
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
    const medicine = db.medicines.find((entry) => entry.id === item.medicineId);
    if (medicine) medicine.stock += Number(item.quantity || 0);
  }
}

function deductSaleItemsFromInventory(items) {
  for (const item of items) {
    const medicine = db.medicines.find((entry) => entry.id === item.medicineId);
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

  for (const payment of db.customerPayments.filter((item) => item.saleId === sale.id)) {
    payment.customerId = customer.id;
    payment.invoiceTotal = sale.total;
    payment.remainingBalance = roundMoney(Math.max(sale.total - Number(payment.totalPaidSoFar || payment.amount || 0), 0));
  }

  for (const receipt of db.deliveryReceipts.filter((item) => item.saleId === sale.id)) {
    receipt.customerId = customer.id;
    receipt.customerName = customer.name;
    receipt.total = sale.total;
    receipt.items = deliveryItems.map((item) => ({ ...item }));
    receipt.bonusItems = bonusDeliveryItems.map((item) => ({ ...item }));
  }
}

function createCustomerPayment(saleId, body, currentUser) {
  const sale = db.sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  const customer = db.customers.find((item) => item.id === sale.customerId);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Payment amount must be greater than zero", 400);
  const remaining = remainingBalance(sale);
  if (amount > remaining) throwError(`Payment cannot exceed remaining balance of ${remaining}`, 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const receiptNumber = `RCPT-${db.settings.nextPaymentReceipt++}`;

  const payment = {
    id: newId("pay"),
    receiptNumber,
    date: body.date || dateOnly(),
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
  };

  const totalPaidSoFar = roundMoney(db.customerPayments.filter((item) => item.saleId === sale.id).reduce((sum, item) => sum + item.amount, 0) + amount);
  payment.totalPaidSoFar = totalPaidSoFar;
  payment.remainingBalance = roundMoney(Math.max(sale.total - totalPaidSoFar, 0));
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

  db.customerPayments.push(payment);
  sale.paymentReceiptIds.push(payment.id);
  recalculateSalePaymentStatus(sale);
  addAudit(currentUser, "customer-payment:create", `${receiptNumber} ${sale.invoiceNumber}`);
  return payment;
}

function deleteCustomerPayment(paymentId, currentUser) {
  const index = db.customerPayments.findIndex((item) => item.id === paymentId);
  if (index === -1) throwError("Payment receipt not found", 404);

  const payment = db.customerPayments[index];
  reverseAccountTransaction(payment.accountTransactionId);
  db.customerPayments.splice(index, 1);

  const sale = db.sales.find((item) => item.id === payment.saleId);
  if (sale) {
    sale.paymentReceiptIds = (sale.paymentReceiptIds || []).filter((id) => id !== payment.id);
    recalculateSalePaymentStatus(sale);
  }

  addAudit(currentUser, "customer-payment:delete", payment.receiptNumber);
  return payment;
}

function createDeliveryReceipt(saleId, body, currentUser) {
  const sale = db.sales.find((item) => item.id === saleId);
  if (!sale) throwError("Invoice not found", 404);
  const customer = db.customers.find((item) => item.id === sale.customerId);
  const receipt = {
    id: newId("del"),
    receiptNumber: `GDR-${db.settings.nextDeliveryReceipt++}`,
    saleId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    date: body.date || dateOnly(),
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
  db.deliveryReceipts.push(receipt);
  sale.deliveryReceiptIds.push(receipt.id);
  sale.deliveryStatus = "Delivered";
  addAudit(currentUser, "delivery-receipt:create", `${receipt.receiptNumber} ${sale.invoiceNumber}`);
  return receipt;
}

function deleteDeliveryReceipt(receiptId, currentUser) {
  const index = db.deliveryReceipts.findIndex((item) => item.id === receiptId);
  if (index === -1) throwError("Delivery receipt not found", 404);

  const receipt = db.deliveryReceipts[index];
  db.deliveryReceipts.splice(index, 1);

  const sale = db.sales.find((item) => item.id === receipt.saleId);
  if (sale) {
    sale.deliveryReceiptIds = (sale.deliveryReceiptIds || []).filter((id) => id !== receipt.id);
    if (!sale.deliveryReceiptIds.length && sale.deliveryStatus === "Delivered") sale.deliveryStatus = "Ready";
  }

  addAudit(currentUser, "delivery-receipt:delete", receipt.receiptNumber);
  return receipt;
}

function createSupplierPayment(purchaseId, body, currentUser) {
  const purchase = db.purchases.find((item) => item.id === purchaseId);
  if (!purchase) throwError("Purchase invoice not found", 404);
  const supplier = db.suppliers.find((item) => item.id === purchase.supplierId);
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Payment amount must be greater than zero", 400);
  if (amount > purchase.remainingBalance) throwError("Supplier payment cannot exceed remaining purchase balance", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const payment = {
    id: newId("spay"),
    voucherNumber: `SPV-${db.settings.nextSupplierPayment++}`,
    date: body.date || dateOnly(),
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
  db.supplierPayments.push(payment);
  purchase.paidAmount = roundMoney((purchase.paidAmount || 0) + amount);
  recalculatePurchasePaymentStatus(purchase);
  payment.totalPaidSoFar = purchase.paidAmount;
  payment.remainingBalance = purchase.remainingBalance;
  addAudit(currentUser, "supplier-payment:create", payment.voucherNumber);
  return payment;
}

function deleteSupplierPayment(paymentId, currentUser) {
  const index = db.supplierPayments.findIndex((item) => item.id === paymentId);
  if (index === -1) throwError("Supplier payment voucher not found", 404);

  const payment = db.supplierPayments[index];
  reverseAccountTransaction(payment.accountTransactionId);
  db.supplierPayments.splice(index, 1);

  const purchase = db.purchases.find((item) => item.id === payment.purchaseId);
  if (purchase) {
    purchase.paidAmount = roundMoney(Math.max((purchase.paidAmount || 0) - payment.amount, 0));
    recalculatePurchasePaymentStatus(purchase);
  }

  addAudit(currentUser, "supplier-payment:delete", payment.voucherNumber);
  return payment;
}

function createExpense(body, currentUser, source = "expense") {
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Expense amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const vendor = body.vendorId ? requireVendor(body.vendorId, { allowInactive: source !== "expense" }) : null;
  const description = cleanText(body.description || body.category || "");
  if (!description) throwError("Expense description is required", 400);
  const category = cleanText(body.category || (source === "salary" ? "Salaries" : "Other expenses"));
  if (!db.expenseCategories.includes(category)) db.expenseCategories.push(category);
  const expense = {
    id: newId("exp"),
    expenseNumber: `EXP-${db.settings.nextExpense++}`,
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
  db.expenses.push(expense);
  addAudit(currentUser, "expense:create", `${expense.expenseNumber} ${description}`);
  return expense;
}

function deleteExpense(expenseId, currentUser, options = {}) {
  const index = db.expenses.findIndex((item) => item.id === expenseId);
  if (index === -1) throwError("Expense not found", 404);

  const expense = db.expenses[index];
  reverseAccountTransaction(expense.accountTransactionId);
  db.expenses.splice(index, 1);

  if (expense.source === "salary" && !options.skipSalaryRemoval) {
    db.salaryPayments = db.salaryPayments.filter((salary) => salary.expenseId !== expense.id);
  }

  addAudit(currentUser, "expense:delete", expense.expenseNumber);
  return expense;
}

function createSalaryPayment(body, currentUser) {
  const baseSalary = moneyNumber(body.baseSalary) ?? 0;
  const deductions = moneyNumber(body.deductions) ?? 0;
  const bonuses = moneyNumber(body.bonuses) ?? 0;
  const advances = moneyNumber(body.advances) ?? 0;
  const netPaid = moneyNumber(body.netPaidAmount) ?? roundMoney(baseSalary + bonuses - deductions - advances);
  if (netPaid <= 0) throwError("Net salary amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const salary = {
    id: newId("sal"),
    date: body.date || dateOnly(),
    employeeName: cleanText(body.employeeName || ""),
    month: cleanText(body.month || dateOnly().slice(0, 7)),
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
  db.salaryPayments.push(salary);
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

function deleteSalaryPayment(salaryId, currentUser) {
  const index = db.salaryPayments.findIndex((item) => item.id === salaryId);
  if (index === -1) throwError("Salary payment not found", 404);

  const salary = db.salaryPayments[index];
  if (salary.expenseId && db.expenses.some((expense) => expense.id === salary.expenseId)) {
    deleteExpense(salary.expenseId, currentUser, { skipSalaryRemoval: true });
  }
  db.salaryPayments.splice(index, 1);
  addAudit(currentUser, "salary:delete", `${salary.employeeName} ${salary.month}`);
  return salary;
}

function createWithdrawal(body, currentUser) {
  const amount = moneyNumber(body.amount);
  if (!amount || amount <= 0) throwError("Withdrawal amount must be greater than zero", 400);
  const account = requireAccount(body.accountId || defaultCashAccount().id);
  const withdrawal = {
    id: newId("wd"),
    date: body.date || dateOnly(),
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
  db.withdrawals.push(withdrawal);
  addAudit(currentUser, "withdrawal:create", `${withdrawal.type} ${amount}`);
  return withdrawal;
}

function deleteWithdrawal(withdrawalId, currentUser) {
  const index = db.withdrawals.findIndex((item) => item.id === withdrawalId);
  if (index === -1) throwError("Withdrawal not found", 404);

  const withdrawal = db.withdrawals[index];
  reverseAccountTransaction(withdrawal.accountTransactionId);
  db.withdrawals.splice(index, 1);
  addAudit(currentUser, "withdrawal:delete", `${withdrawal.type} ${withdrawal.amount}`);
  return withdrawal;
}

function createBankAccount(body, currentUser) {
  if (!body.name) throwError("Account name is required", 400);
  const account = {
    id: newId("acct"),
    name: cleanText(body.name),
    type: body.type === "Cashbox" ? "Cashbox" : "Bank",
    openingBalance: moneyNumber(body.openingBalance) ?? 0,
    currentBalance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    depositAdjustment: 0,
    withdrawalAdjustment: 0,
    balanceAdjustment: 0,
    active: true,
    createdAt: new Date().toISOString(),
  };
  db.bankAccounts.push(account);
  updateAccountBalances(db);
  addAudit(currentUser, "bank-account:create", account.name);
  return account;
}

function updateBankAccount(accountId, body, currentUser) {
  const account = db.bankAccounts.find((item) => item.id === accountId);
  if (!account) throwError("Bank account not found", 404);
  const openingBalance = moneyNumber(body.openingBalance);
  const totalDeposits = moneyNumber(body.totalDeposits);
  const totalWithdrawals = moneyNumber(body.totalWithdrawals);
  const currentBalance = signedMoneyNumber(body.currentBalance);
  if (openingBalance === null || totalDeposits === null || totalWithdrawals === null || currentBalance === null) {
    throwError("Enter valid financial values. Deposits and withdrawals cannot be negative.", 400);
  }

  const transactionTotals = accountTransactionTotals(db, account.id);
  account.openingBalance = openingBalance;
  account.depositAdjustment = roundMoney(totalDeposits - transactionTotals.deposits);
  account.withdrawalAdjustment = roundMoney(totalWithdrawals - transactionTotals.withdrawals);
  account.balanceAdjustment = roundMoney(currentBalance - (openingBalance + totalDeposits - totalWithdrawals));
  account.updatedAt = new Date().toISOString();
  updateAccountBalances(db);
  addAudit(currentUser, "bank-account:update-financials", account.name);
  return account;
}

function deleteBankAccount(accountId, currentUser) {
  const index = db.bankAccounts.findIndex((item) => item.id === accountId);
  if (index === -1) throwError("Bank account not found", 404);

  const account = db.bankAccounts[index];
  if (["acct-cashbox", "acct-al-nouran", "acct-jumhouria"].includes(account.id)) {
    throwError("Default cashbox and bank accounts cannot be deleted.", 400);
  }
  if (db.accountTransactions.some((transaction) => transaction.accountId === account.id && !transaction.reversed)) {
    throwError("This account has active transactions. Delete or reverse those records first.", 400);
  }

  db.bankAccounts.splice(index, 1);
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
    transferNumber: `TRF-${db.settings.nextTransfer++}`,
    date: body.date || dateOnly(),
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
  db.internalTransfers.push(transfer);
  addAudit(currentUser, "transfer:create", `${from.name} -> ${to.name}`);
  return transfer;
}

function deleteInternalTransfer(transferId, currentUser) {
  const index = db.internalTransfers.findIndex((item) => item.id === transferId);
  if (index === -1) throwError("Internal transfer not found", 404);

  const transfer = db.internalTransfers[index];
  reverseAccountTransaction(transfer.outTransactionId);
  reverseAccountTransaction(transfer.inTransactionId);
  db.internalTransfers.splice(index, 1);
  addAudit(currentUser, "transfer:delete", transfer.transferNumber);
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
  db.accountTransactions.push(transaction);
  updateAccountBalances(db);
  return transaction.id;
}

function reverseAccountTransaction(transactionId) {
  const transaction = db.accountTransactions.find((item) => item.id === transactionId);
  if (!transaction) return;
  transaction.reversed = true;
  updateAccountBalances(db);
}

function updateAccountBalances(source) {
  if (!source.bankAccounts) return;
  for (const account of source.bankAccounts) {
    const transactionTotals = accountTransactionTotals(source, account.id);
    const deposits = Math.max(transactionTotals.deposits + (signedMoneyNumber(account.depositAdjustment) ?? 0), 0);
    const withdrawals = Math.max(transactionTotals.withdrawals + (signedMoneyNumber(account.withdrawalAdjustment) ?? 0), 0);
    const balanceAdjustment = signedMoneyNumber(account.balanceAdjustment) ?? 0;
    account.totalDeposits = roundMoney(deposits);
    account.totalWithdrawals = roundMoney(withdrawals);
    account.currentBalance = roundMoney((account.openingBalance || 0) + deposits - withdrawals + balanceAdjustment);
  }
}

function accountTransactionTotals(source, accountId) {
  const transactions = (source.accountTransactions || []).filter((item) => item.accountId === accountId && !item.reversed);
  return {
    deposits: roundMoney(transactions.filter((item) => item.amount > 0).reduce((sum, item) => sum + item.amount, 0)),
    withdrawals: roundMoney(transactions.filter((item) => item.amount < 0).reduce((sum, item) => sum + Math.abs(item.amount), 0)),
  };
}

function recalculateSalePaymentStatus(sale, source = db) {
  const paid = (source.customerPayments || []).filter((payment) => payment.saleId === sale.id).reduce((sum, payment) => sum + payment.amount, 0);
  sale.totalPaid = roundMoney(paid);
  sale.remainingBalance = roundMoney(Math.max((sale.total || 0) - sale.totalPaid, 0));
  if (sale.remainingBalance <= 0 && sale.total > 0) sale.paymentStatus = "Paid";
  else if (sale.totalPaid > 0) sale.paymentStatus = "Partially Paid";
  else sale.paymentStatus = "Unpaid";
}

function recalculatePurchasePaymentStatus(purchase) {
  purchase.paidAmount = roundMoney(purchase.paidAmount || 0);
  purchase.remainingBalance = roundMoney(Math.max((purchase.total || 0) - purchase.paidAmount, 0));
  if (purchase.remainingBalance <= 0 && purchase.total > 0) purchase.paymentStatus = "Paid";
  else if (purchase.paidAmount > 0) purchase.paymentStatus = "Partially Paid";
  else purchase.paymentStatus = "Unpaid";
}

function remainingBalance(sale) {
  recalculateSalePaymentStatus(sale);
  return sale.remainingBalance;
}

function defaultCashAccount() {
  const account = db.bankAccounts.find((item) => item.id === "acct-cashbox") || db.bankAccounts.find((item) => item.type === "Cashbox") || db.bankAccounts[0];
  if (!account) throwError("No cashbox or bank account is configured", 400);
  return account;
}

function requireAccount(id) {
  const account = db.bankAccounts.find((item) => item.id === id);
  if (!account) throwError("Valid cashbox or bank account is required", 400);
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

function customerOutstandingBalance(customerId, options = {}) {
  return roundMoney(db.sales
    .filter((sale) => sale.customerId === customerId && sale.id !== options.excludeSaleId)
    .reduce((sum, sale) => {
      recalculateSalePaymentStatus(sale);
      return sum + Number(sale.remainingBalance || 0);
    }, 0));
}

function customerCreditLimitWarning(customerId, additionalDebt = 0, options = {}) {
  const customer = db.customers.find((item) => item.id === customerId);
  const creditLimit = moneyNumber(customer?.creditLimit) ?? 0;
  if (!customer || creditLimit <= 0 || additionalDebt <= 0) return null;
  const currentOutstanding = customerOutstandingBalance(customerId, options);
  const projectedOutstanding = roundMoney(currentOutstanding + additionalDebt);
  if (projectedOutstanding <= creditLimit) return null;
  return {
    customerId,
    customerName: customer.name,
    creditLimit,
    currentOutstanding,
    addedDebt: roundMoney(additionalDebt),
    projectedOutstanding,
    exceededBy: roundMoney(projectedOutstanding - creditLimit),
  };
}

function normalizeMedicine(body, existingId, existingCreatedAt) {
  const required = ["name", "sku", "category", "batch", "supplierId", "expiry"];
  for (const field of required) {
    if (!String(body[field] || "").trim()) throwError(`${field} is required`, 400);
  }
  if (!db.suppliers.some((supplier) => supplier.id === body.supplierId)) {
    throwError("Valid supplier is required", 400);
  }
  return {
    id: existingId || newId("med"),
    name: cleanText(body.name),
    sku: cleanText(body.sku),
    category: cleanText(body.category),
    batch: cleanText(body.batch),
    productionDate: cleanText(body.productionDate || ""),
    supplierId: cleanText(body.supplierId),
    location: cleanText(body.location || ""),
    stock: nonNegativeNumber(body.stock),
    reorderLevel: nonNegativeNumber(body.reorderLevel),
    cost: moneyNumber(body.cost) ?? 0,
    price: moneyNumber(body.price) ?? 0,
    expiry: cleanText(body.expiry),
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
    email: cleanText(body.email || ""),
    address: cleanText(body.address || ""),
    createdAt: existing.createdAt || new Date().toISOString(),
  };
  if (prefix === "customer") {
    partner.creditLimit = moneyNumber(body.creditLimit) ?? 0;
    const medicalRepId = cleanText(body.medicalRepId ?? existing.medicalRepId ?? "");
    if (medicalRepId && !db.medicalReps.some((medicalRep) => medicalRep.id === medicalRepId)) {
      throwError("Selected medical rep was not found", 400);
    }
    partner.medicalRepId = medicalRepId;
  }
  return partner;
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
  for (const customer of db.customers) {
    if (customer.medicalRepId === medicalRepId && !requested.has(customer.id)) customer.medicalRepId = "";
    if (requested.has(customer.id)) customer.medicalRepId = medicalRepId;
  }
}

function validatedMedicalRepCustomerIds(customerIds) {
  const requestedIds = [...new Set((Array.isArray(customerIds) ? customerIds : []).map(cleanText).filter(Boolean))];
  const missingId = requestedIds.find((customerId) => !db.customers.some((customer) => customer.id === customerId));
  if (missingId) throwError("One or more selected customers were not found", 400);
  return requestedIds;
}

function requireMedicalRep(medicalRepId) {
  const medicalRep = db.medicalReps.find((item) => item.id === cleanText(medicalRepId));
  if (!medicalRep) throwError("Medical rep not found", 404);
  return medicalRep;
}

function requireCustomer(customerId) {
  const customer = db.customers.find((item) => item.id === cleanText(customerId));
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
  const medicineId = cleanText(body.medicineId || body.productId || existing.medicineId || "");
  const medicine = db.medicines.find((item) => item.id === medicineId);
  if (!medicine) throwError("Valid medicine is required", 400);
  const percentage = percentageNumber(body.percentage ?? existing.percentage);
  if (!percentage || percentage <= 0 || percentage > 100) throwError("Partner percentage must be between 0 and 100", 400);
  const duplicate = db.partnerProductLinks.find((link) => link.partnerId === partnerId && link.medicineId === medicine.id && link.id !== existing.id);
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
  if (db.partners.some((partner) => partner.id !== partnerId && partner.name.toLowerCase() === normalized)) {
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
  if (db.vendors.some((vendor) => vendor.id !== vendorId && vendor.name.toLowerCase() === normalized)) {
    throwError("A vendor with this name already exists", 409);
  }
}

function requireVendor(vendorId, options = {}) {
  const id = cleanText(vendorId);
  const vendor = db.vendors.find((item) => item.id === id);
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

function requirePermission(user, permission) {
  if (!hasPermission(user, permission)) throwError("You do not have permission for this action", 403);
}

function hasPermission(user, permission) {
  const allowed = permissionsByRole[user.role] || [];
  return allowed.includes("all") || allowed.includes(permission);
}

function getCurrentUser(request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !sessions.has(token)) return null;
  const session = sessions.get(token);
  const user = db.users.find((item) => item.id === session.userId);
  return user?.status === "Active" ? user : null;
}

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

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10_000_000) {
        request.destroy();
        reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
      }
    });
    request.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { statusCode: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function sanitizeDatabase(source, user) {
  const canViewFinance = hasPermission(user, "viewAccounting") || hasPermission(user, "viewFinancialDashboard");
  const canViewExpenses = canViewFinance || canAccessFeature(user, "expenses", source) || canAccessFeature(user, "vendors", source);
  const canViewPartners = canAccessFeature(user, "partners", source);
  const availableFeatures = featureCatalog.filter((feature) => canAccessFeature(user, feature.key, source)).map((feature) => feature.key);
  return {
    settings: source.settings,
    modules: source.modules,
    features: featureCatalog,
    featureVisibility: hasPermission(user, "all") ? source.featureVisibility : {},
    roleFeatureDefaults: hasPermission(user, "all") ? roleFeatureDefaults() : {},
    availableFeatures,
    suppliers: source.suppliers,
    customers: source.customers,
    medicalReps: canAccessFeature(user, "medicalReps", source) ? source.medicalReps : [],
    partners: canViewPartners ? source.partners : [],
    partnerProductLinks: canViewPartners ? source.partnerProductLinks : [],
    vendors: canViewExpenses ? source.vendors : [],
    medicines: source.medicines,
    purchases: source.purchases,
    sales: source.sales,
    users: canAccessFeature(user, "users", source) ? source.users.map(sanitizeUser) : [],
    customerPayments: canViewFinance || hasPermission(user, "sales") ? source.customerPayments : [],
    deliveryReceipts: source.deliveryReceipts,
    supplierPayments: canViewFinance ? source.supplierPayments : [],
    expenseCategories: source.expenseCategories,
    expenses: canViewFinance ? source.expenses : [],
    salaryPayments: canViewFinance ? source.salaryPayments : [],
    withdrawals: canViewFinance ? source.withdrawals : [],
    bankAccounts: canViewFinance ? source.bankAccounts : [],
    accountTransactions: canViewFinance ? source.accountTransactions : [],
    internalTransfers: canViewFinance ? source.internalTransfers : [],
    permissions: permissionsByRole[user.role] || [],
    auditLogs: source.auditLogs.slice(-50),
  };
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email,
    status: user.status,
  };
}

function updateOwnAccount(user, body) {
  const email = cleanText(body.email || "").toLowerCase();
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");
  const wantsEmailChange = email && email !== user.email.toLowerCase();
  const wantsPasswordChange = Boolean(newPassword);

  if (!wantsEmailChange && !wantsPasswordChange) {
    throwError("Enter a new email or password to update your account", 400);
  }
  if (!verifyPassword(currentPassword, user)) {
    throwError("Current password is incorrect", 401);
  }

  if (wantsEmailChange) {
    if (!email.includes("@") || !email.includes(".")) throwError("Enter a valid email address", 400);
    if (db.users.some((item) => item.id !== user.id && item.email.toLowerCase() === email)) {
      throwError("Another user already has this email", 409);
    }
    user.email = email;
  }

  if (wantsPasswordChange) {
    if (newPassword.length < 8) throwError("New password must be at least 8 characters", 400);
    setUserPassword(user, newPassword);
  }

  addAudit(user, "account:update", wantsEmailChange && wantsPasswordChange ? "email and password" : wantsEmailChange ? "email" : "password");
  return user;
}

function createUser({ id, name, role, email, status, password }) {
  const salt = crypto.randomBytes(16).toString("hex");
  return {
    id: id || newId("usr"),
    name,
    role,
    email,
    status,
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
}

function setUserPassword(user, password) {
  user.salt = crypto.randomBytes(16).toString("hex");
  user.passwordHash = hashPassword(password, user.salt);
}

function verifyPassword(password, user) {
  if (!hasUsableCredentials(user)) return false;
  const hash = hashPassword(password, user.salt);
  const calculated = Buffer.from(hash);
  const stored = Buffer.from(user.passwordHash);
  return calculated.length === stored.length && crypto.timingSafeEqual(calculated, stored);
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(String(password), salt, 120_000, 32, "sha256").toString("hex");
}

function addAudit(user, action, detail) {
  db.auditLogs.push({
    id: newId("log"),
    at: new Date().toISOString(),
    userId: user.id,
    userName: user.name,
    action,
    detail,
  });
  db.auditLogs = db.auditLogs.slice(-200);
}

function throwError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

function cleanText(value) {
  return String(value || "").trim().slice(0, 240);
}

function positiveNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.floor(number);
}

function nonNegativeNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.floor(number);
}

function percentageNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.round(number * 100) / 100;
}

function moneyNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return roundMoney(number);
}

function signedMoneyNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return roundMoney(number);
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 1000) / 1000;
}

function dateOnly() {
  return new Date().toISOString().slice(0, 10);
}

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

process.on("uncaughtException", (error) => {
  if (error.statusCode) return;
  console.error(error);
});
