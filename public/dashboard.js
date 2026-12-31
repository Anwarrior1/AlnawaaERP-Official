(() => {
  "use strict";

  // Only presentation lives here. The server layout and metrics gate all data.
  const presentation = Object.freeze(Object.fromEntries([
    ["ops.sales-purchases-trend", "Sales vs Purchases Trend", ["ops.sales-total", "ops.purchase-total"]],
    ["ops.inventory-health", "Inventory Health", ["ops.stock-alerts"]],
    ["ops.sales-by-category", "Sales by Category", ["ops.sales-total"]],
    ["ops.purchasing-activity", "Purchasing Activity", ["ops.purchase-total"]],
    ["posted.revenue-profit-trend", "Posted Revenue and Profit Trend", ["posted.income-summary"]],
    ["posted.cash-flow", "Posted Cash Flow", ["posted.income-summary"]],
    ["posted.receivables-aging", "Receivables Aging", ["posted.income-summary"]],
    ["posted.payables-aging", "Payables Aging", ["posted.income-summary"]],
    ["posted.financial-health", "Financial Health Indicators", ["posted.income-summary"]],
    ["posted.coverage-warnings", "Accounting Coverage Warnings", ["posted.income-summary"]],
  ].map(([id, title, anchors]) => [id, Object.freeze({title, anchors:Object.freeze(anchors)})])));

  function mount({ element, request, translate, formatAmount, navigate }) {
    const tablist = element.querySelector('[role="tablist"]');
    const tabs = [...tablist.querySelectorAll("[data-dashboard-tab]")];
    const panels = new Map(tabs.map((tab) => [tab.dataset.dashboardTab, document.getElementById(tab.getAttribute("aria-controls"))]));
    const banner = element.querySelector("[data-dashboard-status]");
    const title = element.querySelector("[data-dashboard-title]");
    const range = element.querySelector("[data-dashboard-range]");
    const rangeSelect = range.querySelector("select");
    const rangeText = range.querySelector("[data-dashboard-range-text]");
    const presenter = globalThis.AlnawaaDashboardView;
    const motion = globalThis.AlNawaaImmersive;
    const modeControl = element.querySelector("[data-dashboard-mode]");
    const demoNotice = element.querySelector("[data-dashboard-demo-notice]");
    const modeButtons = [...(modeControl?.querySelectorAll("[data-dashboard-source]") ?? [])];
    // A private local opt-in is absent from a production checkout by default.
    let role, demoAuthorized = false, demo = false, checkingDemo;
    const fixture = globalThis.AlnawaaDashboardDemo;
    const hostEligible = () => fixture?.allowed(location, role);
    const canDemo = () => Boolean(session && hostEligible() && demoAuthorized && layout && active);
    if (motion && element.dataset.dashboardEffects !== "off") motion.mount(element.querySelector(".nx-workspace") ?? element);
    rangeSelect.addEventListener("change", () => render());
    let session, active = false, language = "en";
    let selected = "operations", layout = null, result = null, failed = false, pending, loading = false, pendingKey;
    const results = new Map();

    const node = (tag, text, className) => {
      const entry = document.createElement(tag);
      if (text !== undefined) entry.textContent = text;
      if (className) entry.className = className;
      return entry;
    };
    const label = translate;
    const attempt = () => { if (layout) void loadMetrics(); else void loadLayout(); };

    function renderMessage(key, retry = false) {
      banner.hidden = !key;
      banner.replaceChildren();
      if (!key) return;
      banner.append(node("span", label(key)));
      if (retry) {
        const button = node("button", label("Retry"), "button ghost");
        button.type = "button";
        button.addEventListener("click", attempt);
        banner.append(button);
      }
    }

    function scopedWidgets(payload, usingDemo) {
      const declared = new Set(layout.views.find(({id}) => id === selected)?.widgets.map(({id}) => id));
      const eligible = id => declared.has(id) || ((usingDemo || selected === "executive")
        && presentation[id]?.anchors.every(anchor => declared.has(anchor)));
      const available = new Map(payload.widgets.filter(widget => eligible(widget.id)).map(widget => [widget.id,widget]));
      const ids = presenter.layouts[selected].map(([id]) => id);
      if (!usingDemo) for (const id of ids) {
        const spec = presentation[id];
        if (!spec || available.has(id) || !eligible(id)) continue;
        const summary = available.get("posted.income-summary");
        const coverage = id === "posted.coverage-warnings" && summary && Array.isArray(summary.warnings);
        available.set(id, { id, title:spec.title, basis:selected === "operations" ? "operational" : "posted-general-ledger",
          placeholder:!coverage, status:coverage ? "ready" : "unavailable", type:coverage ? "warnings" : "chart",
          warnings:coverage ? summary.warnings : undefined });
        if (coverage) available.set(summary.id, {...summary, warnings:undefined});
      }
      return [...available.values()];
    }

    function render() {
      const allowed = layout?.views.map((view) => view.id) || [];
      const usingDemo = demo && canDemo();
      const payload = usingDemo ? fixture.read(selected, rangeSelect.value) : result;
      if (modeControl) modeControl.hidden = !canDemo();
      if (demoNotice) demoNotice.hidden = !usingDemo;
      for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.dashboardSource === (usingDemo ? "demo" : "live")));
      tablist.hidden = !allowed.length;
      title.textContent = label(selected === "executive" ? "Financial intelligence" : "Operations intelligence");
      const options = payload?.chartRanges ?? [];
      const previous = rangeSelect.value;
      range.hidden = !options.length;
      rangeSelect.replaceChildren(...options.map(({id,title}) => {
        const option = node("option", label(title));
        option.value=id;
        return option;
      }));
      if (options.some(({id}) => id === previous)) rangeSelect.value=previous;
      rangeSelect.setAttribute("aria-label", label("Chart date range"));
      rangeText.textContent = label("Chart date range");
      for (const tab of tabs) {
        const id = tab.dataset.dashboardTab;
        const panel = panels.get(id);
        tab.hidden = !allowed.includes(id);
        const current = !tab.hidden && id === selected;
        tab.tabIndex = current ? 0 : -1;
        tab.setAttribute("aria-selected", String(current));
        panel.hidden = !current;
        if (!allowed.includes(id)) panel.replaceChildren();
        panel.setAttribute("aria-busy", String(current && loading));
        if (current && payload) {
          presenter.render(panel, {view:selected, widgets:scopedWidgets(payload, usingDemo), language, translate:label,
            range:options.find(opt => opt.id === rangeSelect.value), mode:usingDemo ? "demo" : "live",
            effects:element.dataset.dashboardEffects !== "off",
            money:value=>formatAmount(value,language), onDrill:usingDemo ? null : drillDown});
        } else if (current) panel.replaceChildren(node("p", label(failed ? "Dashboard could not be loaded." : loading ? "Loading dashboard…" : "No dashboard widgets are available for this view."), "nx-state"));
      }
      const message = !active || usingDemo ? "" : failed ? "Dashboard could not be loaded." : loading ? "Loading dashboard…" : !payload ? "No dashboard widgets are available for this view."
        : selected === "executive" && payload.widgets.length && payload.widgets.every(widget => widget.status === "unavailable")
          ? "Posted results are unavailable for the current accounting period."
          : payload.widgets.length ? "" : "No dashboard widgets are available for this view.";
      renderMessage(message, failed && !usingDemo);
    }

    function checkDemo() {
      demoAuthorized = false;
      checkingDemo?.abort();
      if (!modeControl || !hostEligible() || !session) return;
      const controller = new AbortController();
      checkingDemo = controller;
      void fetch("/dashboard-demo.local.json",{cache:"no-store",signal:controller.signal}).then(async response => {
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
        const config = await response.json();
        if (controller.signal.aborted) return;
        demoAuthorized = config.enableDashboardDemo === true;
        render();
      }).catch(() => {});
    }

    for (const button of modeButtons) button.addEventListener("click", () => {
      if (!canDemo()) return;
      const enabled = button.dataset.dashboardSource === "demo";
      if (enabled === demo) return;
      demo = enabled;
      rangeSelect.replaceChildren();
      if (demo) {
        pending?.abort();
        result = null;
        failed = false;
        render();
      } else void loadLayout();
    });

    function begin(key) {
      if (loading && pendingKey === key && !pending?.signal.aborted) return null;
      pending?.abort();
      pending = new AbortController();
      pendingKey = key;
      loading = true;
      result = results.get(selected) || null;
      failed = false;
      render();
      return pending.signal;
    }

    async function loadLayout() {
      const signal = begin("layout");
      if (!signal) return;
      try {
        const response = await request("/api/dashboard/layout", { signal });
        if (signal.aborted) return;
        layout = response;
        if (!layout.views.some((view) => view.id === selected)) selected = layout.defaultView;
        if (demo && canDemo()) { loading = false; render(); }
        else await loadMetrics();
      } catch (error) {
        if (!signal.aborted) {
          if ([401, 403].includes(error.statusCode)) { results.clear(); layout = result = null; }
          loading = false; failed = true; render();
        }
      }
    }

    async function loadMetrics() {
      if (!layout) return loadLayout();
      const view = selected;
      const signal = begin("metrics:" + view);
      if (!signal) return;
      try {
        const response = await request(`/api/dashboard/metrics?view=${encodeURIComponent(selected)}`, { signal });
        if (signal.aborted) return;
        const eligible = new Set(layout.views.find((view) => view.id === selected)?.widgets.map((widget) => widget.id));
        result = { ...response, widgets: response.widgets.filter((widget) => eligible.has(widget.id)) };
        results.set(view, result);
      } catch (error) {
        if (signal.aborted) return;
        if ([401, 403].includes(error.statusCode)) { results.delete(view); result = null; }
        if (error.statusCode === 403 && selected !== layout.defaultView) {
          selected = layout.defaultView;
          await loadLayout();
          return;
        }
        failed = true;
      }
      if (signal.aborted) return;
      loading = false;
      render();
    }

    async function drillDown(id, button) {
      if (demo) return;
      const signal = pending?.signal;
      button.disabled = true;
      try {
        const query = new URLSearchParams({ view: selected, widget: id });
        const { target } = await request(`/api/dashboard/drill-down?${query}`, { signal });
        if (!signal?.aborted && active) navigate(target);
      } catch {
        if (!signal?.aborted && active) renderMessage("Dashboard destination is unavailable.");
      } finally { button.disabled = false; }
    }

    for (const tab of tabs) tab.addEventListener("click", () => {
      if (tab.hidden || tab.dataset.dashboardTab === selected) return;
      selected = tab.dataset.dashboardTab;
      if (demo && canDemo()) render();
      else void loadMetrics();
    });
    tablist.addEventListener("keydown", (event) => {
      const visible = tabs.filter((tab) => !tab.hidden);
      const index = visible.indexOf(document.activeElement);
      if (index < 0) return;
      const rtl = document.documentElement.dir === "rtl";
      let next;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = visible.length - 1;
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const forward = (event.key === "ArrowRight") !== rtl;
        next = (index + (forward ? 1 : -1) + visible.length) % visible.length;
      } else return;
      event.preventDefault();
      visible[index].tabIndex = -1;
      visible[next].tabIndex = 0;
      visible[next].focus();
    });

    return {
      context(userId, visible, locale, userRole) {
        const changed = session !== userId || active !== visible;
        const translated = language !== locale;
        const identityChanged = session !== userId || role !== userRole;
        if (identityChanged) {
          selected = "operations";
          demo = false;
          pending?.abort();
          checkingDemo?.abort();
          results.clear();
          layout = result = null;
          loading = false;
        }
        session = userId;
        role = userRole;
        active = visible;
        if (identityChanged) checkDemo();
        language = locale;
        if ((changed || identityChanged) && active && session) void loadLayout();
        else if (changed || identityChanged) {
          pending?.abort();
          loading = false;
          failed = false;
          if (identityChanged) layout = result = null;
          render();
        } else if (active && translated) render();
      },
      invalidate() { if (active && session) void loadLayout(); },
      reset() { this.context(null, false, language); },
    };
  }

  globalThis.AlnawaaDashboard = { mount, presentation };
})();
