"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readSalesAnalytics } = require("../lib/sales-analytics-report");
const { distributionReport } = require("../lib/sales-analytics-distribution");
const { salesAnalyticsResponse } = require("../lib/sales-analytics-http");
const { salesAnalyticsExportRows, exportSalesAnalytics } = require("../lib/sales-analytics-export");
const { quantityValue, invoicePath } = require("../public/sales-analytics");

const scope = { from: "2026-01-01", to: "2026-01-31", view: "product", detail: "distribution" };
const codes = [{ id: "med-a", sku: "A500" }, { id: "med-b", sku: "B250" }];
const line = (productId, quantity, amount) => ({ productId, productName: productId === "med-a" ? "Anwar 500mg" : "Medicine B",
  quantity, amount, kind: "NORMAL", category: "Medicine" });
const invoice = (id, clientId, lines) => ({ id, rootId: id, saleId: `sale-${id}`, invoiceNumber: `INV-${id}`,
  postingDate: "2026-01-10", clientId, clientName: clientId === "c-a" ? "Al-Hikma Pharmacy" : "Al-Shifa Company",
  kind: "invoice", sign: 1, gross: lines.reduce((n, l) => n + Math.round(Number(l.amount) * 1000), 0) / 1000 + "",
  discount: "0", returns: "0", adjustments: "0", lines });
const events = [invoice("one", "c-a", [line("med-a", 200, "200.000"), line("med-b", 4, "8.000")]),
  invoice("two", "c-b", [line("med-a", 100, "100.000")]), invoice("three", "c-b", [line("med-a", 50, "50.000")])];
const movement = { movementId: "restock", saleId: "sale-one", noteJournalId: "return-note", invoiceNumber: "INV-one",
  productId: "med-a", productName: "Anwar 500mg", clientId: "c-a", clientName: "Al-Hikma Pharmacy",
  lineKind: "NORMAL", quantity: 20, category: "Medicine", postingDate: "2026-01-15" };

function database(source = events, movements = [], role = "Admin", inventory = true) {
  const queries = [];
  const db = { queries, $transaction: async (work, options) => {
    assert.equal(options.isolationLevel, "RepeatableRead");
    return work({
      $executeRaw: async sql => assert.match(sql.join(" "), /READ ONLY/),
      session: { findUnique: async () => ({ userId: "actor", expiresAt: new Date("2100-01-01") }) },
      user: { findUnique: async () => ({ role, status: "Active" }) },
      hiddenFeature: { findMany: async ({ where }) => !inventory && where.featureKey.in.includes("inventory") ? [{}] : [] },
      $queryRaw: async (sql, ...values) => {
        const text = sql.join(" ? "); queries.push({ text, values });
        if (text.includes("ac_access")) return [{ allowed: true }];
        if (text.includes("AS configured")) return [{ configured: false }];
        if (text.includes("sales-distribution-returns")) return movements;
        if (text.includes("sales-distribution-codes")) return codes;
        return source;
      },
    });
  } };
  return db;
}
const read = (source = events, returns = [], filters = {}) => readSalesAnalytics(database(source, returns), { ...scope, ...filters }, () => true);

test("one medicine sold to multiple customers totals recorded quantities and counts each customer once", async () => {
  const report = await read();
  const product = report.rows.find(row => row.id === "med-a");
  assert.equal(product.grossQuantity, "350");
  assert.equal(product.customerCount, 2);
  assert.equal(product.productCode, "A500");
  assert.equal(product.gross, "350.000");
  assert.equal(product.returnedQuantity, "0");
  assert.equal(product.netQuantity, "350");
  const breakdown = await read(events, [], { view: "client", productId: "med-a" });
  assert.deepEqual(breakdown.rows.map(r => [r.id, r.grossQuantity, r.invoiceCount]), [["c-a", "200", 1], ["c-b", "150", 2]]);
  assert.equal(breakdown.rows[0].invoices[0].label, "INV-one");
  assert.equal(breakdown.rows[0].invoices[0].href, "/api/sales-accounting/invoices/sale-one");
});

test("multiple medicines per customer expand individually without summing incompatible medicine units", async () => {
  const clients = await read(events, [], { view: "client" });
  const client = clients.rows.find(row => row.id === "c-a");
  assert.equal(client.gross, "208.000");
  assert.equal(client.grossQuantity, null);
  assert.equal(client.netQuantity, null);
  assert.equal(client.quantities.length, 2);
  const detail = await read(events, [], { clientId: "c-a" });
  assert.deepEqual(detail.rows.map(row => [row.id, row.grossQuantity]), [["med-a", "200"], ["med-b", "4"]]);
});

