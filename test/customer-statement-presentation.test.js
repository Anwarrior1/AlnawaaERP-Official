"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { directionalRuns } = require("../lib/customer-statement-pdf-text");
const { calculateCustomerStatement } = require("../lib/customer-statement");
const { renderCustomerStatementPdf } = require("../lib/customer-statement-pdf");
const { buildCustomerStatementTemplateLayout, templateBounds, normalizeStatementTextScale, registerStatementFonts } = require("../lib/customer-statement-template");
const PDFDocument = require("pdfkit");

const customer = { id: "c1", name: "صيدلية النور Al Noor", phone: "+218 91 123 4567" };
const settings = { companyName: "مجموعة النوى الطبية", companyPhone: customer.phone, currency: "LYD" };
const sales = Array.from({ length: 65 }, (_, index) => ({
  id: `s${index}`, customerId: customer.id, date: "2026-09-01", total: 42.125, invoiceNumber: `INV-${index}`,
}));
const pageCount = (pdf) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length;

test("bidi layout retains whole Arabic shaping runs and isolates Latin dates and phones", () => {
  assert.deepEqual(directionalRuns("كشف حساب العميل"), [{ text: "كشف حساب العميل", level: 1 }]);
  const text = "الهاتف: \u2066+218 91 123 4567\u2069";
  const runs = directionalRuns(text);
  assert.equal(runs[0].text, "+218 91 123 4567");
  assert.equal(runs[0].level % 2, 0);
  const period = directionalRuns("\u20662026-09-01\u2069 إلى \u20662026-09-30\u2069");
  assert.ok(period.some((run) => run.text === "2026-09-01"));
  assert.ok(period.some((run) => run.text === "2026-09-30"));
  assert.equal(directionalRuns("كشف حساب العميل (تابع)")[0].text, "كشف حساب العميل )تابع(");
});

test("PDF pagination does not generate blank page-number pages", async () => {
  const short = calculateCustomerStatement({ customer, sales: sales.slice(0, 1) });
  assert.equal(pageCount(await renderCustomerStatementPdf(short, settings)), 1);
  const long = calculateCustomerStatement({ customer, sales });
  const count = pageCount(await renderCustomerStatementPdf(long, settings));
  assert.equal(count, Math.ceil(sales.length / 20), `Unexpected ${count} pages`);
});

test("oversized payment notes paginate instead of failing or clipping to a 50pt row", async () => {
  const statement = calculateCustomerStatement({ customer, sales: sales.slice(0, 1), payments: [{
    id: "p1", saleId: "s0", customerId: "c1", date: "2026-09-02", amount: 10,
    notes: "دفعة جزئية Partial payment ABC-123 ".repeat(120),
  }] });
  const pdf = await renderCustomerStatementPdf(statement, settings);
  assert.ok(pageCount(pdf) >= 3);
});

function presentationContext(overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  const context = vm.createContext({ AlnawaaI18n: require("./helpers/localization-stub"), toastError:()=>{}, CustomerStatementLayout: require("../public/customer-statement-layout"), state: { settings }, escapeHtml: (value) => String(value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), ...overrides });
  vm.runInContext(source.slice(source.indexOf("function changeCustomerStatementTextSize(event)"), source.indexOf("function renderDebtSummary(rows)")), context);
  return context;
}

