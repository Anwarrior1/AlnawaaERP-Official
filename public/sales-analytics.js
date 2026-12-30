/* global module */
"use strict";

(function initialize(root) {
  function queryFor(filters, download) {
    return new URLSearchParams(Object.entries({ ...filters, ...download }).filter(([, value]) => value !== ""));
  }

  function drillTo(filters, row) {
    const client = filters.view === "client";
    return { ...filters, view: client ? "product" : "client", [client ? "clientId" : "productId"]: row.id ?? "unknown" };
  }

  function formatQuantity(row, t) {
    if (row.quantity != null) return row.quantityUnit ? `${row.quantity} ${t(row.quantityUnit)}` : String(row.quantity);
    if (!row.quantities?.length) return t("Unavailable");
    const counts = row.quantities.map(bucket => `${bucket.label ?? bucket.productId}: ${bucket.quantity} ${t(bucket.unit)}`);
    if (row.quantityIncomplete) counts.push(t("Some quantities unavailable"));
    return counts.join(" · ");
  }

  function quantityValue(row, key, t) {
    return row[key] == null ? t("Unavailable") : String(row[key]);
  }

  function invoicePath(invoice) {
    if (!invoice || typeof invoice.id !== "string" || !invoice.id) throw new Error("Invoice unavailable");
    return `/api/sales-accounting/invoices/${encodeURIComponent(invoice.id)}`;
  }

  function mount(element, { request, download, t, today }) {
    const form = element.querySelector("form"), panel = element.querySelector("[role=tabpanel]");
    const status = element.querySelector("[role=status]"), tbody = element.querySelector("tbody");
    const tabs = [...element.querySelectorAll("[role=tab]")], exports = [...element.querySelectorAll("[data-analytics-export]")];
    const dialog = element.querySelector("[data-analytics-invoice]");
    const selectors = new Map(), children = new Map(), tasks = new Set();
    let active = false, canExport = false, view = "product", pending, report, message, generation = 0;
    const text = (tag, value, className) => {
      const node = document.createElement(tag);
      node.textContent = value;
      if (className) node.className = className;
      return node;
    };
    function button(label, action, disabled = false) {
      const node = text("button", label, "button ghost");
      node.type = "button";
      node.disabled = disabled;
      node.addEventListener("click", action);
      return node;
    }
    function cancel() {
      generation++;
      pending?.abort();
      for (const task of tasks) task.abort();
      tasks.clear();
      children.clear();
      pending = report = message = null;
      if (dialog?.open) dialog.close();
      element.querySelector("[data-analytics-invoice-content]")?.replaceChildren();
    }
    function pageControls(data, host, load) {
      host.replaceChildren();
      if (!data?.pagination) return;
      const { offset, limit, total, nextOffset } = data.pagination;
      host.append(text("span", `${Math.min(offset + 1, total)}–${Math.min(offset + limit, total)} / ${total}`),
        button(t("Previous"), () => load(Math.max(0, offset - limit)), offset === 0),
        button(t("Next"), () => load(nextOffset), nextOffset == null));
    }
    async function exportReport(data, format) {
      if (!canExport || !data?.rows) return;
      const task = new AbortController(), epoch = generation;
      tasks.add(task);
      try {
        const query = queryFor(data.filters, { format, locale: document.documentElement.lang === "ar" ? "ar" : "en", reportVersion: data.reportVersion });
        await download(`/api/sales-analytics/export?${query}`, `sales-analytics.${format}`, task.signal);
      } catch (error) {
        if (!task.signal.aborted && epoch === generation) { message = error.message || "Request failed"; render(); }
      } finally { tasks.delete(task); }
    }
    async function openInvoice(invoice) {
      if (!dialog) return;
      const host = element.querySelector("[data-analytics-invoice-content]"), task = new AbortController(), epoch = generation;
      tasks.add(task);
      host.replaceChildren(text("p", t("Loading invoice details")));
      dialog.showModal();
      try {
        // Keep the existing invoice service and its independent permission check.
        const data = await request(invoicePath(invoice), { signal: task.signal });
        if (task.signal.aborted || epoch !== generation || !dialog.open) return;
        host.replaceChildren(text("h4", data.source?.record?.invoiceNumber ?? invoice.label ?? invoice.id));
        const record = data.source?.record;
        host.append(text("p", `${record?.customerName ?? data.original?.customerName ?? t("Unknown")} · ${data.currency ?? "LYD"}`));
        const lines = record?.items ?? [];
        const table = document.createElement("table");
        const head = table.createTHead().insertRow();
        for (const title of ["Medicine", "Quantity", "Sales value"]) head.append(text("th", t(title)));
        const body = table.createTBody();
        for (const line of lines) {
          const row = body.insertRow();
          for (const value of [line.name ?? t("Unknown"), line.quantity ?? t("Unavailable"), line.lineTotal ?? t("Unavailable")]) row.insertCell().textContent = String(value);
        }
        host.append(table, text("p", `${t("Sales value")}: ${record?.total ?? data.original?.grossAmount ?? t("Unavailable")}`));
        if (!lines.length) host.append(text("p", t("Invoice line details unavailable")));
      } catch (error) {
        if (!task.signal.aborted && epoch === generation && dialog.open) host.replaceChildren(text("p", t(error.message || "Request failed")));
      } finally { tasks.delete(task); }
    }
    function columns(data, depth) {
      if (data.filters.level === "invoices") return ["Invoice", "Gross sold quantity", "Returned quantity", "Net sold quantity", "Sales value"];
      const product = data.filters.view === "product";
      return [product ? "Medicine" : "Customer", ...(product ? ["Product code"] : []),
        "Gross sold quantity", "Returned quantity", "Net sold quantity", ...(depth === 0 && product ? ["Purchasing customers"] : []),
        "Sales value", ...(depth > 0 ? ["Related invoices"] : [])];
    }
    function draw(data, body, head, depth, states) {
      const titles = columns(data, depth);
      if (head) {
        head.replaceChildren();
        const header = head.insertRow();
        for (const title of titles) {
          const th = text("th", title === "Sales value" && data.currency ? `${t(title)} (${data.currency})` : t(title));
          th.scope = "col"; header.append(th);
        }
      }
      for (const row of data.rows ?? []) {
        const tr = body.insertRow(), name = tr.insertCell(), key = row.id ?? "unknown";
        const invoiceLevel = data.filters.level === "invoices";
        if (invoiceLevel) {
          if (row.invoice) name.append(button(row.label ?? t("Unknown"), () => openInvoice(row.invoice)));
          else name.textContent = row.label ?? t("Unknown");
        } else {
          const expand = button(`${states.has(key) ? "−" : "+"} ${row.label ?? t("Unknown")}`, () => {
            if (states.has(key)) { states.get(key).task?.abort(); states.delete(key); render(); }
            else {
              const scope = depth === 0 ? drillTo(data.filters, row) : {
                ...data.filters, clientId: data.filters.view === "client" ? key : data.filters.clientId,
                productId: data.filters.view === "product" ? key : data.filters.productId, level: "invoices",
              };
              loadChild(states, key, { ...scope, offset: "0" });
            }
          });
          expand.classList.add("analytics-expand");
          expand.setAttribute("aria-expanded", String(states.has(key)));
          expand.setAttribute("data-analytics-focus", [depth, data.filters.view, data.filters.productId ?? "", data.filters.clientId ?? "", key].join(":"));
          name.append(expand);
        }
        if (!invoiceLevel && data.filters.view === "product") tr.insertCell().textContent = row.productCode ?? t("Unavailable");
        for (const key of ["grossQuantity", "returnedQuantity", "netQuantity"]) {
          const cell = tr.insertCell(); cell.textContent = quantityValue(row, key, t); cell.className = "analytics-number"; cell.dir = "auto";
        }
        if (!invoiceLevel && depth === 0 && data.filters.view === "product") tr.insertCell().textContent = quantityValue(row, "customerCount", t);
        const money = tr.insertCell(); money.textContent = row.gross ?? t("Unavailable"); money.className = "analytics-number";
        if (!invoiceLevel && depth > 0) {
          const cell = tr.insertCell();
          for (const invoice of row.invoices ?? []) cell.append(button(invoice.label, () => openInvoice(invoice)));
          cell.append(text("span", `${t("Invoice count")}: ${row.invoiceCount}`));
          if (row.invoiceCount > (row.invoices?.length ?? 0)) cell.append(text("span", t("Expand to see all invoices")));
          cell.className = "analytics-invoice-links";
        }
        const child = states.get(key);
        if (!child) continue;
        const detail = body.insertRow().insertCell(); detail.colSpan = titles.length; detail.className = "analytics-breakdown";
        const shell = document.createElement("div"); shell.className = "analytics-breakdown-content"; detail.append(shell);
        shell.setAttribute("role", "region"); shell.setAttribute("aria-label", row.label ?? t("Unknown"));
        shell.setAttribute("aria-busy", String(child.loading));
        if (child.loading || child.error) {
          const notice = text("p", t(child.error || "Loading sales analytics")); notice.setAttribute("role", "status"); shell.append(notice);
        }
        if (child.error) shell.append(button(t("Try again"), () => loadChild(states, key, child.filters)));
        if (!child.report) continue;
        const toolbar = document.createElement("div"); toolbar.className = "analytics-results-bar";
        toolbar.append(text("strong", row.label ?? t("Unknown")));
        if (canExport) {
          const group = document.createElement("div"); group.className = "analytics-export-group";
          for (const format of ["xlsx", "pdf"]) {
            const label = t(format === "xlsx" ? "Download Excel" : "Download PDF");
            const control = button(format.toUpperCase(), () => exportReport(child.report, format));
            control.classList.add("analytics-export-button");
            control.setAttribute("aria-label", label); control.title = label;
            const icon = document.createElement("span"); icon.setAttribute("aria-hidden", "true");
            // Static ERP document glyph only; no report data enters markup.
            icon.innerHTML = '<svg class="app-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 3h10l6 6v12H4Z M14 3v6h6 M8 13h8 M8 17h8"/></svg>';
            control.append(icon); group.append(control);
          }
          toolbar.append(group);
        }
        shell.append(toolbar);
        if (!child.report.rows?.length) shell.append(text("p", t(child.report.rows ? "No posted sales for these filters" : "Narrow the sales analytics date range or filters")));
        const table = document.createElement("table");
        const heading = table.createTHead(), nestedBody = table.createTBody();
        draw(child.report, nestedBody, heading, depth + 1, child.children);
        const wrap = document.createElement("div"); wrap.className = "table-wrap"; wrap.tabIndex = 0; wrap.append(table); shell.append(wrap);
        const pager = document.createElement("div"); pager.className = "analytics-pagination";
        pageControls(child.report, pager, offset => loadChild(states, key, { ...child.filters, offset: String(offset) })); shell.append(pager);
      }
    }
    function updateChoices() {
      for (const [type, entries] of Object.entries(report?.choices ?? {})) {
        const list = element.querySelector(`#analytics${type}`);
        if (!list) continue;
        const field = { Products: "productId", Clients: "clientId", Categories: "category", Reps: "representativeId", Warehouses: "warehouseId" }[type];
        const values = new Map();
        const counts = new Map();
        const baseLabel = entry => `${entry.label ?? t("Unknown")}${entry.code ? ` · ${entry.code}` : ""}`;
        for (const entry of entries) counts.set(baseLabel(entry), (counts.get(baseLabel(entry)) ?? 0) + 1);
        for (const entry of entries) {
          const label = `${baseLabel(entry)}${counts.get(baseLabel(entry)) > 1 ? ` · ${entry.id}` : ""}`;
          values.set(label, entry.id ?? "unknown");
        }
        if (type === "Reps" || type === "Warehouses") values.set(t("Unknown"), "unknown");
        if (field) {
          const input = field === "productId" ? form.elements.productSearch : field === "clientId" ? form.elements.clientSearch : field === "category" ? form.elements.category
            : element.querySelector(`[data-selector="${field}"]`);
          const selected = selectors.get(field)?.get(input?.value);
          const translated = [...values].find(([, id]) => id === selected);
          if (input && translated) input.value = translated[0];
          else if (input && selected !== undefined) values.set(input.value, selected);
          selectors.set(field, values);
        }
        list.replaceChildren(...[...values].map(([label]) => new Option(label, label)));
      }
    }
    function render() {
      const focus = (element.ownerDocument ?? globalThis.document)?.activeElement?.getAttribute?.("data-analytics-focus");
      for (const tab of tabs) {
        const selected = tab.dataset.analyticsTab === view;
        tab.setAttribute("aria-selected", String(selected)); tab.tabIndex = selected ? 0 : -1;
        tab.classList.toggle("primary", selected); tab.classList.toggle("ghost", !selected);
        if (selected) panel.setAttribute("aria-labelledby", tab.id);
      }
      for (const control of exports) { control.hidden = !canExport; control.disabled = Boolean(pending) || !report?.rows; }
      status.textContent = message ? t(message) : report?.rows ? `${report.pagination?.total ?? report.rows.length} ${t(view === "product" ? "Medicines" : "Customers")}` : "";
      panel.setAttribute("aria-busy", String(Boolean(pending)));
      const note = element.querySelector("[data-analytics-units-note]"); if (note) note.hidden = view !== "client";
      const returnNotice = element.querySelector("[data-analytics-returns-note]");
      if (returnNotice) returnNotice.hidden = report?.returnsCoverage !== "permission-denied";
      tbody.replaceChildren();
      if (report) draw(report, tbody, element.querySelector("thead"), 0, children);
      const pager = element.querySelector("[data-analytics-pagination]"); if (pager) pageControls(report, pager, load);
      if (focus) [...element.querySelectorAll("[data-analytics-focus]")].find(node => node.getAttribute("data-analytics-focus") === focus)?.focus();
    }
    async function loadChild(states, key, filters) {
      states.get(key)?.task?.abort();
      const task = new AbortController(), epoch = generation, child = { filters, loading: true, task, children: new Map() };
      states.set(key, child); tasks.add(task); render();
      try {
        const result = await request(`/api/sales-analytics?${queryFor(filters)}`, { signal: task.signal });
        if (!task.signal.aborted && epoch === generation && states.get(key) === child) child.report = result;
      } catch (error) { if (!task.signal.aborted && epoch === generation) child.error = error.message || "Request failed"; }
      finally { tasks.delete(task); child.loading = false; if (epoch === generation) render(); }
    }
    function readFilters() {
      const filters = Object.fromEntries(new FormData(form));
      for (const [field, search] of [["productId", "productSearch"], ["clientId", "clientSearch"]]) {
        const value = selectors.get(field)?.get(filters[search]);
        filters[field] = value ?? "";
        if (value) filters[search] = "";
      }
      filters.category = selectors.get("category")?.get(filters.category) ?? filters.category;
      for (const field of ["representativeId", "warehouseId"]) {
        const input = element.querySelector(`[data-selector="${field}"]`);
        if (!input) continue;
        const value = input.value.trim();
        if (value && !selectors.get(field)?.has(value)) throw new Error("Choose a listed representative or warehouse, or clear the field");
        filters[field] = value ? selectors.get(field).get(value) : "";
      }
      return { ...filters, detail: "distribution", view };
    }
    async function load(offset = 0) {
      if (!active || !form.reportValidity()) return;
      let filters;
      try { filters = { ...readFilters(), offset: String(offset) }; } catch (error) { message = error.message; render(); return; }
      cancel();
      const task = new AbortController(), epoch = generation;
      pending = task; message = "Loading sales analytics"; render();
      try {
        const result = await request(`/api/sales-analytics?${queryFor(filters)}`, { signal: task.signal });
        if (task.signal.aborted || epoch !== generation) return;
        report = result; message = !report.rows ? "Narrow the sales analytics date range or filters" : !report.rows.length ? "No posted sales for these filters" : null;
        updateChoices();
      } catch (error) { if (!task.signal.aborted && epoch === generation) message = error.message || "Request failed"; }
      finally { if (pending === task) { pending = null; render(); } }
    }
    function select(next) { view = next; load(); }
    form.addEventListener("submit", event => { event.preventDefault(); load(); });
    form.addEventListener("input", () => { cancel(); render(); });
    for (const tab of tabs) {
      tab.addEventListener("click", () => select(tab.dataset.analyticsTab));
      tab.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs.find(other => other !== tab);
        next.focus(); select(next.dataset.analyticsTab);
      });
    }
    for (const control of exports) control.addEventListener("click", () => { if (!pending) exportReport(report, control.dataset.analyticsExport); });
    element.querySelector("[data-analytics-close]")?.addEventListener("click", () => { dialog.close(); });
    function dates() { form.elements.to.value = today(); form.elements.from.value = `${form.elements.to.value.slice(0, 7)}-01`; }
    element.querySelector("[data-analytics-reset]")?.addEventListener("click", () => { form.reset(); dates(); load(); });
    function reset() {
      cancel(); selectors.clear();
      for (const list of element.querySelectorAll("datalist")) list.replaceChildren();
      form.reset(); active = canExport = false; view = "product"; render();
    }
    function context(visible, mayExport) {
      if (!visible && active) reset();
      if (canExport && !mayExport) {
        for (const task of tasks) task.abort();
        if (dialog?.open) dialog.close();
        element.querySelector("[data-analytics-invoice-content]")?.replaceChildren();
      }
      canExport = visible && mayExport;
      if (visible && !active) { active = true; dates(); load(); }
      else if (visible && report) updateChoices();
      render();
    }
    return { context, reset };
  }

  function canObserveRestock(area, action, workflow) {
    return area === "inventory" && action === "post" && workflow?.kind === "sales-return" &&
      workflow.status === "approved" && workflow.payload?.disposition === "restock";
  }

  function warehouseEditor(element, t, restock = false) {
    const list = element.querySelector("[data-warehouse-observations]");
    let directory = [];
    element.querySelector("[data-add-warehouse]").addEventListener("click", () => {
      if (list.children.length >= 200) return;
      const row = document.createElement("div");
      row.className = "form-grid";
      const kind = document.createElement("select");
      kind.add(new Option(t("Invoice items"), "NORMAL"));
      if (!restock) kind.add(new Option(t("Bonus items"), "BONUS"));
      const line = document.createElement("input"), quantity = document.createElement("input");
      for (const input of [line, quantity]) {
        input.type = "number";
        input.min = input.step = "1";
        input.required = true;
      }
      const warehouse = document.createElement("select");
      warehouse.required = true;
      warehouse.add(new Option(t("Select warehouse"), ""));
      for (const item of directory) warehouse.add(new Option(item.name, item.id));
      for (const [key, control] of [["Line type", kind], ["Line number", line], ["Warehouse", warehouse], ["Quantity", quantity]]) {
        const label = document.createElement("label");
        label.append(t(key), control);
        row.append(label);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button ghost";
      remove.textContent = t("Remove");
      remove.addEventListener("click", () => row.remove());
      row.append(remove);
      list.append(row);
      warehouse.focus();
    });
    function values() {
      if (element.hidden) return [];
      const lines = new Map();
      for (const row of list.children) {
        const [kind, lineNumber, warehouseId, quantity] = [...row.querySelectorAll("select, input")].map(control => control.value);
        const key = `${kind}:${lineNumber}`;
        const line = lines.get(key) ?? { kind, lineNumber: Number(lineNumber), allocations: [] };
        line.allocations.push({ warehouseId, quantity: Number(quantity) });
        lines.set(key, line);
      }
      return [...lines.values()];
    }
    return {
      values,
      reset() { list.replaceChildren(); },
      context(warehouses) {
        directory = warehouses;
        element.hidden = !directory.length;
        if (element.hidden) list.replaceChildren();
      },
    };
  }

  function returnEditor(t, directory, reps) {
    const element = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = t("Observed return destination");
    const notice = document.createElement("p");
    notice.textContent = t("Use the one-based movement numbers in the approved restock.");
    const repLabel = document.createElement("label"), representative = document.createElement("select");
    repLabel.hidden = !reps.length;
    representative.add(new Option(t("Unknown"), ""));
    for (const rep of reps) representative.add(new Option(rep.name ?? rep.label ?? rep.id, rep.id));
    repLabel.append(t("Sales representative"), representative);
    const allocation = document.createElement("div"), list = document.createElement("div"), add = document.createElement("button");
    list.setAttribute("data-warehouse-observations", "");
    add.setAttribute("data-add-warehouse", "");
    add.type = "button";
    add.className = "button ghost";
    add.textContent = t("Add allocation");
    allocation.append(list, add);
    element.append(legend, notice, repLabel, allocation);
    const editor = warehouseEditor(allocation, t, true);
    editor.context(directory);
    return {
      element,
      value() {
        const warehouseLines = editor.values();
        return representative.value || warehouseLines.length
          ? { representativeId: representative.value || null, warehouseLines } : null;
      },
    };
  }

  const api = { queryFor, drillTo, formatQuantity, quantityValue, invoicePath, mount, warehouseEditor, canObserveRestock, returnEditor };
  if (typeof module !== "undefined") module.exports = api;
  else root.AlnawaaSalesAnalytics = api;
})(globalThis);