test("signed normal returns and return reversals change net quantity once; bonus returns are excluded", async () => {
  const report = await read(events, [movement, { ...movement, movementId: "undo", originalMovementId: "restock", quantity: -5 },
    { ...movement, movementId: "bonus", lineKind: "BONUS", quantity: 70 }]);
  const product = report.rows[0];
  assert.equal(product.grossQuantity, "350");
  assert.equal(product.returnedQuantity, "15");
  assert.equal(product.netQuantity, "335");
  assert.equal(product.gross, "350.000");
  assert.equal(product.net, null);
  const reverse = { ...events[1], id: "reverse-invoice", sign: -1, gross: "-100.000" };
  assert.equal((await read([events[1], reverse])).rows[0].grossQuantity, "0");
  assert.equal((await read([events[1], reverse])).rows[0].customerCount, 0);
});

test("missing line quantities, unknown customers and financial-only returns stay unavailable, never zero", async () => {
  const incomplete = { ...events[1], clientId: null, lines: [{ ...events[1].lines[0], quantity: undefined }] };
  const row = (await read([incomplete])).rows[0];
  assert.equal(row.grossQuantity, null);
  assert.equal(row.netQuantity, null);
  assert.equal(row.customerCount, null);
  const unknownProduct = (await read([{ ...events[1], lines: null }])).rows[0];
  assert.equal(unknownProduct.returnedQuantity, null);
  const financial = { ...events[0], id: "return-note", kind: "return", gross: "0", returns: "10", lines: null };
  financial.rootId = financial.id;
  const unallocated = (await read([events[0], financial])).rows[0];
  assert.equal(unallocated.returnedQuantity, null);
  assert.equal(unallocated.netQuantity, null);
  assert.equal(quantityValue(unallocated, "netQuantity", key => key), "Unavailable");
});

test("exact customer, category, product name/code and Unknown representative filters are server-side", async () => {
  const result = await read(events, [], { productSearch: "A500", clientSearch: "Hikma", clientId: "c-a", category: "Medicine", representativeId: "unknown" });
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].grossQuantity, "200");
  const db = database();
  await readSalesAnalytics(db, { ...scope, from: "2026-01-05", to: "2026-01-20", clientId: "c-a", productSearch: "Anwar" }, () => true);
  const query = db.queries.find(q => q.text.includes("WITH events"));
  assert.match(query.text, /postingDate.*BETWEEN/);
  assert.ok(query.values.includes("2026-01-05") && query.values.includes("2026-01-20") && query.values.includes("c-a") && query.values.includes("Anwar"));
});

test("warehouse issue splits never prorate money or infer a return's original fulfillment warehouse", async () => {
  const split = { ...events[1], lines: [{ ...events[1].lines[0], warehouseAllocations: [
    { warehouseId: "wh-a", quantity: 60 }, { warehouseId: "wh-b", quantity: 40 }] }] };
  const returned = { ...movement, saleId: split.saleId, clientId: split.clientId, quantity: 5,
    warehouseAllocations: split.lines[0].warehouseAllocations };
  const row = (await read([split], [returned], { warehouseId: "wh-a" })).rows[0];
  assert.equal(row.grossQuantity, "60");
  assert.equal(row.gross, null);
  assert.equal(row.returnedQuantity, null);
  assert.equal(row.netQuantity, null);
});

test("duplicate canonical claims, event ids, line identities and return movements cannot inflate totals", async () => {
  await assert.rejects(read([events[0], events[0]]), { statusCode: 500 });
  await assert.rejects(read([events[0], { ...events[0], id: "duplicate-claim" }]), /Duplicate posted invoice source claim/);
  await assert.rejects(read(events, [movement, movement]), /Duplicate returned movement/);
  const repeated = { ...events[1], gross: "200", lines: [1, 2].map(() => ({ ...events[1].lines[0], lineNumber: 1 })) };
  await assert.rejects(read([repeated]), /Duplicate posted invoice line/);
});

