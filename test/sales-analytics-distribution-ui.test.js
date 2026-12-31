"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { mount } = require("../public/sales-analytics");

// Minimal DOM boundary for this module; no browser, network service or stored sales history.
class Node {
  constructor(tag = "div") {
    this.tag = tag; this.children = []; this.handlers = {}; this.attributes = {}; this.value = "";
    this.classList = { add() {}, toggle() {} };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  insertRow() { const row = new Node("tr"); this.append(row); return row; }
  insertCell() { const cell = new Node("td"); this.append(cell); return cell; }
  createTHead() { const head = new Node("thead"); this.append(head); return head; }
  createTBody() { const body = new Node("tbody"); this.append(body); return body; }
  addEventListener(event, handler) { this.handlers[event] = handler; }
  setAttribute(key, value) { this.attributes[key] = value; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  click() { return this.handlers.click?.(); }
}
const descend = node => [node, ...node.children.flatMap(descend)];
const settle = () => new Promise(resolve => setImmediate(resolve));
function fixture(request, download = async () => {}, t = key => key) {
  const saved = { document: globalThis.document, FormData: globalThis.FormData, Option: globalThis.Option };
  globalThis.document = { createElement: tag => new Node(tag), documentElement: { lang: "en" } };
  globalThis.FormData = class { constructor(form) { return Object.entries(form.elements).map(([k, node]) => [k, node.value]); } };
  globalThis.Option = class extends Node { constructor(label, value) { super("option"); this.label = label; this.value = value; } };
  const form = new Node("form");
  form.elements = Object.fromEntries(["from", "to", "clientId", "productId", "productSearch", "clientSearch", "category", "warehouseId", "representativeId"].map(key => [key, new Node("input")]));
  form.reportValidity = () => true;
  form.reset = () => { for (const node of Object.values(form.elements)) node.value = ""; };
  const nodes = { form, tbody: new Node("tbody"), thead: new Node("thead"), "[role=tabpanel]": new Node(), "[role=status]": new Node(),
    "[data-analytics-invoice]": new Node("dialog"), "[data-analytics-invoice-content]": new Node() };
  for (const list of ["Products", "Clients", "Categories", "Reps", "Warehouses"]) nodes[`#analytics${list}`] = new Node("datalist");
  for (const field of ["representativeId", "warehouseId"]) nodes[`[data-selector="${field}"]`] = new Node("input");
  const workspace = mount({ querySelector: key => nodes[key], querySelectorAll: () => [] }, { request, download, t, today: () => "2026-01-10" });
  return { nodes, workspace, restore() { workspace.reset(); Object.assign(globalThis, saved); } };
}
const filters = { from: "2026-01-01", to: "2026-01-10", view: "product", detail: "distribution", offset: "0" };
const row = { id: "med-a", label: "Anwar 500mg", productCode: "A500", grossQuantity: "350", returnedQuantity: "20", netQuantity: "330", customerCount: 2, gross: "350.000" };
const report = (scope, rows, version = "a".repeat(64)) => ({ filters: scope, rows, distribution: true, currency: "LYD", reportVersion: version,
  pagination: { offset: 0, limit: 25, total: rows.length, nextOffset: null } });

test("table expansions fetch only on demand; invoice drill and breakdown downloads retain exact scope", async () => {
  const requests = [], downloads = [];
  const f = fixture(async path => {
    requests.push(path);
    if (path.startsWith("/api/sales-accounting/invoices/")) throw new Error("Accounting permission denied by the current role or control policy");
    const scope = Object.fromEntries(new URL(path, "http://localhost").searchParams);
    if (!scope.productId) return report(scope, [row]);
    return report(scope, [{ ...row, id: "c-a", label: "Al-Hikma Pharmacy", grossQuantity: "200", netQuantity: "180", gross: "200.000", invoiceCount: 1,
      invoices: [{ id: "sale-one", label: "INV-one" }] }], "b".repeat(64));
  }, async (path, _name, signal) => { assert.equal(signal.aborted, false); downloads.push(path); });
  try {
    f.workspace.context(true, true); await settle();
    assert.equal(requests.length, 1);
    const root = f.nodes.tbody;
    await descend(root).find(node => node.tag === "button" && node.textContent.includes("Anwar")).click(); await settle();
    assert.equal(requests.length, 2);
    const scope = new URL(requests[1], "http://localhost").searchParams;
    assert.equal(scope.get("productId"), "med-a");
    assert.equal(scope.get("view"), "client");
    assert.equal(scope.get("from"), filters.from);
    await descend(root).find(node => node.tag === "button" && node.attributes["aria-label"] === "Download Excel").click(); await settle();
    const exported = new URL(downloads[0], "http://localhost").searchParams;
    assert.equal(exported.get("productId"), "med-a");
    assert.equal(exported.get("view"), "client");
    assert.equal(exported.get("reportVersion"), "b".repeat(64));
    await descend(root).find(node => node.tag === "button" && node.textContent === "INV-one").click(); await settle();
    assert.equal(requests.at(-1), "/api/sales-accounting/invoices/sale-one");
    assert.equal(f.nodes["[data-analytics-invoice-content]"].children[0].textContent, "Accounting permission denied by the current role or control policy");
  } finally { f.restore(); }
});

test("leaving the workspace cancels a pending customer expansion and discards its late response", async () => {
  let reply, signal;
  const f = fixture(async (path, options) => {
    if (!path.includes("productId=")) return report(filters, [row]);
    signal = options.signal;
    return new Promise(resolve => { reply = resolve; });
  });
  try {
    f.workspace.context(true, true); await settle();
    descend(f.nodes.tbody).find(node => node.tag === "button").click();
    assert.equal(signal.aborted, false);
    f.workspace.reset();
    assert.equal(signal.aborted, true);
    reply(report({ ...filters, view: "client", productId: "med-a" }, [{ ...row, id: "late" }]));
    await settle();
    assert.equal(f.nodes.tbody.children.length, 0);
    assert.equal(f.nodes["[role=status]"].textContent, "");
  } finally { f.restore(); }
});

test("module markup is scoped, compact, bilingual-ready and has no manual-id inputs, charts or KPI cards", () => {
  const source = fs.readFileSync(require.resolve("../public/index.html"), "utf8");
  const html = source.slice(source.indexOf('id="salesAnalyticsView"'), source.indexOf('id="salesView"'));
  assert.match(html, /<details class="analytics-advanced">/);
  assert.match(html, /name="productId" type="hidden"/);
  assert.match(html, /name="clientId" type="hidden"/);
  assert.match(html, /name="productSearch" type="search" list="analyticsProducts"/);
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /<canvas|kpi-card|Client ID|Product ID/);
  const css = fs.readFileSync(require.resolve("../public/styles.css"), "utf8").split("/* Sales distribution")[1];
  assert.match(css, /border-inline-start/);
  assert.match(css, /text-align: start/);
  assert.doesNotMatch(css, /text-shadow|animation:/);
  for (const match of css.matchAll(/box-shadow:\s*([^;]+)/g)) assert.equal(match[1], "none");
});

test("searchable selectors retain exact ids, disambiguate duplicate names/codes and preserve Unknown across locale changes", async () => {
  let locale = "en";
  const requests = [];
  const f = fixture(async path => {
    requests.push(path);
    return { ...report(filters, []), choices: requests.length === 1 ? {
      Products: [{ id: "batch-a", label: "Anwar", code: "A500" }, { id: "batch-b", label: "Anwar", code: "A500" }],
      Categories: [{ id: null, label: null }], Reps: [{ id: null, label: null }],
      Warehouses: [{ id: "wh-main", label: "Main" }],
    } : { Products: [], Categories: [], Reps: [], Warehouses: [] } };
  }, async () => {}, key => key === "Unknown" && locale === "ar" ? "غير معروف" : key);
  try {
    f.workspace.context(true, true); await settle();
    const choices = f.nodes["#analyticsProducts"].children;
    assert.equal(choices.length, 2);
    assert.notEqual(choices[0].value, choices[1].value);
    f.nodes.form.elements.productSearch.value = choices[1].value;
    f.nodes.form.elements.category.value = "Unknown";
    f.nodes['[data-selector="representativeId"]'].value = "Unknown";
    f.nodes['[data-selector="warehouseId"]'].value = "Main";
    locale = "ar";
    f.workspace.context(true, true);
    assert.equal(f.nodes.form.elements.category.value, "غير معروف");
    assert.equal(f.nodes['[data-selector="representativeId"]'].value, "غير معروف");
    f.nodes.form.handlers.submit({ preventDefault() {} }); await settle();
    const query = new URL(requests.at(-1), "http://localhost").searchParams;
    assert.equal(query.get("productId"), "batch-b");
    assert.equal(query.get("productSearch"), null);
    assert.equal(query.get("category"), "unknown");
    assert.equal(query.get("representativeId"), "unknown");
    assert.equal(query.get("warehouseId"), "wh-main");
    f.nodes.form.handlers.submit({ preventDefault() {} }); await settle();
    assert.equal(new URL(requests.at(-1), "http://localhost").searchParams.get("productId"), "batch-b");
  } finally { f.restore(); }
});
