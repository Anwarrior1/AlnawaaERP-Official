"use strict";

const { decimalUnits, formatUnits } = require("./accounting-reports");
const { operationalChart } = require("./dashboard-operational-charts");

const postedRoute = "/api/financial-statements/income-statement";
const widgetRegistry = Object.freeze({
  "ops.sales-total": { title: "Sales — All time", basis: "operational", type: "money", feature: "sales", permissions: ["sales"], target: "sales", drillLabel: "Sales" },
  "ops.purchase-total": { title: "Purchases — All time", basis: "operational", type: "money", feature: "purchases", permissions: ["purchases"], target: "purchases", drillLabel: "Purchases" },
  "ops.stock-alerts": { title: "Stock Alerts", basis: "operational", type: "stock", feature: "inventory", permissions: ["inventory"], target: "inventory", drillLabel: "Open inventory" },
  "ops.recent-sales": { title: "Recent Sales", basis: "operational", type: "sales", feature: "sales", permissions: ["sales"], target: "sales", drillLabel: "Sales" },
  "ops.sales-purchases-trend": { title: "Sales vs Purchases Trend", basis: "operational", type: "chart", feature: "sales", features: ["purchases"], permissions: ["sales","purchases"], target: "sales" },
  "ops.inventory-health": { title: "Inventory Health", basis: "operational", type: "chart", feature: "inventory", permissions: ["inventory"], target: "inventory" },
  "ops.sales-by-category": { title: "Sales by Category", basis: "operational", type: "chart", feature: "sales", features: ["inventory"], permissions: ["sales","inventory"], target: "sales" },
  "ops.purchasing-activity": { title: "Purchasing Activity", basis: "operational", type: "chart", feature: "purchases", permissions: ["purchases"], target: "purchases" },
  "posted.income-summary": { title: "Posted income summary", basis: "posted-general-ledger", type: "statement", feature: "accounting", permissions: ["viewAccounting", "viewFinancialStatements"], postedRoute, target: "financial-statements", drillLabel: "Financial Statements" },
});

const layouts = Object.freeze({
  operations: ["ops.sales-total", "ops.purchase-total", "ops.stock-alerts", "ops.recent-sales", "ops.sales-purchases-trend", "ops.inventory-health", "ops.sales-by-category", "ops.purchasing-activity"],
  executive: ["posted.income-summary"],
});

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const invalid = () => fail("Invalid dashboard request", 400);
const denied = () => fail("You do not have permission for this action", 403);
const dateOnly = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : value;
const readLimit = 6;

function dashboardDates(now) {
  const today = dateOnly(now);
  const monthEnd = dateOnly(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)));
  const after = (days) => dateOnly(new Date(Date.parse(today) + days * 86400000));
  return { today, monthEnd, near: after(90), horizon: after(120) };
}

function exact(value) {
  return typeof value === "object" && value !== null ? value.toFixed(3) : formatUnits(decimalUnits(String(value ?? 0)));
}

async function saleRows({ source, prisma, user, organizationWide }, through, recent) {
  const scope = organizationWide ? {} : { createdById: user.id };
  if (prisma) {
    const where = { ...scope, date: { lte: new Date(through) } };
    if (recent) return prisma.sale.findMany({
      where, take: 5, orderBy: [{ date: "desc" }, { id: "desc" }],
      select: { invoiceNumber: true, date: true, total: true },
    });
    return exact((await prisma.sale.aggregate({ where, _sum: { total: true } }))._sum.total);
  }
  const rows = source.sales.filter((row) => row.date && row.date <= through && (organizationWide || row.createdBy === user.id));
  if (recent) return rows.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 5);
  return formatUnits(rows.reduce((sum, row) => sum + decimalUnits(exact(row.total)), 0n));
}

async function stockRows({ source, prisma }, dates) {
  const rows = prisma
    ? await prisma.medicine.findMany({
      where: { OR: [{ stock: { lte: prisma.medicine.fields.reorderLevel } }, { expiry: { lte: new Date(dates.horizon) } }] },
      orderBy: [{ expiry: { sort: "asc", nulls: "last" } }, { id: "asc" }], take: readLimit,
      select: { name: true, batch: true, stock: true, reorderLevel: true, expiry: true },
    })
    : source.medicines.filter((row) => row.stock <= row.reorderLevel || (row.expiry && row.expiry <= dates.horizon))
      .sort((a, b) => (a.expiry || "~").localeCompare(b.expiry || "~") || a.id.localeCompare(b.id)).slice(0, readLimit);
  return rows.map((row) => {
    const expiry = dateOnly(row.expiry) || null;
    const status = expiry && expiry < dates.today ? "expired" : expiry && expiry <= dates.near ? "near-expiry"
      : row.stock <= row.reorderLevel ? "low-stock" : "expiry-watch";
    return { name: row.name, batch: row.batch, quantity: row.stock, expiry, status };
  });
}