test("pagination and on-demand invoice scope preserve caps and never expose unbounded invoice lists", async () => {
  const report = await read(events, [], { offset: "1", limit: "1" });
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].id, "med-b");
  assert.deepEqual(report.pagination, { offset: 1, limit: 1, total: 2, nextOffset: null });
  const invoices = await read(events, [], { clientId: "c-b", productId: "med-a", level: "invoices", limit: "1" });
  assert.equal(invoices.pagination.total, 2);
  assert.equal(invoices.rows[0].invoice.href, "/api/sales-accounting/invoices/sale-three");
  assert.equal(invoicePath({ id: "sale/one?" }), "/api/sales-accounting/invoices/sale%2Fone%3F");
  await assert.rejects(read(events, [], { level: "invoices" }), { statusCode: 400 });
  for (const value of ["51", "0", "-1", "1.5"]) await assert.rejects(read(events, [], { limit: value }), { statusCode: 400 });
  const overflow = distributionReport(events, Array(201).fill(movement), scope, { rows: [] });
  assert.equal(overflow.rows, null);
  assert.equal(overflow.coverage, "return-limit-exceeded");
});

test("current read/export permissions apply to every expansion and inventory denial withholds return counts", async () => {
  const actor = { userId: "actor", tokenHash: "test" };
  const query = new URLSearchParams({ ...scope, productId: "med-a", view: "client" });
  const restricted = database(events, [], "Sales");
  await assert.rejects(salesAnalyticsResponse(restricted, query, actor), { statusCode: 403 });
  assert.ok(!restricted.queries.some(q => q.text.includes("WITH events")));
  const manager = database(events, [], "Manager", false);
  const report = (await salesAnalyticsResponse(manager, query, actor)).body;
  assert.equal(report.rows[0].returnedQuantity, null);
  assert.equal(report.rows[0].netQuantity, null);
  assert.ok(!manager.queries.some(q => q.text.includes("sales-distribution-returns")));
  const download = new URLSearchParams({ ...Object.fromEntries(query), format: "xlsx", locale: "en", reportVersion: report.reportVersion });
  await assert.rejects(salesAnalyticsResponse(manager, download, { ...actor, exporting: true }), { statusCode: 403 });
});

test("product summary and both breakdown exports carry exact displayed quantities, value, filters and invoice references", async () => {
  for (const filters of [{}, { productId: "med-a", view: "client" }, { clientId: "c-a" }]) {
    const report = await read(events, [movement], filters);
    for (const locale of ["en", "ar"]) {
      const rows = salesAnalyticsExportRows(report, locale);
      for (const item of report.rows) assert.ok(rows.some(row => row[0] === item.label && row.includes(item.gross) && row.includes(item.grossQuantity ?? (locale === "ar" ? "غير متاح" : "Unavailable"))));
      const workbook = await exportSalesAnalytics(report, locale, "xlsx");
      assert.match(workbook.toString(), /350\.000|200\.000|208\.000|150\.000|8\.000/);
      assert.doesNotMatch(workbook.toString(), /<f(?:>| )/);
      const pdf = await exportSalesAnalytics(report, locale, "pdf");
      assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    }
  }
});

test("download versions also reject changed return quantities while money is unchanged", async () => {
  const returns = [{ ...movement }], db = database(events, returns);
  const actor = { userId: "actor", tokenHash: "test" };
  const report = (await salesAnalyticsResponse(db, new URLSearchParams(scope), actor)).body;
  const query = new URLSearchParams({ ...scope, format: "xlsx", locale: "en", reportVersion: report.reportVersion });
  await salesAnalyticsResponse(db, query, { ...actor, exporting: true });
  returns[0].quantity = 21;
  await assert.rejects(salesAnalyticsResponse(db, query, { ...actor, exporting: true }), { statusCode: 409 });
});

test("rendered English and Arabic PDFs preserve displayed exact money and net quantities", async () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const reader = "/Users/macbook/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/poppler/poppler/bin/pdftotext";
  assert.ok(fs.existsSync(reader), "Existing local PDF reader is required for rendered parity");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "alnawaa-distribution-pdf-"));
  try {
    const report = await read(events, [movement]);
    for (const locale of ["en", "ar"]) {
      const target = path.join(directory, `${locale}.pdf`);
      fs.writeFileSync(target, await exportSalesAnalytics(report, locale, "pdf"));
      const readable = execFileSync(reader, [target, "-"], { encoding: "utf8", timeout: 10000 });
      assert.deepEqual((readable.match(/(?<!\d)-?\d+\.\d{3}(?!\d)/g) ?? []).sort(), report.rows.map(row => row.gross).sort());
      assert.match(readable, /\b330\b/);
      assert.match(readable, /A500/);
    }
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
