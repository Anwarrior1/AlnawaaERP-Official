"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const { queryFor, drillTo } = require("../public/sales-analytics");

test("drill uses exact ids, retains applied filters and exports the identical report scope", () => {
  const scope = { from: "2026-01-01", to: "2026-01-31", view: "client", warehouseId: "unknown", category: "أدوية & منتجات" };
  const drill = drillTo(scope, { id: "c-08", label: "Do not use as a filter" });
  assert.deepEqual(drill, { ...scope, view: "product", clientId: "c-08" });
  assert.equal(drillTo(drill, { id: null }).productId, "unknown");
  const read = queryFor(drill);
  assert.deepEqual(Object.fromEntries(read), drill);
  const download = queryFor(drill, { format: "pdf", locale: "ar" });
  assert.equal(download.get("format"), "pdf");
  assert.equal(download.get("locale"), "ar");
  download.delete("format");
  download.delete("locale");
  assert.equal(download.toString(), read.toString());
});

test("the workspace uses the existing shell, tab panel and semantic filter controls", () => {
  const html = fs.readFileSync(require.resolve("../public/index.html"), "utf8");
  assert.match(html, /id="sidebar-sales-links"[\s\S]*?<button[^>]+data-view="salesAnalytics"/);
  assert.match(html, /role="tablist"[\s\S]*?role="tab"[\s\S]*?role="tab"[\s\S]*?role="tabpanel"/);
  assert.match(html, /name="from" type="date" required/);
  assert.match(html, /name="warehouseId"/);
  assert.match(html, /<script src="sales-analytics.js" defer><\/script>/);
});

test("leaving the view aborts the pending request and never displays its late response", async () => {
  const { mount } = require("../public/sales-analytics");
  const originalFormData = globalThis.FormData, originalOption = globalThis.Option;
  class FakeFormData {
    constructor(form) {
      return Object.entries(form.elements).map(([key, control]) => [key, control.value]);
    }
  }
  globalThis.FormData = FakeFormData;
  globalThis.Option = class FakeOption {};
  const html = {
    form: { elements: { from: { value: "" }, to: { value: "" }, warehouseId: { value: "", replaceChildren() {} } },
      addEventListener() {}, reportValidity: () => true, reset() {} },
    "[role=tabpanel]": { setAttribute() {} },
    "[role=status]": {},
    tbody: { replaceChildren() {}, insertRow() { assert.fail("Stale report attempted to render"); } },
    "[data-frozen-rates]": {},
    "[data-reconciled-net]": {},
  };
  let signal, respond;
  try {
    const workspace = mount({ querySelector: key => html[key], querySelectorAll: () => [] }, {
      request: (_path, options) => { signal = options.signal; return new Promise(resolve => { respond = resolve; }); },
      today: () => "2026-01-14", t: key => key,
    });
    workspace.context(true, true);
    assert.equal(signal.aborted, false);
    workspace.reset();
    assert.equal(signal.aborted, true);
    respond({ rows: [{ id: "late" }], filters: { view: "product" } });
    await Promise.resolve();
    assert.equal(html["[role=status]"].textContent, "");
  } finally {
    globalThis.FormData = originalFormData;
    globalThis.Option = originalOption;
  }
});

test("the return editor is available only on an approved physical customer restock", () => {
  const { canObserveRestock } = require("../public/sales-analytics");
  const workflow = { status: "approved", kind: "sales-return", payload: { disposition: "restock" } };
  assert.equal(canObserveRestock("inventory", "post", workflow), true);
  assert.equal(canObserveRestock("inventory", "post", { ...workflow, payload: { disposition: "write-off" } }), false);
  assert.equal(canObserveRestock("inventory", "reverse", workflow), false);
  assert.equal(canObserveRestock("sales", "post", workflow), false);
});