test("Arabic markup preserves source links, isolated dates, and escaped customer fields", () => {
  const statement = calculateCustomerStatement({ customer: { ...customer, name: "<script>bad</script>" }, sales: sales.slice(0, 1), from: "2026-09-01", to: "2026-09-30" });
  statement.presentation = buildCustomerStatementTemplateLayout(statement, settings);
  const markup = presentationContext().customerStatementMarkup(statement);
  assert.match(markup, /dir="rtl" lang="ar"/);
  assert.match(markup, /data-source-id="s0"/);
  assert.match(markup, /2026-09-01\u2069 إلى \u20662026-09-30/);
  assert.match(markup, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(markup, /<script>/);
});

test("printing waits for assets and retains print mode until afterprint", async () => {
  let active = false;
  let cleanup;
  let denied = false;
  let printed = 0;
  let reportedError;
  const statement = calculateCustomerStatement({ customer, sales: [] });
  statement.presentation = buildCustomerStatementTemplateLayout(statement, settings);
  const context = presentationContext({ selectedCustomerStatement: statement, URLSearchParams,
    async api(url) {
      assert.match(url, /^\/api\/customers\/c1\/statement\?/);
      if (denied) throw Object.assign(new Error("Access revoked"), { statusCode: 403 });
      return { statement };
    },
    toastError: error => { reportedError = error; },
    elements: { printArea: { innerHTML: "", querySelectorAll: () => [] } },
    document: { fonts: { ready: Promise.resolve(), load: async () => [{ status: "loaded" }] }, body: { classList: { add: () => { active = true; }, remove: () => { active = false; } } } },
    window: { addEventListener: (name, callback) => { assert.equal(name, "afterprint"); cleanup = callback; }, removeEventListener() {}, print: () => { printed++; assert.equal(active, true); } },
  });
  await context.printCustomerStatement();
  assert.equal(active, true);
  cleanup();
  assert.equal(active, false);
  denied = true;
  await context.printCustomerStatement();
  assert.equal(reportedError.statusCode, 403);
  assert.equal(printed, 1);
});

test("statement fonts fail explicitly rather than silently falling back", async () => {
  const missing = presentationContext({ document: { fonts: { load: async () => [] } } });
  await assert.rejects(missing.ensureCairoStatementFonts(), /تعذر تحميل خط Cairo/);
  const unavailable = presentationContext({ document: { fonts: { load: async () => { throw new Error("HTTP 404"); } } } });
  await assert.rejects(unavailable.ensureCairoStatementFonts(), /HTTP 404/);
});

test("1.png is centered proportionally on A4 and every overlay stays inside it", () => {
  const bounds = templateBounds();
  assert.ok(Math.abs(bounds.width / bounds.height - 4419 / 6250) < 1e-12);
  assert.ok(Math.abs(bounds.x * 2 + bounds.width - 210) < 1e-10);
  assert.equal(bounds.y * 2 + bounds.height, 297);
  assert.ok(bounds.x >= 0 && bounds.x < 0.2);
  const statement = calculateCustomerStatement({ customer, sales });
  const layout = buildCustomerStatementTemplateLayout(statement, settings);
  assert.equal(layout.pages.length, 4);
  assert.equal(layout.pages.flatMap((page) => page.rows).length, 65);
  for (const page of layout.pages) for (const overlay of page.overlays) {
    assert.ok(overlay.x >= 0 && overlay.x + overlay.width <= 4419);
    assert.ok(overlay.y >= 0 && overlay.y < 5850, "No overlay may cover the original footer");
    if (overlay.sourceId) assert.ok(overlay.y < 4600, "Transactions stop before totals");
  }
});

test("approved form contains only supported fields and final totals, without changing calculations", () => {
  const statement = calculateCustomerStatement({ customer, sales, payments: [{ id: "p1", customerId: "c1", saleId: "s0", date: "2026-09-02", amount: 20 }] });
  const before = JSON.stringify(statement);
  const layout = buildCustomerStatementTemplateLayout(statement, settings);
  assert.equal(JSON.stringify(statement), before);
  assert.equal(layout.rowCapacity, 20);
  const rows = layout.pages.flatMap((page) => page.rows).filter((row) => row.fragment === 0);
  assert.equal(rows.length, statement.transactions.length);
  assert.equal(new Set(rows.map((row) => row.sourceId)).size, rows.length);
  for (const [index, page] of layout.pages.entries()) {
    assert.ok(page.rows.length <= 20);
    assert.equal(page.overlays.filter((overlay) => overlay.y >= 4900).length, index === layout.pages.length - 1 ? 3 : 0);
    assert.ok(!page.overlays.some((overlay) => overlay.text === customer.phone));
    assert.ok(!page.overlays.some((overlay) => /العميل:|إجمالي المدين|إجمالي الدائن|الرصيد الختامي|صفحة/u.test(overlay.text)));
  }
});

test("PDF download uses the preview's applied dates rather than pending filter edits", async () => {
  const statement = calculateCustomerStatement({ customer, sales: [], from: "2026-09-01", to: "2026-09-30" });
  let requestedUrl;
  const button = { disabled: false };
  const context = presentationContext({ selectedStatementCustomerId: "c1", selectedCustomerStatement: statement,
    document: { getElementById: () => button },
    fetch: async (url) => { requestedUrl = url; return { ok: false, json: async () => ({ error: "Test response" }) }; },
    toast: () => {},
  });
  await context.downloadCustomerStatementPdf();
  assert.equal(requestedUrl, "/api/customers/c1/statement.pdf?from=2026-09-01&to=2026-09-30");
  assert.equal(button.disabled, false);
});

test("text scale is bounded and does not change image geometry, accounting, or per-field font sizes", async () => {
  assert.equal(normalizeStatementTextScale(100), 1.4);
  assert.equal(normalizeStatementTextScale(-10), 0.8);
  assert.equal(normalizeStatementTextScale("invalid"), 1);
  const statement = calculateCustomerStatement({customer: {...customer, name: "صيدلية الاسم الطويل ".repeat(50)}, sales, payments: [{id: "p1", saleId: "s0", customerId: customer.id, date: "2026-09-02", amount: 20, notes: "تفاصيل إضافية INV-123 ".repeat(50)}]});
  const original = JSON.stringify(statement);
  const doc = new PDFDocument(); registerStatementFonts(doc); doc.resume();
  for (const scale of [0.8, 1, 1.4]) {
    const layout = buildCustomerStatementTemplateLayout(statement, settings, undefined, {textScale: scale});
    assert.equal(layout.textScale, scale);
    assert.deepEqual(layout.bounds, templateBounds());
    assert.equal(layout.rowCapacity, scale > 1 ? 14 : 20);
    assert.equal(JSON.stringify(statement), original);
    assert.equal(layout.pages.flatMap(p=>p.rows).filter(r=>r.fragment === 0).length, statement.transactions.length);
    for (const page of layout.pages) for (const overlay of page.overlays) {
      doc.font(overlay.bold ? "StatementBold" : "Statement").fontSize(overlay.fontSize);
      assert.ok(doc.widthOfString(overlay.text) <= overlay.width, `Overflow at ${scale}: ${overlay.text}`);
      if (overlay.sourceId) {
        assert.equal(overlay.fontSize, 50 * scale);
        assert.ok(overlay.y < 4600);
      }
    }
    assert.ok(layout.pages[0].overlays.some(o=>o.text.endsWith("…") && o.fullText.includes("الاسم الطويل")));
    assert.equal(pageCount(await renderCustomerStatementPdf(statement, settings, {textScale: scale})), layout.pages.length);
  }
  doc.end();
});

test("repeated slider input is synchronous local rendering with zero network requests", () => {
  const statement = calculateCustomerStatement({customer, sales: []});
  statement.presentation = buildCustomerStatementTemplateLayout(statement, settings, undefined, {textScale: 1.4});
  const originalTransactions = JSON.stringify(statement.transactions);
  const doc = new PDFDocument(); registerStatementFonts(doc); doc.resume();
  const canvasContext = {font: "", measureText(text) {
    const size = Number(this.font.match(/ ([\d.]+)px/)[1]);
    return {width: doc.font(this.font.startsWith("600") ? "StatementBold" : "Statement").fontSize(size).widthOfString(text)};
  }};
  const output = {textContent: ""};
  const context = presentationContext({customerStatementTextScale: 1, customerStatementRequestId: 0, selectedStatementCustomerId: "c1", selectedCustomerStatement: statement,
    document: {getElementById: ()=>output, createElement: ()=>({getContext: ()=>canvasContext})},
    elements: {customerStatementPreview: {innerHTML: "old"}, printArea: {innerHTML: ""}},
    api: ()=>{throw new Error("Slider must not call API");}, fetch: ()=>{throw new Error("Slider must not fetch");},
  });
  for (let i = 0; i < 50; i++) for (const value of ["80", "100", "140"]) {
    assert.equal(context.changeCustomerStatementTextSize({target: {value}}), undefined);
    assert.equal(statement.presentation.textScale, Number(value)/100);
  }
  assert.equal(JSON.stringify(statement.transactions), originalTransactions);
  assert.equal(output.textContent, "140%");
  assert.match(context.elements.customerStatementPreview.innerHTML, /font-size:92.39999999999999px/);
  doc.end();
});

test("same-query loads are coalesced and slider during loading never requests data", async () => {
  let requests = 0; let resolve;
  const response = new Promise(r=>{resolve=r;});
  const context = presentationContext({customerStatementLoadPromise: null, customerStatementTextScale: 1, customerStatementRequestId: 0, selectedStatementCustomerId: "c1", selectedCustomerStatement: null,
    customerStatementQuery: ()=>"",
    document: {getElementById: ()=>({value: "all", textContent: ""}), fonts: {load: async()=>[{status:"loaded"}], ready: Promise.resolve()}},
    elements: {customerStatementPreview: {innerHTML: ""}}, api: ()=>{requests++; return response;},
  });
  context.renderLocalCustomerStatement = ()=>{};
  const first = context.loadCustomerStatement(); const second = context.loadCustomerStatement();
  context.changeCustomerStatementTextSize({target: {value: "140"}});
  assert.equal(requests, 1);
  resolve({statement: calculateCustomerStatement({customer, sales:[]})});
  await Promise.all([first,second]);
  assert.equal(context.customerStatementLoadPromise, null);
});

test("PDF sends the rendered scale rather than a pending slider setting", async () => {
  const statement = calculateCustomerStatement({customer, sales: []});
  statement.presentation = {textScale: 0.8};
  let requested;
  const context = presentationContext({selectedStatementCustomerId: "c1", selectedCustomerStatement: statement,
    document: {getElementById: ()=>({disabled: false})}, toast: ()=>{},
    fetch: async url=>{requested=url; return {ok: false, json: async()=>({error: "test"})};},
  });
  await context.downloadCustomerStatementPdf();
  assert.equal(requested, "/api/customers/c1/statement.pdf?textScale=0.8");
});
