/* global document */
(() => {
  "use strict";

  const { views, chartRanges } = globalThis.AlNawaaPreviewData;
  const immersive = globalThis.AlNawaaImmersive;
  const i18n = globalThis.AlnawaaI18n;
  const tabButtons = [...document.querySelectorAll("[data-nx-view]")];
  const root = document.getElementById("nx-dashboard");
  const dateRange = document.getElementById("nx-range");
  const lang = document.getElementById("nx-language");
  const themeToggle = document.getElementById("nx-theme");
  let view = "operations", language = "en", dark = false;
  const t = i18n.t;
  const money = value => globalThis.AccountingWorkspace.formatAccountingAmount(value,language);
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function render() {
    globalThis.AlnawaaDashboardView.render(root, {
      view, widgets:views[view], range:chartRanges.find(({id}) => id === dateRange.value),
      language, translate:t, money, effects:Boolean(immersive), mode:"demo",
    });
    document.getElementById("nx-title").textContent = t(view === "operations" ? "Operations intelligence" : "Financial intelligence");
    for (const tab of tabButtons) tab.setAttribute("aria-pressed",String(tab.dataset.nxView === view));
  }

  function configure() {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("theme-dark",dark);
    i18n.setLocale(language);
    for (const el of document.querySelectorAll("[data-nx-copy]")) el.textContent = t(el.dataset.nxCopy);
    document.querySelector(".nx-nav").setAttribute("aria-label",t("Dashboard views"));
    const range = dateRange.value;
    dateRange.replaceChildren(...chartRanges.map(({id,title}) => {
      const option = node("option","",t(title));
      option.value = id;
      return option;
    }));
    if (range) dateRange.value = range;
    lang.textContent = language === "ar" ? "English" : "العربية";
    lang.lang = language === "ar" ? "en" : "ar";
    themeToggle.replaceChildren(node("span","",t(dark ? "Light mode" : "Dark mode")));
    render();
  }

  for (const tab of tabButtons) tab.addEventListener("click",() => {
    if (view === tab.dataset.nxView) return;
    view = tab.dataset.nxView;
    render();
  });
  dateRange.addEventListener("change",render);
  lang.addEventListener("click",() => { language = language === "en" ? "ar" : "en"; configure(); });
  themeToggle.addEventListener("click",() => {
    dark = !dark;
    document.body.classList.toggle("theme-dark",dark);
    themeToggle.replaceChildren(node("span","",t(dark ? "Light mode" : "Dark mode")));
  });
  immersive?.mount(root.closest(".nx-workspace"));
  configure();
})();