async function postedSummary({ prisma, user, readStatement }, today) {
  if (!prisma) return { status: "unavailable" };
  const date = new Date(today);
  const period = await prisma.accountingPeriod.findFirst({
    where: { startDate: { lte: date }, endDate: { gte: date }, fiscalYear: { companyId: "default" } },
    orderBy: [{ startDate: "desc" }, { id: "asc" }], select: { id: true },
  });
  if (!period) return { status: "unavailable" };
  const report = await readStatement(prisma, "income-statement", { periodId: period.id, limit: "1" }, undefined, user);
  const { income, expenses, netProfit } = report.totals.profit;
  const scope = { periodId: report.period.id, code: report.period.code, from: report.period.startDate, to: report.period.endDate };
  const coverage = { scope, warnings: report.warnings };
  if (!report.settings || income === null || expenses === null || netProfit === null) return { status: "unavailable", ...coverage };
  return { status: "ready", ...coverage, amounts: { income: exact(income), expenses: exact(expenses), netProfit: exact(netProfit) } };
}

async function readWidget(id, context, dates) {
  const { source, prisma } = context;
  if (widgetRegistry[id].type === "chart") return operationalChart(id, context, dates);
  if (id === "posted.income-summary") return postedSummary(context, dates.today);
  if (id === "ops.stock-alerts") return { rows: await stockRows(context, dates), asOf: dates.today };
  if (id === "ops.recent-sales") {
    const rows = await saleRows(context, dates.monthEnd, true);
    return { rows: rows.map((row) => ({ invoiceNumber: row.invoiceNumber, date: dateOnly(row.date), amount: exact(row.total) })), through: dates.monthEnd };
  }
  if (id === "ops.sales-total") return { amount: await saleRows(context, dates.monthEnd, false), through: dates.monthEnd };
  const amount = prisma
    ? exact((await prisma.purchase.aggregate({ where: { date: { lte: new Date(dates.monthEnd) } }, _sum: { total: true } }))._sum.total)
    : formatUnits(source.purchases.filter((row) => row.date && row.date <= dates.monthEnd)
      .reduce((sum, row) => sum + decimalUnits(exact(row.total)), 0n));
  return { amount, through: dates.monthEnd };
}

function validateQuery(action, query) {
  const allowed = action === "layout" ? [] : ["view", "widget"];
  for (const key of query.keys()) if (!allowed.includes(key) || query.getAll(key).length !== 1) throw invalid();
  if (action === "layout") return {};
  const view = query.get("view");
  const id = query.get("widget");
  if (!Object.hasOwn(layouts, view) || (action === "drill-down" && !id) || (id !== null && !layouts[view].includes(id))) throw invalid();
  return { view, id };
}

async function readDashboard(action, query, context) {
  const { view, id } = validateQuery(action, query);
  const visible = async (key) => {
    const widget = widgetRegistry[key];
    if (!context.canUseFeature(widget.feature) || !(widget.features || []).every(context.canUseFeature)
      || !widget.permissions.every(context.hasPermission)) return false;
    return !widget.postedRoute || await context.canReadPosted(widget.postedRoute);
  };
  const widgetInfo = (key) => {
    const { title, basis, type, postedRoute, drillLabel } = widgetRegistry[key];
    return { id: key, title, basis, type, drillLabel: postedRoute && !context.prisma ? null : drillLabel };
  };
  if (action === "layout") {
    const views = [];
    for (const [name, keys] of Object.entries(layouts)) {
      const widgets = [];
      for (const key of keys) if (await visible(key)) widgets.push(widgetInfo(key));
      if (name === "operations" || widgets.length) views.push({ id: name, widgets });
    }
    return { defaultView: "operations", views };
  }
  if (id && !await visible(id)) throw denied();
  if (action === "drill-down") {
    if (widgetRegistry[id].postedRoute && !context.prisma) throw fail("Financial statements require PostgreSQL", 503);
    return { target: widgetRegistry[id].target };
  }
  const keys = [];
  if (id) keys.push(id);
  else for (const key of layouts[view]) if (await visible(key)) keys.push(key);
  if (view === "executive" && !keys.length) throw denied();
  const now = context.now || new Date();
  const dates = dashboardDates(now);
  const settled = await Promise.allSettled(keys.map(async (key) => ({
    ...widgetInfo(key), status: "ready", ...await readWidget(key, context, dates),
  })));
  const widgets = settled.map((entry, index) => entry.status === "fulfilled" ? entry.value : {
    ...widgetInfo(keys[index]), status: "unavailable", drillLabel: null,
  });
  return { view, generatedAt: now.toISOString(), currency: "LYD", precision: 3, widgets };
}

module.exports = { readDashboard };
