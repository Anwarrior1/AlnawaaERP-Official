/* global isOperatingExpense */
let state = null;
let currentUser = null;
let csrfToken = "";
// Invalidates authentication work begun before a newer login, probe or logout.
let authenticationEpoch = 0;
let activeView = "dashboard";
let inventoryFilter = "all";
const medicineEditor = {
  baseline: "",
  opener: /** @type {HTMLButtonElement | null} */ (null),
  saving: false,
  confirmingDiscard: false,
};
let purchaseEditor;
let supplierEditor;
/** @type {ReturnType<typeof bindRecordEditor>} */
let saleEditor;
/** @type {ReturnType<typeof bindRecordEditor>} */
let clientEditor;
/** @type {ReturnType<typeof bindRecordEditor>} */
let medicalRepEditor;
let editingGeneralExpenseId = null;
let editingVendorExpenseId = null;
let editingWithdrawalId = null;
let editingTransferId = null;
let selectedInvoiceId = null;
let selectedPurchaseId = null;
let selectedDebtCustomerId = null;
let selectedDebtInvoiceId = null;
let selectedStatementCustomerId = null;
let selectedCustomerStatement = null;
let customerStatementRequestId = 0;
let customerStatementTextScale = 1;
let customerStatementLoadPromise = null;
let selectedPartnerId = null;
let editingPartnerLinkId = null;
let editingBonusRecord = null;
let editingSaleId = null;
let editingBankAccountId = null;
let selectedMedicalRepId = null;
let medicalRepDetailsOpen = false;
let debtFilter = "all";
let saleItemRows = [];
let saleItemSequence = 0;
let bonusItemRows = [];
let bonusItemSequence = 0;
let selectedDocumentHtml = "";
let quickVendorTarget = "vendorExpense";
let partnerDetailsOpen = false;
let partnerFormOpen = false;
let partnerLinkFormOpen = false;
let currentLanguage = localStorage.getItem("alnawaa_language") || "en";
let currentTheme = localStorage.getItem("alnawaa_theme") || "dark";
let alertsPanelExpanded = localStorage.getItem("alnawaa_alerts_expanded") !== "false";
let dashboardWorkspace;
const salesAnalyticsWorkspace = globalThis.AlnawaaSalesAnalytics?.mount(document.getElementById("salesAnalyticsView"), {
  request: api, t, today: localPaymentDate,
  async download(path, filename, signal) {
    const blob = await api(path, { signal, binary: true });
    if (signal.aborted) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
});
const saleWarehouseEditor = globalThis.AlnawaaSalesAnalytics?.warehouseEditor(document.getElementById("saleWarehouseObservations"), t);
let customerDebtsRenderDate = "";
/** @type {Map<string, {key: string, createdAt: number}>} */
const pendingIdempotencyKeys = new Map();

function ui(value) {
  return AlnawaaI18n.markup(value);
}

function t(value, params = {}) {
  return AlnawaaI18n.t(value, params, currentLanguage);
}
const pendingLocalizedActions = new Set();
let localizedDialogs;

function featureLabel(key) {
  if (key === "salesAnalytics") return "Sales Analytics";
  return state?.features?.find((feature) => feature.key === key)?.label || titleCase(key);
}

const iconPaths = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect>',
  inventory: '<path d="m21 8-9-5-9 5 9 5 9-5Z"></path><path d="M3 8v8l9 5 9-5V8"></path><path d="M12 13v8"></path>',
  sales: '<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 6H6"></path>',
  invoices: '<path d="M7 3h10a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2Z"></path><path d="M9 8h6"></path><path d="M9 12h6"></path><path d="M9 16h4"></path>',
  customerDebts: '<path d="M4 19V5a2 2 0 0 1 2-2h9l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"></path><path d="M14 3v5h5"></path><path d="M8 13h8"></path><path d="M8 17h5"></path><path d="M11 9H8"></path>',
  purchases: '<path d="M16 16V8a2 2 0 0 0-2-2h-2"></path><path d="M8 16V8a2 2 0 0 1 2-2h2"></path><path d="M3 16h18v4H3z"></path><path d="M7 16v-4h10v4"></path>',
  suppliers: '<path d="M3 21h18"></path><path d="M5 21V7l8-4v18"></path><path d="M19 21V11l-6-4"></path><path d="M9 9h1"></path><path d="M9 13h1"></path><path d="M9 17h1"></path>',
  customers: '<path d="M16 21v-2a4 4 0 0 0-8 0v2"></path><circle cx="12" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
  medicalReps: '<circle cx="9" cy="7" r="4"></circle><path d="M2 21a7 7 0 0 1 14 0"></path><path d="M19 8v6"></path><path d="M16 11h6"></path>',
  users: '<path d="M16 21v-2a4 4 0 0 0-8 0v2"></path><circle cx="12" cy="7" r="4"></circle><path d="m19 8 2 2 2-4"></path>',
  reports: '<path d="M3 3v18h18"></path><path d="M7 15v3"></path><path d="M12 10v8"></path><path d="M17 6v12"></path>',
  accounting: '<path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6"></path>',
  expenses: '<path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8"></path><path d="M16 16h6"></path><path d="M19 13v6"></path>',
  partners: '<circle cx="9" cy="8" r="3"></circle><path d="M3.5 20a5.5 5.5 0 0 1 11 0"></path><circle cx="17" cy="10" r="2.5"></circle><path d="M15 20h5.5a4 4 0 0 0-3.5-4"></path>',
  payroll: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle><path d="M16 11h4"></path>',
  banking: '<path d="M3 21h18"></path><path d="m4 10 8-6 8 6"></path><path d="M6 10v7"></path><path d="M10 10v7"></path><path d="M14 10v7"></path><path d="M18 10v7"></path>',
  settings: '<path d="M12 15.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5Z"></path><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.39 1.1V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.39H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .39-1.1V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.37.36.7.6 1 .3.25.7.39 1.1.39H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z"></path>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><path d="m21 15-5-5L5 21"></path>',
  search: '<circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path>',
  money: '<path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6"></path>',
  profit: '<path d="M3 17 9 11l4 4 8-8"></path><path d="M14 7h7v7"></path>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="M7 10l5 5 5-5"></path><path d="M12 15V3"></path>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="M17 8l-5-5-5 5"></path><path d="M12 3v12"></path>',
  globe: '<circle cx="12" cy="12" r="10"></circle><path d="M2 12h20"></path><path d="M12 2a15.3 15.3 0 0 1 0 20"></path><path d="M12 2a15.3 15.3 0 0 0 0 20"></path>',
  sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>',
  moon: '<path d="M20.99 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.78 9.79Z"></path>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path>',
  bell: '<path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"></path><path d="M18 8A6 6 0 0 0 6 8c0 7-3 7-3 9h18c0-2-3-2-3-9"></path>',
  chevronDown: '<path d="m6 9 6 6 6-6"></path>',
  warning: '<path d="m21.7 18.4-8.6-15a1.3 1.3 0 0 0-2.2 0l-8.6 15A1.3 1.3 0 0 0 3.4 20h17.2a1.3 1.3 0 0 0 1.1-1.6Z"></path><path d="M12 8v4"></path><path d="M12 16h.01"></path>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4"></path><path d="M8 2v4"></path><path d="M3 10h18"></path><path d="M8 14h.01"></path><path d="M12 14h.01"></path><path d="M16 14h.01"></path>',
  user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 22a8 8 0 0 1 16 0"></path>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"></rect><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"></path><path d="M8 12h8"></path><path d="M8 16h6"></path>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path><path d="M6 15h2"></path><path d="M10 15h4"></path>',
  clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  hash: '<path d="M4 9h16"></path><path d="M4 15h16"></path><path d="M10 3 8 21"></path><path d="m16 3-2 18"></path>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7C3.74 7.7 7.55 5 12 5s8.26 2.7 9.94 6.65a1 1 0 0 1 0 .7C20.26 16.3 16.45 19 12 19s-8.26-2.7-9.94-6.65Z"></path><circle cx="12" cy="12" r="3"></circle>',
  pen: '<path d="M12 20h9"></path><path d="m16.5 3.5 4 4L8 20l-5 1 1-5 12.5-12.5Z"></path>',
  pencilLine: '<path d="M13.5 6.5l4 4"></path><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"></path>',
  trash: '<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M19 6l-1 15H6L5 6"></path><path d="M10 11v5"></path><path d="M14 11v5"></path>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2.1Z"></path>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 6 9-6"></path>',
  location: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle>',
};

function iconSvg(name) {
  const path = iconPaths[name] || iconPaths.dashboard;
  return `<svg class="app-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}

function filledBellSvg() {
  return `<svg class="app-icon" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a6 6 0 0 0-6 6v3.6c0 1.5-.5 2.9-1.5 4L3 17.5c-.5.6-.1 1.5.7 1.5h16.6c.8 0 1.2-.9.7-1.5l-1.5-1.9c-1-1.1-1.5-2.5-1.5-4V8a6 6 0 0 0-6-6Zm-1.9 19a2 2 0 0 0 3.8 0h-3.8Z"></path></svg>`;
}

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "LYD",
});

const elements = {
  loginScreen: document.getElementById("loginScreen"),
  appShell: document.getElementById("appShell"),
  loginForm: document.getElementById("loginForm"),
  loginError: document.getElementById("loginError"),
  viewTitle: document.getElementById("viewTitle"),
  search: document.getElementById("globalSearch"),
  toast: document.getElementById("toast"),
  alertStrip: document.getElementById("alertStrip"),
  inventoryTable: document.getElementById("inventoryTable"),
  medicineDialog: /** @type {HTMLDialogElement} */ (document.getElementById("medicineDialog")),
  medicineForm: /** @type {HTMLFormElement} */ (document.getElementById("medicineForm")),
  addMedicine: /** @type {HTMLButtonElement} */ (document.getElementById("addMedicineButton")),
  salesTable: document.getElementById("salesTable"),
  saleItemsBody: document.getElementById("saleItemsBody"),
  saleInvoiceTotal: document.getElementById("saleInvoiceTotal"),
  bonusItemsBody: document.getElementById("bonusItemsBody"),
  invoiceTable: document.getElementById("invoiceTable"),
  debtSummaryCards: document.getElementById("debtSummaryCards"),
  customerDebtTable: document.getElementById("customerDebtTable"),
  agingReportCards: document.getElementById("agingReportCards"),
  agingReportTable: document.getElementById("agingReportTable"),
  customerDebtDetail: document.getElementById("customerDebtDetail"),
  customerStatementDialog: document.getElementById("customerStatementDialog"),
  customerStatementPreview: document.getElementById("customerStatementPreview"),
  purchaseTable: document.getElementById("purchaseTable"),
  supplierTable: document.getElementById("supplierTable"),
  customerCards: document.getElementById("customerCards"),
  medicalRepTable: document.getElementById("medicalRepTable"),
  medicalRepDetail: document.getElementById("medicalRepDetail"),
  medicalRepsListView: document.getElementById("medicalRepsListView"),
  medicalRepDetailsView: document.getElementById("medicalRepDetailsView"),
  partnerCards: document.getElementById("partnerCards"),
  partnerDetail: document.getElementById("partnerDetail"),
  partnersListView: document.getElementById("partnersListView"),
  partnerDetailsView: document.getElementById("partnerDetailsView"),
  userTable: document.getElementById("userTable"),
  moduleGrid: document.getElementById("moduleGrid"),
  auditLog: document.getElementById("auditLog"),
  featureVisibilityGrid: document.getElementById("featureVisibilityGrid"),
  financialReport: document.getElementById("financialReport"),
  salesBars: document.getElementById("salesBars"),
  expiryReport: document.getElementById("expiryReport"),
  bonusReportTable: document.getElementById("bonusReportTable"),
  bonusReportTotal: document.getElementById("bonusReportTotal"),
  accountingSummary: document.getElementById("accountingSummary"),
  customerBalanceTable: document.getElementById("customerBalanceTable"),
  supplierBalanceTable: document.getElementById("supplierBalanceTable"),
  transactionTable: document.getElementById("transactionTable"),
  generalExpenseTable: document.getElementById("generalExpenseTable"),
  vendorExpenseTable: document.getElementById("vendorExpenseTable"),
  salaryTable: document.getElementById("salaryTable"),
  bankAccountCards: document.getElementById("bankAccountCards"),
  withdrawalTable: document.getElementById("withdrawalTable"),
  transferTable: document.getElementById("transferTable"),
  invoiceDialog: document.getElementById("invoiceDialog"),
  invoicePreview: document.getElementById("invoicePreview"),
  paymentDialog: document.getElementById("paymentDialog"),
  supplierPaymentDialog: document.getElementById("supplierPaymentDialog"),
  deliveryDialog: document.getElementById("deliveryDialog"),
  bonusReportEditDialog: document.getElementById("bonusReportEditDialog"),
  bankAccountEditDialog: document.getElementById("bankAccountEditDialog"),
  quickVendorDialog: document.getElementById("quickVendorDialog"),
  documentDialog: document.getElementById("documentDialog"),
  documentTitle: document.getElementById("documentTitle"),
  documentPreview: document.getElementById("documentPreview"),
  receiptDialog: document.getElementById("receiptDialog"),
  receiptEditor: document.getElementById("receiptEditor"),
  printArea: document.getElementById("printArea"),
};

/** @type {ReturnType<typeof import("./accounting-workspace").mount>|undefined} */
let accountingWorkspace;

document.addEventListener("DOMContentLoaded", () => {
  accountingWorkspace = AccountingWorkspace.mount({ element: document.getElementById("accountingView"), request: api, confirm: async message => await localizedDialogs.confirm(message), newKey: createIdempotencyKey, onLanguageToggle: toggleLanguage, onThemeToggle: toggleTheme, getDirectory: accountingDirectory, onOperational: openOperationalFromAccounting, canOpenOperational: canUseFeature, refreshInventory: reloadData, onEnterAccounting: enterAccountingFromSidebar, onSidebarNavigate: finishSidebarNavigation, onNavigationChange: syncSidebarSelection });
  dashboardWorkspace = AlnawaaDashboard.mount({
    element: document.getElementById("dashboardView"), request: api, translate: t,
    formatAmount: AccountingWorkspace.formatAccountingAmount,
    navigate(target) {
      if (target === "financial-statements" && canUseFeature("accounting")) {
        document.getElementById("accountingFinancialButton").click();
      } else if (["inventory", "sales", "purchases"].includes(target) && canUseFeature(target)) {
        setView(target, true);
      }
    },
  });
  AlnawaaI18n.setLocale(currentLanguage);
  AlnawaaI18n.prepareStatic(document.body);
  localizedDialogs = AlnawaaDialogs.mount({ t, locale: () => currentLanguage });
  applyTheme();
  decorateNavigation();
  applyLanguage();
  bindDepthInteractions();
  bindBaseEvents();
  checkSession();
  setInterval(() => {
    const today = currentDateOnly();
    if (state && today !== customerDebtsRenderDate) renderCustomerDebts();
  }, 60000);
  window.addEventListener("resize", fitAgingOverdueBalanceAmount);
});

/** @param {string} key */
function accountingDirectory(key) {
  /** @type {{sales?:{id:string,invoiceNumber?:string}[],purchases?:{id:string,supplierId:string,date:string}[],
   * customers?:{id:string,name:string}[],suppliers?:{id:string,name:string}[],bankAccounts?:{id:string,name:string}[],
   * medicines?:{id:string,name:string,sku:string,batch:string}[],expenses?:{id:string,expenseNumber:string,source:string}[]}|null} */
  const snapshot = state;
  if (key === "returnAttributionWarehouses") return state?.salesAnalyticsWarehouses ?? [];
  if (key === "returnAttributionRepresentatives") return state?.salesAttributionAvailable ? state.medicalReps : [];
  if (key === "sales") return (snapshot?.sales || []).map(row => ({ id:row.id, label:row.invoiceNumber || row.id }));
  if (key === "purchases") return (snapshot?.purchases || []).map(row => ({ id:row.id, label:[supplierName(row.supplierId),row.date,row.id].join(" · ") }));
  if (key === "customers") return snapshot?.customers || [];
  if (key === "suppliers") return snapshot?.suppliers || [];
  if (key === "bankAccounts") return snapshot?.bankAccounts || [];
  if (key === "medicines") return (snapshot?.medicines || []).map(row => ({ id:row.id, label:[row.name,row.sku,row.batch].filter(Boolean).join(" · ") }));
  if (key === "expenses") return (snapshot?.expenses || []).filter(row => row.source !== "salary").map(row => ({ id:row.id, label:row.expenseNumber || row.id }));
  return [];
}

/** @param {string} area @param {string} report @param {string} id @param {string} label */
function postedAccountingLink(area, report, id, label) {
  return `<button class="mini-button" type="button" data-posted-area="${escapeHtml(area)}" data-posted-report="${escapeHtml(report)}" data-posted-id="${escapeHtml(id)}" data-l10n="${escapeHtml(label)}">${escapeHtml(t(label))}</button>`;
}

/** @param {string} view @param {string|null} id */
function openOperationalFromAccounting(view, id) {
  if (!canUseFeature(view)) return;
  if (view === "customerDebts" && id && accountingDirectory("customers").some(row => row.id === id)) selectedDebtCustomerId = id;
  setView(view);
  if (view === "invoices" && id && accountingDirectory("sales").some(row => row.id === id)) openInvoice(id);
  if ((view === "purchases" || view === "expenses") && id) {
    const surface = view === "purchases" ? elements.purchaseTable : document.getElementById("expensesView");
    const buttons = surface?.querySelectorAll("[data-posted-id]") || [];
    const row = Array.from(/** @type {Iterable<HTMLButtonElement>} */ (buttons)).find(button => button.dataset.postedId === id);
    row?.closest("tr")?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll:true });
  }
}

function decorateNavigation() {
  document.querySelectorAll(".nav-item:not([data-accounting-destination])").forEach((button) => {
    const label = button.dataset.label || button.textContent.trim();
    const translatedLabel = t(label);
    button.dataset.label = label;
    button.setAttribute("aria-label", translatedLabel);
    const iconName = button.dataset.icon || button.dataset.view || "dashboard";
    if (!button.querySelector('.nav-label')) {
      const chevron = button.classList.contains("sidebar-group-toggle") ? '<span class="sidebar-chevron" aria-hidden="true"></span>' : '';
      button.innerHTML = `<span class="nav-icon">${iconSvg(iconName)}</span><span class="nav-label"></span>${chevron}`;
    }
    AlnawaaI18n.setText(button.querySelector('.nav-label'), label);
  });
}

/** @type {string|null} */
let expandedGroupId = null;
/** @type {string|null} */
let expandedSidebarGroupId = null;
const compactSidebar = () => matchMedia("(min-width: 761px)").matches && elements.appShell?.hasAttribute("data-sidebar-compact");

function renderSidebarAccordion() {
  document.querySelectorAll(".sidebar-group-toggle").forEach(toggle => {
    const id = toggle.getAttribute("aria-controls");
    const group = toggle.closest(".sidebar-group");
    const open = id !== null && id === expandedGroupId;
    const panel = id && document.getElementById(id);
    if (panel) {
      if (panel.hasAttribute("popover") && (!open || !compactSidebar())) {
        panel.hidePopover();
        panel.removeAttribute("popover");
      }
      panel.toggleAttribute("hidden", !open);
      // Close buttons and route selection are still managed by the same disclosure.
      if (open && compactSidebar() && panel.hasAttribute("popover")) {
        panel.dataset.heading = toggle.getAttribute("aria-label") || "";
        panel.setAttribute("aria-label", panel.dataset.heading);
      }
    }
    toggle.setAttribute("aria-expanded", String(open));
    const current = group?.classList.contains("sidebar-group-current");
    if (current && (!open || !group?.querySelector('[aria-current="page"]'))) toggle.setAttribute("aria-current", "location");
    else toggle.removeAttribute("aria-current");
  });
}

function bindSidebarNavigation() {
  const menu = document.getElementById("sidebarMenuToggle");
  menu?.addEventListener("click", () => menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true")));
  const sidebar = document.getElementById("appSidebar");
  const desktop = matchMedia("(min-width: 761px)");
  let wasCompact = false;
  function changeSidebarLayout() {
    const compact = Boolean(compactSidebar());
    if (compact === wasCompact) return;
    wasCompact = compact;
    if (compact) {
      expandedSidebarGroupId = expandedGroupId;
      expandedGroupId = null;
    } else {
      const previous = expandedSidebarGroupId && document.getElementById(expandedSidebarGroupId);
      expandedGroupId = previous && !previous.closest(".sidebar-group[hidden]") ? expandedSidebarGroupId : null;
    }
    renderSidebarAccordion();
    if (!desktop.matches && document.activeElement === document.body) menu?.focus({preventScroll:true});
  }
  elements.appShell?.addEventListener("sidebar-layout-change", changeSidebarLayout);
  desktop.addEventListener("change", changeSidebarLayout);
  if (compactSidebar()) changeSidebarLayout();

  const accountingIcons = {reports:"reports", ledger:"hash", chart:"clipboard", journals:"pen",
    financial:"profit", subledgers:"invoices", specialist:"inventory", automatic:"clock", settings:"calendar"};
  sidebar?.querySelectorAll("[data-accounting-destination]").forEach(button => {
    const label = document.createElement("span");
    label.className = "nav-label";
    label.textContent = button.textContent;
    const icon = document.createElement("span");
    icon.className = "nav-icon";
    icon.innerHTML = iconSvg(accountingIcons[button.getAttribute("data-accounting-destination")] || "accounting");
    button.replaceChildren(icon, label);
  });

  function placeFlyout(panel, toggle) {
    const anchor = toggle.getBoundingClientRect();
    const center = anchor.top + anchor.height / 2;
    const height = panel.offsetHeight;
    const top = Math.max(10, Math.min(anchor.top - 4, innerHeight - height - 10));
    panel.style.setProperty("--submenu-top", `${top}px`);
    panel.style.setProperty("--submenu-anchor", `${Math.max(12, Math.min(height - 12, center - top))}px`);
  }
  let placementFrame = 0;
  function scheduleFlyoutPlacement() {
    if (placementFrame) return;
    placementFrame = requestAnimationFrame(() => {
      placementFrame = 0;
      const panel = sidebar?.querySelector(":popover-open");
      const toggle = panel?.parentElement?.querySelector(".sidebar-group-toggle");
      if (panel && toggle) placeFlyout(panel, toggle);
    });
  }
  sidebar?.querySelector(".nav-list")?.addEventListener("scroll", scheduleFlyoutPlacement, {passive:true});
  window.addEventListener("resize", scheduleFlyoutPlacement, {passive:true});

  document.querySelectorAll(".sidebar-group-toggle").forEach(toggle => {
    const id = toggle.getAttribute("aria-controls");
    const panel = id && document.getElementById(id);
    if (!panel) return;
    panel.addEventListener("toggle", event => {
      if (event instanceof ToggleEvent && event.newState === "closed" && compactSidebar() && expandedGroupId === id && panel.hasAttribute("popover") && !panel.matches(":popover-open")) {
        expandedGroupId = null;
        renderSidebarAccordion();
      }
    });
    panel.addEventListener("keydown", event => {
      if (!panel.matches(":popover-open") || !["ArrowDown","ArrowUp","Home","End"].includes(event.key)) return;
      const buttons = [...panel.querySelectorAll("button:not([hidden]):not(.hidden):not(:disabled)")];
      const index = buttons.findIndex(button => button === document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 :
        (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    });
    let openOnPress = false;
    toggle.addEventListener("pointerdown", () => { openOnPress = panel.matches(":popover-open"); });
    toggle.addEventListener("click", event => {
      if (toggle.closest("[hidden]")) return;
      const compact = compactSidebar();
      // Native light-dismiss can close the panel between press and click.
      const alreadyOpen = compact ? (event instanceof MouseEvent && event.detail > 0 && openOnPress) || panel.matches(":popover-open") : id === expandedGroupId;
      expandedGroupId = alreadyOpen ? null : id;
      renderSidebarAccordion();
      if (compact && expandedGroupId === id) {
        panel.dataset.heading = toggle.getAttribute("aria-label") || "";
        panel.setAttribute("role", "group");
        panel.setAttribute("aria-label", panel.dataset.heading);
        panel.setAttribute("popover", "auto");
        panel.showPopover({source:toggle});
        placeFlyout(panel, toggle);
        panel.querySelector("button:not([hidden]):not(.hidden):not(:disabled)")?.focus({preventScroll:true});
      }
    });
  });
  sidebar?.addEventListener("keydown", event => {
    if (!(event instanceof KeyboardEvent) || event.key !== "Escape" || !(event.target instanceof HTMLElement)) return;
    const toggle = event.target.closest(".sidebar-group")?.querySelector(".sidebar-group-toggle");
    if (toggle instanceof HTMLElement && expandedGroupId && toggle.getAttribute("aria-controls") === expandedGroupId) {
      event.preventDefault();
      expandedGroupId = null;
      renderSidebarAccordion();
      toggle.focus();
    } else if (menu?.offsetWidth && menu.getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      menu.setAttribute("aria-expanded", "false");
      menu.focus();
    }
  });
}

/** @param {boolean} [reveal] */
function syncSidebarSelection(reveal=false) {
  const posted = activeView === "accounting" && document.getElementById("accountingPostedPanel")?.hidden === false;
  document.querySelectorAll(".sidebar .nav-item[data-view]").forEach(button => {
    const selected = button.getAttribute("data-view") === activeView && !posted && !button.classList.contains("hidden");
    button.classList.toggle("active", selected);
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.querySelectorAll(".sidebar-group").forEach(group => {
    const current = !group.hasAttribute("hidden") && (Boolean(group.querySelector('[aria-current="page"]')) ||
      (posted && Boolean(group.querySelector("#sidebarAccountingOverview"))));
    group.classList.toggle("sidebar-group-current", current);
  });
  if (expandedGroupId && document.getElementById(expandedGroupId)?.closest(".sidebar-group")?.hasAttribute("hidden")) expandedGroupId = null;
  if (reveal) {
    const currentGroupId = document.querySelector(".sidebar-group-current > .sidebar-group-toggle")?.getAttribute("aria-controls");
    if (currentGroupId && compactSidebar()) expandedSidebarGroupId = currentGroupId;
    else if (currentGroupId) expandedGroupId = currentGroupId;
  }
  renderSidebarAccordion();
}

function enterAccountingFromSidebar() {
  if (elements.appShell?.classList.contains("hidden") || !canUseFeature("accounting")) return false;
  if (activeView !== "accounting") setView("accounting");
  return activeView === "accounting";
}

function finishSidebarNavigation() {
  syncSidebarSelection(true);
  if (compactSidebar()) {
    expandedGroupId = null;
    renderSidebarAccordion();
  }
  const menu = document.getElementById("sidebarMenuToggle");
  const mobile = Boolean(menu?.offsetWidth);
  menu?.setAttribute("aria-expanded", "false");
  const focused = document.activeElement;
  const activePanel = document.getElementById(activeView + "View");
  if (!activePanel?.contains(focused) || focused?.closest("[hidden]")) elements.viewTitle?.focus({preventScroll:!mobile});
  else if (mobile) focused?.scrollIntoView({block:"nearest"});
}

function applyLanguage() {
  AlnawaaI18n.setLocale(currentLanguage);
  document.documentElement.lang = currentLanguage === "ar" ? "ar" : "en";
  document.documentElement.dir = currentLanguage === "ar" ? "rtl" : "ltr";
  document.body.classList.toggle("rtl", currentLanguage === "ar");
  renderTopbarActions();
  renderUserMenu();
  translateStaticText();
  decorateNavigation();
  renderSidebarAccordion();
  dashboardWorkspace?.context(currentUser?.id, Boolean(state) && activeView === "dashboard", currentLanguage, currentUser?.role);
  salesAnalyticsWorkspace?.context(Boolean(state) && activeView === "salesAnalytics" && canUseFeature("salesAnalytics"), currentUser?.role === "Admin");
  accountingWorkspace?.context({ userId: currentUser?.id, role: currentUser?.role, visible: Boolean(state) && activeView === "accounting", language: currentLanguage });
}

function applyTheme() {
  document.body.classList.toggle("theme-dark", currentTheme === "dark");
  renderTopbarActions();
}

function renderTopbarActions() {
  const actions = [
    ["loginLanguageToggle", "globe", currentLanguage === "ar" ? "Switch to English" : "Switch to Arabic"],
    ["languageToggle", "globe", currentLanguage === "ar" ? "Switch to English" : "Switch to Arabic"],
    ["themeToggle", currentTheme === "dark" ? "sun" : "moon", currentTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"],
    ["loginThemeToggle", currentTheme === "dark" ? "sun" : "moon", currentTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"],
  ];
  for (const [id, icon, label] of actions) {
    const button = document.getElementById(id);
    if (!button) continue;
    if (id === "themeToggle") {
      if (!button.querySelector('.nav-label')) button.innerHTML = '<span class="nav-icon"></span><span class="nav-label"></span>';
      if (button.dataset.actionIcon !== icon) button.querySelector('.nav-icon').innerHTML = iconSvg(icon);
      AlnawaaI18n.setText(button.querySelector('.nav-label'), button.dataset.label || "Theme");
    } else if (button.dataset.actionIcon !== icon) button.innerHTML = iconSvg(icon);
    button.dataset.actionIcon = icon;
    button.title = t(label);
    button.setAttribute("aria-label", t(label));
  }
}

function renderUserMenu() {
  const name = currentUser?.name || "User";
  const role = currentUser?.role || "Role";
  const avatar = document.getElementById("userAvatar");
  const button = document.getElementById("userMenuButton");
  const changePhotoIcon = document.getElementById("userMenuChangePhotoIcon");
  const settingsIcon = document.getElementById("userMenuSettingsIcon");
  const logoutIcon = document.getElementById("userMenuLogoutIcon");
  const changePhotoLabel = document.getElementById("userMenuChangePhotoLabel");
  const settingsLabel = document.getElementById("userMenuSettingsLabel");
  const logoutLabel = document.getElementById("userMenuLogoutLabel");
  document.getElementById("currentUserName").textContent = name;
  AlnawaaI18n.setText(document.getElementById("currentUserRole"), role);
  if (button) button.setAttribute("aria-label", t("Open user menu"));
  if (changePhotoIcon) changePhotoIcon.innerHTML = iconSvg("image");
  if (settingsIcon) settingsIcon.innerHTML = iconSvg("settings");
  if (logoutIcon) logoutIcon.innerHTML = iconSvg("logout");
  if (changePhotoLabel) AlnawaaI18n.setText(changePhotoLabel, t("Change profile picture"));
  if (settingsLabel) AlnawaaI18n.setText(settingsLabel, t("Settings/Profile"));
  if (logoutLabel) AlnawaaI18n.setText(logoutLabel, t("Logout"));
  if (!avatar) return;
  const image = safeProfileImage(storedProfileImage() || currentUser?.profileImage || currentUser?.avatarUrl || currentUser?.imageUrl);
  avatar.innerHTML = image
    ? `<img src="${escapeHtml(image)}" alt="">`
    : iconSvg("user");
}

function profileImageStorageKey() {
  const id = currentUser?.id || currentUser?.email;
  return id ? `alnawaa_profile_image_${id}` : "";
}

function storedProfileImage() {
  const key = profileImageStorageKey();
  return key ? localStorage.getItem(key) : "";
}

function safeProfileImage(value) {
  // Profile photos are always re-encoded by resizeProfileImage. Do not render
  // arbitrary image URLs or SVG/data payloads from local storage or API data.
  return typeof value === "string"
    && value.length <= 500000
    && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(value)
    ? value
    : "";
}

function saveStoredProfileImage(image) {
  const key = profileImageStorageKey();
  if (key) localStorage.setItem(key, image);
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

function imageFromSource(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The selected file is not a valid image."));
    image.src = source;
  });
}

function resizeProfileImage(image) {
  const canvas = document.createElement("canvas");
  const size = 256;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const crop = Math.min(image.naturalWidth, image.naturalHeight);
  const x = (image.naturalWidth - crop) / 2;
  const y = (image.naturalHeight - crop) / 2;
  context.drawImage(image, x, y, crop, crop, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.86);
}

async function handleProfileImageSelection(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    toast("Choose a JPEG, PNG, or WebP image smaller than 5 MB.");
    event.target.value = "";
    return;
  }
  try {
    const source = await readImageFile(file);
    const image = await imageFromSource(source);
    saveStoredProfileImage(resizeProfileImage(image));
    renderUserMenu();
    setUserMenuOpen(false);
    toast("Profile picture updated.");
  } catch (error) {
    toastError(error);
  } finally {
    event.target.value = "";
  }
}

function setUserMenuOpen(open) {
  const menu = document.getElementById("userMenu");
  const button = document.getElementById("userMenuButton");
  const dropdown = document.getElementById("userMenuDropdown");
  menu?.classList.toggle("open", open);
  button?.setAttribute("aria-expanded", open ? "true" : "false");
  dropdown?.setAttribute("aria-hidden", open ? "false" : "true");
}

function translateStaticText() {
  AlnawaaI18n.localize(document);
  if (elements.viewTitle) AlnawaaI18n.setText(elements.viewTitle, featureLabel(activeView));
  localizedDialogs?.refresh();
}

function bindDepthInteractions() {
  const selector = ".metric-card, .entity-card, .module-card, .report-card";
  document.addEventListener("pointermove", (event) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest(selector);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty("--tilt-x", `${(-y * 3).toFixed(2)}deg`);
    card.style.setProperty("--tilt-y", `${(x * 3).toFixed(2)}deg`);
  });
  document.addEventListener("pointerout", (event) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest(selector);
    const relatedTarget = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (!card || (relatedTarget && card.contains(relatedTarget))) return;
    card.style.removeProperty("--tilt-x");
    card.style.removeProperty("--tilt-y");
  });
}

function bindBaseEvents() {
  bindSidebarNavigation();
  document.getElementById("appShell")?.addEventListener("click", event => {
    const trigger = event.target instanceof Element ? event.target.closest("[data-posted-area]") : null;
    if (!(trigger instanceof HTMLButtonElement) || !canUseFeature("accounting")) return;
    const { postedArea, postedReport, postedId } = trigger.dataset;
    if (!postedArea || !postedReport) return;
    setView("accounting");
    const workspace = accountingWorkspace;
    if (postedArea === "inventory") workspace?.openSpecialist({area:postedArea,view:postedReport,filters:{medicineId:postedId}});
    else if (postedArea === "expenses") workspace?.openSpecialist({area:postedArea,view:postedReport,filters:{expenseId:postedId}});
    else workspace?.openSubledger(postedArea, postedReport, postedId);
  });

  elements.loginForm.addEventListener("submit", login);
  document.getElementById("sidebarLogoutButton")?.addEventListener("click", logout);
  document.getElementById("userMenuButton")?.addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = document.getElementById("userMenu");
    setUserMenuOpen(!menu?.classList.contains("open"));
  });
  document.getElementById("userMenuChangePhoto")?.addEventListener("click", () => {
    document.getElementById("profileImageInput")?.click();
  });
  document.getElementById("profileImageInput")?.addEventListener("change", handleProfileImageSelection);
  document.getElementById("userMenuSettings")?.addEventListener("click", () => {
    setUserMenuOpen(false);
    setView("settings");
  });
  document.getElementById("userMenuLogout")?.addEventListener("click", () => {
    setUserMenuOpen(false);
    logout();
  });
  document.addEventListener("click", (event) => {
    if (!document.getElementById("userMenu")?.contains(event.target)) setUserMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setUserMenuOpen(false);
  });
  document.getElementById("languageToggle").addEventListener("click", toggleLanguage);
  document.getElementById("loginLanguageToggle").addEventListener("click", toggleLanguage);
  document.getElementById("themeToggle").addEventListener("click", toggleTheme);
  document.getElementById("loginThemeToggle").addEventListener("click", toggleTheme);
  const loginPasswordToggle = document.getElementById("loginPasswordToggle");
  loginPasswordToggle.innerHTML = iconSvg("eye");
  loginPasswordToggle.addEventListener("click", () => {
    const password = document.getElementById("loginPassword");
    const visible = password.type === "password";
    password.type = visible ? "text" : "password";
    loginPasswordToggle.setAttribute("aria-pressed", String(visible));
    loginPasswordToggle.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  });
  document.getElementById("resetDemo").addEventListener("click", resetSystemData);
  document.getElementById("closeInvoiceDialog").addEventListener("click", () => elements.invoiceDialog.close());
  document.getElementById("closeCustomerStatementDialog")?.addEventListener("click", () => elements.customerStatementDialog.close());
  document.getElementById("customerStatementPeriod")?.addEventListener("change", syncCustomerStatementDateFields);
  document.getElementById("customerStatementFilters")?.addEventListener("submit", applyCustomerStatementFilters);
  document.getElementById("customerStatementTextSize")?.addEventListener("input", changeCustomerStatementTextSize);
  document.getElementById("printCustomerStatement")?.addEventListener("click", printCustomerStatement);
  document.getElementById("downloadCustomerStatementPdf")?.addEventListener("click", downloadCustomerStatementPdf);
  document.getElementById("printCustomerInvoice").addEventListener("click", () => printSelectedInvoice("customer"));
  document.getElementById("printInternalInvoice").addEventListener("click", () => printSelectedInvoice("internal"));
  document.getElementById("markInvoicePaid").addEventListener("click", markInvoicePaid);
  document.getElementById("editInvoice").addEventListener("click", () => editSale(selectedInvoiceId));
  document.getElementById("addInvoicePayment").addEventListener("click", openPaymentDialog);
  document.getElementById("generateDeliveryReceipt").addEventListener("click", openDeliveryDialog);
  document.getElementById("printDeliveryReceipt").addEventListener("click", printDeliveryReceipt);
  document.getElementById("deleteDeliveryReceipt").addEventListener("click", deleteLatestDeliveryReceipt);
  document.getElementById("downloadCustomerInvoicePdf").addEventListener("click", () => printSelectedInvoice("customer"));
  document.getElementById("downloadInternalInvoicePdf").addEventListener("click", () => printSelectedInvoice("internal"));
  document.getElementById("closePaymentDialog").addEventListener("click", () => elements.paymentDialog.close());
  document.getElementById("closeSupplierPaymentDialog").addEventListener("click", () => elements.supplierPaymentDialog.close());
  document.getElementById("cancelSupplierPayment").addEventListener("click", () => elements.supplierPaymentDialog.close());
  document.getElementById("closeDeliveryDialog").addEventListener("click", () => elements.deliveryDialog.close());
  document.getElementById("closeBonusReportEditDialog").addEventListener("click", closeBonusReportEditor);
  document.getElementById("cancelBonusReportEdit").addEventListener("click", closeBonusReportEditor);
  document.getElementById("closeBankAccountEditDialog").addEventListener("click", closeBankAccountEditor);
  document.getElementById("cancelBankAccountEdit").addEventListener("click", closeBankAccountEditor);
  document.getElementById("closeDocumentDialog").addEventListener("click", () => elements.documentDialog.close());
  document.getElementById("closeReceiptDialog").addEventListener("click", () => elements.receiptDialog.close());
  document.getElementById("printDocument").addEventListener("click", printCurrentDocument);
  document.getElementById("downloadDocumentPdf").addEventListener("click", printCurrentDocument);
  document.getElementById("saveReceipt").addEventListener("click", saveManualReceipt);
  document.getElementById("clearReceipt").addEventListener("click", clearManualReceipt);
  document.getElementById("printReceipt").addEventListener("click", printManualReceipt);
  document.getElementById("downloadReceiptPdf").addEventListener("click", printManualReceipt);
  document.getElementById("printReport").addEventListener("click", printReportView);
  document.getElementById("exportReportCsv").addEventListener("click", exportReportCsv);
  elements.alertStrip.addEventListener("click", handleAlertsPanelClick);
  elements.search.addEventListener("input", render);

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.id === "sidebarAccountingOverview" && enterAccountingFromSidebar()) accountingWorkspace?.openOperational();
      else setView(button.dataset.view, true);
    });
  });

  document.querySelectorAll("[data-view-link]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.viewLink));
  });

  document.querySelectorAll("[data-inventory-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      inventoryFilter = button.dataset.inventoryFilter;
      renderInventory();
    });
  });

  elements.medicineForm.addEventListener("submit", saveMedicine);
  elements.addMedicine.addEventListener("click", () => {
    if (elements.addMedicine.hidden || elements.medicineDialog.open) return;
    resetMedicineForm();
    openMedicineDialog(elements.addMedicine);
  });
  bindBarcodeInput("medicineSku", fillMedicineFormFromBarcode);
  document.getElementById("cancelMedicineEdit").addEventListener("click", requestMedicineDialogClose);
  elements.medicineDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    void requestMedicineDialogClose();
  });
  elements.medicineDialog.addEventListener("keydown", handleMedicineDialogKey);
  saleEditor = bindRecordEditor("saleDialog", "newSaleButton", saveSale, resetSaleForm);
  document.getElementById("saleAddItem").addEventListener("click", () => addSaleItemRow());
  document.getElementById("bonusAddItem")?.addEventListener("click", () => addBonusItemRow());
  elements.saleItemsBody.addEventListener("input", handleSaleItemInput);
  elements.saleItemsBody.addEventListener("change", handleSaleItemInput);
  elements.saleItemsBody.addEventListener("click", handleSaleItemClick);
  ["saleCustomer", "saleDueDate", "saleInitialPayment", "salePaymentMethod"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", updateSaleTotals);
    document.getElementById(id)?.addEventListener("change", updateSaleTotals);
  });
  if (elements.bonusItemsBody) {
    elements.bonusItemsBody.addEventListener("input", handleBonusItemInput);
    elements.bonusItemsBody.addEventListener("change", handleBonusItemInput);
    elements.bonusItemsBody.addEventListener("click", handleBonusItemClick);
  }
  bindBarcodeInput("saleBarcode", fillSaleFromBarcode);
  purchaseEditor = bindRecordEditor("purchaseDialog", "recordPurchaseButton", savePurchase, () => {
    document.getElementById("purchaseDate").value = currentDateOnly();
    resetInitialPaymentDate("purchaseInitialPaymentDate");
    syncPurchaseCost();
  });
  document.getElementById("purchaseMedicine").addEventListener("change", syncPurchaseCost);
  bindBarcodeInput("purchaseBarcode", fillPurchaseFromBarcode);
  supplierEditor = bindRecordEditor("supplierDialog", "addSupplierButton", saveSupplier);
  clientEditor = bindRecordEditor("clientDialog", "addClientButton", saveCustomer, resetCustomerForm);
  medicalRepEditor = bindRecordEditor("medicalRepDialog", "openMedicalRepForm", saveMedicalRep, resetMedicalRepForm);
  document.getElementById("backToMedicalReps")?.addEventListener("click", closeMedicalRepDetails);
  document.getElementById("medicalRepSearch")?.addEventListener("input", renderMedicalReps);
  document.getElementById("partnerForm")?.addEventListener("submit", savePartner);
  document.getElementById("cancelPartnerEdit")?.addEventListener("click", () => {
    resetPartnerForm();
    renderPartners();
  });
  document.getElementById("openPartnerForm")?.addEventListener("click", openPartnerForm);
  document.getElementById("backToPartners")?.addEventListener("click", closePartnerDetails);
  document.getElementById("partnerSearch")?.addEventListener("input", renderPartners);
  document.getElementById("userForm").addEventListener("submit", saveUser);
  document.getElementById("paymentForm").addEventListener("submit", saveCustomerPayment);
  document.getElementById("debtPaymentForm")?.addEventListener("submit", saveDebtPayment);
  document.getElementById("supplierPaymentForm").addEventListener("submit", saveSupplierPayment);
  document.getElementById("deliveryForm").addEventListener("submit", saveDeliveryReceipt);
  document.getElementById("bonusReportEditForm").addEventListener("submit", saveBonusReportEdit);
  document.getElementById("bankAccountEditForm").addEventListener("submit", saveBankAccountEdit);
  document.getElementById("bonusEditInvoice").addEventListener("change", syncBonusEditorFromInvoice);
  document.getElementById("expenseForm").addEventListener("submit", saveExpense);
  document.getElementById("vendorExpenseForm").addEventListener("submit", saveVendorExpense);
  document.getElementById("cancelExpenseEdit").addEventListener("click", () => resetExpenseEdit(false));
  document.getElementById("cancelVendorExpenseEdit").addEventListener("click", () => resetExpenseEdit(true));
  document.getElementById("vendorExpenseVendorSearch").addEventListener("input", () => syncVendorPickerSelection("vendorExpense"));
  document.getElementById("vendorExpenseVendorSearch").addEventListener("change", () => syncVendorPickerSelection("vendorExpense"));
  document.getElementById("openQuickVendorDialog").addEventListener("click", () => openQuickVendorDialog("vendorExpense"));
  document.getElementById("quickVendorForm").addEventListener("submit", saveQuickVendor);
  document.getElementById("closeQuickVendorDialog").addEventListener("click", closeQuickVendorDialog);
  document.getElementById("cancelQuickVendor").addEventListener("click", closeQuickVendorDialog);
  document.getElementById("salaryForm").addEventListener("submit", saveSalary);
  document.getElementById("withdrawalForm").addEventListener("submit", saveWithdrawal);
  document.getElementById("transferForm").addEventListener("submit", saveTransfer);
  document.getElementById("cancelWithdrawalEdit").addEventListener("click", () => resetBankingEdit("withdrawal"));
  document.getElementById("cancelTransferEdit").addEventListener("click", () => resetBankingEdit("transfer"));
  document.getElementById("bankAccountForm").addEventListener("submit", saveBankAccount);
  document.getElementById("accountForm").addEventListener("submit", saveAccount);
  ["salaryBase", "salaryDeductions", "salaryBonuses", "salaryAdvances"].forEach((id) => {
    document.getElementById(id).addEventListener("input", syncSalaryNet);
  });
  ["reportDateFrom", "reportDateTo", "reportCustomer", "reportSupplier"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderReports);
  });
  ["bonusReportCustomer", "bonusReportProduct", "bonusReportDateFrom", "bonusReportDateTo"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderBonusReport);
    document.getElementById(id).addEventListener("change", renderBonusReport);
  });
  document.getElementById("clearBonusReportFilters").addEventListener("click", clearBonusReportFilters);
  ["debtSearch", "debtSort", "debtPaymentCustomer", "debtPaymentInvoice"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", handleDebtControlChange);
    document.getElementById(id)?.addEventListener("change", handleDebtControlChange);
  });
  document.querySelectorAll("[data-debt-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      debtFilter = button.dataset.debtFilter;
      document.querySelectorAll("[data-debt-filter]").forEach((item) => {
        item.classList.toggle("active", item === button);
        item.setAttribute("aria-pressed", String(item === button));
      });
      renderCustomerDebts();
    });
  });
  document.getElementById("printSelectedStatement")?.addEventListener("click", printSelectedCustomerStatement);
  document.getElementById("openCustomerStatement")?.addEventListener("click", printSelectedCustomerStatement);
}

async function checkSession() {
  const epoch = ++authenticationEpoch;
  try {
    const response = await api("/api/me", { silentAuth: true });
    if (epoch !== authenticationEpoch) return;
    currentUser = response.user;
    csrfToken = response.csrfToken || "";
    await loadApp(epoch);
  } catch {
    if (epoch === authenticationEpoch) showLogin();
  }
}

async function login(event) {
  event.preventDefault();
  const epoch = ++authenticationEpoch;
  elements.loginError.textContent = "";
  elements.loginForm.setAttribute("aria-busy", String(true));
  try {
    const response = await api("/api/login", {
      method: "POST",
      body: {
        email: document.getElementById("loginEmail").value,
        password: document.getElementById("loginPassword").value,
      },
      skipAuthRedirect: true,
    });
    if (epoch !== authenticationEpoch) return;
    currentUser = response.user;
    csrfToken = response.csrfToken || "";
    await loadApp(epoch);
    if (epoch !== authenticationEpoch) return;
    toast(AlnawaaI18n.msg`Welcome, ${currentUser.name}.`);
  } catch (error) {
    if (epoch !== authenticationEpoch) return;
    AlnawaaI18n.setText(elements.loginError, localizedError(error));
  } finally {
    if (epoch === authenticationEpoch) elements.loginForm.removeAttribute("aria-busy");
  }
}

async function logout() {
  const sessionEpoch = authenticationEpoch;
  if (accountingWorkspace?.isEditing() && !(await accountingWorkspace.beforeLeave())) return;
  if (sessionEpoch !== authenticationEpoch) return;
  // Invalidate older work before sending logout, retaining its CSRF recovery.
  const epoch = ++authenticationEpoch;
  accountingWorkspace?.reset();
  await api("/api/logout", { method: "POST", skipAuthRedirect: true }).catch(() => {});
  if (epoch === authenticationEpoch) showLogin();
}

async function loadApp(epoch = authenticationEpoch) {
  const loaded = await api("/api/bootstrap");
  if (epoch !== authenticationEpoch) return;
  state = loaded;
  elements.loginScreen.classList.add("hidden");
  elements.appShell.classList.remove("hidden");
  renderUserMenu();
  fillAccountForm();
  hydrateSelects();
  setDefaultFormValues();
  applyFeatureVisibility();
  applyLanguage();
  setView(activeView);
}

function fillAccountForm() {
  const email = document.getElementById("accountEmail");
  if (email && currentUser) email.value = currentUser.email || "";
  ["accountCurrentPassword", "accountNewPassword", "accountConfirmPassword"].forEach((id) => {
    const input = document.getElementById(id);
    if (input) input.value = "";
  });
}

function showLogin() {
  elements.loginForm.removeAttribute("aria-busy");
  ++authenticationEpoch;
  closeMedicineDialog(false);
  purchaseEditor?.close(false);
  supplierEditor?.close(false);
  saleEditor?.close(false);
  clientEditor?.close(false);
  medicalRepEditor?.close(false);
  accountingWorkspace?.reset();
  dashboardWorkspace?.reset();
  salesAnalyticsWorkspace?.reset();
  saleWarehouseEditor?.reset();
  state = null;
  currentUser = null;
  csrfToken = "";
  elements.appShell.classList.add("hidden");
  elements.loginScreen.classList.remove("hidden");
}

async function reloadData() {
  state = await api("/api/bootstrap");
  selectedDocumentHtml = "";
  selectedCustomerStatement = null;
  elements.printArea.replaceChildren();
  dashboardWorkspace?.invalidate();
  hydrateSelects();
  render();
}

/**
 * Existing transport options; body is serialized here, not validated here.
 * @typedef {object} AlnawaaApiRequestOptions
 * @property {string} [method]
 * @property {unknown} [body]
 * @property {AbortSignal|null} [signal]
 * @property {string} [idempotencyKey]
 * @property {boolean} [skipAuthRedirect]
 * @property {boolean} [silentAuth]
 * @property {boolean} [binary]
 */
/**
 * @param {string} path
 * @param {AlnawaaApiRequestOptions} [options]
 */
async function api(path, options = {}) {
  const requestEpoch = authenticationEpoch;
  const assertCurrent = () => {
    if (requestEpoch !== authenticationEpoch) throw AbortSignal.abort().reason;
  };
  /** @type {Record<string, string>} */
  const headers = {};
  /** @type {RequestInit & {method: string, headers: Record<string, string>, credentials: "same-origin", body?: string}} */
  const request = {
    method: options.method || "GET",
    headers,
    credentials: "same-origin",
    signal: options.signal,
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(options.body);
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && path !== "/api/login" && csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const isProtectedMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)
    && !["/api/login", "/api/logout", "/api/me/account"].includes(path);
  const idempotencySignature = isProtectedMutation
    ? `${request.method}:${path}:${request.body || ""}`
    : "";
  if (idempotencySignature) {
    const existing = pendingIdempotencyKeys.get(idempotencySignature);
    const key = options.idempotencyKey || existing?.key || createIdempotencyKey();
    pendingIdempotencyKeys.set(idempotencySignature, { key, createdAt: existing?.createdAt || Date.now() });
    headers["Idempotency-Key"] = key;
    cleanupIdempotencyKeys();
  }

  let response;
  let payload;
  const mutationUserId = currentUser?.id;
  // A failed network request retains its idempotency key for an exact retry.
  response = await fetch(path, request);
  const contentType = response.headers.get("content-type") || "";
  payload = response.ok && options.binary ? await response.blob()
    : contentType.includes("application/json") ? await response.json() : await response.text();
  assertCurrent();
  if (response.status === 403 && payload?.code === "CSRF_TOKEN_INVALID" && mutationUserId) {
    // The cookie may have rotated in another tab, or a deployment may have
    // changed the session signing key. A CSRF rejection happens before any
    // write. Refresh once, verifying the account before retrying the exact
    // request with its original idempotency key and confirmed void reason.
    const session = await api("/api/me", { silentAuth: true });
    if (session.user?.id !== mutationUserId || currentUser?.id !== mutationUserId || !session.csrfToken) {
      showLogin();
      throw new Error("Your session changed. Sign in again before retrying this action.");
    }
    csrfToken = session.csrfToken;
    headers["X-CSRF-Token"] = csrfToken;
    response = await fetch(path, request);
    const retryContentType = response.headers.get("content-type") || "";
    payload = retryContentType.includes("application/json") ? await response.json() : await response.text();
    assertCurrent();
  }

  if (response.status === 401 && !options.skipAuthRedirect && !options.silentAuth) showLogin();
  if (!response.ok) throw Object.assign(new Error(payload?.error || "Request failed"), { statusCode: response.status, code: payload?.code, originalMessage: payload?.error });
  if (idempotencySignature) pendingIdempotencyKeys.delete(idempotencySignature);
  return payload;
}

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID().replace(/-/g, "");
  if (!globalThis.crypto?.getRandomValues) return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cleanupIdempotencyKeys() {
  const cutoff = Date.now() - (10 * 60 * 1000);
  for (const [signature, entry] of pendingIdempotencyKeys) {
    if (entry.createdAt < cutoff || pendingIdempotencyKeys.size > 500) pendingIdempotencyKeys.delete(signature);
  }
}

function setView(viewName, fromSidebar=false) {
  if (activeView === "accounting" && viewName !== "accounting" && accountingWorkspace?.isEditing()) return accountingWorkspace.beforeLeave().then(ok => { if (ok) setView(viewName, fromSidebar); });
  if (!canUseFeature(viewName)) viewName = firstAvailableFeature();
  const changed = activeView !== viewName;
  activeView = viewName;
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.getElementById(`${viewName}View`)?.classList.add("active");
  document.getElementById("dashboardCompanyName")?.classList.toggle("hidden", viewName !== "dashboard");
  elements.search.closest(".search-field")?.classList.toggle("hidden", viewName === "dashboard");
  AlnawaaI18n.setText(elements.viewTitle, featureLabel(viewName));
  render();
  if (fromSidebar) finishSidebarNavigation();
  else if (changed) syncSidebarSelection(true);
}

function render() {
  if (!state) return;
  applyFeatureVisibility();
  hydrateSelects();
  elements.alertStrip.hidden = activeView === "dashboard";
  if (!elements.alertStrip.hidden) renderAlerts();
  renderInventory();
  renderSales();
  renderInvoices();
  renderCustomerDebts();
  renderPurchases();
  renderSuppliers();
  renderCustomers();
  renderMedicalReps();
  renderPartners();
  renderUsers();
  renderReports();
  renderAccounting();
  renderExpenses();
  renderPayroll();
  renderBanking();
  renderSettings();
  applyLanguage();
}

function toggleLanguage() {
  currentLanguage = currentLanguage === "ar" ? "en" : "ar";
  localStorage.setItem("alnawaa_language", currentLanguage);
  applyLanguage();
  toast(currentLanguage === "ar" ? "تم تفعيل اللغة العربية." : "English language enabled.");
}

function toggleTheme() {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  localStorage.setItem("alnawaa_theme", currentTheme);
  applyTheme();
  toast(currentTheme === "dark" ? "Dark mode enabled." : "Light mode enabled.");
}

function canUseFeature(featureKey) {
  if (!state?.availableFeatures) return true;
  return state.availableFeatures.includes(featureKey);
}

/** @param {...string} permissions */
function hasAnyPermission(...permissions) {
  const granted = state?.permissions;
  return Boolean(granted && (granted.includes("all") || permissions.some((permission) => granted.includes(permission))));
}

/**
 * @param {string} icon
 * @param {string} label
 * @param {string} attribute
 * @param {string} id
 */
function salesRowAction(icon, label, attribute, id, danger = false) {
  const text = escapeHtml(t(label));
  return `<button class="table-icon-button${danger ? " danger" : ""}" type="button" ${attribute}="${escapeHtml(id)}" title="${text}" aria-label="${text}" data-l10n-title="${label}" data-l10n-aria-label="${label}">${iconSvg(icon)}</button>`;
}

function canUseInternalInvoice() {
  return currentUser?.role === "Admin" || canUseFeature("accounting");
}

function firstAvailableFeature() {
  const preferred = ["dashboard", "sales", "inventory", "invoices", "reports", "settings"];
  return preferred.find((feature) => canUseFeature(feature)) || state.availableFeatures?.[0] || "dashboard";
}

function applyFeatureVisibility() {
  if (!state) return;
  document.querySelectorAll("button[data-view]").forEach((button) => {
    const visible = canUseFeature(button.dataset.view);
    button.classList.toggle("hidden", !visible);
    button.disabled = !visible;
  });
  document.querySelectorAll("[data-view-link]").forEach((button) => {
    const visible = canUseFeature(button.dataset.viewLink);
    button.classList.toggle("hidden", !visible);
    button.disabled = !visible;
  });
  document.querySelectorAll(".sidebar-group").forEach(group => {
    const available = Array.from(group.querySelectorAll("[data-view]")).some(button => !button.classList.contains("hidden"));
    group.toggleAttribute("hidden", !available);
  });
  syncSidebarSelection();
}

function bindBarcodeInput(id, handler) {
  const input = document.getElementById(id);
  if (!input) return;
  let scanTimer = null;
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    clearTimeout(scanTimer);
    handler(input.value, true);
  });
  input.addEventListener("input", () => {
    clearTimeout(scanTimer);
    const value = input.value.trim();
    if (value.length < 3) return;
    scanTimer = setTimeout(() => handler(value, false), 180);
  });
}

function normalizeBarcode(value) {
  return String(value || "").trim().toLowerCase();
}

function medicinesForBarcode(value) {
  const code = normalizeBarcode(value);
  if (!code) return [];
  return state.medicines.filter((medicine) => [medicine.sku, medicine.batch].some((field) => normalizeBarcode(field) === code));
}

function bestSaleMedicineForBarcode(value) {
  const matches = medicinesForBarcode(value);
  const available = matches.filter((medicine) => medicine.stock > 0);
  const sellable = available.filter((medicine) => daysUntil(medicine.expiry) >= 0);
  return [...(sellable.length ? sellable : available)].sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry))[0] || matches[0] || null;
}

function fillSaleFromBarcode(value, force = false) {
  const medicine = bestSaleMedicineForBarcode(value);
  if (!medicine) {
    if (force) toast(AlnawaaI18n.msg`No medicine found for barcode ${String(value || "").trim()}.`);
    return;
  }
  ensureSaleItemRows();
  const existingRow = saleItemRows.find((row) => row.medicineId === medicine.id);
  if (existingRow) {
    existingRow.quantity = Number(existingRow.quantity || 0) + 1;
    existingRow.unitPrice = existingRow.unitPrice || medicine.price;
  } else {
    const emptyRow = saleItemRows.find((row) => !row.medicineId);
    if (emptyRow) {
      emptyRow.medicineId = medicine.id;
      emptyRow.quantity = 1;
      emptyRow.unitPrice = medicine.price;
    } else {
      saleItemRows.push(createSaleItemRow({ medicineId: medicine.id, quantity: 1, unitPrice: medicine.price }));
    }
  }
  document.getElementById("saleBarcode").value = medicine.sku;
  renderSaleItems();
  const row = saleItemRows.find((item) => item.medicineId === medicine.id);
  elements.saleItemsBody.querySelector(`[data-sale-item-row="${row?.rowId}"] [data-sale-field="quantity"]`)?.focus();
  const status = stockStatus(medicine);
  toast(AlnawaaI18n.msg`Scanned ${medicine.name} | batch ${medicine.batch} | ${status.label}.`);
}

function fillPurchaseFromBarcode(value, force = false) {
  if (!purchaseEditor?.canEdit() || value.trim() !== getValue("purchaseBarcode")) return;
  const medicine = medicinesForBarcode(value)[0];
  if (!medicine) {
    if (force) toast(AlnawaaI18n.msg`No medicine found for barcode ${String(value || "").trim()}. Add it in Inventory first.`);
    return;
  }
  document.getElementById("purchaseBarcode").value = medicine.sku;
  document.getElementById("purchaseMedicine").value = medicine.id;
  syncPurchaseCost();
  document.getElementById("purchaseQuantity").focus();
  toast(AlnawaaI18n.msg`Scanned ${medicine.name} | batch ${medicine.batch}.`);
}

function fillMedicineFormFromBarcode(value, force = false) {
  if (!elements.medicineDialog.open || medicineEditor.saving || medicineEditor.confirmingDiscard || value.trim() !== getValue("medicineSku")) return;
  const medicine = medicinesForBarcode(value)[0];
  const currentId = getValue("medicineId");
  if (!medicine) {
    if (force) toast("New barcode ready. Fill the medicine details and save.");
    return;
  }
  if (medicine.id === currentId) return;
  editMedicine(medicine.id);
  toast(AlnawaaI18n.msg`Existing barcode found: ${medicine.name} batch ${medicine.batch}.`);
}

function hydrateSelects() {
  const supplierOptions = state.suppliers.map((supplier) => optionMarkup(supplier.id, supplier.name)).join("");
  const customerOptions = state.customers.map((customer) => optionMarkup(customer.id, customer.name)).join("");
  const accountOptions = (state.paymentAccounts ?? state.bankAccounts).map((account) => {
    const balance = state.bankAccounts.find(item => item.id === account.id)?.currentBalance;
    return optionMarkup(account.id, balance === undefined ? account.name : `${account.name} (${formatMoney(balance)})`);
  }).join("");
  const bankOptions = state.bankAccounts.map(account =>
    optionMarkup(account.id, `${account.name} (${formatMoney(account.currentBalance)})`)).join("");
  const allCustomerOptions = AlnawaaI18n.html`<option value="">All customers</option>${customerOptions}`;
  const allSupplierOptions = AlnawaaI18n.html`<option value="">All suppliers</option>${supplierOptions}`;
  const medicineOptions = state.medicines
    .map((medicine) => {
      const status = stockStatus(medicine);
      const label = AlnawaaI18n.msg`${medicine.name} | batch ${medicine.batch} | exp ${medicine.expiry || "N/A"} | ${medicine.stock} in stock | ${AlnawaaI18n.message(status.label)}`;
      return optionMarkup(medicine.id, label);
    })
    .join("");
  setSelectOptions("medicineSupplier", supplierOptions);
  setSelectOptions("purchaseSupplier", supplierOptions);
  setSelectOptions("saleCustomer", customerOptions);
  hydrateSaleRepresentative();
  setSelectOptions("customerMedicalRep", `${AlnawaaI18n.markup("Unassigned", "option", ' value=""')}${state.medicalReps.map((medicalRep) => optionMarkup(medicalRep.id, medicalRep.name)).join("")}`);
  setSelectOptions("purchaseMedicine", medicineOptions);
  setSelectOptions("salePaymentAccount", accountOptions);
  setSelectOptions("debtPaymentAccount", accountOptions);
  setSelectOptions("debtPaymentCustomer", customerOptions);
  setSelectOptions("purchasePaymentAccount", accountOptions);
  setSelectOptions("supplierPaymentAccount", accountOptions);
  setSelectOptions("paymentAccount", accountOptions);
  setSelectOptions("expenseAccount", accountOptions);
  setSelectOptions("expenseVendorId", `<option value="">No vendor</option>${state.vendors.map(v => optionMarkup(v.id, v.name)).join("")}`);
  setSelectOptions("vendorExpenseAccount", accountOptions);
  hydrateVendorPicker("vendorExpense");
  setSelectOptions("salaryAccount", accountOptions);
  setSelectOptions("withdrawalAccount", bankOptions);
  setSelectOptions("transferFrom", bankOptions);
  setSelectOptions("transferTo", bankOptions);
  setSelectOptions("reportCustomer", allCustomerOptions);
  setSelectOptions("reportSupplier", allSupplierOptions);
  setSelectOptions("bonusReportCustomer", AlnawaaI18n.html`<option value="">All customers / companies</option>${customerOptions}`);
  setSelectOptions("bonusReportProduct", AlnawaaI18n.html`<option value="">All products</option>${medicineOptions}`);
  setSelectOptions("bonusEditCustomer", customerOptions);
  setSelectOptions("bonusEditProduct", medicineOptions);
}

function setSelectOptions(id, html) {
  const select = document.getElementById(id);
  if (!select) return;
  const current = select.value;
  select.innerHTML = html;
  if ([...select.options].some((option) => option.value === current)) select.value = current;
}

function hydrateSaleRepresentative() {
  saleWarehouseEditor?.context(editingSaleId ? [] : state?.salesAnalyticsWarehouses ?? []);
  const select = document.getElementById("saleRepresentative");
  select.closest("label").hidden = !state?.salesAttributionAvailable || Boolean(editingSaleId);
  const selected = select.value;
  select.replaceChildren();
  select.add(new Option(t("Unknown"), "!unknown"));
  if (state?.salesAttributionAvailable) {
    for (const rep of state.medicalReps) select.add(new Option(rep.name, rep.id));
  }
  if ([...select.options].some(option => option.value === selected)) select.value = selected;
}

function hydrateVendorPicker(prefix) {
  const datalist = document.getElementById(`${prefix}VendorOptions`);
  if (!datalist) return;
  datalist.innerHTML = activeVendors()
    .map((vendor) => `<option value="${escapeHtml(vendor.name)}" label="${escapeHtml(vendor.type || vendor.phone || "Vendor")}"></option>`)
    .join("");
  syncVendorPickerSelection(prefix);
}

function syncVendorPickerSelection(prefix) {
  const input = document.getElementById(`${prefix}VendorSearch`);
  const hidden = document.getElementById(`${prefix}VendorId`);
  if (!input || !hidden) return "";
  const value = input.value.trim().toLowerCase();
  const vendor = activeVendors().find((item) => item.name.toLowerCase() === value);
  hidden.value = vendor?.id || "";
  return hidden.value;
}

function selectVendorInPicker(id, prefix = "vendorExpense") {
  const vendor = findVendor(id);
  const input = document.getElementById(`${prefix}VendorSearch`);
  const hidden = document.getElementById(`${prefix}VendorId`);
  if (!vendor || !input || !hidden) return;
  input.value = vendor.name;
  hidden.value = vendor.id;
}

function createSaleItemRow(data = {}) {
  const medicine = findMedicine(data.medicineId);
  const unitPrice = data.unitPrice ?? medicine?.price ?? 0;
  return {
    rowId: data.rowId || `sale-item-${++saleItemSequence}`,
    medicineId: data.medicineId || "",
    quantity: data.quantity === undefined || data.quantity === "" ? 1 : Number(data.quantity),
    unitPrice: unitPrice === "" ? "" : Number(unitPrice || 0),
  };
}

function ensureSaleItemRows() {
  if (!saleItemRows.length) saleItemRows = [createSaleItemRow()];
}

function addSaleItemRow(data = {}) {
  saleItemRows.push(createSaleItemRow(data));
  renderSaleItems();
  const row = saleItemRows[saleItemRows.length - 1];
  elements.saleItemsBody.querySelector(`[data-sale-item-row="${row.rowId}"] select`)?.focus();
}

function renderSaleItems() {
  if (!state || !elements.saleItemsBody) return;
  ensureSaleItemRows();
  elements.saleItemsBody.innerHTML = saleItemRows.map((row) => saleItemRowMarkup(row)).join("");
  updateSaleTotals();
}

function saleItemRowMarkup(row) {
  return AlnawaaI18n.html`
    <tr data-sale-item-row="${escapeHtml(row.rowId)}">
      <td>
        <select data-sale-field="medicineId" required>
          ${saleMedicineOptions(row.medicineId)}
        </select>
      </td>
      <td>
        <input data-sale-field="quantity" type="number" min="1" step="1" value="${escapeHtml(row.quantity || "")}" required>
      </td>
      <td>
        <input data-sale-field="unitPrice" type="number" min="0" step="0.001" value="${escapeHtml(row.unitPrice === "" ? "" : roundMoney(row.unitPrice))}" required>
      </td>
      <td><strong data-sale-line-total>${formatMoney(saleItemLineTotal(row))}</strong></td>
      <td><button class="mini-button danger" type="button" data-remove-sale-item="${escapeHtml(row.rowId)}">Remove</button></td>
    </tr>
  `;
}

function saleMedicineOptions(selectedId = "") {
  const options = state.medicines.map((medicine) => {
    const status = stockStatus(medicine);
    const label = AlnawaaI18n.msg`${medicine.name} | batch ${medicine.batch} | ${medicine.stock} in stock | ${AlnawaaI18n.message(status.label)}`;
    return AlnawaaI18n.markup(label, "option", ` value="${escapeHtml(medicine.id)}" ${medicine.id === selectedId ? "selected" : ""}`);
  }).join("");
  return AlnawaaI18n.html`<option value="">Select product</option>${options}`;
}

function handleSaleItemInput(event) {
  const control = event.target.closest("[data-sale-field]");
  if (!control) return;
  const rowElement = control.closest("[data-sale-item-row]");
  const row = saleItemRows.find((item) => item.rowId === rowElement?.dataset.saleItemRow);
  if (!row) return;

  const field = control.dataset.saleField;
  if (field === "medicineId") {
    row.medicineId = control.value;
    const medicine = findMedicine(row.medicineId);
    if (medicine) row.unitPrice = medicine.price;
    if (!row.quantity) row.quantity = 1;
    renderSaleItems();
    elements.saleItemsBody.querySelector(`[data-sale-item-row="${row.rowId}"] [data-sale-field="quantity"]`)?.focus();
    return;
  }

  row[field] = control.value === "" ? "" : Number(control.value);
  updateSaleTotals();
}

function handleSaleItemClick(event) {
  const button = event.target.closest("[data-remove-sale-item]");
  if (!button) return;
  removeSaleItemRow(button.dataset.removeSaleItem);
}

function removeSaleItemRow(rowId) {
  if (saleItemRows.length <= 1) {
    saleItemRows = [createSaleItemRow()];
  } else {
    saleItemRows = saleItemRows.filter((row) => row.rowId !== rowId);
  }
  renderSaleItems();
}

function updateSaleTotals() {
  let total = 0;
  for (const row of saleItemRows) {
    const lineTotal = saleItemLineTotal(row);
    total += lineTotal;
    elements.saleItemsBody
      .querySelector(`[data-sale-item-row="${row.rowId}"] [data-sale-line-total]`)
      ?.replaceChildren(document.createTextNode(formatMoney(lineTotal)));
  }
  const populatedRows = saleItemRows.filter((row) => row.medicineId).length;
  AlnawaaI18n.setText(document.getElementById("saleItemsCount"), populatedRows === 1 ? "1 item" : `${populatedRows} items`);
  elements.saleInvoiceTotal.textContent = formatMoney(total);
  updateSaleCreditSummary(total);
}

function updateSaleCreditSummary(total) {
  const summary = document.getElementById("saleCreditSummary");
  if (!summary || !state) return;
  const customer = state.customers.find((item) => item.id === getValue("saleCustomer"));
  if (!customer) {
    summary.innerHTML = "";
    return;
  }

  const editingSale = editingSaleId ? state.sales.find((sale) => sale.id === editingSaleId) : null;
  if (!state.financialCoverage?.organizationWide || financialStatus("receivables") !== "ready") {
    summary.textContent = financialStatusLabel(financialStatus("receivables") === "ready" ? "unauthorized" : financialStatus("receivables"));
    return;
  }
  const existingBalance = customerBalances().find((item) => item.customerId === customer.id)?.balance || 0;
  const balanceWithoutEditedInvoice = editingSale?.customerId === customer.id
    ? roundMoney(Math.max(existingBalance - Number(editingSale.remainingBalance || 0), 0))
    : existingBalance;
  const paidNow = editingSale ? Number(editingSale.totalPaid || 0) : getNumber("saleInitialPayment");
  const projectedInvoiceDebt = roundMoney(Math.max(Number(total || 0) - paidNow, 0));
  const projectedBalance = roundMoney(balanceWithoutEditedInvoice + projectedInvoiceDebt);
  const creditLimit = Number(customer.creditLimit || 0);
  const exceededBy = creditLimit > 0 ? roundMoney(Math.max(projectedBalance - creditLimit, 0)) : 0;
  const dueDate = getValue("saleDueDate") || getValue("saleDate") || currentDateOnly();
  const tone = exceededBy > 0 ? " is-warning" : projectedInvoiceDebt > 0 ? " is-credit" : "";

  summary.innerHTML = AlnawaaI18n.html`
    <div class="debt-limit-preview${tone}">
      <span>Projected customer balance</span>
      <strong>${formatMoney(projectedBalance)}</strong>
      <small>${ui(AlnawaaI18n.msg`Invoice debt ${formatMoney(projectedInvoiceDebt)} | Due ${formatDate(dueDate)} | ${creditLimit > 0 ? AlnawaaI18n.msg`Limit ${formatMoney(creditLimit)}` : AlnawaaI18n.message("No credit limit")}`)}</small>
      ${exceededBy > 0 ? AlnawaaI18n.html`<small class="danger-text">Credit limit exceeded by ${formatMoney(exceededBy)}</small>` : ""}
    </div>
  `;
}

function saleItemLineTotal(row) {
  return roundMoney(Number(row.quantity || 0) * Number(row.unitPrice || 0));
}

function syncSaleItemRowsFromDom() {
  saleItemRows = [...elements.saleItemsBody.querySelectorAll("[data-sale-item-row]")].map((rowElement) => {
    const row = saleItemRows.find((item) => item.rowId === rowElement.dataset.saleItemRow) || createSaleItemRow();
    return {
      rowId: row.rowId,
      medicineId: rowElement.querySelector("[data-sale-field='medicineId']").value,
      quantity: Number(rowElement.querySelector("[data-sale-field='quantity']").value || 0),
      unitPrice: Number(rowElement.querySelector("[data-sale-field='unitPrice']").value || 0),
    };
  });
}

function collectSaleItems() {
  syncSaleItemRowsFromDom();
  return saleItemRows
    .filter((row) => row.medicineId)
    .map((row) => ({
      medicineId: row.medicineId,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
    }));
}

function createBonusItemRow(data = {}) {
  return {
    rowId: data.rowId || `bonus-item-${++bonusItemSequence}`,
    medicineId: data.medicineId || "",
    quantity: data.quantity === undefined || data.quantity === "" ? 1 : Number(data.quantity),
  };
}

function addBonusItemRow(data = {}) {
  bonusItemRows.push(createBonusItemRow(data));
  renderBonusItems();
  const row = bonusItemRows[bonusItemRows.length - 1];
  elements.bonusItemsBody?.querySelector(`[data-bonus-item-row="${row.rowId}"] select`)?.focus();
}

function renderBonusItems() {
  if (!state || !elements.bonusItemsBody) return;
  elements.bonusItemsBody.innerHTML = bonusItemRows.length
    ? bonusItemRows.map((row) => bonusItemRowMarkup(row)).join("")
    : AlnawaaI18n.html`<tr><td colspan="4"><div class="compact-empty">No bonus items.</div></td></tr>`;
  updateBonusCount();
}

function updateBonusCount() {
  const populatedRows = bonusItemRows.filter((row) => row.medicineId).length;
  const count = document.getElementById("bonusItemsCount");
  if (count) AlnawaaI18n.setText(count, populatedRows ? `${populatedRows} FREE` : "No bonus items");
}

function bonusItemRowMarkup(row) {
  return AlnawaaI18n.html`
    <tr data-bonus-item-row="${escapeHtml(row.rowId)}">
      <td>
        <select data-bonus-field="medicineId" required>
          ${saleMedicineOptions(row.medicineId)}
        </select>
      </td>
      <td>
        <input data-bonus-field="quantity" type="number" min="1" step="1" value="${escapeHtml(row.quantity || "")}" required>
      </td>
      <td><strong class="free-label">FREE</strong></td>
      <td><button class="mini-button danger" type="button" data-remove-bonus-item="${escapeHtml(row.rowId)}">Remove</button></td>
    </tr>
  `;
}

function handleBonusItemInput(event) {
  const control = event.target.closest("[data-bonus-field]");
  if (!control) return;
  const rowElement = control.closest("[data-bonus-item-row]");
  const row = bonusItemRows.find((item) => item.rowId === rowElement?.dataset.bonusItemRow);
  if (!row) return;

  const field = control.dataset.bonusField;
  row[field] = field === "medicineId" ? control.value : Number(control.value || 0);
  updateBonusCount();
}

function handleBonusItemClick(event) {
  const button = event.target.closest("[data-remove-bonus-item]");
  if (!button) return;
  bonusItemRows = bonusItemRows.filter((row) => row.rowId !== button.dataset.removeBonusItem);
  renderBonusItems();
}

function syncBonusItemRowsFromDom() {
  if (!elements.bonusItemsBody) {
    bonusItemRows = [];
    return;
  }
  bonusItemRows = [...elements.bonusItemsBody.querySelectorAll("[data-bonus-item-row]")].map((rowElement) => {
    const row = bonusItemRows.find((item) => item.rowId === rowElement.dataset.bonusItemRow) || createBonusItemRow();
    return {
      rowId: row.rowId,
      medicineId: rowElement.querySelector("[data-bonus-field='medicineId']").value,
      quantity: Number(rowElement.querySelector("[data-bonus-field='quantity']").value || 0),
    };
  });
}

function collectBonusItems() {
  syncBonusItemRowsFromDom();
  return bonusItemRows
    .filter((row) => row.medicineId)
    .map((row) => ({
      medicineId: row.medicineId,
      quantity: row.quantity,
    }));
}

function optionMarkup(value, label) {
  if (label?.kind === 'uiMessage') return AlnawaaI18n.markup(label, 'option', ` value="${escapeHtml(value)}"`);
  return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
}

function renderAlerts() {
  const lowStock = state.medicines.filter((medicine) => medicine.stock <= medicine.reorderLevel).length;
  const expiring = state.medicines.filter((medicine) => daysUntil(medicine.expiry) <= 90 && daysUntil(medicine.expiry) >= 0).length;
  const expired = state.medicines.filter((medicine) => daysUntil(medicine.expiry) < 0).length;
  const unpaid = state.sales.filter((sale) => sale.paymentStatus !== "Paid").length;
  const monthlyExpenses = sumByDate(state.expenses, "amount", currentMonthStart(), currentMonthEnd());
  const salesThisMonth = sumByDate(state.sales, "total", currentMonthStart(), currentMonthEnd());
  const expenseWarning = monthlyExpenses > 0 && monthlyExpenses > salesThisMonth * 0.7;
  const alerts = [
    {
      active: Boolean(lowStock),
      tone: "warning",
      icon: "inventory",
      title: lowStock === 1 ? "Low Stock" : "Low Stock",
      detail: lowStock === 1 ? "1 product is below the minimum stock level." : `${lowStock} products are below the minimum stock level.`,
      target: "inventory",
      filter: "low",
    },
    {
      active: Boolean(expired || expiring),
      tone: expired ? "danger" : "orange",
      icon: expired ? "warning" : "calendar",
      title: expired ? "Critical Expiry Alert" : "Near Expiry",
      detail: expired
        ? (expired === 1 ? AlnawaaI18n.msg`${expired} expired batch is blocked from sale.` : AlnawaaI18n.msg`${expired} expired batches are blocked from sale.`)
        : (expiring === 1 ? AlnawaaI18n.msg`${expiring} product is approaching expiry.` : AlnawaaI18n.msg`${expiring} products are approaching expiry.`),
      target: "inventory",
      filter: "expiry",
    },
    {
      active: Boolean(unpaid),
      tone: "orange",
      icon: "invoices",
      title: "Unpaid Invoice",
      detail: unpaid === 1 ? "1 invoice requires payment." : `${unpaid} invoices require payment.`,
      target: "invoices",
    },
    {
      active: Boolean(expenseWarning),
      tone: "danger",
      icon: "expenses",
      title: "Critical Alert",
      detail: `Monthly expenses are high: ${formatMoney(monthlyExpenses)} vs ${formatMoney(salesThisMonth)} sales.`,
      target: "expenses",
    },
  ].filter((alert) => alert.active);

  elements.alertStrip.innerHTML = AlnawaaI18n.html`
    <section class="alerts-panel ${alertsPanelExpanded ? "is-expanded" : ""}" aria-label="Dashboard alerts">
      <button class="alerts-panel-header" type="button" data-alert-toggle aria-expanded="${alertsPanelExpanded}">
        <span class="alerts-heading">
          <span class="alerts-bell">${filledBellSvg()}</span>
          <span class="alerts-title">Alerts</span>
          <span class="alerts-count" aria-label="${alerts.length} active alerts">${alerts.length}</span>
        </span>
        <span class="alerts-chevron" aria-hidden="true">${iconSvg("chevronDown")}</span>
      </button>
      <div class="alerts-panel-body">
        <div class="alerts-panel-inner">
          ${alerts.length ? alerts.map(alertListItem).join("") : emptyAlertsMarkup()}
        </div>
      </div>
    </section>
  `;
}

function alertListItem(alert) {
  return AlnawaaI18n.html`
    <button class="alert-list-item alert-${escapeHtml(alert.tone)}" type="button" data-alert-target="${escapeHtml(alert.target)}" data-alert-filter="${escapeHtml(alert.filter || "")}">
      <span class="alert-status-dot" aria-hidden="true"></span>
      <span class="alert-list-icon">${iconSvg(alert.icon)}</span>
      <span class="alert-list-copy">
        <strong>${ui(alert.title)}</strong>
        <span>${ui(alert.detail)}</span>
      </span>
    </button>
  `;
}

function emptyAlertsMarkup() {
  return AlnawaaI18n.html`
    <div class="alert-list-item alert-success alert-empty" aria-live="polite">
      <span class="alert-status-dot" aria-hidden="true"></span>
      <span class="alert-list-icon">${iconSvg("bell")}</span>
      <span class="alert-list-copy">
        <strong>No active alerts</strong>
        <span>Inventory, invoices, and expenses look stable right now.</span>
      </span>
    </div>
  `;
}

function handleAlertsPanelClick(event) {
  const toggle = event.target.closest("[data-alert-toggle]");
  if (toggle) {
    alertsPanelExpanded = !alertsPanelExpanded;
    localStorage.setItem("alnawaa_alerts_expanded", alertsPanelExpanded ? "true" : "false");
    renderAlerts();
    return;
  }

  const item = event.target.closest("[data-alert-target]");
  if (!item) return;
  const target = item.dataset.alertTarget;
  if (target === "inventory" && item.dataset.alertFilter) {
    inventoryFilter = item.dataset.alertFilter;
  }
  setView(target);
}

function renderInventory() {
  elements.addMedicine.hidden = !canUseFeature("inventory") ||
    !(state.permissions?.includes("all") || state.permissions?.includes("managePricing"));
  document.querySelectorAll("[data-inventory-filter]").forEach((button) => {
    const selected = button.dataset.inventoryFilter === inventoryFilter;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const term = getSearchTerm();
  const medicines = state.medicines
    .filter((medicine) => matchesSearch([medicine.name, medicine.sku, medicine.batch, medicine.category, supplierName(medicine.supplierId)], term))
    .filter((medicine) => {
      if (inventoryFilter === "low") return medicine.stock <= medicine.reorderLevel;
      if (inventoryFilter === "expiry") return daysUntil(medicine.expiry) <= 120;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  elements.inventoryTable.innerHTML = medicines.length
    ? medicines.map((medicine) => inventoryRow(medicine)).join("")
    : emptyTableRow("No medicines match this view.", 8);

  elements.inventoryTable.querySelectorAll("[data-edit-medicine]").forEach((node) => {
    const button = /** @type {HTMLButtonElement} */ (node);
    button.addEventListener("click", () => editMedicine(button.dataset.editMedicine, button));
  });
  elements.inventoryTable.querySelectorAll("[data-delete-medicine]").forEach((button) => {
    button.addEventListener("click", () => deleteMedicine(button.dataset.deleteMedicine));
  });
}

function inventoryRow(medicine) {
  const status = stockStatus(medicine);
  return AlnawaaI18n.html`
    <tr>
      <td><strong>${escapeHtml(medicine.name)}</strong><br><span class="subtle">${escapeHtml(medicine.sku)} | ${escapeHtml(medicine.category)} | MFG ${escapeHtml(medicine.productionDate || "N/A")}</span></td>
      <td class="ui-code"><bdi>${escapeHtml(medicine.batch)}</bdi></td>
      <td>${escapeHtml(supplierName(medicine.supplierId))}</td>
      <td class="ui-number">${medicine.stock}</td>
      <td class="ui-number">${formatMoney(medicine.price)}</td>
      <td>${formatDate(medicine.expiry)}</td>
      <td>${pill(status.label, status.type)}</td>
      <td>
        <div class="table-actions">
          ${canUseFeature("accounting") ? postedAccountingLink("inventory", "ledger", medicine.id, "Posted inventory ledger") : ""}
          <button class="mini-button" type="button" data-edit-medicine="${medicine.id}" aria-haspopup="dialog" aria-controls="medicineDialog">Edit</button>
          <button class="mini-button danger" type="button" data-delete-medicine="${medicine.id}">Delete</button>
        </div>
      </td>
    </tr>
  `;
}

function renderSales() {
  document.getElementById("newSaleButton").hidden = !canUseFeature("sales") || !hasAnyPermission("sales");
  const term = getSearchTerm();
  const sales = [...state.sales]
    .filter((sale) => matchesSearch([sale.invoiceNumber, customerName(sale.customerId), saleItemsLabel(sale), bonusItemsLabel(sale), sale.paymentStatus, sale.deliveryStatus], term))
    .sort((a, b) => b.date.localeCompare(a.date));

  elements.salesTable.innerHTML = sales.length
    ? sales.map((sale) => AlnawaaI18n.html`
        <tr>
          <td><strong>${escapeHtml(sale.invoiceNumber)}</strong><br><span class="subtle">${formatDate(sale.date)}</span></td>
          <td>${escapeHtml(customerName(sale.customerId))}</td>
          <td>${ui(saleItemsMessage(sale))}</td>
          <td class="ui-number"><bdi>${formatMoney(sale.total)}</bdi><br><span class="subtle">Due ${formatMoney(sale.remainingBalance || 0)}</span></td>
          <td>${paymentPill(sale.paymentStatus)}</td>
          <td>${deliveryPill(sale.deliveryStatus)}</td>
          <td>
            <div class="table-actions">
              ${canUseFeature("accounting") ? postedAccountingLink("sale", "invoice", sale.id, "Posted accounting details") : ""}
              ${salesRowAction("eye", "Preview", "data-open-invoice", sale.id)}
              ${hasAnyPermission("sales") ? salesRowAction("pencilLine", "Edit", "data-edit-sale", sale.id) : ""}
              ${hasAnyPermission("sales") ? salesRowAction("trash", "Delete", "data-delete-sale", sale.id, true) : ""}
            </div>
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No sales match this search.", 7);

  AlnawaaI18n.setText(document.getElementById("salesTotalLabel"), `${sales.length} records | ${formatMoney(sales.reduce((sum, sale) => sum + sale.total, 0))}`);
  bindSaleTableActions(elements.salesTable);
}

function renderInvoices() {
  const term = getSearchTerm();
  const invoices = [...state.sales]
    .filter((sale) => matchesSearch([sale.invoiceNumber, customerName(sale.customerId), saleItemsLabel(sale), bonusItemsLabel(sale), sale.paymentStatus, sale.paymentMethod, saleDueDate(sale)], term))
    .sort((a, b) => b.date.localeCompare(a.date));

  elements.invoiceTable.innerHTML = invoices.length
    ? invoices.map((sale) => AlnawaaI18n.html`
        <tr>
          <td><strong>${escapeHtml(sale.invoiceNumber)}</strong></td>
          <td>${formatDate(sale.date)}<br><span class="subtle">Due ${formatDate(saleDueDate(sale))}</span></td>
          <td>${escapeHtml(customerName(sale.customerId))}</td>
          <td>${formatMoney(sale.total)}<br><span class="subtle">Paid ${formatMoney(sale.totalPaid || 0)} | Due ${formatMoney(sale.remainingBalance || 0)}</span></td>
          <td>${paymentPill(sale.paymentStatus)}</td>
          <td>
            <div class="table-actions">
              ${canUseFeature("accounting") ? postedAccountingLink("sale", "invoice", sale.id, "Posted accounting details") : ""}
              ${salesRowAction("eye", "Preview", "data-open-invoice", sale.id)}
              ${hasAnyPermission("sales") ? salesRowAction("pencilLine", "Edit", "data-edit-sale", sale.id) : ""}
              ${sale.paymentStatus !== "Paid" ? AlnawaaI18n.html`<button class="mini-button" type="button" data-add-payment="${sale.id}">Add payment</button>` : ""}
              ${hasAnyPermission("sales") ? salesRowAction("trash", "Delete", "data-delete-sale", sale.id, true) : ""}
            </div>
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No invoices match this search.", 6);

  bindSaleTableActions(elements.invoiceTable);
  elements.invoiceTable.querySelectorAll("[data-add-payment]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedInvoiceId = button.dataset.addPayment;
      openPaymentDialog();
    });
  });
}

function renderCustomerDebts() {
  if (!elements.customerDebtTable) return;
  const status = financialStatus("receivables");
  if (status !== "ready") {
    elements.customerDebtTable.innerHTML = emptyTableRow(financialStatusLabel(status), 7);
    elements.debtSummaryCards.replaceChildren();
    elements.agingReportCards.replaceChildren();
    elements.agingReportTable?.replaceChildren();
    elements.customerDebtDetail.replaceChildren();
    return;
  }
  customerDebtsRenderDate = currentDateOnly();
  const allRows = customerDebtRows();
  if (!selectedDebtCustomerId || !allRows.some((row) => row.customerId === selectedDebtCustomerId)) {
    selectedDebtCustomerId = allRows.find((row) => row.balance > 0)?.customerId || allRows[0]?.customerId || "";
    selectedDebtInvoiceId = null;
  }

  renderDebtSummary(allRows);
  renderAgingReport();
  hydrateDebtPaymentInvoices();

  const rows = filteredCustomerDebtRows(allRows);
  elements.customerDebtTable.innerHTML = rows.length
    ? rows.map((row) => {
        const status = customerDebtStatus(row);
        return AlnawaaI18n.html`
          <tr class="${row.customerId === selectedDebtCustomerId ? "selected-row" : ""}">
            <td><strong>${escapeHtml(row.customerName)}</strong><br><span class="subtle">${escapeHtml(row.phone || "")}</span></td>
            <td class="ui-number"><bdi>${formatMoney(row.totalDebt)}</bdi><br><span class="subtle">Limit ${formatMoney(row.creditLimit || 0)}</span></td>
            <td class="ui-number"><bdi>${formatMoney(row.totalPaid)}</bdi></td>
            <td class="ui-number"><bdi>${formatMoney(row.balance)}</bdi>${row.exceededBy > 0 ? AlnawaaI18n.html`<br><span class="danger-text">Over by ${formatMoney(row.exceededBy)}</span>` : ""}</td>
            <td>${row.nearestDueDate ? formatDate(row.nearestDueDate) : "N/A"}</td>
            <td>${pill(status.label, status.tone)}</td>
            <td class="row-actions"><button class="icon-button statement-action" type="button" data-customer-statement="${escapeHtml(row.customerId)}" aria-label="${escapeHtml(t("Customer Account Statement"))}" title="${escapeHtml(t("Customer Account Statement"))}">${iconSvg("customerDebts")}</button></td>
          </tr>
        `;
      }).join("")
    : emptyTableRow("No customer debts match these filters.", 7);

  elements.customerDebtTable.querySelectorAll("[data-customer-statement]").forEach((button) => {
    button.addEventListener("click", () => openCustomerStatement(button.dataset.customerStatement));
  });

  renderCustomerDebtDetail();
}

async function openCustomerStatement(customerId) {
  if (!customerId) return toast("اختر عميلاً أولاً.");
  selectedStatementCustomerId = customerId;
  selectedCustomerStatement = null;
  const period = document.getElementById("customerStatementPeriod");
  if (period) period.value = "all";
  syncCustomerStatementDateFields();
  elements.customerStatementPreview.innerHTML = AlnawaaI18n.html`<div class="empty-state">جارٍ تحميل كشف الحساب…</div>`;
  elements.customerStatementDialog.showModal();
  await loadCustomerStatement();
}

function syncCustomerStatementDateFields() {
  const custom = document.getElementById("customerStatementPeriod")?.value === "custom";
  document.querySelectorAll(".statement-custom-date").forEach((field) => field.classList.toggle("hidden", !custom));
  for (const id of ["customerStatementFrom", "customerStatementTo"]) {
    const input = document.getElementById(id);
    if (input) input.required = custom;
  }
}

async function applyCustomerStatementFilters(event) {
  event.preventDefault();
  await loadCustomerStatement();
}

function customerStatementQuery() {
  if (document.getElementById("customerStatementPeriod")?.value !== "custom") return "";
  const from = document.getElementById("customerStatementFrom")?.value || "";
  const to = document.getElementById("customerStatementTo")?.value || "";
  return `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}

function changeCustomerStatementTextSize(event) {
  customerStatementTextScale = Math.min(1.4, Math.max(0.8, Number(event.target.value) / 100));
  document.getElementById("customerStatementTextSizeValue").textContent = `${Math.round(customerStatementTextScale * 100)}%`;
  if (selectedCustomerStatement) renderLocalCustomerStatement();
}

function renderLocalCustomerStatement() {
  if (!selectedCustomerStatement) return;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const measure = (text, size, bold = false) => {
    context.font = `${bold ? 600 : 400} ${size}px "${bold ? "CairoStatementSemiBold" : "CairoStatementRegular"}"`;
    return context.measureText(text).width;
  };
  selectedCustomerStatement.presentation = CustomerStatementLayout.buildCustomerStatementTemplateLayout(
    selectedCustomerStatement, state.settings || {}, measure, { textScale: customerStatementTextScale });
  const html = customerStatementMarkup(selectedCustomerStatement);
  elements.customerStatementPreview.innerHTML = html;
  elements.printArea.innerHTML = html;
}

async function loadCustomerStatement() {
  if (!selectedStatementCustomerId) return;
  // Coalesce duplicate Apply/open events for the same data query. Changing
  // typography never enters this path; stale different-query responses remain
  // guarded by the request id below.
  const query = customerStatementQuery();
  const key = `${selectedStatementCustomerId}${query}`;
  if (customerStatementLoadPromise?.key === key) return customerStatementLoadPromise.promise;
  const promise = fetchCustomerStatement(query);
  customerStatementLoadPromise = { key, promise };
  try { await promise; }
  finally { if (customerStatementLoadPromise?.promise === promise) customerStatementLoadPromise = null; }
}

async function fetchCustomerStatement(query) {
  const requestId = ++customerStatementRequestId;
  selectedCustomerStatement = null;
  elements.customerStatementPreview.innerHTML = AlnawaaI18n.html`<div class="empty-state">جارٍ تحميل كشف الحساب…</div>`;
  try {
    const response = await api(`/api/customers/${encodeURIComponent(selectedStatementCustomerId)}/statement${query}`);
    await ensureCairoStatementFonts();
    if (requestId !== customerStatementRequestId) return;
    selectedCustomerStatement = response.statement;
    renderLocalCustomerStatement();
  } catch (error) {
    if (requestId !== customerStatementRequestId) return;
    selectedCustomerStatement = null;
    elements.customerStatementPreview.innerHTML = `<div class="empty-state">${ui(localizedError(error))}</div>`;
    toastError(error);
  }
}

async function ensureCairoStatementFonts() {
  if (!document.fonts) throw new Error("لا يدعم المتصفح تحميل خط كشف الحساب.");
  const faces = await Promise.all([
    document.fonts.load('16px "CairoStatementRegular"', "كشف حساب LYD"),
    document.fonts.load('600 16px "CairoStatementSemiBold"', "كشف حساب LYD"),
  ]);
  if (faces.some((loaded) => !loaded.length || loaded.some((face) => face.status !== "loaded"))) {
    throw new Error("تعذر تحميل خط Cairo لكشف الحساب. تحقق من ملفات الخط وأعد المحاولة.");
  }
  await document.fonts.ready;
}

function customerStatementMarkup(statement) {
  const layout = statement.presentation;
  if (!layout || layout.version !== "approved-1-v1") throw new Error("استجابة الخادم لا تتضمن قالب كشف الحساب. أعد تشغيل الخادم وحدّث الصفحة.");
  const bounds = layout.bounds;
  const textMarkup = (overlay) => {
    const rtl = overlay.direction === "rtl";
    const anchor = overlay.align === "center" ? "middle" : overlay.align === "left" ? (rtl ? "end" : "start") : (rtl ? "start" : "end");
    const x = overlay.x + (overlay.align === "center" ? overlay.width / 2 : overlay.align === "right" ? overlay.width : 0);
    const source = overlay.sourceId ? ` data-source-type="${escapeHtml(overlay.sourceType)}" data-source-id="${escapeHtml(overlay.sourceId)}" data-column="${escapeHtml(overlay.column)}"` : "";
    return `<text class="${overlay.bold ? "statement-text-emphasized" : "statement-text-body"}" x="${x}" y="${overlay.y}" text-anchor="${anchor}" direction="${overlay.direction}" unicode-bidi="isolate" fill="${overlay.fill}" style="font-size:${overlay.fontSize}px;font-weight:${overlay.bold ? 600 : 400}"${source}>${overlay.fullText ? `<title>${escapeHtml(overlay.fullText)}</title>` : ""}${escapeHtml(overlay.text)}</text>`;
  };
  return layout.pages.map((page, index) => `
    <section class="statement-template-page" dir="rtl" lang="ar" aria-label="كشف حساب العميل - صفحة ${index + 1}">
      <div class="statement-template-bounds" style="left:${bounds.x / layout.page.width * 100}%;top:${bounds.y / layout.page.height * 100}%;width:${bounds.width / layout.page.width * 100}%;height:${bounds.height / layout.page.height * 100}%">
        <img class="statement-template-image" src="${escapeHtml(layout.templateUrl)}" alt="" aria-hidden="true" width="${layout.image.width}" height="${layout.image.height}">
        <svg class="statement-template-overlay" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.image.width} ${layout.image.height}" role="img" aria-label="بيانات كشف الحساب">
          ${page.overlays.map(textMarkup).join("")}
        </svg>
      </div>
    </section>
  `).join("");
}

// Retained former presentation; the active statement uses refs/1.png above.
async function printCustomerStatement() {
  if (!selectedCustomerStatement) return toast("حمّل كشف حساب العميل أولاً.");
  const statement = selectedCustomerStatement;
  const periodQuery = new URLSearchParams();
  if (statement.period.mode === "custom") {
    periodQuery.set("from", statement.period.from);
    periodQuery.set("to", statement.period.to);
  }
  if (statement.presentation?.textScale) periodQuery.set("textScale", String(statement.presentation.textScale));
  const cleanup = () => document.body.classList.remove("printing-customer-statement");
  try {
    const { statement: fresh } = await api(`/api/customers/${encodeURIComponent(statement.customer.id)}/statement?${periodQuery}`);
    elements.printArea.innerHTML = customerStatementMarkup(fresh);
    await ensureCairoStatementFonts();
    await Promise.all([...elements.printArea.querySelectorAll("img")].map((image) => image.decode()));
    document.body.classList.add("printing-customer-statement");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  } catch (error) {
    window.removeEventListener("afterprint", cleanup);
    cleanup();
    toastError(error);
  }
}

async function downloadCustomerStatementPdf() {
  if (!selectedStatementCustomerId || !selectedCustomerStatement) return toast("حمّل كشف حساب العميل أولاً.");
  // Export the applied preview period, not unapplied edits in the filter form.
  const statement = selectedCustomerStatement;
  const periodQuery = statement.period.mode === "custom"
    ? `?from=${encodeURIComponent(statement.period.from)}&to=${encodeURIComponent(statement.period.to)}` : "";
  const textScale = statement.presentation?.textScale ?? 1;
  const query = periodQuery + (textScale === 1 ? "" : `${periodQuery ? "&" : "?"}textScale=${textScale}`);
  const button = document.getElementById("downloadCustomerStatementPdf");
  button.disabled = true;
  try {
    const response = await fetch(`/api/customers/${encodeURIComponent(statement.customer.id)}/statement.pdf${query}`, { credentials: "same-origin" });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "Could not generate statement PDF");
    }
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = encodedName ? decodeURIComponent(encodedName) : "customer-statement.pdf";
    link.click();
    URL.revokeObjectURL(url);
    toast("تم تنزيل كشف الحساب بصيغة PDF.");
  } catch (error) {
    toastError(error);
  } finally {
    button.disabled = false;
  }
}

function renderDebtSummary(rows) {
  const openRows = rows.filter((row) => row.balance > 0);
  const totalDebt = rows.reduce((sum, row) => sum + row.totalDebt, 0);
  const totalPaid = rows.reduce((sum, row) => sum + row.totalPaid, 0);
  const outstanding = rows.reduce((sum, row) => sum + row.balance, 0);
  const overdue = rows.reduce((sum, row) => sum + row.overdueAmount, 0);
  const overLimit = rows.filter((row) => row.exceededBy > 0).length;
  elements.debtSummaryCards.innerHTML = [
    [state.financialCoverage?.organizationWide ? "Total customer debt" : "financial.ownInvoices", formatMoney(totalDebt)],
    ["Total paid", formatMoney(totalPaid)],
    ["Outstanding", formatMoney(outstanding)],
    ["Overdue", formatMoney(overdue)],
    ["Open customers", String(openRows.length)],
    ["Over credit limit", state.financialCoverage?.organizationWide ? String(overLimit) : financialStatusLabel("unauthorized")],
  ].map(reportCard).join("");
}

function renderAgingReport() {
  const openInvoices = state.sales.filter((sale) => Number(sale.remainingBalance || 0) > 0);
  const today = currentDateOnly();
  const overdueInvoices = openInvoices.filter((sale) => daysBetween(today, saleDueDate(sale)) > 0);
  const dueSoonInvoices = openInvoices.filter((sale) => {
    const daysUntilDue = daysBetween(saleDueDate(sale), today);
    return daysUntilDue >= 0 && daysUntilDue <= 7;
  });
  elements.agingReportCards.innerHTML = [
    ["Open invoices", String(openInvoices.length)],
    ["Due soon", String(dueSoonInvoices.length)],
    ["Overdue invoices", String(overdueInvoices.length)],
    ["Overdue balance", formatMoney(overdueInvoices.reduce((sum, sale) => sum + Number(sale.remainingBalance || 0), 0))],
  ].map(reportCard).join("");
  elements.agingReportCards.lastElementChild?.classList.add("aging-overdue-balance");
  requestAnimationFrame(fitAgingOverdueBalanceAmount);

  const invoiceRows = [...openInvoices]
    .sort((a, b) => a.date.localeCompare(b.date) || customerName(a.customerId).localeCompare(customerName(b.customerId)))
    .map((sale) => {
      const age = Math.max(daysBetween(today, sale.date), 0);
      return `
        <tr>
          <td>${escapeHtml(customerName(sale.customerId))}</td>
          <td>${ui(age === 1 ? AlnawaaI18n.msg`${age} day` : AlnawaaI18n.msg`${age} days`)}</td>
          <td>1</td>
        </tr>
      `;
    }).join("");

  elements.agingReportTable.innerHTML = invoiceRows || emptyTableRow("No open invoices.", 3);
}

function fitAgingOverdueBalanceAmount() {
  const amount = elements.agingReportCards?.querySelector(".aging-overdue-balance strong");
  const container = amount?.parentElement;
  if (!amount || !container || container.clientWidth === 0) return;

  amount.style.fontSize = "";
  amount.style.whiteSpace = "nowrap";
  let fontSize = parseFloat(getComputedStyle(amount).fontSize);
  const minimumFontSize = 14;

  while (amount.scrollWidth > amount.clientWidth && fontSize > minimumFontSize) {
    fontSize = Math.max(minimumFontSize, fontSize - 0.5);
    amount.style.fontSize = `${fontSize}px`;
  }
}

function renderCustomerDebtDetail() {
  if (!elements.customerDebtDetail || financialStatus("receivables") !== "ready") return;
  const customer = state.customers.find((item) => item.id === selectedDebtCustomerId);
  if (!customer) {
    elements.customerDebtDetail.innerHTML = AlnawaaI18n.html`<div class="empty-state">Select a customer to view debt details.</div>`;
    return;
  }

  const row = customerDebtRows().find((item) => item.customerId === customer.id) || emptyCustomerDebtRow(customer);
  const invoices = state.sales
    .filter((sale) => sale.customerId === customer.id)
    .sort((a, b) => (saleDueDate(a) || a.date).localeCompare(saleDueDate(b) || b.date));
  const payments = state.customerPayments
    .filter((payment) => payment.customerId === customer.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const creditLabel = customerCreditLimitLabel(row);

  elements.customerDebtDetail.innerHTML = AlnawaaI18n.html`
    ${canUseFeature("accounting") ? postedAccountingLink("ar", "statement", customer.id, "Posted statement") : ""}
    <div class="debt-detail-summary">
      ${[
        ["Outstanding", formatMoney(row.balance)],
        ["Credit limit", row.creditLimit > 0 ? formatMoney(row.creditLimit) : AlnawaaI18n.message("No limit")],
        ["Credit status", creditLabel],
        ["Open invoices", String(row.openInvoices.length)],
      ].map(reportCard).join("")}
    </div>
    <div class="debt-detail-contact">
      <strong>${escapeHtml(customer.name)}</strong>
      <span>${escapeHtml(customer.phone || "")}</span>
      <span>${customer.email ? escapeHtml(customer.email) : ui("No email")}</span>
      <span>${customer.address ? escapeHtml(customer.address) : ui("No address")}</span>
      <span>${ui("Medical Rep")}: ${customer.medicalRepId ? escapeHtml(medicalRepName(customer.medicalRepId)) : ui("Unassigned")}</span>
    </div>
    <h4>Invoices</h4>
    <div class="table-wrap compact debt-detail-table">
      <table>
        <thead><tr><th>Invoice</th><th>Date</th><th>Age</th><th>Due</th><th>Total</th><th>Paid</th><th>Remaining</th></tr></thead>
        <tbody>
          ${invoices.length ? invoices.map((sale) => `
            <tr>
              <td><strong>${escapeHtml(sale.invoiceNumber)}</strong></td>
              <td>${formatDate(sale.date)}</td>
              <td>${ui(invoiceAgeLabel(sale.date))}</td>
              <td>${formatDate(saleDueDate(sale))}</td>
              <td>${formatMoney(sale.total)}</td>
              <td>${formatMoney(sale.totalPaid || 0)}</td>
              <td>${formatMoney(sale.remainingBalance || 0)}</td>
            </tr>
          `).join("") : emptyTableRow("No invoices for this customer.", 7)}
        </tbody>
      </table>
    </div>
    <h4>Payments</h4>
    <div class="table-wrap compact debt-detail-table">
      <table>
        <thead><tr><th>Receipt</th><th>Date</th><th>Invoice</th><th>Amount</th><th>Method</th></tr></thead>
        <tbody>
          ${payments.length ? payments.map((payment) => `
            <tr>
              <td><strong>${escapeHtml(payment.receiptNumber)}</strong></td>
              <td>${formatDate(payment.date)}</td>
              <td>${escapeHtml(payment.invoiceNumber || "")}</td>
              <td>${formatMoney(payment.amount)}</td>
              <td>${ui(payment.method || "")}</td>
            </tr>
          `).join("") : emptyTableRow("No payments for this customer.", 5)}
        </tbody>
      </table>
    </div>
  `;

}

function bindSaleTableActions(container) {
  container.querySelectorAll("[data-open-invoice]").forEach((button) => {
    button.addEventListener("click", () => openInvoice(button.dataset.openInvoice));
  });
  container.querySelectorAll("[data-edit-sale]").forEach((button) => {
    button.addEventListener("click", () => editSale(button.dataset.editSale, button));
  });
  container.querySelectorAll("[data-delete-sale]").forEach((button) => {
    button.addEventListener("click", () => deleteSale(button.dataset.deleteSale));
  });
}

function renderPurchases() {
  document.getElementById("recordPurchaseButton").hidden = !canUseFeature("purchases") ||
    !(state.permissions?.includes("all") || state.permissions?.includes("purchases"));
  const term = getSearchTerm();
  const purchases = [...state.purchases]
    .filter((purchase) => matchesSearch([medicineName(purchase.medicineId), supplierName(purchase.supplierId), purchase.date, purchase.paymentStatus], term))
    .sort((a, b) => b.date.localeCompare(a.date));

  elements.purchaseTable.innerHTML = purchases.length
    ? purchases.map((purchase) => AlnawaaI18n.html`
        <tr>
          <td>${formatDate(purchase.date)}</td>
          <td>${escapeHtml(supplierName(purchase.supplierId))}</td>
          <td>${escapeHtml(medicineName(purchase.medicineId))}</td>
          <td class="ui-number">${purchase.quantity}</td>
          <td class="ui-number">${formatMoney(purchase.total)}</td>
          <td class="ui-number">${formatMoney(purchase.paidAmount || 0)}<br><span class="subtle">Due ${formatMoney(purchase.remainingBalance || 0)}</span></td>
          <td>${paymentPill(purchase.paymentStatus)}</td>
          <td>
            <div class="table-actions">
              ${canUseFeature("accounting") ? postedAccountingLink("purchase", "invoice", purchase.id, "Posted accounting details") : ""}
              ${purchase.paymentStatus !== "Paid" ? AlnawaaI18n.html`<button class="mini-button" type="button" data-add-supplier-payment="${purchase.id}">Pay</button>` : ""}
              ${supplierPaymentsForPurchase(purchase.id).map((payment) => AlnawaaI18n.html`
                <button class="mini-button" type="button" data-print-supplier-payment="${payment.id}">Print ${escapeHtml(payment.voucherNumber)}</button>
                <button class="mini-button danger" type="button" data-delete-supplier-payment="${payment.id}">Delete ${escapeHtml(payment.voucherNumber)}</button>
              `).join("")}
              <button class="mini-button danger" type="button" data-delete-purchase="${purchase.id}">Delete</button>
            </div>
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No purchase records match this search.", 8);

  AlnawaaI18n.setText(document.getElementById("purchaseTotalLabel"), `${purchases.length} records | ${formatMoney(purchases.reduce((sum, purchase) => sum + purchase.total, 0))}`);
  elements.purchaseTable.querySelectorAll("[data-add-supplier-payment]").forEach((button) => {
    button.addEventListener("click", () => openSupplierPaymentDialog(button.dataset.addSupplierPayment));
  });
  elements.purchaseTable.querySelectorAll("[data-print-supplier-payment]").forEach((button) => {
    button.addEventListener("click", () => {
      const payment = state.supplierPayments.find((item) => item.id === button.dataset.printSupplierPayment);
      if (payment) openDocument("Supplier Payment Voucher", supplierPaymentVoucherMarkup(payment));
    });
  });
  elements.purchaseTable.querySelectorAll("[data-delete-supplier-payment]").forEach((button) => {
    button.addEventListener("click", () => deleteSupplierPayment(button.dataset.deleteSupplierPayment));
  });
  elements.purchaseTable.querySelectorAll("[data-delete-purchase]").forEach((button) => {
    button.addEventListener("click", () => deletePurchase(button.dataset.deletePurchase));
  });
}

function renderSuppliers() {
  document.getElementById("addSupplierButton").hidden = !canUseFeature("suppliers") ||
    !(state.permissions?.includes("all") || state.permissions?.includes("partners"));
  const term = getSearchTerm();
  const balances = supplierBalances();
  const suppliers = state.suppliers.filter((supplier) => matchesSearch([supplier.name, supplier.phone, supplier.email, supplier.address], term));
  elements.supplierTable.innerHTML = suppliers.length
    ? suppliers.map((supplier) => {
        const balance = balances.find((item) => item.supplierId === supplier.id);
        return AlnawaaI18n.html`
          <tr>
            <td><strong>${escapeHtml(supplier.name)}</strong></td>
            <td><bdi>${escapeHtml(supplier.phone || "—")}</bdi></td>
            <td><bdi>${escapeHtml(supplier.email || "—")}</bdi></td>
            <td>${escapeHtml(supplier.address || "—")}</td>
            <td class="ui-number">${supplierMedicines(supplier.id)}</td>
            <td class="ui-number">${financialValue(balance?.balance || 0, "payables")}</td>
            <td><div class="table-actions">
              ${canUseFeature("accounting") ? postedAccountingLink("ap", "statement", supplier.id, "Posted statement") : ""}
              <button class="mini-button danger" type="button" data-delete-supplier="${supplier.id}">Delete</button>
            </div></td>
          </tr>`;
      }).join("")
    : emptyTableRow("No suppliers match this search.", 7);

  elements.supplierTable.querySelectorAll("[data-delete-supplier]").forEach((button) => {
    button.addEventListener("click", () => deleteSupplier(button.dataset.deleteSupplier));
  });
}

function renderCustomers() {
  const canEdit = canUseFeature("customers") && hasAnyPermission("partners", "manageCustomers");
  document.getElementById("addClientButton").hidden = !canEdit;
  const term = getSearchTerm();
  const balances = new Map(customerBalances().map((balance) => [balance.customerId, balance]));
  const customers = state.customers.filter((customer) => matchesSearch([customer.name, customer.phone, customer.email, customer.address], term));
  elements.customerCards.innerHTML = customers.length
    ? customers.map((customer) => AlnawaaI18n.html`
        <tr>
          <td><strong>${escapeHtml(customer.name)}</strong><br><span class="subtle">${ui(customer.type || "Customer")}</span></td>
          <td><bdi>${escapeHtml(customer.phone || "—")}</bdi><br><span class="subtle">${escapeHtml(customer.email || "")}</span><br><span class="subtle">${escapeHtml(customer.address || "")}</span></td>
          <td>${customer.medicalRepId ? escapeHtml(medicalRepName(customer.medicalRepId)) : ui("Unassigned")}</td>
          <td class="ui-number">${customerSales(customer.id)}</td>
          <td class="ui-number"><bdi>${financialValue(balances.get(customer.id)?.balance || 0, "receivables")}</bdi></td>
          <td class="ui-number"><bdi>${customer.creditLimit === undefined ? t("Not available") : formatMoney(customer.creditLimit)}</bdi></td>
          <td><div class="table-actions">
            ${canEdit ? salesRowAction("pencilLine", "Edit", "data-edit-customer", customer.id) : ""}
            ${canUseFeature("customerDebts") ? salesRowAction("customerDebts", "Debts", "data-open-customer-debt", customer.id) : ""}
            ${canEdit ? salesRowAction("trash", "Delete", "data-delete-customer", customer.id, true) : ""}
          </div></td>
        </tr>
      `).join("")
    : emptyTableRow("No customers match this search.", 7);

  elements.customerCards.querySelectorAll("[data-edit-customer]").forEach((button) => {
    button.addEventListener("click", () => editCustomer(button.dataset.editCustomer, button));
  });
  elements.customerCards.querySelectorAll("[data-open-customer-debt]").forEach((button) => {
    button.addEventListener("click", () => selectDebtCustomer(button.dataset.openCustomerDebt, { openView: true }));
  });
  elements.customerCards.querySelectorAll("[data-delete-customer]").forEach((button) => {
    button.addEventListener("click", () => deleteCustomer(button.dataset.deleteCustomer));
  });
}

function renderMedicalReps() {
  if (!elements.medicalRepTable) return;
  const medicalRep = state.medicalReps.find((item) => item.id === selectedMedicalRepId);
  if (medicalRepDetailsOpen && !medicalRep) medicalRepDetailsOpen = false;
  elements.medicalRepsListView.classList.toggle("hidden", medicalRepDetailsOpen);
  elements.medicalRepDetailsView.classList.toggle("hidden", !medicalRepDetailsOpen);
  document.getElementById("openMedicalRepForm").hidden = !canUseFeature("medicalReps") || !hasAnyPermission("partners");

  const localTerm = getValue("medicalRepSearch").toLowerCase();
  const globalTerm = activeView === "medicalReps" ? getSearchTerm() : "";
  const medicalReps = state.medicalReps.filter((item) => {
    const customerNames = customersForMedicalRep(item.id).map((customer) => customer.name);
    const fields = [item.name, item.phone, item.territory, ...customerNames];
    return matchesSearch(fields, localTerm) && matchesSearch(fields, globalTerm);
  });

  elements.medicalRepTable.innerHTML = medicalReps.length
    ? medicalReps.map((item) => AlnawaaI18n.html`
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong></td>
          <td>${escapeHtml(item.territory || "—")}</td>
          <td>${escapeHtml(item.phone || "—")}</td>
          <td>${customersForMedicalRep(item.id).length}</td>
          <td>
            <div class="medical-rep-actions">
              <button class="table-icon-button" type="button" data-view-medical-rep="${item.id}" title="View" aria-label="View ${escapeHtml(item.name)}">${iconSvg("eye")}</button>
              <button class="table-icon-button" type="button" data-edit-medical-rep="${item.id}" title="Edit" aria-label="Edit ${escapeHtml(item.name)}">${iconSvg("pencilLine")}</button>
              <button class="table-icon-button danger" type="button" data-delete-medical-rep="${item.id}" title="Delete" aria-label="Delete ${escapeHtml(item.name)}">${iconSvg("trash")}</button>
            </div>
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No medical reps match this search.", 5);

  elements.medicalRepTable.querySelectorAll("[data-view-medical-rep]").forEach((button) => {
    button.addEventListener("click", () => openMedicalRepDetails(button.dataset.viewMedicalRep));
  });
  elements.medicalRepTable.querySelectorAll("[data-edit-medical-rep]").forEach((button) => {
    button.addEventListener("click", () => editMedicalRep(button.dataset.editMedicalRep, button));
  });
  elements.medicalRepTable.querySelectorAll("[data-delete-medical-rep]").forEach((button) => {
    button.addEventListener("click", () => deleteMedicalRep(button.dataset.deleteMedicalRep));
  });

  if (medicalRepDetailsOpen && medicalRep) renderMedicalRepDetail(medicalRep);
}

function renderMedicalRepCustomerChoices() {
  const container = document.getElementById("medicalRepCustomerChoices");
  if (!container) return;
  const selectedId = getValue("medicalRepId");
  container.innerHTML = state.customers.length
    ? [...state.customers].sort((a, b) => a.name.localeCompare(b.name)).map((customer) => {
        const assignedRep = state.medicalReps.find((medicalRep) => medicalRep.id === customer.medicalRepId);
        const checked = Boolean(selectedId) && customer.medicalRepId === selectedId;
        const assignment = assignedRep && assignedRep.id !== selectedId ? ` — ${assignedRep.name}` : "";
        return AlnawaaI18n.html`
          <label class="customer-assignment-option">
            <input type="checkbox" value="${customer.id}" data-medical-rep-customer ${checked ? "checked" : ""}>
            <span><strong>${escapeHtml(customer.name)}</strong>${escapeHtml(assignment)}</span>
          </label>
        `;
      }).join("")
    : AlnawaaI18n.html`<div class="empty-state">No existing customers are available.</div>`;
}

function renderMedicalRepDetail(medicalRep) {
  const assignedCustomers = customersForMedicalRep(medicalRep.id);
  const availableCustomers = state.customers.filter((customer) => customer.medicalRepId !== medicalRep.id);
  const transferTargets = state.medicalReps.filter((item) => item.id !== medicalRep.id);
  elements.medicalRepDetail.innerHTML = AlnawaaI18n.html`
    <div class="partner-details-toolbar medical-rep-detail-header">
      <div>
        <h3>${escapeHtml(medicalRep.name)}</h3>
        <span class="subtle">${medicalRep.territory ? escapeHtml(medicalRep.territory) : ui("No territory specified")}</span>
      </div>
      <div class="medical-rep-actions">
        <button class="table-icon-button" type="button" data-detail-edit-medical-rep title="Edit" aria-label="Edit ${escapeHtml(medicalRep.name)}">${iconSvg("pencilLine")}</button>
        <button class="table-icon-button danger" type="button" data-detail-delete-medical-rep title="Delete" aria-label="Delete ${escapeHtml(medicalRep.name)}">${iconSvg("trash")}</button>
      </div>
    </div>
    <div class="report-cards medical-rep-summary">
      ${reportCard(["Phone", medicalRep.phone || "—"])}
      ${reportCard(["Area / Territory", medicalRep.territory || "—"])}
      ${reportCard(["Total assigned customers", assignedCustomers.length])}
    </div>
    <section class="medical-rep-assignment-panel">
      <div class="partner-link-toolbar">
        <div>
          <h4>Assigned customers</h4>
          <span class="subtle">Assign, remove, or transfer existing customers.</span>
        </div>
      </div>
      <form id="medicalRepQuickAssignForm" class="medical-rep-quick-assign">
        <label>
          <select id="medicalRepQuickAssignCustomer" aria-label="Assign customer" ${availableCustomers.length ? "" : "disabled"}>
            ${availableCustomers.length ? availableCustomers.map((customer) => {
              const currentRep = state.medicalReps.find((item) => item.id === customer.medicalRepId);
              return optionMarkup(customer.id, `${customer.name}${currentRep ? ` — ${currentRep.name}` : ""}`);
            }).join("") : AlnawaaI18n.html`<option value="">No customers available</option>`}
          </select>
        </label>
        <button class="button primary" type="submit" ${availableCustomers.length ? "" : "disabled"}>Assign customer</button>
      </form>
      <div class="table-wrap medical-rep-customers-table">
        <table>
          <thead><tr><th>Customer</th><th>Phone</th><th>Address</th><th>Actions</th></tr></thead>
          <tbody>
            ${assignedCustomers.length ? assignedCustomers.map((customer) => AlnawaaI18n.html`
              <tr>
                <td><strong>${escapeHtml(customer.name)}</strong></td>
                <td>${escapeHtml(customer.phone || "—")}</td>
                <td>${escapeHtml(customer.address || "—")}</td>
                <td>
                  <div class="medical-rep-customer-actions">
                    <button class="mini-button danger" type="button" data-remove-medical-rep-customer="${customer.id}">Remove</button>
                    <select aria-label="Transfer ${escapeHtml(customer.name)}" data-transfer-target="${customer.id}" ${transferTargets.length ? "" : "disabled"}>
                      ${transferTargets.length ? AlnawaaI18n.html`<option value="">Transfer to…</option>${transferTargets.map((target) => optionMarkup(target.id, target.name)).join("")}` : AlnawaaI18n.html`<option value="">No other reps</option>`}
                    </select>
                    <button class="mini-button" type="button" data-transfer-medical-rep-customer="${customer.id}" ${transferTargets.length ? "" : "disabled"}>Transfer</button>
                  </div>
                </td>
              </tr>
            `).join("") : emptyTableRow("No customers assigned to this medical rep.", 4)}
          </tbody>
        </table>
      </div>
    </section>
  `;

  elements.medicalRepDetail.querySelector("[data-detail-edit-medical-rep]")?.addEventListener("click", () => editMedicalRep(medicalRep.id, document.activeElement));
  elements.medicalRepDetail.querySelector("[data-detail-delete-medical-rep]")?.addEventListener("click", () => deleteMedicalRep(medicalRep.id));
  elements.medicalRepDetail.querySelector("#medicalRepQuickAssignForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const customerId = getValue("medicalRepQuickAssignCustomer");
    if (customerId) await assignCustomerToMedicalRep(medicalRep.id, customerId);
  });
  elements.medicalRepDetail.querySelectorAll("[data-remove-medical-rep-customer]").forEach((button) => {
    button.addEventListener("click", () => removeCustomerFromMedicalRep(medicalRep.id, button.dataset.removeMedicalRepCustomer));
  });
  elements.medicalRepDetail.querySelectorAll("[data-transfer-medical-rep-customer]").forEach((button) => {
    button.addEventListener("click", () => {
      const customerId = button.dataset.transferMedicalRepCustomer;
      const targetId = elements.medicalRepDetail.querySelector(`[data-transfer-target="${customerId}"]`)?.value;
      if (!targetId) return toast("Choose a destination medical rep.");
      transferCustomerToMedicalRep(customerId, targetId);
    });
  });
}

function renderUsers() {
  const term = getSearchTerm();
  const users = state.users.filter((user) => matchesSearch([user.name, user.role, user.email, user.status], term));
  elements.userTable.innerHTML = users.length
    ? users.map((user) => `
        <tr>
          <td><strong>${escapeHtml(user.name)}</strong></td>
          <td>${ui(user.role)}</td>
          <td>${escapeHtml(user.email)}</td>
          <td>${pill(user.status, user.status === "Active" ? "success" : "warning")}</td>
          <td>
            ${
              user.id === currentUser.id
                ? pill("Current user", "success")
                : AlnawaaI18n.html`<button class="mini-button danger" type="button" data-delete-user="${user.id}">Delete</button>`
            }
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No users match this search.", 5);

  elements.userTable.querySelectorAll("[data-delete-user]").forEach((button) => {
    button.addEventListener("click", () => deleteUser(button.dataset.deleteUser));
  });
}

/** @typedef {"unauthorized" | "incomplete" | "unavailable" | "ready"} FinancialCoverageStatus */

/** @param {...string} keys @returns {FinancialCoverageStatus} */
function financialStatus(...keys) {
  /** @type {FinancialCoverageStatus[]} */
  const values = keys.map(key => {
    const status = state?.financialCoverage?.[key];
    return status === "ready" || status === "unauthorized" || status === "incomplete" ? status : "unavailable";
  });
  /** @type {FinancialCoverageStatus[]} */
  const restrictions = ["unauthorized", "incomplete", "unavailable"];
  return restrictions.find(status => values.includes(status)) ?? "ready";
}

/** @param {FinancialCoverageStatus} status */
function financialStatusLabel(status) {
  return t({unauthorized:"financial.unauthorized", incomplete:"financial.incomplete", unavailable:"Not available", ready:"Not available"}[status]);
}

/** @param {number|string} value @param {...string} keys */
function financialValue(value, ...keys) {
  const status = financialStatus(...keys);
  return status === "ready" ? formatMoney(value) : financialStatusLabel(status);
}

function renderReports() {
  const { from, to, customerId, supplierId } = reportFilters();
  const sales = (financialStatus("reportSales") === "ready" ? state.sales : []).filter((sale) => inDateRange(sale.date, from, to) && (!customerId || sale.customerId === customerId));
  const purchases = state.purchases.filter((purchase) => inDateRange(purchase.date, from, to) && (!supplierId || purchase.supplierId === supplierId));
  const expenses = state.expenses.filter((expense) => inDateRange(expense.date, from, to));
  const salaries = state.salaryPayments.filter((salary) => inDateRange(salary.date, from, to));
  const withdrawals = state.withdrawals.filter((withdrawal) => inDateRange(withdrawal.date, from, to));
  /** @type {bigint} */
  const salesTotal = sales.reduce((sum, sale) => sum + profitUnits(sale.total), 0n);
  const purchaseTotal = purchases.reduce((sum, purchase) => sum + profitUnits(purchase.total), 0n);
  const operatingExpenses = expenses.filter(e => isOperatingExpense(e, salaries));
  const expenseTotal = operatingExpenses.reduce((sum, expense) => sum + profitUnits(expense.amount), 0n);
  const fixedExpenseTotal = operatingExpenses.filter(e => e.expense_type === "FIXED").reduce((sum, e) => sum + profitUnits(e.amount), 0n);
  const variableExpenseTotal = operatingExpenses.filter(e => e.expense_type === "VARIABLE").reduce((sum, e) => sum + profitUnits(e.amount), 0n);
  const salaryTotal = salaries.reduce((sum, salary) => sum + profitUnits(salary.netPaidAmount), 0n);
  const withdrawalTotal = withdrawals.reduce((sum, withdrawal) => sum + profitUnits(withdrawal.amount), 0n);
  const inventoryValue = state.medicines.reduce((sum, medicine) => sum + BigInt(medicine.stock ?? 0) * profitUnits(medicine.cost), 0n);
  /** @type {bigint} */
  const cogs = sales.reduce((sum, sale) => sum + saleItemCostTotal(sale), 0n);
  const grossProfit = salesTotal - cogs;
  const netProfit = calculateProfit(grossProfit, expenses, salaries);

  elements.financialReport.innerHTML = [
    ["Sales report", financialValue(presentProfitUnits(salesTotal), "reportSales")],
    ["Purchases report", financialValue(presentProfitUnits(purchaseTotal), "purchases")],
    ["Fixed Expenses total", financialValue(presentProfitUnits(fixedExpenseTotal), "expenses")],
    ["Variable Expenses total", financialValue(presentProfitUnits(variableExpenseTotal), "expenses")],
    ["Combined operating expense total", financialValue(presentProfitUnits(expenseTotal + salaryTotal), "expenses", "payroll")],
    ["Payroll report", financialValue(presentProfitUnits(salaryTotal), "payroll")],
    ["Withdrawal report", financialValue(presentProfitUnits(withdrawalTotal), "withdrawals")],
    ["Inventory value", financialValue(presentProfitUnits(inventoryValue), "inventory")],
    ["Gross profit", financialValue(presentProfitUnits(grossProfit), "reportSales", "saleCosts")],
    ["Profit and loss", financialValue(netProfit, "reportSales", "saleCosts", "expenses", "payroll")],
  ].map(reportCard).join("");

  const totalsByMedicine = {};
  for (const sale of sales) {
    for (const item of sale.items || []) totalsByMedicine[item.medicineId] = (totalsByMedicine[item.medicineId] || 0) + item.lineTotal;
  }
  const maxSale = Math.max(...Object.values(totalsByMedicine), 1);
  const bars = Object.entries(totalsByMedicine)
    .sort((a, b) => b[1] - a[1])
    .map(([medicineId, total]) => {
      const width = Math.max((total / maxSale) * 100, 4);
      return AlnawaaI18n.html`
        <div class="bar-row">
          <strong>${escapeHtml(medicineName(medicineId))}</strong>
          <div class="bar-track"><div class="bar-fill" style="width: ${width}%"></div></div>
          <span>${formatMoney(total)}</span>
        </div>
      `;
    });
  elements.salesBars.innerHTML = financialStatus("reportSales") !== "ready"
    ? `<div class="empty-state">${escapeHtml(financialStatusLabel(financialStatus("reportSales")))}</div>`
    : bars.length ? bars.join("") : AlnawaaI18n.html`<div class="empty-state">No sales data yet.</div>`;

  const expiring = [...state.medicines].filter((medicine) => daysUntil(medicine.expiry) <= 180).sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry));
  elements.expiryReport.innerHTML = expiring.length
    ? expiring.map((medicine) => `
        <tr>
          <td>${escapeHtml(medicine.name)}</td>
          <td>${escapeHtml(medicine.batch)}</td>
          <td>${daysUntil(medicine.expiry)}</td>
          <td>${financialValue(medicine.stock * medicine.cost, "inventory")}</td>
        </tr>
      `).join("")
    : emptyTableRow("No batches expiring in the next 180 days.", 4);

  renderBonusReport();
}

function bonusReportRecords() {
  if (financialStatus("reportSales") !== "ready") return [];
  const records = [];
  for (const sale of state.sales || []) {
    (sale.bonusItems || []).forEach((bonus, bonusIndex) => {
      records.push({ sale, bonus, bonusIndex });
    });
  }
  return records;
}

function filteredBonusReportRecords() {
  const customerId = getValue("bonusReportCustomer");
  const medicineId = getValue("bonusReportProduct");
  const from = getValue("bonusReportDateFrom");
  const to = getValue("bonusReportDateTo");
  return bonusReportRecords()
    .filter(({ sale, bonus }) => (
      (!customerId || sale.customerId === customerId)
      && (!medicineId || bonus.medicineId === medicineId)
      && inDateRange(sale.date, from, to)
    ))
    .sort((left, right) => right.sale.date.localeCompare(left.sale.date)
      || right.sale.invoiceNumber.localeCompare(left.sale.invoiceNumber)
      || left.bonusIndex - right.bonusIndex);
}

function renderBonusReport() {
  if (!elements.bonusReportTable || !elements.bonusReportTotal) return;
  const status = financialStatus("reportSales");
  if (status !== "ready") {
    const label = financialStatusLabel(status);
    elements.bonusReportTotal.textContent = label;
    elements.bonusReportTable.innerHTML = emptyTableRow(label, 6);
    return;
  }
  const records = filteredBonusReportRecords();
  const total = records.reduce((sum, { bonus }) => sum + Number(bonus.quantity || 0), 0);
  AlnawaaI18n.setText(elements.bonusReportTotal, total === 1 ? AlnawaaI18n.msg`${total} unit` : AlnawaaI18n.msg`${total} units`);
  elements.bonusReportTable.innerHTML = records.length
    ? records.map(({ sale, bonus, bonusIndex }) => AlnawaaI18n.html`
        <tr>
          <td>${escapeHtml(customerName(sale.customerId))}</td>
          <td>${escapeHtml(bonus.name || medicineName(bonus.medicineId))}</td>
          <td>${escapeHtml(sale.invoiceNumber)}</td>
          <td>${formatDate(sale.date)}</td>
          <td>${Number(bonus.quantity || 0)}</td>
          <td>
            <div class="bonus-report-actions">
              <button class="table-icon-button" type="button" data-edit-bonus-sale="${escapeHtml(sale.id)}" data-bonus-index="${bonusIndex}" title="Edit" aria-label="Edit">
                ${iconSvg("pen")}
              </button>
              <button class="table-icon-button danger" type="button" data-delete-bonus-sale="${escapeHtml(sale.id)}" data-bonus-index="${bonusIndex}" title="Delete" aria-label="Delete">
                ${iconSvg("trash")}
              </button>
            </div>
          </td>
        </tr>
      `).join("")
    : emptyTableRow("No bonus records match the selected filters.", 6);

  elements.bonusReportTable.querySelectorAll("[data-edit-bonus-sale]").forEach((button) => {
    button.addEventListener("click", () => openBonusReportEditor(button.dataset.editBonusSale, Number(button.dataset.bonusIndex)));
  });
  elements.bonusReportTable.querySelectorAll("[data-delete-bonus-sale]").forEach((button) => {
    button.addEventListener("click", () => deleteBonusReportRecord(button.dataset.deleteBonusSale, Number(button.dataset.bonusIndex)));
  });
}

function clearBonusReportFilters() {
  ["bonusReportCustomer", "bonusReportProduct", "bonusReportDateFrom", "bonusReportDateTo"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  renderBonusReport();
}

function bonusReportRecord(saleId, bonusIndex) {
  const sale = state.sales.find((item) => item.id === saleId);
  const bonus = sale?.bonusItems?.[bonusIndex];
  return sale && bonus ? { sale, bonus, bonusIndex } : null;
}

function openBonusReportEditor(saleId, bonusIndex) {
  const record = bonusReportRecord(saleId, bonusIndex);
  if (!record) return toast("Bonus record not found.");
  editingBonusRecord = { saleId, bonusIndex };
  const invoiceOptions = state.sales.map((sale) => optionMarkup(
    sale.id,
    `${sale.invoiceNumber} — ${customerName(sale.customerId)} — ${formatDate(sale.date)}`,
  )).join("");
  setSelectOptions("bonusEditInvoice", invoiceOptions);
  document.getElementById("bonusEditInvoice").value = saleId;
  document.getElementById("bonusEditCustomer").value = record.sale.customerId;
  document.getElementById("bonusEditProduct").value = record.bonus.medicineId;
  document.getElementById("bonusEditDate").value = record.sale.date;
  document.getElementById("bonusEditQuantity").value = record.bonus.quantity;
  elements.bonusReportEditDialog.showModal();
}

function syncBonusEditorFromInvoice() {
  const sale = state.sales.find((item) => item.id === getValue("bonusEditInvoice"));
  if (!sale) return;
  document.getElementById("bonusEditCustomer").value = sale.customerId;
  document.getElementById("bonusEditDate").value = sale.date;
}

function closeBonusReportEditor() {
  editingBonusRecord = null;
  if (elements.bonusReportEditDialog.open) elements.bonusReportEditDialog.close();
}

async function saveBonusReportEdit(event) {
  event.preventDefault();
  if (!editingBonusRecord) return;
  const { saleId, bonusIndex } = editingBonusRecord;
  try {
    await api(`/api/sales/${encodeURIComponent(saleId)}/bonus-items/${bonusIndex}`, {
      method: "PUT",
      body: {
        customerId: getValue("bonusEditCustomer"),
        medicineId: getValue("bonusEditProduct"),
        invoiceId: getValue("bonusEditInvoice"),
        date: getValue("bonusEditDate"),
        quantity: getNumber("bonusEditQuantity"),
      },
    });
    closeBonusReportEditor();
    await reloadData();
    toast("Invoice bonus updated.");
  } catch (error) {
    toastError(error);
  }
}

async function deleteBonusReportRecord(saleId, bonusIndex) {
  const localizedActionKey = "deleteBonusReportRecord" + ':' + JSON.stringify([saleId, bonusIndex]);
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const record = bonusReportRecord(saleId, bonusIndex);
    if (!record) return toast("Bonus record not found.");
    if (!(await localizedDialogs.confirm(AlnawaaI18n.msg`Delete ${record.bonus.quantity} bonus unit(s) of ${record.bonus.name} from ${record.sale.invoiceNumber}?`))) return;
    if (!sameActionSession()) return;
    try {
      await api(`/api/sales/${encodeURIComponent(saleId)}/bonus-items/${bonusIndex}`, { method: "DELETE" });
      await reloadData();
      toast("Invoice bonus deleted and stock restored.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

function reportCard([label, value]) {
  return `
    <article class="report-card">
      <span class="report-card-icon">${iconSvg("reports")}</span>
      <div>
        <span>${ui(label)}</span>
        <strong>${value?.kind === "uiMessage" ? ui(value) : `<bdi dir="auto">${escapeHtml(value)}</bdi>`}</strong>
      </div>
    </article>
  `;
}

function renderAccounting() {
  const receivables = customerBalances().reduce((sum, item) => sum + item.balance, 0);
  const payables = supplierBalances().reduce((sum, item) => sum + item.balance, 0);
  const salesTotal = state.sales.reduce((sum, sale) => sum + sale.total, 0);
  const paidSales = state.sales.filter((sale) => sale.paymentStatus === "Paid").reduce((sum, sale) => sum + sale.total, 0);
  const partialSales = state.sales.filter((sale) => sale.paymentStatus === "Partially Paid").reduce((sum, sale) => sum + sale.total, 0);
  const unpaidSales = state.sales.filter((sale) => sale.paymentStatus === "Unpaid").reduce((sum, sale) => sum + sale.total, 0);
  const purchasesTotal = state.purchases.reduce((sum, purchase) => sum + purchase.total, 0);
  const cashBankTotal = state.bankAccounts.reduce((sum, account) => sum + account.currentBalance, 0);
  elements.accountingSummary.innerHTML = [
    ["Total sales", financialValue(salesTotal, "sales")],
    ["Paid sales", financialValue(paidSales, "sales")],
    ["Unpaid sales", financialValue(unpaidSales, "sales")],
    ["Partially paid sales", financialValue(partialSales, "sales")],
    ["Accounts receivable", financialValue(receivables, "receivables")],
    ["Total purchases", financialValue(purchasesTotal, "purchases")],
    ["Accounts payable", financialValue(payables, "payables")],
    ["Cash + bank", financialValue(cashBankTotal, "banking")],
  ].map(reportCard).join("");

  const customerRows = customerBalances();
  elements.customerBalanceTable.innerHTML = financialStatus("receivables") !== "ready"
    ? emptyTableRow(financialStatusLabel(financialStatus("receivables")), 6)
    : customerRows.length
    ? customerRows.map((row) => `
        <tr>
          <td>${escapeHtml(row.customerName)}</td>
          <td>${formatMoney(row.totalInvoices)}</td>
          <td>${formatMoney(row.totalPaid)}</td>
          <td>${formatMoney(row.balance)}</td>
          <td>${row.unpaidCount}</td>
          <td>${row.partialCount}</td>
        </tr>
      `).join("")
    : emptyTableRow("No customer balances yet.", 6);

  const supplierRows = supplierBalances();
  elements.supplierBalanceTable.innerHTML = financialStatus("payables") !== "ready"
    ? emptyTableRow(financialStatusLabel(financialStatus("payables")), 4)
    : supplierRows.length
    ? supplierRows.map((row) => `
        <tr>
          <td>${escapeHtml(row.supplierName)}</td>
          <td>${formatMoney(row.totalPurchases)}</td>
          <td>${formatMoney(row.totalPaid)}</td>
          <td>${formatMoney(row.balance)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No supplier balances yet.", 4);

  const transactions = [...state.accountTransactions].filter((item) => !item.reversed).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  elements.transactionTable.innerHTML = transactions.length
    ? transactions.map((txn) => `
        <tr>
          <td>${formatDate(txn.date)}</td>
          <td>${escapeHtml(txn.accountName)}</td>
          <td>${escapeHtml(txn.description)}</td>
          <td>${formatMoney(txn.amount)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No account transactions yet.", 4);
}

function renderExpenses() {
  const expenses = state.expenses.filter(e => isOperatingExpense(e, state.salaryPayments)).sort((a, b) => b.date.localeCompare(a.date));
  const generalExpenses = expenses.filter(e => e.expense_type === "FIXED");
  const vendorExpenses = expenses.filter(e => e.expense_type === "VARIABLE");
  const sum = rows => rows.reduce((total, row) => total + profitUnits(row.amount), 0n);
  const fixed = sum(generalExpenses), variable = sum(vendorExpenses);
  const payroll = state.salaryPayments.reduce((total, row) => total + profitUnits(row.netPaidAmount), 0n);
  document.getElementById("expenseSummary").innerHTML = [
    ["Fixed Expenses total", financialValue(presentProfitUnits(fixed), "expenses")],
    ["Variable Expenses total", financialValue(presentProfitUnits(variable), "expenses")],
    ["Payroll total", financialValue(presentProfitUnits(payroll), "payroll")],
    ["Combined operating expense total", financialValue(presentProfitUnits(sum(expenses) + payroll), "expenses", "payroll")],
  ].map(reportCard).join("") + (expenses.some(e => !e.expense_type) ? `<p role="status">Unclassified expenses require review; they remain included in profit.</p>` : "");

  elements.generalExpenseTable.innerHTML = generalExpenses.length
    ? generalExpenses.map((expense) => `
        <tr>
          <td>${formatDate(expense.date)}</td>
          <td>${escapeHtml(expense.vendorId ? vendorName(expense.vendorId) : "—")}</td>
          <td>${escapeHtml(expenseDescription(expense))}</td>
          <td>${formatMoney(expense.amount)}</td>
          <td>${ui(expense.method || "")}</td>
          <td>${escapeHtml(expense.paidFromAccountName)}</td>
          <td>${escapeHtml(expense.notes || "")}</td>
          <td>${expenseActions(expense)}${expenseAccountingLink(expense)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No fixed expenses yet.", 8);

  elements.vendorExpenseTable.innerHTML = vendorExpenses.length
    ? vendorExpenses.map((expense) => `
        <tr>
          <td>${formatDate(expense.date)}</td>
          <td>${escapeHtml(vendorName(expense.vendorId))}</td>
          <td>${escapeHtml(expenseDescription(expense))}</td>
          <td>${formatMoney(expense.amount)}</td>
          <td>${ui(expense.method || "")}</td>
          <td>${escapeHtml(expense.paidFromAccountName)}</td>
          <td>${escapeHtml(expense.notes || "")}</td>
          <td>${expenseActions(expense)}${expenseAccountingLink(expense)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No variable expenses yet.", 8);

  document.querySelectorAll("[data-delete-expense]").forEach((button) => {
    button.addEventListener("click", () => deleteExpense(button.dataset.deleteExpense));
  });
  document.querySelectorAll("[data-edit-expense]").forEach((button) => {
    button.addEventListener("click", () => editExpense(button.dataset.editExpense));
  });
}

/** @param {{id:string,source?:string}} expense */
function expenseAccountingLink(expense) {
  if (!canUseFeature("accounting") || isSalaryLinkedExpense(expense)) return "";
  return postedAccountingLink("expenses", "documents", expense.id, "Posted expense accounting");
}

function canManageExpenseActions() {
  return state.permissions?.includes("all") || state.permissions?.includes("manageExpenses");
}

/** @param {{id:string,source?:string}} expense */
function isSalaryLinkedExpense(expense) {
  return expense.source === "salary" || state.salaryPayments.some((/** @type {{expenseId:string}} */ payment) => payment.expenseId === expense.id);
}

function expenseActions(expense) {
  if (!canManageExpenseActions()) return "";
  if (expense.accountingLocked) return postedAccountingLink("expenses", "documents", expense.id, "Edit via accounting correction")
    + postedAccountingLink("expenses", "documents", expense.id, "Void via accounting reversal");
  const salaryLinked = isSalaryLinkedExpense(expense);
  return AlnawaaI18n.html`<div class="table-actions expense-actions">
    <button class="table-icon-button expense-icon-action" type="button" data-edit-expense="${expense.id}" ${salaryLinked ? 'disabled' : ''} title="${salaryLinked ? 'Correct salary through Payroll' : 'Edit expense'}" aria-label="Edit ${escapeHtml(expense.expenseNumber)}">${iconSvg("pencilLine")}</button>
    <button class="table-icon-button expense-icon-action danger" type="button" data-delete-expense="${expense.id}" title="Delete expense" aria-label="Delete ${escapeHtml(expense.expenseNumber)}">${iconSvg("trash")}</button>
  </div>`;
}

function resetExpenseEdit(vendor) {
  const prefix = vendor ? "vendorExpense" : "expense";
  if (vendor) editingVendorExpenseId = null; else editingGeneralExpenseId = null;
  document.getElementById(`${prefix}Form`).reset();
  document.getElementById(`${prefix}EditReason`).required = false;
  if (vendor) document.getElementById("vendorExpenseVendorId").value = "";
  document.getElementById(vendor ? "cancelVendorExpenseEdit" : "cancelExpenseEdit").classList.add("hidden");
  AlnawaaI18n.setText(document.querySelector(`#${prefix}Form button[type="submit"]`), vendor ? "Save variable expense" : "Save fixed expense");
  setDefaultFormValues();
}

function editExpense(id) {
  const expense = state.expenses.find(e => e.id === id);
  if (!expense || !canManageExpenseActions() || expense.source === "salary" || state.salaryPayments.some(s => s.expenseId === id)) return;
  const vendor = expense.expense_type === "VARIABLE", prefix = vendor ? "vendorExpense" : "expense";
  document.getElementById(prefix + "EditReason").required = true;
  document.getElementById(prefix + "Type").value = expense.expense_type;
  if (vendor) editingVendorExpenseId = id; else editingGeneralExpenseId = id;
  for (const [field, value] of Object.entries({ Date: expense.date, Description: expenseDescription(expense), Amount: expense.amount,
    Method: expense.method || "Cash", Account: expense.paidFromAccountId, Notes: expense.notes || "" })) {
    document.getElementById(prefix + field).value = value;
  }
  if (!vendor) document.getElementById("expenseVendorId").value = expense.vendorId || "";
  if (vendor) {
    document.getElementById("vendorExpenseVendorId").value = expense.vendorId;
    document.getElementById("vendorExpenseVendorSearch").value = vendorName(expense.vendorId);
  }
  document.getElementById(vendor ? "cancelVendorExpenseEdit" : "cancelExpenseEdit").classList.remove("hidden");
  AlnawaaI18n.setText(document.querySelector(`#${prefix}Form button[type="submit"]`), "Save changes");
  document.getElementById(`${prefix}Form`).scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById(prefix + "Description").focus({ preventScroll: true });
}

function renderPartners() {
  if (!elements.partnerCards) return;
  const allPartners = state.partners || [];
  const term = String(getValue("partnerSearch") || (activeView === "partners" ? getSearchTerm() : "")).toLowerCase();
  const partners = [...allPartners]
    .filter((partner) => {
      const links = partnerProductLinks(partner.id);
      return matchesSearch([partner.name, ...links.map((link) => partnerMedicineLabel(link.medicineId))], term);
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  if (selectedPartnerId && !allPartners.some((partner) => partner.id === selectedPartnerId)) {
    selectedPartnerId = "";
    editingPartnerLinkId = null;
    partnerDetailsOpen = false;
  }
  document.getElementById("partnerFormPanel")?.classList.toggle("hidden", !partnerFormOpen);
  elements.partnersListView?.classList.toggle("hidden", partnerDetailsOpen);
  elements.partnerDetailsView?.classList.toggle("hidden", !partnerDetailsOpen);

  elements.partnerCards.innerHTML = partners.length
    ? partners.map((partner) => {
        const links = partnerProductLinks(partner.id);
        const summary = partnerShareSummary(partner.id);
        const productCount = links.length;
        return AlnawaaI18n.html`
          <article class="partner-list-row">
            <div class="partner-list-name">
              <strong>${escapeHtml(partner.name)}</strong>
            </div>
            <div class="partner-list-metric">
              <span>Linked Products</span>
              <strong>${productCount}</strong>
            </div>
            <div class="partner-list-metric">
              <span>Partner Share</span>
              <strong>${financialValue(summary.share, "partnerSales", "saleCosts")}</strong>
            </div>
            <div class="partner-list-actions">
              <button class="mini-button" type="button" data-open-partner="${escapeHtml(partner.id)}">View</button>
              <button class="mini-button" type="button" data-edit-partner="${escapeHtml(partner.id)}">Edit</button>
              <button class="mini-button danger" type="button" data-delete-partner="${escapeHtml(partner.id)}">Delete</button>
            </div>
          </article>
        `;
      }).join("")
    : AlnawaaI18n.html`<div class="empty-state">No partners match this search.</div>`;

  elements.partnerCards.querySelectorAll("[data-open-partner]").forEach((button) => {
    button.addEventListener("click", () => selectPartner(button.dataset.openPartner));
  });
  elements.partnerCards.querySelectorAll("[data-edit-partner]").forEach((button) => {
    button.addEventListener("click", () => editPartner(button.dataset.editPartner));
  });
  elements.partnerCards.querySelectorAll("[data-delete-partner]").forEach((button) => {
    button.addEventListener("click", () => deletePartner(button.dataset.deletePartner));
  });

  if (partnerDetailsOpen) renderPartnerDetail();
}

function renderPartnerDetail() {
  if (!elements.partnerDetail) return;
  const partner = findPartner(selectedPartnerId);
  if (!partner) {
    elements.partnerDetail.innerHTML = AlnawaaI18n.html`<div class="empty-state">Select a partner to assign products and review profit sharing.</div>`;
    return;
  }

  const detailsTitle = document.getElementById("partnerDetailsTitle");
  const detailsSubtitle = document.getElementById("partnerDetailsSubtitle");
  if (detailsTitle) AlnawaaI18n.setText(detailsTitle, "Partner Details");
  if (detailsSubtitle) detailsSubtitle.textContent = partner.name;

  const links = partnerProductLinks(partner.id);
  const editingLink = links.find((link) => link.id === editingPartnerLinkId) || null;
  if (!editingLink) editingPartnerLinkId = null;
  const summary = partnerShareSummary(partner.id);
  const linkRows = links.length
    ? links.map((link) => {
        const medicine = findMedicine(link.medicineId);
        const performance = partnerProductPerformance(link);
        return AlnawaaI18n.html`
          <tr>
            <td><strong>${escapeHtml(medicine?.name || "Unknown medicine")}</strong></td>
            <td>${escapeHtml(medicine?.batch || "N/A")}</td>
            <td>${formatPartnerPercentage(link.percentage)}</td>
            <td>${financialStatus("partnerSales") === "ready" ? performance.units : financialStatusLabel(financialStatus("partnerSales"))}</td>
            <td>${financialValue(performance.revenue, "partnerSales")}</td>
            <td>${financialValue(performance.cogs, "partnerSales", "saleCosts")}</td>
            <td>${financialValue(performance.grossProfit, "partnerSales", "saleCosts")}</td>
            <td><strong>${financialValue(performance.share, "partnerSales", "saleCosts")}</strong></td>
            <td>
              <div class="table-actions">
                <button class="mini-button" type="button" data-edit-partner-link="${escapeHtml(link.id)}">Edit</button>
                <button class="mini-button danger" type="button" data-delete-partner-link="${escapeHtml(link.id)}">Remove</button>
              </div>
            </td>
          </tr>
        `;
      }).join("")
    : emptyTableRow("No products linked to this partner yet.", 9);
  const medicineOptions = partnerLinkMedicineOptions(links, editingLink);
  const hasMedicineOption = (state.medicines || []).some((medicine) => !links.some((link) => link.id !== editingLink?.id && link.medicineId === medicine.id));

  elements.partnerDetail.innerHTML = AlnawaaI18n.html`
    <div class="partner-summary report-cards">
      ${reportCard([t("Linked Products"), String(links.length)])}
      ${reportCard([t("Linked product sales"), financialValue(summary.revenue, "partnerSales")])}
      ${reportCard([t("Gross Profit"), financialValue(summary.grossProfit, "partnerSales", "saleCosts")])}
      ${reportCard([t("Partner Share"), financialValue(summary.share, "partnerSales", "saleCosts")])}
    </div>
    <section class="partner-link-editor">
      <div class="partner-link-toolbar">
        <div>
          <h4>Linked Products</h4>
          <span class="subtle">Products and profit-sharing performance for this partner.</span>
        </div>
        <button class="button primary" id="openPartnerLinkForm" type="button" ${!hasMedicineOption && !editingLink ? "disabled" : ""}>+ Link Product</button>
      </div>
      <form id="partnerProductLinkForm" class="form-grid partner-link-form${partnerLinkFormOpen ? "" : " hidden"}">
        <input id="partnerProductLinkId" type="hidden" value="${escapeHtml(editingLink?.id || "")}">
        <label>
          Medicine batch
          <select id="partnerProductMedicine" required ${hasMedicineOption ? "" : "disabled"}>
            <option value="">Choose a medicine batch</option>
            ${medicineOptions}
          </select>
        </label>
        <label>
          Percentage of gross profit
          <input id="partnerProductPercentage" type="number" min="0.01" max="100" step="0.01" required value="${editingLink ? escapeHtml(String(editingLink.percentage)) : ""}" placeholder="e.g. 25">
        </label>
        <p class="form-help full-span">Partner share = positive gross profit × percentage. A loss-making product sale creates no share due.</p>
        <div class="button-row full-span">
          <button class="button primary" type="submit" ${hasMedicineOption ? "" : "disabled"}>${t(editingLink ? "Update link" : "Add product link")}</button>
          <button class="button ghost" id="cancelPartnerLinkForm" type="button">Cancel</button>
        </div>
      </form>
    </section>
    <div class="table-wrap partner-links-table">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Batch</th>
            <th>Agreement %</th>
            <th>Units Sold</th>
            <th>Sales</th>
            <th>COGS</th>
            <th>${t("Gross Profit")}</th>
            <th>${t("Partner Share")}</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${linkRows}</tbody>
      </table>
    </div>
  `;

  elements.partnerDetail.querySelector("#openPartnerLinkForm")?.addEventListener("click", () => {
    partnerLinkFormOpen = true;
    renderPartnerDetail();
  });
  elements.partnerDetail.querySelector("#partnerProductLinkForm")?.addEventListener("submit", savePartnerProductLink);
  elements.partnerDetail.querySelector("#cancelPartnerLinkForm")?.addEventListener("click", () => {
    editingPartnerLinkId = null;
    partnerLinkFormOpen = false;
    renderPartnerDetail();
  });
  elements.partnerDetail.querySelectorAll("[data-edit-partner-link]").forEach((button) => {
    button.addEventListener("click", () => {
      editingPartnerLinkId = button.dataset.editPartnerLink;
      partnerLinkFormOpen = true;
      renderPartnerDetail();
    });
  });
  elements.partnerDetail.querySelectorAll("[data-delete-partner-link]").forEach((button) => {
    button.addEventListener("click", () => deletePartnerProductLink(button.dataset.deletePartnerLink));
  });
}

function renderPayroll() {
  const salaries = [...state.salaryPayments].sort((a, b) => b.date.localeCompare(a.date));
  elements.salaryTable.innerHTML = salaries.length
    ? salaries.map((salary) => AlnawaaI18n.html`
        <tr>
          <td>${formatDate(salary.date)}</td>
          <td>${escapeHtml(salary.employeeName)}</td>
          <td>${escapeHtml(salary.month)}</td>
          <td>${formatMoney(salary.netPaidAmount)}</td>
          <td>${escapeHtml(salary.paidFromAccountName)}</td>
          <td><button class="mini-button danger" type="button" data-delete-salary="${salary.id}">Delete</button></td>
        </tr>
      `).join("")
    : emptyTableRow("No salary payments yet.", 6);

  elements.salaryTable.querySelectorAll("[data-delete-salary]").forEach((button) => {
    button.addEventListener("click", () => deleteSalary(button.dataset.deleteSalary));
  });
}

function renderBanking() {
  elements.bankAccountCards.innerHTML = state.bankAccounts.length
    ? state.bankAccounts.map((account) => AlnawaaI18n.html`
        <article class="entity-card bank-account-card">
          ${
            isBankAccountEditable(account)
              ? `<button class="account-edit-icon" type="button" data-edit-bank-account="${account.id}" title="Edit financial values" aria-label="Edit financial values for ${escapeHtml(account.name)}">${iconSvg("pencilLine")}</button>`
              : ""
          }
          <strong>${escapeHtml(account.name)}</strong>
          <span>${ui(account.type)}</span>
          <div class="entity-meta">
            <span>Opening: ${formatMoney(account.openingBalance)}</span>
            <span>Deposits: ${formatMoney(account.totalDeposits)}</span>
            <span>Withdrawals: ${formatMoney(account.totalWithdrawals)}</span>
            <span>Current: ${formatMoney(account.currentBalance)}</span>
          </div>
          <div class="entity-actions">
            ${canUseFeature("accounting") ? postedAccountingLink("cash", "mappings", account.id, "Posted cashbook") : ""}
            ${
              isProtectedAccount(account.id)
                ? AlnawaaI18n.html`<span class="subtle">Protected system account</span>`
                : AlnawaaI18n.html`<button class="mini-button danger" type="button" data-delete-bank-account="${account.id}">Delete</button>`
            }
          </div>
        </article>
      `).join("")
    : AlnawaaI18n.html`<div class="empty-state">No bank accounts configured.</div>`;

  elements.bankAccountCards.querySelectorAll("[data-delete-bank-account]").forEach((button) => {
    button.addEventListener("click", () => deleteBankAccount(button.dataset.deleteBankAccount));
  });
  elements.bankAccountCards.querySelectorAll("[data-edit-bank-account]").forEach((button) => {
    button.addEventListener("click", () => openBankAccountEditor(button.dataset.editBankAccount));
  });

  const withdrawals = [...state.withdrawals].sort((a, b) => b.date.localeCompare(a.date));
  elements.withdrawalTable.innerHTML = withdrawals.length
    ? withdrawals.map((withdrawal) => `
        <tr>
          <td>${formatDate(withdrawal.date)}</td>
          <td>${ui(withdrawal.type)}</td>
          <td>${formatMoney(withdrawal.amount)}</td>
          <td>${escapeHtml(withdrawal.accountName)}</td>
          <td>${escapeHtml(withdrawal.reason || withdrawal.notes || "")}</td>
          <td>${bankingHistoryActions("withdrawal", withdrawal)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No withdrawals yet.", 6);

  elements.withdrawalTable.querySelectorAll("[data-delete-withdrawal]").forEach((button) => {
    button.addEventListener("click", () => deleteWithdrawal(button.dataset.deleteWithdrawal));
  });

  const transfers = [...state.internalTransfers].sort((a, b) => b.date.localeCompare(a.date));
  elements.transferTable.innerHTML = transfers.length
    ? transfers.map((transfer) => `
        <tr>
          <td>${formatDate(transfer.date)}</td>
          <td>${escapeHtml(transfer.transferNumber)}</td>
          <td>${escapeHtml(transfer.fromAccountName)}</td>
          <td>${escapeHtml(transfer.toAccountName)}</td>
          <td>${formatMoney(transfer.amount)}</td>
          <td>${bankingHistoryActions("transfer", transfer)}</td>
        </tr>
      `).join("")
    : emptyTableRow("No transfers yet.", 6);

  elements.transferTable.querySelectorAll("[data-delete-transfer]").forEach((button) => {
    button.addEventListener("click", () => deleteInternalTransfer(button.dataset.deleteTransfer));
  });
  for (const kind of ["withdrawal", "transfer"]) {
    document.querySelectorAll(`[data-edit-${kind}]`).forEach(button => {
      button.addEventListener("click", () => editBankingRecord(kind, button.dataset[kind === "transfer" ? "editTransfer" : "editWithdrawal"]));
    });
  }
}

function canManageBankingHistory(kind) {
  return state.permissions?.includes("all") || state.permissions?.includes(kind === "withdrawal" ? "manageAccounting" : "manageBankAccounts");
}

function bankingHistoryActions(kind, record) {
  if (!canManageBankingHistory(kind)) return "";
  const label = escapeHtml(record.transferNumber || record.type || record.id);
  return AlnawaaI18n.html`<div class="table-actions banking-history-actions">
    <button class="table-icon-button banking-history-action" type="button" data-edit-${kind}="${record.id}" title="Edit ${kind}" aria-label="Edit ${label}">${iconSvg("pencilLine")}</button>
    <button class="table-icon-button banking-history-action danger" type="button" data-delete-${kind}="${record.id}" title="Delete ${kind}" aria-label="Delete ${label}">${iconSvg("trash")}</button>
  </div>`;
}

function resetBankingEdit(kind) {
  if (kind === "withdrawal") editingWithdrawalId = null; else editingTransferId = null;
  document.getElementById(kind + "Form").reset();
  document.getElementById(kind === "withdrawal" ? "cancelWithdrawalEdit" : "cancelTransferEdit").classList.add("hidden");
  AlnawaaI18n.setText(document.querySelector(`#${kind}Form button[type="submit"]`), `Save ${kind}`);
  setDefaultFormValues();
}

function editBankingRecord(kind, id) {
  if (!canManageBankingHistory(kind)) return;
  const record = (kind === "withdrawal" ? state.withdrawals : state.internalTransfers).find(item => item.id === id);
  if (!record) return;
  const fields = kind === "withdrawal"
    ? { Date: record.date, Amount: record.amount, Account: record.accountId, Type: record.type,
      By: record.withdrawnBy, Reason: record.reason, Notes: record.notes }
    : { Date: record.date, From: record.fromAccountId, To: record.toAccountId, Amount: record.amount, Notes: record.notes };
  for (const [field, value] of Object.entries(fields)) document.getElementById(kind + field).value = value ?? "";
  if (kind === "withdrawal") editingWithdrawalId = id; else editingTransferId = id;
  document.getElementById(kind === "withdrawal" ? "cancelWithdrawalEdit" : "cancelTransferEdit").classList.remove("hidden");
  AlnawaaI18n.setText(document.querySelector(`#${kind}Form button[type="submit"]`), "Save changes");
  document.getElementById(kind + "Form").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById(kind + "Amount").focus({ preventScroll: true });
}

function renderSettings() {
  const modules = [
    ["barcode", "Barcode", "Track SKU/barcode values on medicine and invoice records."],
    ["payments", "Payments", "Track payment receipts and customer balances."],
    ["delivery", "Delivery", "Generate customer receiving receipts."],
    ["accounting", "Accounting", "Track cashbox, banks, expenses, salaries, and profit."],
  ];

  elements.moduleGrid.innerHTML = modules.map(([key, title, description]) => AlnawaaI18n.html`
    <article class="module-card">
      <header>
        <div>
          <strong>${ui(title)}</strong>
          <span>${ui(description)}</span>
        </div>
        <label class="switch">
          <input type="checkbox" data-module="${key}" ${state.modules[key] ? "checked" : ""}>
          <span></span>
        </label>
      </header>
      ${pill(state.modules[key] ? t("Enabled") : t("Off"), state.modules[key] ? "success" : "warning")}
    </article>
  `).join("");

  elements.moduleGrid.querySelectorAll("[data-module]").forEach((input) => {
    input.addEventListener("change", () => updateModule(input.dataset.module, input.checked));
  });

  renderFeatureVisibility();

  elements.auditLog.innerHTML = state.auditLogs.length
    ? [...state.auditLogs].reverse().slice(0, 12).map((log) => AlnawaaI18n.html`
        <article class="audit-item">
          <div>
            <strong>${escapeHtml(log.action)}</strong>
            <span>${escapeHtml(log.detail)} by ${escapeHtml(log.userName)}</span>
          </div>
          <span>${formatDateTime(log.at)}</span>
        </article>
      `).join("")
    : AlnawaaI18n.html`<div class="empty-state">No audit activity yet.</div>`;
}

function renderFeatureVisibility() {
  if (!elements.featureVisibilityGrid) return;
  const roles = Object.keys(state.roleFeatureDefaults || {}).filter((role) => role !== "Admin");
  const configurableFeatures = (state.features || []).filter((feature) => !["dashboard", "settings"].includes(feature.key));
  elements.featureVisibilityGrid.innerHTML = roles.length
    ? roles.map((role) => {
        const allowed = new Set(state.roleFeatureDefaults[role] || []);
        const hidden = new Set(state.featureVisibility?.[role] || []);
        const featureToggles = configurableFeatures
          .filter((feature) => allowed.has(feature.key))
          .map((feature) => AlnawaaI18n.html`
            <label class="feature-toggle">
              <span>
                <strong>${ui(feature.label)}</strong>
                <small>${ui(hidden.has(feature.key) ? "Hidden" : "Visible")}</small>
              </span>
              <span class="switch">
                <input type="checkbox" data-feature-role="${role}" data-feature-key="${feature.key}" ${hidden.has(feature.key) ? "" : "checked"}>
                <span></span>
              </span>
            </label>
          `).join("");
        return `
          <article class="module-card feature-role-card">
            <header>
              <div>
                <strong>${ui(role)}</strong>
                <span>${ui("Hide ERP sections by role")}</span>
              </div>
            </header>
            <div class="feature-toggle-list">
              ${featureToggles || `<div class="empty-state">${t("No configurable features for this role.")}</div>`}
            </div>
          </article>
        `;
      }).join("")
    : `<div class="empty-state">${t("No configurable features for this role.")}</div>`;

  elements.featureVisibilityGrid.querySelectorAll("[data-feature-role]").forEach((input) => {
    input.addEventListener("change", () => updateFeatureVisibility(input.dataset.featureRole, input.dataset.featureKey, input.checked));
  });
}

async function saveMedicine(event) {
  event.preventDefault();
  if (!elements.medicineDialog.open || medicineEditor.saving || medicineEditor.confirmingDiscard) return;
  const id = getValue("medicineId");
  const payload = {
    name: getValue("medicineName"),
    sku: getValue("medicineSku"),
    category: getValue("medicineCategory"),
    batch: getValue("medicineBatch"),
    productionDate: getValue("medicineProduction"),
    supplierId: getValue("medicineSupplier"),
    location: getValue("medicineLocation"),
    stock: getNumber("medicineStock"),
    reorderLevel: getNumber("medicineReorder"),
    cost: getNumber("medicineCost"),
    price: getNumber("medicinePrice"),
    expiry: getValue("medicineExpiry"),
  };
  const path = id ? `/api/medicines/${encodeURIComponent(id)}` : "/api/medicines";
  const method = id ? "PUT" : "POST";
  const errorMessage = document.getElementById("medicineFormError");
  errorMessage.hidden = true;
  setMedicineSaving(true);
  try {
    await api(path, { method, body: payload });
  } catch (error) {
    setMedicineSaving(false);
    if (elements.medicineDialog.open) {
      AlnawaaI18n.setText(errorMessage, localizedError(error));
      errorMessage.hidden = false;
      errorMessage.focus();
    }
    return;
  }
  try {
    await reloadData();
    toast(id ? "Medicine updated." : "Medicine added.");
  } catch (error) {
    toastError(error);
  } finally {
    setMedicineSaving(false);
    closeMedicineDialog();
  }
}

async function saveSale(event) {
  event.preventDefault();
  const items = collectSaleItems();
  const bonusItems = collectBonusItems();
  if (!items.length) {
    saleEditor.showError("Add at least one invoice item.");
    return;
  }

  const wasEditing = Boolean(editingSaleId);
  const representative = getValue("saleRepresentative");
  const warehouseLines = wasEditing ? [] : saleWarehouseEditor?.values() ?? [];
  const initialPayment = getValue("saleInitialPayment");
  const payload = {
    ...(!wasEditing && state?.salesAttributionAvailable && representative
      ? { representativeId: representative === "!unknown" ? null : representative } : {}),
    ...(warehouseLines.length ? { warehouseLines } : {}),
    ...(wasEditing ? {} : {
      initialPaymentAmount: initialPayment,
      initialPaymentMethod: getValue("saleInitialPaymentMethod"),
      accountId: getValue("salePaymentAccount"),
      ...(Number(initialPayment) > 0 ? { initialPaymentDate: getValue("saleInitialPaymentDate") || localPaymentDate() } : {}),
    }),
    customerId: getValue("saleCustomer"),
    date: getValue("saleDate"),
    dueDate: getValue("saleDueDate"),
    paymentMethod: getValue("salePaymentMethod"),
    items,
    bonusItems,
    deliveryStatus: getValue("saleDeliveryStatus"),
    allowExpiredOverride: document.getElementById("saleExpiredOverride").checked,
    notes: getValue("saleNotes"),
  };
  const path = wasEditing ? `/api/sales/${encodeURIComponent(editingSaleId)}` : "/api/sales";
  const method = wasEditing ? "PUT" : "POST";
  await saleEditor.save(() => api(path, { method, body: payload }), (response) => {
    if (response.creditLimitWarning) return creditLimitWarningText(response.creditLimitWarning);
    return wasEditing ? `${response.sale.invoiceNumber} updated.` : `${response.sale.invoiceNumber} created.`;
  }, (response) => {
    resetSaleForm();
    if (state?.sales.some((sale) => sale.id === response.sale.id)) openInvoice(response.sale.id);
  });
}

async function savePurchase(event) {
  event.preventDefault();
  const payload = {
    supplierId: getValue("purchaseSupplier"),
    medicineId: getValue("purchaseMedicine"),
    quantity: getNumber("purchaseQuantity"),
    unitCost: getValue("purchaseCost"),
    date: getValue("purchaseDate"),
    paidAmount: getValue("purchasePaidAmount"),
    ...(getNumber("purchasePaidAmount") > 0 ? { initialPaymentDate: getValue("purchaseInitialPaymentDate") || localPaymentDate() } : {}),
    paymentMethod: getValue("purchasePaymentMethod"),
    accountId: getValue("purchasePaymentAccount"),
  };
  await purchaseEditor.save(() => api("/api/purchases", { method: "POST", body: payload }), "Purchase recorded and stock updated.");
}

async function saveSupplier(event) {
  event.preventDefault();
  const payload = {
    name: getValue("supplierName"),
    phone: getValue("supplierPhone"),
    email: getValue("supplierEmail"),
    address: getValue("supplierAddress"),
  };
  await supplierEditor.save(() => api("/api/suppliers", { method: "POST", body: payload }), "Supplier added.");
}

async function saveCustomer(event) {
  event.preventDefault();
  const id = getValue("customerId");
  const payload = {
    name: getValue("customerName"),
    phone: getValue("customerPhone"),
    email: getValue("customerEmail"),
    address: getValue("customerAddress"),
    creditLimit: getNumber("customerCreditLimit"),
    medicalRepId: getValue("customerMedicalRep"),
  };
  const path = id ? `/api/customers/${encodeURIComponent(id)}` : "/api/customers";
  const method = id ? "PUT" : "POST";
  await clientEditor.save(() => api(path, { method, body: payload }), id ? "Customer updated." : "Customer added.");
}

async function saveMedicalRep(event) {
  event.preventDefault();
  const id = getValue("medicalRepId");
  const customerIds = [...document.querySelectorAll("[data-medical-rep-customer]:checked")].map((input) => input.value);
  const path = id ? `/api/medical-reps/${encodeURIComponent(id)}` : "/api/medical-reps";
  const method = id ? "PUT" : "POST";
  await medicalRepEditor.save(() => api(path, {
    method,
    body: {
      name: getValue("medicalRepName"),
      phone: getValue("medicalRepPhone"),
      territory: getValue("medicalRepTerritory"),
      customerIds,
    },
  }), id ? "Medical rep updated." : "Medical rep created.");
}

async function savePartner(event) {
  event.preventDefault();
  const id = getValue("partnerId");
  const path = id ? `/api/partners/${encodeURIComponent(id)}` : "/api/partners";
  const method = id ? "PUT" : "POST";
  try {
    const response = await api(path, { method, body: { name: getValue("partnerName") } });
    selectedPartnerId = response.partner.id;
    editingPartnerLinkId = null;
    resetPartnerForm();
    const search = document.getElementById("partnerSearch");
    if (search) search.value = "";
    await reloadData();
    toast(id ? "Partner updated." : "Partner added. Link a medicine batch to set its profit share.");
  } catch (error) {
    toastError(error);
  }
}

async function savePartnerProductLink(event) {
  event.preventDefault();
  const partner = findPartner(selectedPartnerId);
  if (!partner) return toast("Select a partner first.");
  const linkId = getValue("partnerProductLinkId");
  const path = linkId
    ? `/api/partners/${encodeURIComponent(partner.id)}/product-links/${encodeURIComponent(linkId)}`
    : `/api/partners/${encodeURIComponent(partner.id)}/product-links`;
  const method = linkId ? "PUT" : "POST";
  const payload = {
    medicineId: getValue("partnerProductMedicine"),
    percentage: getNumber("partnerProductPercentage"),
  };
  try {
    await api(path, { method, body: payload });
    editingPartnerLinkId = null;
    partnerLinkFormOpen = false;
    await reloadData();
    toast(linkId ? "Product link updated." : "Product linked to partner.");
  } catch (error) {
    toastError(error);
  }
}

async function saveQuickVendor(event) {
  event.preventDefault();
  try {
    const response = await api("/api/vendors", { method: "POST", body: vendorPayload("quickVendor") });
    closeQuickVendorDialog();
    await reloadData();
    selectVendorInPicker(response.vendor.id, quickVendorTarget);
    toast("Vendor added and selected.");
  } catch (error) {
    toastError(error);
  }
}

async function saveUser(event) {
  event.preventDefault();
  const payload = {
    name: getValue("userName"),
    role: getValue("userRole"),
    email: getValue("userEmail"),
    password: getValue("userPassword"),
    status: getValue("userStatus"),
  };
  await submitAction(() => api("/api/users", { method: "POST", body: payload }), "User added.");
  event.target.reset();
  await reloadData();
}

async function saveAccount(event) {
  event.preventDefault();
  const newPassword = getValue("accountNewPassword");
  const confirmPassword = getValue("accountConfirmPassword");
  if (newPassword !== confirmPassword) {
    toast("New password and confirmation do not match.");
    return;
  }
  const payload = {
    email: getValue("accountEmail"),
    currentPassword: getValue("accountCurrentPassword"),
    newPassword,
  };
  try {
    const response = await api("/api/me/account", { method: "PATCH", body: payload });
    currentUser = response.user;
    csrfToken = response.csrfToken || "";
    renderUserMenu();
    await reloadData();
    fillAccountForm();
    toast("Account updated.");
  } catch (error) {
    toastError(error);
  }
}

async function deleteUser(id) {
  const localizedActionKey = "deleteUser" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const user = state.users.find((item) => item.id === id);
    if (!user) return;
    if (!(await localizedDialogs.confirm(AlnawaaI18n.msg`Delete user ${user.name}? This removes their login access.`))) return;
    if (!sameActionSession()) return;
    await submitAction(() => api(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" }), "User deleted.");
    await reloadData();
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

async function deleteRecord(path, confirmMessage, successMessage, afterReload, requiresVoidReason = false) {
  const localizedActionKey = "deleteRecord" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    if (!(await localizedDialogs.confirm(confirmMessage))) return;
    if (!sameActionSession()) return;
    let body;
    if (requiresVoidReason) {
      const reason = await localizedDialogs.prompt("Void reason (required for the financial audit trail):");
      if (!sameActionSession()) return;
      if (reason === null) return;
      if (reason.trim().length < 3) return toast("Enter a void reason of at least 3 characters.");
      body = { reason: reason.trim() };
    }
    try {
      await api(path, { method: "DELETE", body });
      await reloadData();
      if (afterReload) afterReload();
      toast(successMessage);
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

function deleteMedicine(id) {
  const medicine = findMedicine(id);
  if (!medicine) return;
  deleteRecord(
    `/api/medicines/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Delete ${medicine.name} batch ${medicine.batch}?`,
    "Medicine batch deleted."
  );
}

function deleteSupplier(id) {
  const supplier = state.suppliers.find((item) => item.id === id);
  if (!supplier) return;
  deleteRecord(
    `/api/suppliers/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Delete supplier ${supplier.name}?`,
    "Supplier deleted."
  );
}

function deleteCustomer(id) {
  const customer = state.customers.find((item) => item.id === id);
  if (!customer) return;
  deleteRecord(
    `/api/customers/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Delete customer ${customer.name}?`,
    "Customer deleted."
  );
}

async function deletePartner(id) {
  const localizedActionKey = "deletePartner" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const partner = findPartner(id);
    if (!partner || !(await localizedDialogs.confirm(AlnawaaI18n.msg`Delete partner ${partner.name}? All linked product agreements will be removed.`))) return;
    if (!sameActionSession()) return;
    try {
      await api(`/api/partners/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (selectedPartnerId === id) {
        selectedPartnerId = "";
        editingPartnerLinkId = null;
        partnerDetailsOpen = false;
        partnerLinkFormOpen = false;
      }
      if (getValue("partnerId") === id) resetPartnerForm();
      await reloadData();
      toast("Partner and linked product agreements deleted.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

async function deletePartnerProductLink(linkId) {
  const localizedActionKey = "deletePartnerProductLink" + ':' + JSON.stringify([selectedPartnerId, linkId]);
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const partner = findPartner(selectedPartnerId);
    const link = partnerProductLinks(selectedPartnerId).find((item) => item.id === linkId);
    if (!partner || !link) return;
    const medicine = findMedicine(link.medicineId);
    const partnerId = partner.id;
    const productLinkId = link.id;
    if (!(await localizedDialogs.confirm(AlnawaaI18n.msg`Remove ${medicine?.name || "this medicine"} from ${partner.name}'s profit-sharing agreement?`))) return;
    if (!sameActionSession()) return;
    try {
      await api(`/api/partners/${encodeURIComponent(partnerId)}/product-links/${encodeURIComponent(productLinkId)}`, { method: "DELETE" });
      if (editingPartnerLinkId === productLinkId) {
        editingPartnerLinkId = null;
        partnerLinkFormOpen = false;
      }
      await reloadData();
      toast("Product link removed.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

function openBankAccountEditor(id) {
  const account = state.bankAccounts.find((item) => item.id === id);
  if (!isBankAccountEditable(account)) return;
  editingBankAccountId = account.id;
  document.getElementById("bankAccountEditCurrent").value = account.currentBalance;
  document.getElementById("bankAccountAdjustment").value = "";
  document.getElementById("bankAccountAdjustmentReason").value = "";
  elements.bankAccountEditDialog.showModal();
}

function closeBankAccountEditor() {
  editingBankAccountId = null;
  document.getElementById("bankAccountEditForm").reset();
  if (elements.bankAccountEditDialog.open) elements.bankAccountEditDialog.close();
}

async function saveBankAccountEdit(event) {
  event.preventDefault();
  const account = state.bankAccounts.find((item) => item.id === editingBankAccountId);
  if (!isBankAccountEditable(account)) return;
  try {
    await api(`/api/bank-accounts/${encodeURIComponent(editingBankAccountId)}`, {
      method: "PATCH",
      body: {
        adjustmentAmount: getNumber("bankAccountAdjustment"),
        reason: getValue("bankAccountAdjustmentReason"),
        date: new Date().toISOString().slice(0, 10),
      },
    });
    closeBankAccountEditor();
    await reloadData();
    toast("Account updated.");
  } catch (error) {
    toastError(error);
  }
}

function deletePurchase(id) {
  const purchase = state.purchases.find((item) => item.id === id);
  if (!purchase) return;
  deleteRecord(
    `/api/purchases/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void this purchase for ${medicineName(purchase.medicineId)}? This reverses attached supplier payments and removes the received stock.`,
    "Purchase voided and stock/payment effects reversed.",
    undefined,
    true
  );
}

function deleteSupplierPayment(id) {
  const payment = state.supplierPayments.find((item) => item.id === id);
  if (!payment) return;
  deleteRecord(
    `/api/supplier-payments/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void supplier payment voucher ${payment.voucherNumber}?`,
    "Supplier payment voided and account balance reversed.",
    undefined,
    true
  );
}

function deleteCustomerPayment(id) {
  const payment = state.customerPayments.find((item) => item.id === id);
  if (!payment) return;
  deleteRecord(
    `/api/customer-payments/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void payment receipt ${payment.receiptNumber}?`,
    "Payment receipt voided and invoice balance updated.",
    refreshOpenInvoice,
    true
  );
}

function deleteLatestDeliveryReceipt() {
  const sale = state.sales.find((item) => item.id === selectedInvoiceId);
  if (!sale) return toast("Open an invoice first.");
  const receipt = latestDeliveryReceipt(sale.id);
  if (!receipt) return toast("No delivery receipt exists for this invoice yet.");
  deleteRecord(
    `/api/delivery-receipts/${encodeURIComponent(receipt.id)}`,
    AlnawaaI18n.msg`Void delivery receipt ${receipt.receiptNumber}?`,
    "Delivery receipt voided.",
    refreshOpenInvoice,
    true
  );
}

function deleteExpense(id) {
  const expense = state.expenses.find((item) => item.id === id);
  if (!expense) return;
  const confirmationMessage = expense.source === "salary"
    ? AlnawaaI18n.msg`Void expense ${expense.expenseNumber}? This reverses the bank/cashbox transaction. The linked salary payment will also be removed.`
    : AlnawaaI18n.msg`Void expense ${expense.expenseNumber}? This reverses the bank/cashbox transaction.`;
  deleteRecord(
    `/api/expenses/${encodeURIComponent(id)}`,
    confirmationMessage,
    "Expense voided and account balance reversed.",
    () => {
      if (editingGeneralExpenseId === id) resetExpenseEdit(false);
      if (editingVendorExpenseId === id) resetExpenseEdit(true);
    },
    true
  );
}

function deleteSalary(id) {
  const salary = state.salaryPayments.find((item) => item.id === id);
  if (!salary) return;
  deleteRecord(
    `/api/salaries/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void salary payment for ${salary.employeeName}? This removes the linked salary expense too.`,
    "Salary payment voided and linked expense reversed.",
    undefined,
    true
  );
}

function deleteWithdrawal(id) {
  const withdrawal = state.withdrawals.find((item) => item.id === id);
  if (!withdrawal) return;
  deleteRecord(
    `/api/withdrawals/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void withdrawal ${withdrawal.type}? This reverses the account movement.`,
    "Withdrawal voided and account balance reversed.",
    () => { if (editingWithdrawalId === id) resetBankingEdit("withdrawal"); },
    true
  );
}

function deleteBankAccount(id) {
  const account = state.bankAccounts.find((item) => item.id === id);
  if (!account) return;
  deleteRecord(
    `/api/bank-accounts/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Delete account ${account.name}? Accounts with active transactions cannot be removed.`,
    "Bank account deleted."
  );
}

function deleteInternalTransfer(id) {
  const transfer = state.internalTransfers.find((item) => item.id === id);
  if (!transfer) return;
  deleteRecord(
    `/api/internal-transfers/${encodeURIComponent(id)}`,
    AlnawaaI18n.msg`Void transfer ${transfer.transferNumber}? This reverses both account movements.`,
    "Internal transfer voided and both balances reversed.",
    () => { if (editingTransferId === id) resetBankingEdit("transfer"); },
    true
  );
}

async function saveCustomerPayment(event) {
  event.preventDefault();
  if (!selectedInvoiceId) return;
  const payload = {
    amount: getNumber("paymentAmount"),
    date: getValue("paymentDate"),
    method: getValue("paymentMethod"),
    accountId: getValue("paymentAccount"),
    notes: getValue("paymentNotes"),
  };
  try {
    const response = await api(`/api/sales/${encodeURIComponent(selectedInvoiceId)}/payments`, { method: "POST", body: payload });
    elements.paymentDialog.close();
    await reloadData();
    openInvoice(selectedInvoiceId);
    openDocument("Customer Payment Receipt", customerPaymentReceiptMarkup(response.payment));
    toast(AlnawaaI18n.msg`${response.payment.receiptNumber} created.`);
  } catch (error) {
    toastError(error);
  }
}

async function saveSupplierPayment(event) {
  event.preventDefault();
  if (!selectedPurchaseId) return;
  const payload = {
    amount: getNumber("supplierPaymentAmount"),
    date: getValue("supplierPaymentDate"),
    method: getValue("supplierPaymentMethod"),
    accountId: getValue("supplierPaymentAccount"),
    notes: getValue("supplierPaymentNotes"),
  };
  try {
    const response = await api(`/api/purchases/${encodeURIComponent(selectedPurchaseId)}/payments`, { method: "POST", body: payload });
    elements.supplierPaymentDialog.close();
    await reloadData();
    openDocument("Supplier Payment Voucher", supplierPaymentVoucherMarkup(response.payment));
    toast(AlnawaaI18n.msg`${response.payment.voucherNumber} created.`);
  } catch (error) {
    toastError(error);
  }
}

async function saveDeliveryReceipt(event) {
  event.preventDefault();
  if (!selectedInvoiceId) return;
  const payload = {
    date: getValue("deliveryDate"),
    customerType: getValue("deliveryCustomerType"),
    receiverName: getValue("deliveryReceiverName"),
    receiverPhone: getValue("deliveryReceiverPhone"),
    deliveryPerson: getValue("deliveryPerson"),
    notes: getValue("deliveryNotes"),
  };
  try {
    const response = await api(`/api/sales/${encodeURIComponent(selectedInvoiceId)}/delivery-receipts`, { method: "POST", body: payload });
    elements.deliveryDialog.close();
    await reloadData();
    openInvoice(selectedInvoiceId);
    openDocument("Goods Delivery Receipt", deliveryReceiptMarkup(response.receipt));
    toast(AlnawaaI18n.msg`${response.receipt.receiptNumber} generated.`);
  } catch (error) {
    toastError(error);
  }
}

async function saveExpense(event) {
  event.preventDefault();
  const payload = {
    date: getValue("expenseDate"),
    expense_type: getValue("expenseType"),
    vendorId: getValue("expenseVendorId"),
    reason: getValue("expenseEditReason"),
    description: getValue("expenseDescription"),
    amount: getNumber("expenseAmount"),
    method: getValue("expenseMethod"),
    accountId: getValue("expenseAccount"),
    notes: getValue("expenseNotes"),
  };
  try {
    await api(editingGeneralExpenseId ? `/api/expenses/${encodeURIComponent(editingGeneralExpenseId)}` : "/api/expenses", { method: editingGeneralExpenseId ? "PUT" : "POST", body: payload });
    toast("Fixed expense saved.");
    resetExpenseEdit(false);
    await reloadData();
    setDefaultFormValues();
  } catch (error) {
    toastError(error);
  }
}

async function saveVendorExpense(event) {
  event.preventDefault();
  const originalExpense = state.expenses.find(e => e.id === editingVendorExpenseId);
  const originalVendor = originalExpense ? findVendor(originalExpense.vendorId) : null;
  const vendorId = originalVendor && getValue("vendorExpenseVendorSearch").trim().toLowerCase() === originalVendor.name.toLowerCase()
    ? originalVendor.id : syncVendorPickerSelection("vendorExpense");
  if (getValue("vendorExpenseVendorSearch").trim() && !vendorId) {
    toast("Choose a saved vendor or clear the optional vendor field.");
    return;
  }
  const payload = {
    date: getValue("vendorExpenseDate"),
    expense_type: getValue("vendorExpenseType"),
    reason: getValue("vendorExpenseEditReason"),
    vendorId,
    description: getValue("vendorExpenseDescription"),
    amount: getNumber("vendorExpenseAmount"),
    method: getValue("vendorExpenseMethod"),
    accountId: getValue("vendorExpenseAccount"),
    notes: getValue("vendorExpenseNotes"),
  };
  try {
    await api(editingVendorExpenseId ? `/api/expenses/${encodeURIComponent(editingVendorExpenseId)}` : "/api/expenses", { method: editingVendorExpenseId ? "PUT" : "POST", body: payload });
    toast("Variable expense saved.");
    resetExpenseEdit(true);
    await reloadData();
    setDefaultFormValues();
  } catch (error) {
    toastError(error);
  }
}

async function saveSalary(event) {
  event.preventDefault();
  const payload = {
    employeeName: getValue("salaryEmployee"),
    month: getValue("salaryMonth"),
    baseSalary: getNumber("salaryBase"),
    deductions: getNumber("salaryDeductions"),
    bonuses: getNumber("salaryBonuses"),
    advances: getNumber("salaryAdvances"),
    netPaidAmount: getNumber("salaryNet"),
    accountId: getValue("salaryAccount"),
    notes: getValue("salaryNotes"),
  };
  await submitAction(() => api("/api/salaries", { method: "POST", body: payload }), "Salary payment saved.");
  event.target.reset();
  await reloadData();
  setDefaultFormValues();
}

async function saveWithdrawal(event) {
  event.preventDefault();
  const payload = {
    date: getValue("withdrawalDate"),
    type: getValue("withdrawalType"),
    amount: getNumber("withdrawalAmount"),
    withdrawnBy: getValue("withdrawalBy"),
    accountId: getValue("withdrawalAccount"),
    reason: getValue("withdrawalReason"),
    notes: getValue("withdrawalNotes"),
  };
  try {
    await api(editingWithdrawalId ? `/api/withdrawals/${encodeURIComponent(editingWithdrawalId)}` : "/api/withdrawals", { method: editingWithdrawalId ? "PUT" : "POST", body: payload });
    resetBankingEdit("withdrawal");
    await reloadData();
    toast("Withdrawal saved.");
  } catch (error) { toastError(error); }
}

async function saveTransfer(event) {
  event.preventDefault();
  const payload = {
    fromAccountId: getValue("transferFrom"),
    toAccountId: getValue("transferTo"),
    amount: getNumber("transferAmount"),
    date: getValue("transferDate"),
    notes: getValue("transferNotes"),
  };
  try {
    await api(editingTransferId ? `/api/internal-transfers/${encodeURIComponent(editingTransferId)}` : "/api/internal-transfers", { method: editingTransferId ? "PUT" : "POST", body: payload });
    resetBankingEdit("transfer");
    await reloadData();
    toast("Transfer saved.");
  } catch (error) { toastError(error); }
}

async function saveBankAccount(event) {
  event.preventDefault();
  const payload = {
    name: getValue("bankAccountName"),
    type: getValue("bankAccountType"),
    openingBalance: getNumber("bankOpeningBalance"),
  };
  await submitAction(() => api("/api/bank-accounts", { method: "POST", body: payload }), "Account added.");
  event.target.reset();
  await reloadData();
}

async function submitAction(action, successMessage) {
  try {
    await action();
    toast(successMessage);
  } catch (error) {
    toastError(error);
  }
}

function editMedicine(id, opener = null) {
  const medicine = findMedicine(id);
  if (!medicine) return;
  resetMedicineForm();
  document.getElementById("medicineId").value = medicine.id;
  document.getElementById("medicineName").value = medicine.name;
  document.getElementById("medicineSku").value = medicine.sku;
  document.getElementById("medicineCategory").value = medicine.category;
  document.getElementById("medicineBatch").value = medicine.batch;
  document.getElementById("medicineProduction").value = medicine.productionDate || "";
  document.getElementById("medicineSupplier").value = medicine.supplierId;
  document.getElementById("medicineLocation").value = medicine.location || "";
  document.getElementById("medicineStock").value = medicine.stock;
  document.getElementById("medicineReorder").value = medicine.reorderLevel;
  document.getElementById("medicineCost").value = medicine.cost;
  document.getElementById("medicinePrice").value = medicine.price;
  document.getElementById("medicineExpiry").value = medicine.expiry;
  AlnawaaI18n.setText(document.getElementById("medicineFormTitle"), "Edit Medicine Batch");
  openMedicineDialog(opener);
}

function formDraft(form) {
  const fields = form.querySelectorAll("input, select");
  return JSON.stringify(Array.from(fields, (node) => {
    const field = /** @type {HTMLInputElement | HTMLSelectElement} */ (node);
    return [field.value, field.validity.badInput, field instanceof HTMLInputElement && field.checked];
  }));
}

function openMedicineDialog(opener) {
  medicineEditor.baseline = formDraft(elements.medicineForm);
  if (!elements.medicineDialog.open) {
    medicineEditor.opener = opener;
    elements.medicineDialog.showModal();
    elements.medicineForm.scrollTop = 0;
  }
  document.getElementById("medicineName").focus();
}

function handleMedicineDialogKey(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    if (!event.repeat) void requestMedicineDialogClose();
    return;
  }
  trapEditorTab(event, elements.medicineDialog);
}

function trapEditorTab(event, dialog) {
  if (event.key !== "Tab") return;
  const controls = /** @type {NodeListOf<HTMLElement>} */ (dialog.querySelectorAll(
    "input:not([type=hidden]):enabled, select:enabled, button:enabled"
  ));
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (document.activeElement !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}

async function requestMedicineDialogClose() {
  if (!elements.medicineDialog.open || medicineEditor.saving || medicineEditor.confirmingDiscard) return;
  if (formDraft(elements.medicineForm) !== medicineEditor.baseline) {
    medicineEditor.confirmingDiscard = true;
    const discard = await localizedDialogs.confirm("Discard unsaved medicine changes? Choose Cancel to keep editing.");
    medicineEditor.confirmingDiscard = false;
    if (!discard) return;
  }
  closeMedicineDialog();
}

function closeMedicineDialog(restoreFocus = true) {
  if (!elements.medicineDialog.open) return;
  const opener = medicineEditor.opener;
  medicineEditor.opener = null;
  elements.medicineDialog.close();
  resetMedicineForm();
  if (!restoreFocus) return;
  const editId = opener?.dataset.editMedicine;
  const rowButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (elements.inventoryTable.querySelectorAll("[data-edit-medicine]"));
  const rowButton = editId && [...rowButtons].find((button) => button.dataset.editMedicine === editId);
  const fallback = elements.addMedicine.hidden ? document.getElementById("medicineInventoryTitle") : elements.addMedicine;
  const target = opener?.isConnected ? opener : rowButton || fallback;
  if (target instanceof HTMLElement) target.focus({ preventScroll: target === opener });
}

function setMedicineSaving(saving) {
  medicineEditor.saving = saving;
  /** @type {HTMLFieldSetElement} */ (document.getElementById("medicineFields")).disabled = saving;
  /** @type {HTMLButtonElement} */ (document.getElementById("saveMedicineButton")).disabled = saving;
  /** @type {HTMLButtonElement} */ (document.getElementById("cancelMedicineEdit")).disabled = saving;
  elements.medicineForm.setAttribute("aria-busy", String(saving));
}

function resetMedicineForm() {
  elements.medicineForm.reset();
  document.getElementById("medicineId").value = "";
  document.getElementById("medicineFormError").hidden = true;
  elements.medicineForm.querySelectorAll("input, select").forEach((field) => localizedDialogs.validation.clear(field));
  AlnawaaI18n.setText(document.getElementById("medicineFormTitle"), "Add Medicine");
}

/**
 * @param {string} dialogId
 * @param {string} openerId
 * @param {(event: SubmitEvent) => void} submit
 * @param {() => void} [prepare]
 */
function bindRecordEditor(dialogId, openerId, submit, prepare = () => {}) {
  const dialog = /** @type {HTMLDialogElement} */ (document.getElementById(dialogId));
  const opener = /** @type {HTMLButtonElement} */ (document.getElementById(openerId));
  const form = /** @type {HTMLFormElement} */ (dialog.querySelector("form"));
  const fields = /** @type {HTMLFieldSetElement} */ (dialog.querySelector("fieldset"));
  const errorMessage = /** @type {HTMLElement} */ (form.querySelector("[role=alert]"));
  const cancel = /** @type {HTMLButtonElement} */ (dialog.querySelector(".dialog-actions > .button.ghost"));
  const saveButton = /** @type {HTMLButtonElement} */ (dialog.querySelector("button[type=submit]"));
  let baseline = "";
  /** @type {Element | null} */
  let returnFocus = opener;
  let saving = false;
  let confirming = false;
  const canEdit = () => dialog.open && !saving && !confirming;
  const close = (restoreFocus = true) => {
    if (!dialog.open) return;
    dialog.close();
    if (restoreFocus) {
      const target = returnFocus instanceof HTMLElement && returnFocus.getClientRects().length
        ? returnFocus : opener;
      if (target.getClientRects().length) target.focus({ preventScroll: true });
      else {
        const table = document.querySelector(".view.active .table-wrap[tabindex]");
        if (table instanceof HTMLElement) table.focus({ preventScroll: true });
      }
    }
  };
  const requestClose = async () => {
    if (!canEdit()) return;
    if (formDraft(form) !== baseline) {
      confirming = true;
      const discard = await localizedDialogs.confirm("Discard unsaved changes? Choose Cancel to keep editing.");
      confirming = false;
      if (!discard) return;
    }
    close();
  };
  /** @param {() => void} [initialize] @param {Element|null} [source] */
  function open(initialize = prepare, source = opener) {
    if (dialog.open || saving || confirming) return;
    returnFocus = source;
    form.reset();
    form.querySelectorAll("input, select").forEach((field) => localizedDialogs.validation.clear(field));
    errorMessage.hidden = true;
    initialize();
    baseline = formDraft(form);
    dialog.showModal();
    form.scrollTop = 0;
    const firstField = fields.querySelector("input:not([type=hidden]), select, textarea");
    if (firstField instanceof HTMLElement) firstField.focus();
  }
  opener.addEventListener("click", () => { if (!opener.hidden) open(); });
  cancel.addEventListener("click", requestClose);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    void requestClose();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat) void requestClose();
    } else trapEditorTab(event, dialog);
  });
  form.addEventListener("submit", submit);

  /** @param {boolean} value */
  function setSaving(value) {
    saving = value;
    fields.disabled = value;
    cancel.disabled = value;
    saveButton.disabled = value;
    form.setAttribute("aria-busy", String(value));
  }

  /** @param {string} message */
  function showError(message) {
    if (!dialog.open) return;
    AlnawaaI18n.setText(errorMessage, message);
    errorMessage.hidden = false;
    errorMessage.focus();
  }

  return {
    canEdit,
    showError,
    open,
    close,
    /**
     * @template Result
     * @param {() => Promise<Result>} action
     * @param {string | ((result: Result) => string)} successMessage
     * @param {(result: Result) => void} [afterSave]
     */
    async save(action, successMessage, afterSave) {
      if (!canEdit()) return;
      errorMessage.hidden = true;
      setSaving(true);
      let result;
      try {
        result = await action();
      } catch (error) {
        setSaving(false);
        showError(localizedError(error));
        return;
      }

      try {
        await reloadData();
        toast(typeof successMessage === "function" ? successMessage(result) : successMessage);
      } catch (error) {
        toastError(error);
      } finally {
        setSaving(false);
        close();
      }
      afterSave?.(result);
    },
  };
}

function editCustomer(id, opener) {
  const customer = state.customers.find((item) => item.id === id);
  if (!customer || !canUseFeature("customers") || !hasAnyPermission("partners", "manageCustomers")) return;
  clientEditor.open(() => {
    document.getElementById("customerId").value = customer.id;
    AlnawaaI18n.setText(document.getElementById("customerFormTitle"), `Edit ${customer.name}`);
    AlnawaaI18n.setText(document.getElementById("customerSubmitButton"), "Update customer");
    document.getElementById("customerName").value = customer.name || "";
    document.getElementById("customerPhone").value = customer.phone || "";
    document.getElementById("customerEmail").value = customer.email || "";
    document.getElementById("customerAddress").value = customer.address || "";
    document.getElementById("customerCreditLimit").value = String(customer.creditLimit || 0);
    document.getElementById("customerMedicalRep").value = customer.medicalRepId || "";
  }, opener);
}

function resetCustomerForm() {
  document.getElementById("customerId").value = "";
  AlnawaaI18n.setText(document.getElementById("customerFormTitle"), "Add Customer");
  AlnawaaI18n.setText(document.getElementById("customerSubmitButton"), "Save customer");
  document.getElementById("customerCreditLimit").value = "0";
  document.getElementById("customerMedicalRep").value = "";
}

function editMedicalRep(id, opener) {
  const medicalRep = state.medicalReps.find((item) => item.id === id);
  if (!medicalRep || !canUseFeature("medicalReps") || !hasAnyPermission("partners")) return;
  medicalRepEditor.open(() => {
    document.getElementById("medicalRepId").value = medicalRep.id;
    document.getElementById("medicalRepName").value = medicalRep.name || "";
    document.getElementById("medicalRepPhone").value = medicalRep.phone || "";
    document.getElementById("medicalRepTerritory").value = medicalRep.territory || "";
    AlnawaaI18n.setText(document.getElementById("medicalRepFormTitle"), "Edit Medical Rep");
    AlnawaaI18n.setText(document.getElementById("medicalRepSubmitButton"), "Update Medical Rep");
    renderMedicalRepCustomerChoices();
  }, opener);
}

function resetMedicalRepForm() {
  document.getElementById("medicalRepId").value = "";
  AlnawaaI18n.setText(document.getElementById("medicalRepFormTitle"), "Add Medical Rep");
  AlnawaaI18n.setText(document.getElementById("medicalRepSubmitButton"), "Save Medical Rep");
  renderMedicalRepCustomerChoices();
}

function openMedicalRepDetails(id) {
  if (!state.medicalReps.some((item) => item.id === id)) return;
  selectedMedicalRepId = id;
  medicalRepDetailsOpen = true;
  renderMedicalReps();
  document.getElementById("backToMedicalReps").focus();
}

function closeMedicalRepDetails() {
  medicalRepDetailsOpen = false;
  renderMedicalReps();
  const button = [...elements.medicalRepTable.querySelectorAll("[data-view-medical-rep]")]
    .find((item) => item instanceof HTMLElement && item.dataset.viewMedicalRep === selectedMedicalRepId);
  if (button instanceof HTMLElement) button.focus();
}

async function deleteMedicalRep(id) {
  const localizedActionKey = "deleteMedicalRep" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const medicalRep = state.medicalReps.find((item) => item.id === id);
    if (!medicalRep || !(await localizedDialogs.confirm(AlnawaaI18n.msg`Delete medical rep ${medicalRep.name}? Assigned customers will remain and become unassigned.`))) return;
    if (!sameActionSession()) return;
    try {
      await api(`/api/medical-reps/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (selectedMedicalRepId === id) selectedMedicalRepId = null;
      medicalRepDetailsOpen = false;
          await reloadData();
      toast("Medical rep deleted. Customers were kept and unassigned.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

async function assignCustomerToMedicalRep(medicalRepId, customerId) {
  try {
    await api(`/api/medical-reps/${encodeURIComponent(medicalRepId)}/customers/${encodeURIComponent(customerId)}`, { method: "POST" });
    await reloadData();
    toast("Customer assigned.");
  } catch (error) {
    toastError(error);
  }
}

async function removeCustomerFromMedicalRep(medicalRepId, customerId) {
  const localizedActionKey = "removeCustomerFromMedicalRep" + ':' + JSON.stringify([medicalRepId, customerId]);
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const customer = state.customers.find((item) => item.id === customerId);
    if (!customer || !(await localizedDialogs.confirm(AlnawaaI18n.msg`Remove ${customer.name} from this medical rep?`))) return;
    if (!sameActionSession()) return;
    try {
      await api(`/api/medical-reps/${encodeURIComponent(medicalRepId)}/customers/${encodeURIComponent(customerId)}`, { method: "DELETE" });
      await reloadData();
      toast("Customer is now unassigned.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

async function transferCustomerToMedicalRep(customerId, targetMedicalRepId) {
  const localizedActionKey = "transferCustomerToMedicalRep" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const customer = state.customers.find((item) => item.id === customerId);
    const target = state.medicalReps.find((item) => item.id === targetMedicalRepId);
    if (!customer || !target) return;
    const originalCustomerId = customer.id;
    const originalTargetId = target.id;
    if (!(await localizedDialogs.confirm(AlnawaaI18n.msg`Transfer ${customer.name} to ${target.name}?`))) return;
    if (!sameActionSession()) return;
    await assignCustomerToMedicalRep(originalTargetId, originalCustomerId);
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

function editPartner(id) {
  const partner = findPartner(id);
  if (!partner) return;
  setView("partners");
  selectedPartnerId = partner.id;
  partnerDetailsOpen = false;
  partnerFormOpen = true;
  partnerLinkFormOpen = false;
  editingPartnerLinkId = null;
  document.getElementById("partnerId").value = partner.id;
  AlnawaaI18n.setText(document.getElementById("partnerFormTitle"), `Edit ${partner.name}`);
  AlnawaaI18n.setText(document.getElementById("partnerSubmitButton"), "Update partner");
  document.getElementById("cancelPartnerEdit").classList.remove("hidden");
  document.getElementById("partnerName").value = partner.name || "";
  document.getElementById("partnerForm").scrollIntoView({ block: "start" });
  renderPartners();
}

function resetPartnerForm() {
  const form = document.getElementById("partnerForm");
  if (!form) return;
  form.reset();
  partnerFormOpen = false;
  document.getElementById("partnerId").value = "";
  AlnawaaI18n.setText(document.getElementById("partnerFormTitle"), "Add Partner");
  AlnawaaI18n.setText(document.getElementById("partnerSubmitButton"), "Save partner");
}

function openPartnerForm() {
  partnerDetailsOpen = false;
  partnerLinkFormOpen = false;
  editingPartnerLinkId = null;
  resetPartnerForm();
  partnerFormOpen = true;
  document.getElementById("partnerName")?.focus();
  renderPartners();
}

function closePartnerDetails() {
  partnerDetailsOpen = false;
  partnerLinkFormOpen = false;
  editingPartnerLinkId = null;
  renderPartners();
}

function vendorPayload(prefix) {
  return {
    name: getValue(`${prefix}Name`),
    phone: getValue(`${prefix}Phone`),
    type: getValue(`${prefix}Type`),
    notes: getValue(`${prefix}Notes`),
  };
}

function openQuickVendorDialog(target = "vendorExpense") {
  quickVendorTarget = target;
  document.getElementById("quickVendorForm").reset();
  const currentText = getValue(`${quickVendorTarget}VendorSearch`);
  if (currentText && !syncVendorPickerSelection(quickVendorTarget)) document.getElementById("quickVendorName").value = currentText;
  elements.quickVendorDialog.showModal();
  document.getElementById("quickVendorName").focus();
}

function closeQuickVendorDialog() {
  document.getElementById("quickVendorForm").reset();
  if (elements.quickVendorDialog.open) elements.quickVendorDialog.close();
}

function editSale(id, opener = document.activeElement) {
  const sale = state.sales.find((item) => item.id === id);
  if (!sale || !hasAnyPermission("sales") || !(canUseFeature("sales") || canUseFeature("invoices"))) return;
  if (elements.invoiceDialog.open) elements.invoiceDialog.close();
  if (canUseFeature("sales") && activeView !== "sales") setView("sales");
  saleEditor.open(() => {
    editingSaleId = sale.id;
    hydrateSaleRepresentative();
    AlnawaaI18n.setText(document.getElementById("saleFormTitle"), `Edit ${sale.invoiceNumber}`);
    AlnawaaI18n.setText(document.getElementById("saleSubmitButton"), "Update invoice");
    document.querySelectorAll(".sale-payment-field").forEach((field) => field.classList.add("hidden"));
    document.getElementById("saleCustomer").value = sale.customerId;
    document.getElementById("saleDate").value = sale.date || new Date().toISOString().slice(0, 10);
    document.getElementById("saleDueDate").value = saleDueDate(sale);
    document.getElementById("salePaymentMethod").value = sale.paymentMethod || "Credit / On Account";
    document.getElementById("saleDeliveryStatus").value = sale.deliveryStatus || "Ready";
    document.getElementById("saleInitialPayment").value = "0";
    document.getElementById("saleExpiredOverride").checked = false;
    document.getElementById("saleNotes").value = sale.notes || "";
    saleItemRows = (sale.items || []).map((item) => createSaleItemRow(item));
    bonusItemRows = (sale.bonusItems || []).map((item) => createBonusItemRow(item));
    ensureSaleItemRows();
    renderSaleItems();
    renderBonusItems();
  }, opener);
}

function resetSaleForm() {
  editingSaleId = null;
  document.getElementById("saleForm").reset();
  saleWarehouseEditor?.reset();
  hydrateSaleRepresentative();
  AlnawaaI18n.setText(document.getElementById("saleFormTitle"), "New Sale");
  AlnawaaI18n.setText(document.getElementById("saleSubmitButton"), "Create invoice");
  document.querySelectorAll(".sale-payment-field").forEach((field) => field.classList.remove("hidden"));
  document.getElementById("saleDate").value = new Date().toISOString().slice(0, 10);
  resetInitialPaymentDate("saleInitialPaymentDate");
  document.getElementById("saleDueDate").value = new Date().toISOString().slice(0, 10);
  document.getElementById("salePaymentMethod").value = "Cash";
  document.getElementById("saleInitialPaymentMethod").value = "Cash";
  saleItemRows = [createSaleItemRow()];
  bonusItemRows = [];
  renderSaleItems();
  renderBonusItems();
}

function setDefaultFormValues() {
  const today = new Date().toISOString().slice(0, 10);
  ["saleDate", "saleDueDate", "purchaseDate", "paymentDate", "debtPaymentDate", "supplierPaymentDate", "deliveryDate", "expenseDate", "vendorExpenseDate", "transferDate", "withdrawalDate"].forEach((id) => {
    const input = document.getElementById(id);
    if (input && !input.value) input.value = today;
  });
  const salaryMonth = document.getElementById("salaryMonth");
  if (salaryMonth && !salaryMonth.value) salaryMonth.value = today.slice(0, 7);
  if (!saleItemRows.length) saleItemRows = [createSaleItemRow()];
  renderSaleItems();
  renderBonusItems();
  syncPurchaseCost();
  syncSalaryNet();
}

function syncPurchaseCost() {
  const medicine = findMedicine(getValue("purchaseMedicine"));
  if (medicine) document.getElementById("purchaseCost").value = medicine.cost;
}

function syncSalaryNet() {
  const base = getNumber("salaryBase");
  const deductions = getNumber("salaryDeductions");
  const bonuses = getNumber("salaryBonuses");
  const advances = getNumber("salaryAdvances");
  const net = Math.max(base + bonuses - deductions - advances, 0);
  const input = document.getElementById("salaryNet");
  if (input && !document.activeElement?.isSameNode(input)) input.value = net ? String(roundMoney(net)) : "";
}

function openInvoice(id) {
  selectedInvoiceId = id;
  const html = invoiceMarkup(id, "customer", { interactive: true });
  elements.invoicePreview.innerHTML = html;
  elements.printArea.innerHTML = invoiceMarkup(id, "customer");
  ["printInternalInvoice", "downloadInternalInvoicePdf"].forEach((buttonId) => {
    document.getElementById(buttonId).classList.toggle("hidden", !canUseInternalInvoice());
  });
  document.getElementById("editInvoice").hidden = !hasAnyPermission("sales");
  elements.invoiceDialog.showModal();
  bindInvoicePreviewActions();
}

function refreshOpenInvoice() {
  if (!selectedInvoiceId || !elements.invoiceDialog.open) return;
  const html = invoiceMarkup(selectedInvoiceId, "customer", { interactive: true });
  elements.invoicePreview.innerHTML = html;
  elements.printArea.innerHTML = invoiceMarkup(selectedInvoiceId, "customer");
  bindInvoicePreviewActions();
}

function bindInvoicePreviewActions() {
  elements.invoicePreview.querySelectorAll("[data-print-payment]").forEach((button) => {
    button.addEventListener("click", () => {
      const payment = state.customerPayments.find((item) => item.id === button.dataset.printPayment);
      if (payment) openDocument("Customer Payment Receipt", customerPaymentReceiptMarkup(payment));
    });
  });
  elements.invoicePreview.querySelectorAll("[data-delete-payment]").forEach((button) => {
    button.addEventListener("click", () => deleteCustomerPayment(button.dataset.deletePayment));
  });
}

function documentBrandMarkup() {
  return `
    <div class="document-brand">
      <img src="assets/alnawaa-logo-horizontal.png" alt="alnawaa medical group">
      <p>${escapeHtml(state.settings.companySubtitle || "مجموعة النوى الطبية")}</p>
      <p>${escapeHtml(state.settings.companyDetails || "Tripoli - Ben Ashour Street")}</p>
    </div>
  `;
}

function documentFooterMarkup() {
  const phone = state.settings.companyPhone || "+218 091 069 3900";
  const phoneAlt = state.settings.companyPhoneAlt || "+218 092 069 3900";
  const email = state.settings.companyEmail || "INFO@ALNAWAA.COM";
  const address = state.settings.companyAddress || "Tripoli - Ben Ashour Street";
  const addressArabic = state.settings.companyAddressArabic || "طرابلس - شارع بن عاشور";
  return AlnawaaI18n.html`
    <footer class="document-footer">
      <span>Tel: ${escapeHtml(phone)}</span>
      <span>Tel: ${escapeHtml(phoneAlt)}</span>
      <span>${escapeHtml(email)}</span>
      <span>${escapeHtml(address)}</span>
      <span dir="rtl">${escapeHtml(addressArabic)}</span>
    </footer>
  `;
}

function invoiceMarkup(id, type = "customer", options = {}) {
  const sale = state.sales.find((item) => item.id === id);
  if (!sale) return AlnawaaI18n.html`<div class="empty-state">Invoice not found.</div>`;
  const customer = state.customers.find((item) => item.id === sale.customerId);
  const payments = state.customerPayments.filter((payment) => payment.saleId === sale.id);
  const isInternal = type === "internal";
  const interactive = Boolean(options.interactive);
  const documentTitle = isInternal ? "Internal Invoice" : "Customer Invoice";
  const bonusItems = sale.bonusItems || [];
  const invoiceFinancialValue = (value, items) => {
    const coverage = financialStatus("saleCosts");
    if (coverage === "unauthorized") return financialStatusLabel(coverage);
    return items.every(item => Number.isFinite(item.unitCost)) ? formatMoney(value) : financialStatusLabel("unavailable");
  };
  const costItems = [...(sale.items || []), ...bonusItems];
  const invoiceCost = saleItemCostTotal(sale);
  const invoiceProfit = profitUnits(sale.total) - invoiceCost;
  const createdBy = state.users.find((user) => user.id === sale.createdBy);
  const rows = (sale.items || []).map((item) => {
    const itemCost = BigInt(item.quantity || 0) * profitUnits(item.unitCost);
    const itemProfit = profitUnits(item.lineTotal) - itemCost;
    if (isInternal) {
      return AlnawaaI18n.html`
        <tr>
          <td><span class="invoice-product-name">${escapeHtml(item.name)}</span><br><span class="subtle">${escapeHtml(item.sku || "")} | MFG ${formatDate(item.productionDate)} | EXP ${formatDate(item.expiry)}</span></td>
          <td>${escapeHtml(item.batch || "")}</td>
          <td>${item.quantity}</td>
          <td>${formatMoney(item.unitPrice)}</td>
          <td>${invoiceFinancialValue(item.unitCost, [item])}</td>
          <td>${formatMoney(item.lineTotal)}</td>
          <td>${invoiceFinancialValue(presentProfitUnits(itemProfit), [item])}</td>
        </tr>
      `;
    }
    return AlnawaaI18n.html`
      <tr>
        <td><span class="invoice-product-name">${escapeHtml(item.name)}</span><br><span class="subtle">${escapeHtml(item.sku || "")}</span></td>
        <td>${escapeHtml(item.batch || "")}</td>
        <td>${formatDate(item.productionDate)}</td>
        <td>${formatDate(item.expiry)}</td>
        <td>${item.quantity}</td>
        <td>${formatMoney(item.unitPrice)}</td>
        <td>${formatMoney(item.lineTotal)}</td>
      </tr>
    `;
  }).join("");
  const bonusRows = bonusItems.map((item) => AlnawaaI18n.html`
    <tr>
      <td><span class="invoice-product-name">${escapeHtml(item.name)}</span><br><span class="subtle">${escapeHtml(item.sku || "")}</span></td>
      <td>${escapeHtml(item.batch || "")}</td>
      <td>${formatDate(item.productionDate)}</td>
      <td>${formatDate(item.expiry)}</td>
      <td>${item.quantity}</td>
      <td><strong class="free-label">FREE</strong></td>
      <td><strong class="free-label">FREE</strong></td>
    </tr>
  `).join("");
  const bonusSection = bonusItems.length ? AlnawaaI18n.html`
    <h3>Bonus</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Batch</th>
            <th>Production</th>
            <th>Expiry</th>
            <th>Qty</th>
            <th>Unit price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody class="invoice-product-rows">${bonusRows}</tbody>
      </table>
    </div>
  ` : "";
  const paymentHead = interactive
    ? AlnawaaI18n.html(["<tr><th>Receipt</th><th>Date</th><th>Amount</th><th>Method</th><th>Actions</th></tr>"])
    : AlnawaaI18n.html(["<tr><th>Receipt</th><th>Date</th><th>Amount</th><th>Method</th></tr>"]);
  const paymentRows = payments.length
    ? payments.map((payment) => `
        <tr>
          <td>${escapeHtml(payment.receiptNumber)}</td>
          <td>${formatDate(payment.date)}</td>
          <td>${formatMoney(payment.amount)}</td>
          <td>${ui(payment.method)}</td>
          ${interactive ? AlnawaaI18n.html`
            <td>
              <div class="table-actions">
                <button class="mini-button" type="button" data-print-payment="${payment.id}">Print receipt</button>
                <button class="mini-button danger" type="button" data-delete-payment="${payment.id}">Delete</button>
              </div>
            </td>
          ` : ""}
        </tr>
      `).join("")
    : AlnawaaI18n.html`<tr><td colspan="${interactive ? 5 : 4}"><div class="compact-empty">No payment receipts yet.</div></td></tr>`;
  const internalNotes = [
    sale.notes ? `Invoice notes: ${sale.notes}` : "",
    ...payments.filter((payment) => payment.notes).map((payment) => `${payment.receiptNumber}: ${payment.notes}`),
  ].filter(Boolean);
  const internalDetails = isInternal ? AlnawaaI18n.html`
    <div class="internal-invoice-details">
      <div><span>Internal reference</span><strong>${escapeHtml(sale.id)}</strong></div>
      <div><span>Created by</span><strong>${escapeHtml(createdBy?.name || sale.createdBy || "N/A")}</strong></div>
      <div><span>Delivery status</span><strong>${escapeHtml(sale.deliveryStatus || "N/A")}</strong></div>
      <div><span>Payment method</span><strong>${escapeHtml(sale.paymentMethod || "N/A")}</strong></div>
      <div><span>Total item cost</span><strong>${invoiceFinancialValue(presentProfitUnits(invoiceCost), costItems)}</strong></div>
      <div><span>Gross profit</span><strong>${invoiceFinancialValue(presentProfitUnits(invoiceProfit), costItems)}</strong></div>
      <div><span>Remaining balance</span><strong>${formatMoney(sale.remainingBalance || 0)}</strong></div>
    </div>
    ${internalNotes.length ? AlnawaaI18n.html`<p class="internal-note"><strong>Internal notes:</strong> ${escapeHtml(internalNotes.join(" | "))}</p>` : ""}
  ` : "";
  const paymentSection = isInternal ? AlnawaaI18n.html`
    <h3>Payment History</h3>
    <div class="table-wrap">
      <table>
        <thead>${paymentHead}</thead>
        <tbody>${paymentRows}</tbody>
      </table>
    </div>
  ` : "";
  const summaryMarkup = isInternal ? AlnawaaI18n.html`
    <div class="invoice-total">Total: ${formatMoney(sale.total)}</div>
    <div class="invoice-total">Paid: ${formatMoney(sale.totalPaid || 0)} | Remaining: ${formatMoney(sale.remainingBalance || 0)}</div>
  ` : AlnawaaI18n.html`
    <div class="invoice-total">Total: ${formatMoney(sale.total)}</div>
    <div class="invoice-total">Paid: ${formatMoney(sale.totalPaid || 0)}</div>
    <div class="invoice-total">Remaining: ${formatMoney(sale.remainingBalance || 0)}</div>
  `;

  return AlnawaaI18n.html`
    <section class="invoice-paper sales-invoice-paper ${isInternal ? "internal-invoice" : "customer-invoice"}">
      <div class="invoice-head">
        ${documentBrandMarkup()}
        <div class="document-title-block">
          <strong>${documentTitle}</strong>
          <p>${escapeHtml(sale.invoiceNumber)}</p>
          <p>Date: ${formatDate(sale.date)}</p>
          <p>Due: ${formatDate(saleDueDate(sale))}</p>
          <p>Method: ${escapeHtml(sale.paymentMethod || "N/A")}</p>
          <p>Status: ${escapeHtml(sale.paymentStatus)}</p>
        </div>
      </div>
      <div>
        <strong>Bill to</strong>
        <p>${escapeHtml(customer?.name || "Unknown customer")}</p>
        <p>${escapeHtml(customer?.type || "Customer")} | ${escapeHtml(customer?.phone || "")}</p>
        <p>${escapeHtml(customer?.address || "")}</p>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            ${isInternal ? AlnawaaI18n.html`
              <tr>
                <th>Product</th>
                <th>Batch</th>
                <th>Qty</th>
                <th>Unit price</th>
                <th>Unit cost</th>
                <th>Total</th>
                <th>Profit</th>
              </tr>
            ` : AlnawaaI18n.html`
              <tr>
                <th>Product</th>
                <th>Batch</th>
                <th>Production</th>
                <th>Expiry</th>
                <th>Qty</th>
                <th>Unit price</th>
                <th>Total</th>
              </tr>
            `}
          </thead>
          <tbody class="invoice-product-rows">${rows}</tbody>
        </table>
      </div>
      ${bonusSection}
      ${sale.notes ? AlnawaaI18n.html`<p><strong>Notes:</strong> ${escapeHtml(sale.notes)}</p>` : ""}
      ${internalDetails}
      <div class="invoice-summary">
        ${summaryMarkup}
      </div>
      ${paymentSection}
      <div class="signature-grid">
        <div class="signature-box">Customer signature</div>
        <div class="signature-box">Company representative</div>
        <div class="signature-box">Stamp</div>
      </div>
      ${documentFooterMarkup()}
    </section>
  `;
}

async function printSelectedInvoice(type = "customer") {
  const invoiceId = selectedInvoiceId;
  if (!invoiceId) return;
  try {
    await reloadData();
    if (!canUseFeature("invoices") || !state.sales.some(sale => sale.id === invoiceId)) {
      toast(financialStatusLabel("unauthorized"));
      return;
    }
    if (type === "internal" && !canUseInternalInvoice()) {
      toast("Internal invoices are available to authorized financial users only.");
      return;
    }
    elements.printArea.innerHTML = invoiceMarkup(invoiceId, type);
    window.print();
  } catch (error) {
    toastError(error);
  }
}

async function markInvoicePaid() {
  const sale = state.sales.find((item) => item.id === selectedInvoiceId);
  if (!sale) return;
  if ((sale.remainingBalance || 0) <= 0) return toast("Invoice is already paid.");
  try {
    const response = await api(`/api/sales/${encodeURIComponent(sale.id)}/payments`, {
      method: "POST",
      body: {
        amount: sale.remainingBalance,
        date: new Date().toISOString().slice(0, 10),
        method: "Cash",
        accountId: (state.paymentAccounts ?? state.bankAccounts)[0]?.id,
        notes: "Full payment from invoice",
      },
    });
    await reloadData();
    openInvoice(sale.id);
    openDocument("Customer Payment Receipt", customerPaymentReceiptMarkup(response.payment));
    toast("Invoice marked as paid.");
  } catch (error) {
    toastError(error);
  }
}

async function deleteSale(id) {
  const localizedActionKey = "deleteSale" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    const sale = state.sales.find((item) => item.id === id);
    if (!sale) return;
    const message = AlnawaaI18n.msg`Void ${sale.invoiceNumber}? This reverses the sale/invoice, receipts, and returns sold quantities to stock.`;
    if (!(await localizedDialogs.confirm(message))) return;
    if (!sameActionSession()) return;
    const reason = await localizedDialogs.prompt("Void reason (required for the financial audit trail):");
    if (!sameActionSession()) return;
    if (reason === null) return;
    if (reason.trim().length < 3) return toast("Enter a void reason of at least 3 characters.");
    try {
      await api(`/api/sales/${encodeURIComponent(id)}`, { method: "DELETE", body: { reason: reason.trim() } });
      if (selectedInvoiceId === id && elements.invoiceDialog.open) {
        elements.invoiceDialog.close();
        selectedInvoiceId = null;
      }
      await reloadData();
      toast(AlnawaaI18n.msg`${sale.invoiceNumber} voided and stock restored.`);
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

function openPaymentDialog() {
  const sale = state.sales.find((item) => item.id === selectedInvoiceId);
  if (!sale) return toast("Open an invoice first.");
  document.getElementById("paymentAmount").value = sale.remainingBalance || 0;
  document.getElementById("paymentDate").value = new Date().toISOString().slice(0, 10);
  elements.paymentDialog.showModal();
}

function handleDebtControlChange(event) {
  if (event.target.id === "debtPaymentCustomer") {
    selectedDebtCustomerId = event.target.value;
    selectedDebtInvoiceId = null;
  }
  if (event.target.id === "debtPaymentInvoice") {
    selectedDebtInvoiceId = event.target.value;
    syncDebtPaymentAmount();
    renderCustomerDebtDetail();
    return;
  }
  renderCustomerDebts();
}

function selectDebtCustomer(customerId, options = {}) {
  selectedDebtCustomerId = customerId;
  selectedDebtInvoiceId = null;
  if (options.openView && activeView !== "customerDebts") {
    setView("customerDebts");
  } else {
    renderCustomerDebts();
  }
  if (options.focusPayment) {
    document.getElementById("customerDebtPaymentPanel")?.scrollIntoView({ block: "start" });
  }
}

function hydrateDebtPaymentInvoices() {
  const customerSelect = document.getElementById("debtPaymentCustomer");
  const invoiceSelect = document.getElementById("debtPaymentInvoice");
  if (!customerSelect || !invoiceSelect) return;

  if (selectedDebtCustomerId && [...customerSelect.options].some((option) => option.value === selectedDebtCustomerId)) {
    customerSelect.value = selectedDebtCustomerId;
  }

  const customerId = customerSelect.value || selectedDebtCustomerId || "";
  const openInvoices = customerOpenInvoices(customerId);
  invoiceSelect.innerHTML = openInvoices.length
    ? openInvoices.map((sale) => optionMarkup(sale.id, `${sale.invoiceNumber} | ${formatMoney(sale.remainingBalance || 0)} | due ${formatDate(saleDueDate(sale))}`)).join("")
    : AlnawaaI18n.html`<option value="">No open invoices</option>`;

  const nextInvoiceId = openInvoices.some((sale) => sale.id === selectedDebtInvoiceId)
    ? selectedDebtInvoiceId
    : openInvoices[0]?.id || "";
  const changedInvoice = invoiceSelect.value !== nextInvoiceId;
  invoiceSelect.value = nextInvoiceId;
  selectedDebtInvoiceId = nextInvoiceId || null;
  const amount = document.getElementById("debtPaymentAmount");
  if (changedInvoice || !amount?.value) syncDebtPaymentAmount();
}

function syncDebtPaymentAmount() {
  const sale = state.sales.find((item) => item.id === selectedDebtInvoiceId);
  const amount = document.getElementById("debtPaymentAmount");
  if (amount) amount.value = sale ? String(roundMoney(sale.remainingBalance || 0)) : "";
}

async function saveDebtPayment(event) {
  event.preventDefault();
  const saleId = getValue("debtPaymentInvoice");
  if (!saleId) return toast("Select an open invoice first.");
  const payload = {
    amount: getNumber("debtPaymentAmount"),
    date: getValue("debtPaymentDate"),
    method: getValue("debtPaymentMethod"),
    accountId: getValue("debtPaymentAccount"),
    notes: getValue("debtPaymentNotes"),
  };
  try {
    const response = await api(`/api/sales/${encodeURIComponent(saleId)}/payments`, { method: "POST", body: payload });
    selectedDebtCustomerId = response.payment.customerId;
    selectedDebtInvoiceId = saleId;
    event.target.reset();
    await reloadData();
    document.getElementById("debtPaymentDate").value = currentDateOnly();
    openDocument("Customer Payment Receipt", customerPaymentReceiptMarkup(response.payment));
    toast(AlnawaaI18n.msg`${response.payment.receiptNumber} created.`);
  } catch (error) {
    toastError(error);
  }
}

function openSupplierPaymentDialog(purchaseId) {
  selectedPurchaseId = purchaseId;
  const purchase = state.purchases.find((item) => item.id === purchaseId);
  if (!purchase) return toast("Purchase invoice not found.");
  document.getElementById("supplierPaymentAmount").value = purchase.remainingBalance || 0;
  document.getElementById("supplierPaymentDate").value = new Date().toISOString().slice(0, 10);
  elements.supplierPaymentDialog.showModal();
}

function openDeliveryDialog() {
  const sale = state.sales.find((item) => item.id === selectedInvoiceId);
  if (!sale) return toast("Open an invoice first.");
  const customer = state.customers.find((item) => item.id === sale.customerId);
  document.getElementById("deliveryDate").value = new Date().toISOString().slice(0, 10);
  document.getElementById("deliveryCustomerType").value = customer?.type || "Customer";
  document.getElementById("deliveryPerson").value = currentUser.name;
  elements.deliveryDialog.showModal();
}

function printDeliveryReceipt() {
  const sale = state.sales.find((item) => item.id === selectedInvoiceId);
  if (!sale) return toast("Open an invoice first.");
  const receipt = latestDeliveryReceipt(sale.id);
  if (!receipt) return openDeliveryDialog();
  openDocument("Goods Delivery Receipt", deliveryReceiptMarkup(receipt));
}

/** @param {string} saleId */
function latestDeliveryReceipt(saleId) {
  return [...state.deliveryReceipts].reverse().find(receipt => receipt.saleId === saleId);
}

function saveManualReceipt() {
  syncManualReceiptPrintArea();
  toast("Receipt saved.");
}

function clearManualReceipt() {
  elements.receiptEditor.querySelectorAll("[data-receipt-field]").forEach((field) => {
    field.textContent = "";
  });
  elements.printArea.innerHTML = "";
  toast("Receipt form cleared.");
}

function printManualReceipt() {
  syncManualReceiptPrintArea();
  window.print();
}

function syncManualReceiptPrintArea() {
  const receipt = elements.receiptEditor.querySelector(".payment-receipt-paper");
  if (receipt) elements.printArea.innerHTML = receipt.outerHTML;
}

function customerPaymentReceiptMarkup(payment) {
  const sale = state.sales.find((item) => item.id === payment.saleId);
  const customer = state.customers.find((item) => item.id === payment.customerId);
  const previousBalance = roundMoney(Number(payment.remainingBalance || 0) + Number(payment.amount || 0));
  const totalPaidSoFar = payment.totalPaidSoFar ?? (sale ? sale.totalPaid : payment.amount);
  const remaining = payment.remainingBalance ?? (sale ? sale.remainingBalance : 0);
  return AlnawaaI18n.html`
    <section class="invoice-paper">
      <div class="invoice-head">
        ${documentBrandMarkup()}
        <div class="document-title-block">
          <strong>Customer Payment Receipt</strong>
          <strong>${escapeHtml(payment.receiptNumber)}</strong>
          <p>Date: ${formatDate(payment.date)}</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <tbody>
            <tr><th>Customer</th><td>${escapeHtml(customer?.name || "")}</td></tr>
            <tr><th>Phone</th><td>${escapeHtml(customer?.phone || "")}</td></tr>
            <tr><th>Invoice</th><td>${escapeHtml(sale?.invoiceNumber || payment.invoiceNumber || "")}</td></tr>
            <tr><th>Invoice total</th><td>${formatMoney(sale?.total || payment.invoiceTotal || 0)}</td></tr>
            <tr><th>Previous balance</th><td>${formatMoney(previousBalance)}</td></tr>
            <tr><th>Amount received</th><td>${formatMoney(payment.amount)}</td></tr>
            <tr><th>Total paid so far</th><td>${formatMoney(totalPaidSoFar)}</td></tr>
            <tr><th>Remaining balance</th><td>${formatMoney(remaining)}</td></tr>
            <tr><th>Payment method</th><td>${ui(payment.method || "")}</td></tr>
            <tr><th>Bank / cashbox</th><td>${escapeHtml(payment.bankAccountName || "")}</td></tr>
            <tr><th>Received by</th><td>${escapeHtml(payment.receivedBy || "")}</td></tr>
            <tr><th>Notes</th><td>${escapeHtml(payment.notes || "")}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="signature-grid">
        <div class="signature-box">Customer signature</div>
        <div class="signature-box">Received by signature</div>
        <div class="signature-box">Stamp</div>
      </div>
      ${documentFooterMarkup()}
    </section>
  `;
}

function printSelectedCustomerStatement() {
  openCustomerStatement(selectedDebtCustomerId);
}

function creditLimitWarningText(warning) {
  return `${warning.customerName} exceeds credit limit by ${formatMoney(warning.exceededBy)}. Projected balance ${formatMoney(warning.projectedOutstanding)}.`;
}

function supplierPaymentVoucherMarkup(payment) {
  const purchase = state.purchases.find((item) => item.id === payment.purchaseId);
  const supplier = state.suppliers.find((item) => item.id === payment.supplierId);
  const paidSoFar = purchase ? supplierPaymentsForPurchase(purchase.id).reduce((sum, item) => sum + item.amount, 0) : payment.totalPaidSoFar || payment.amount;
  const remaining = purchase ? purchase.remainingBalance : payment.remainingBalance || 0;
  return AlnawaaI18n.html`
    <section class="invoice-paper">
      <div class="invoice-head">
        ${documentBrandMarkup()}
        <div class="document-title-block">
          <strong>Supplier Payment Voucher</strong>
          <strong>${escapeHtml(payment.voucherNumber)}</strong>
          <p>Date: ${formatDate(payment.date)}</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <tbody>
            <tr><th>Supplier</th><td>${escapeHtml(supplier?.name || payment.supplierName || "")}</td></tr>
            <tr><th>Purchase invoice</th><td>${escapeHtml(purchase?.invoiceNumber || purchase?.id || payment.purchaseId || "")}</td></tr>
            <tr><th>Purchase total</th><td>${formatMoney(purchase?.total || 0)}</td></tr>
            <tr><th>Amount paid</th><td>${formatMoney(payment.amount)}</td></tr>
            <tr><th>Total paid so far</th><td>${formatMoney(paidSoFar)}</td></tr>
            <tr><th>Remaining balance</th><td>${formatMoney(remaining)}</td></tr>
            <tr><th>Payment method</th><td>${ui(payment.method)}</td></tr>
            <tr><th>Bank / cashbox</th><td>${escapeHtml(payment.bankAccountName || "")}</td></tr>
            <tr><th>Paid by</th><td>${escapeHtml(payment.paidBy || "")}</td></tr>
            <tr><th>Notes</th><td>${escapeHtml(payment.notes || "")}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="signature-grid">
        <div class="signature-box">Paid by signature</div>
        <div class="signature-box">Supplier signature</div>
        <div class="signature-box">Stamp</div>
      </div>
      ${documentFooterMarkup()}
    </section>
  `;
}

function deliveryReceiptMarkup(receipt) {
  const sale = state.sales.find((item) => item.id === receipt.saleId);
  const rows = (receipt.items || []).map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.batch)}</td>
      <td>${formatDate(item.expiry)}</td>
      <td>${item.quantity}</td>
    </tr>
  `).join("");
  const bonusItems = receipt.bonusItems || sale?.bonusItems || [];
  const bonusRows = bonusItems.map((item) => AlnawaaI18n.html`
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.batch)}</td>
      <td>${formatDate(item.expiry)}</td>
      <td>${item.quantity}</td>
      <td><strong class="free-label">FREE</strong></td>
    </tr>
  `).join("");
  const bonusSection = bonusItems.length ? AlnawaaI18n.html`
    <h3>Bonus</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th>Quantity delivered</th><th>Price</th></tr></thead>
        <tbody>${bonusRows}</tbody>
      </table>
    </div>
  ` : "";
  return AlnawaaI18n.html`
    <section class="invoice-paper">
      <div class="invoice-head">
        ${documentBrandMarkup()}
        <div class="document-title-block">
          <strong>Goods Delivery Receipt</strong>
          <strong>${escapeHtml(receipt.receiptNumber)}</strong>
          <p>Date: ${formatDate(receipt.date)}</p>
          <p>Invoice: ${escapeHtml(receipt.invoiceNumber)}</p>
        </div>
      </div>
      <div>
        <strong>Customer</strong>
        <p>${escapeHtml(receipt.customerName)}</p>
        <p>${escapeHtml(receipt.customerType)} | Receiver: ${escapeHtml(receipt.receiverName || "")} ${escapeHtml(receipt.receiverPhone || "")}</p>
        <p>Delivered by: ${escapeHtml(receipt.deliveryPerson || "")}</p>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th>Quantity delivered</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${bonusSection}
      <div class="invoice-total">Invoice total: ${formatMoney(receipt.total || sale?.total || 0)}</div>
      <p><strong>Notes:</strong> ${escapeHtml(receipt.notes || "")}</p>
      <div class="signature-grid">
        <div class="signature-box">Customer signature</div>
        <div class="signature-box">Company representative signature</div>
        <div class="signature-box">Stamp</div>
      </div>
      ${documentFooterMarkup()}
    </section>
  `;
}

function openDocument(title, html) {
  selectedDocumentHtml = html;
  AlnawaaI18n.setText(elements.documentTitle, title);
  elements.documentPreview.innerHTML = html;
  elements.printArea.innerHTML = html;
  elements.documentDialog.showModal();
}

function printCurrentDocument() {
  if (!selectedDocumentHtml) return;
  elements.printArea.innerHTML = selectedDocumentHtml;
  window.print();
}

async function updateModule(key, enabled) {
  try {
    await api(`/api/modules/${encodeURIComponent(key)}`, {
      method: "PATCH",
      body: { enabled },
    });
    await reloadData();
    toast(AlnawaaI18n.msg`${AlnawaaI18n.message(titleCase(key))} module ${AlnawaaI18n.message(enabled ? "enabled" : "disabled")}.`);
  } catch (error) {
    toastError(error);
    await reloadData();
  }
}

async function updateFeatureVisibility(role, featureKey, visible) {
  try {
    const hidden = new Set(state.featureVisibility?.[role] || []);
    if (visible) hidden.delete(featureKey);
    else hidden.add(featureKey);
    await api("/api/feature-visibility", {
      method: "PATCH",
      body: { role, hiddenFeatures: [...hidden] },
    });
    await reloadData();
    toast(AlnawaaI18n.msg`${AlnawaaI18n.message(role)} ${AlnawaaI18n.message(featureLabel(featureKey))} ${AlnawaaI18n.message(visible ? "Visible" : "Hidden")}.`);
  } catch (error) {
    toastError(error);
    await reloadData();
  }
}

async function resetSystemData() {
  const localizedActionKey = "resetSystemData" + ':' + JSON.stringify(arguments[0] ?? '');
  if (pendingLocalizedActions.has(localizedActionKey)) return;
  pendingLocalizedActions.add(localizedActionKey);
  const actionUserId = currentUser?.id;
  const actionCsrfToken = csrfToken;
  const sameActionSession = () => currentUser?.id === actionUserId && csrfToken === actionCsrfToken;
  try {
    if (!(await localizedDialogs.confirm("Reset AlnawaaERP to a blank starting system on this server?"))) return;
    if (!sameActionSession()) return;
    const currentPassword = await localizedDialogs.prompt("Enter your current administrator password to authorize this destructive reset:", "", {}, { type: "password" });
    if (!sameActionSession()) return;
    if (currentPassword === null) return;
    if (!currentPassword) return toast("Current administrator password is required.");
    try {
      state = await api("/api/reset", { method: "POST", body: { confirmation: "RESET", currentPassword } });
      render();
      toast("Blank system restored.");
    } catch (error) {
      toastError(error);
    }
  } finally { pendingLocalizedActions.delete(localizedActionKey); }
}

async function refreshOperationalReportAccess() {
  try {
    await reloadData();
    if (canUseFeature("reports")) return true;
    toast(financialStatusLabel("unauthorized"));
  } catch (error) {
    toastError(error);
  }
  return false;
}

async function printReportView() {
  if (!await refreshOperationalReportAccess()) return;
  selectedDocumentHtml = reportPrintMarkup();
  elements.printArea.innerHTML = selectedDocumentHtml;
  window.print();
}

async function exportReportCsv() {
  if (!await refreshOperationalReportAccess()) return;
  const { from, to, customerId, supplierId } = reportFilters();
  const rows = [["Report", "Date", "Name", "Reference", "Amount"]];
  if (financialStatus("reportSales") !== "ready") rows.push(["sales", "", "", financialStatusLabel(financialStatus("reportSales")), ""]);
  else state.sales.filter((sale) => inDateRange(sale.date, from, to) && (!customerId || sale.customerId === customerId))
    .forEach((sale) => rows.push(["Sales", sale.date, customerName(sale.customerId), sale.invoiceNumber, sale.total]));
  if (financialStatus("purchases") !== "ready") rows.push(["purchases", "", "", financialStatusLabel(financialStatus("purchases")), ""]);
  else state.purchases.filter((purchase) => inDateRange(purchase.date, from, to) && (!supplierId || purchase.supplierId === supplierId))
    .forEach((purchase) => rows.push(["Purchases", purchase.date, supplierName(purchase.supplierId), medicineName(purchase.medicineId), purchase.total]));
  if (financialStatus("reportExpenses") !== "ready") rows.push(["expenses", "", "", financialStatusLabel(financialStatus("reportExpenses")), ""]);
  else state.expenses.filter(expense => isOperatingExpense(expense, state.salaryPayments) && inDateRange(expense.date, from, to))
    .forEach((expense) => rows.push([expense.expense_type === "FIXED" ? "Fixed Expenses" : expense.expense_type === "VARIABLE" ? "Variable Expenses" : "Unclassified Expenses", expense.date, expenseDescription(expense), expense.expenseNumber, expense.amount]));
  if (financialStatus("payroll") !== "ready") rows.push(["Payroll", "", "", financialStatusLabel(financialStatus("payroll")), ""]);
  else state.salaryPayments.filter(salary => inDateRange(salary.date, from, to))
    .forEach(salary => rows.push(["Payroll", salary.date, salary.employeeName, salary.id, salary.netPaidAmount]));
  downloadText(`AlnawaaERP-report-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"), "text/csv");
}

function reportPrintMarkup() {
  const { from, to } = reportFilters();
  return AlnawaaI18n.html`
    <section class="invoice-paper">
      <div class="invoice-head">
        ${documentBrandMarkup()}
        <div class="document-title-block">
          <strong>Reports</strong>
          <strong>${escapeHtml(from || "All dates")} - ${escapeHtml(to || "All dates")}</strong>
        </div>
      </div>
      <div class="report-cards">${elements.financialReport.innerHTML}</div>
      <h3>Customer Balances</h3>
      <div class="table-wrap"><table><tbody>${elements.customerBalanceTable.innerHTML || emptyTableRow("No balances.", 6)}</tbody></table></div>
      <h3>Supplier Balances</h3>
      <div class="table-wrap"><table><tbody>${elements.supplierBalanceTable.innerHTML || emptyTableRow("No balances.", 4)}</tbody></table></div>
      ${documentFooterMarkup()}
    </section>
  `;
}

function downloadText(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function findMedicine(id) {
  return state?.medicines.find((medicine) => medicine.id === id);
}

function medicineName(id) {
  return findMedicine(id)?.name
    || state.sales.flatMap((sale) => [...(sale.items || []), ...(sale.bonusItems || [])]).find((item) => item.medicineId === id)?.name
    || "Unknown medicine";
}

function supplierName(id) {
  return state.suppliers.find((supplier) => supplier.id === id)?.name || "Unknown supplier";
}

function customerName(id) {
  return state.customers.find((customer) => customer.id === id)?.name || "Unknown customer";
}

function findVendor(id) {
  return (state.vendors || []).find((vendor) => vendor.id === id);
}

function vendorName(id) {
  return findVendor(id)?.name || "Unknown vendor";
}

function activeVendors() {
  return [...(state.vendors || [])]
    .filter((vendor) => vendor.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function findPartner(id) {
  return (state?.partners || []).find((partner) => partner.id === id);
}

function partnerProductLinks(partnerId) {
  return (state?.partnerProductLinks || [])
    .filter((link) => link.partnerId === partnerId)
    .sort((a, b) => partnerMedicineLabel(a.medicineId).localeCompare(partnerMedicineLabel(b.medicineId)));
}

function selectPartner(id, options = {}) {
  if (!findPartner(id)) return;
  selectedPartnerId = id;
  editingPartnerLinkId = null;
  partnerFormOpen = false;
  partnerLinkFormOpen = false;
  partnerDetailsOpen = options.openView === false ? false : true;
  if (options.openView) setView("partners");
  else renderPartners();
}

function partnerMedicineLabel(medicineId) {
  const medicine = findMedicine(medicineId);
  if (medicine) return `${medicine.name} ${medicine.batch || ""} ${medicine.sku || ""}`.trim();
  const saleItem = (state?.sales || [])
    .flatMap((sale) => [...(sale.items || []), ...(sale.bonusItems || [])])
    .find((item) => item.medicineId === medicineId);
  return `${saleItem?.name || "Unknown medicine"} ${saleItem?.batch || ""}`.trim();
}

function partnerLinkMedicineOptions(links, editingLink) {
  const linkedMedicineIds = new Set(
    links.filter((link) => link.id !== editingLink?.id).map((link) => link.medicineId)
  );
  return [...(state?.medicines || [])]
    .sort((a, b) => partnerMedicineLabel(a.id).localeCompare(partnerMedicineLabel(b.id)))
    .map((medicine) => {
      const selected = medicine.id === editingLink?.medicineId ? " selected" : "";
      const alreadyLinked = linkedMedicineIds.has(medicine.id);
      const label = AlnawaaI18n.msg`${medicine.name} | batch ${medicine.batch || "N/A"} | ${medicine.sku || "No SKU"}`;
      return AlnawaaI18n.markup(alreadyLinked ? AlnawaaI18n.msg`${label} — already linked` : label, "option", ` value="${escapeHtml(medicine.id)}"${selected}${alreadyLinked ? " disabled" : ""}`);
    }).join("");
}

function partnerProductPerformance(link) {
  let units = 0;
  let revenue = 0;
  let cogs = 0;
  const saleIds = [];

  for (const sale of state?.sales || []) {
    const saleItems = [...(sale.items || []), ...(sale.bonusItems || [])].filter((item) => item.medicineId === link.medicineId);
    if (!saleItems.length) continue;
    saleIds.push(sale.id);
    for (const item of saleItems) {
      const quantity = Number(item.quantity || 0);
      const unitPrice = Number(item.unitPrice || 0);
      units += quantity;
      revenue += Number(item.lineTotal ?? quantity * unitPrice);
      if (Number.isFinite(item.unitCost)) cogs += quantity * item.unitCost;
    }
  }

  const grossProfit = roundMoney(revenue - cogs);
  const percentage = Number(link.percentage || 0);
  return {
    units: roundMoney(units),
    revenue: roundMoney(revenue),
    cogs: roundMoney(cogs),
    grossProfit,
    share: roundMoney(Math.max(grossProfit, 0) * percentage / 100),
    saleIds,
  };
}

function partnerShareSummary(partnerId) {
  const productPerformance = partnerProductLinks(partnerId).map((link) => partnerProductPerformance(link));
  const total = productPerformance.reduce((summary, performance) => ({
    units: summary.units + performance.units,
    revenue: summary.revenue + performance.revenue,
    cogs: summary.cogs + performance.cogs,
    grossProfit: summary.grossProfit + performance.grossProfit,
    share: summary.share + performance.share,
    saleIds: [...summary.saleIds, ...performance.saleIds],
  }), { units: 0, revenue: 0, cogs: 0, grossProfit: 0, share: 0, saleIds: [] });
  const grossProfit = roundMoney(total.grossProfit);
  const share = roundMoney(total.share);
  return {
    units: roundMoney(total.units),
    revenue: roundMoney(total.revenue),
    cogs: roundMoney(total.cogs),
    grossProfit,
    share,
    companyAfterShare: roundMoney(grossProfit - share),
    invoiceCount: new Set(total.saleIds).size,
  };
}

function formatPartnerPercentage(value) {
  return `${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
}

function expenseDescription(expense) {
  return expense.description || expense.category || "Expense";
}

function supplierMedicines(id) {
  return state.medicines.filter((medicine) => medicine.supplierId === id).length;
}

function customerSales(id) {
  return state.sales.filter((sale) => sale.customerId === id).length;
}

function customersForMedicalRep(medicalRepId) {
  return state.customers.filter((customer) => customer.medicalRepId === medicalRepId);
}

function medicalRepName(medicalRepId) {
  return state.medicalReps.find((medicalRep) => medicalRep.id === medicalRepId)?.name || t("Unassigned");
}

function saleItemsMessage(sale) {
  const items = sale.items || [];
  const bonusCount = (sale.bonusItems || []).length;
  const bonusLabel = bonusCount ? AlnawaaI18n.msg` + ${bonusCount} bonus` : "";
  if (items.length === 1) return AlnawaaI18n.msg`${items[0].name} (${items[0].batch})${bonusLabel}`;
  return AlnawaaI18n.msg`${items.length} items${bonusLabel}`;
}

function saleItemsLabel(sale) {
  const items = sale.items || [];
  const bonusCount = (sale.bonusItems || []).length;
  const bonusLabel = bonusCount ? ` + ${bonusCount} bonus` : "";
  if (items.length === 1) return `${items[0].name} (${items[0].batch})${bonusLabel}`;
  return `${items.length} items${bonusLabel}`;
}

function bonusItemsLabel(sale) {
  return (sale.bonusItems || []).map((item) => `${item.name} (${item.batch}) FREE`).join(" ");
}

/** @param {{items?: {quantity?: number, unitCost?: unknown}[], bonusItems?: {quantity?: number, unitCost?: unknown}[]}} sale */
function saleItemCostTotal(sale) {
  return [...(sale.items || []), ...(sale.bonusItems || [])].reduce(
    (sum, item) => sum + BigInt(item.quantity || 0) * profitUnits(item.unitCost), 0n);
}

function isProtectedAccount(id) {
  return ["acct-cashbox", "acct-al-nouran", "acct-jumhouria"].includes(id);
}

function isBankAccountEditable(account) {
  return Boolean(account) && currentUser?.role === "Admin";
}

function supplierPaymentsForPurchase(purchaseId) {
  return state.supplierPayments.filter((payment) => payment.purchaseId === purchaseId);
}

function stockStatus(medicine) {
  const days = daysUntil(medicine.expiry);
  if (days < 0) return { label: "Expired", type: "danger" };
  if (days <= 90) return { label: "Near expiry", type: "danger" };
  if (medicine.stock <= medicine.reorderLevel) return { label: "Low stock", type: "warning" };
  return { label: "Available", type: "success" };
}

function daysUntil(dateText) {
  if (!dateText) return Infinity;
  const target = new Date(`${dateText}T00:00:00`);
  const now = new Date();
  const ms = target.getTime() - now.setHours(0, 0, 0, 0);
  return Math.ceil(ms / 86400000);
}

function paymentPill(status) {
  const type = status === "Paid" ? "success" : status === "Partially Paid" || status === "Partial" ? "warning" : "danger";
  return pill(status, type);
}

function deliveryPill(status) {
  const type = status === "Delivered" ? "success" : status === "Scheduled" ? "warning" : "";
  return pill(status, type);
}

function pill(label, type = "") {
  return `<span class="pill ${type}">${ui(label)}</span>`;
}

function customerBalances() {
  return state.customers.map((customer) => {
    const invoices = state.sales.filter((sale) => sale.customerId === customer.id);
    const payments = state.customerPayments.filter((payment) => payment.customerId === customer.id);
    const totalInvoices = roundMoney(invoices.reduce((sum, sale) => sum + sale.total, 0));
    const totalPaid = roundMoney(payments.reduce((sum, payment) => sum + payment.amount, 0));
    return {
      customerId: customer.id,
      customerName: customer.name,
      totalInvoices,
      totalPaid,
      balance: roundMoney(Math.max(totalInvoices - totalPaid, 0)),
      unpaidCount: invoices.filter((sale) => sale.paymentStatus === "Unpaid").length,
      partialCount: invoices.filter((sale) => sale.paymentStatus === "Partially Paid" || sale.paymentStatus === "Partial").length,
      payments,
      unpaidInvoices: invoices.filter((sale) => sale.paymentStatus !== "Paid"),
    };
  });
}

function customerDebtRows() {
  const balances = customerBalances();
  return state.customers.map((customer) => {
    const balance = balances.find((item) => item.customerId === customer.id) || emptyCustomerDebtRow(customer);
    const customerInvoices = state.sales.filter((sale) => sale.customerId === customer.id);
    const openInvoices = customerOpenInvoices(customer.id);
    const today = currentDateOnly();
    const nearestDueDate = openInvoices
      .map(saleDueDate)
      .filter(Boolean)
      .sort()[0] || "";
    const overdueInvoices = openInvoices.filter((sale) => daysBetween(today, saleDueDate(sale)) > 0);
    const dueSoonInvoices = openInvoices.filter((sale) => {
      const daysUntilDue = daysBetween(saleDueDate(sale), today);
      return daysUntilDue >= 0 && daysUntilDue <= 7;
    });
    const creditLimit = Number(customer.creditLimit || 0);
    const balanceAmount = Number(balance.balance || 0);
    return {
      ...balance,
      customerId: customer.id,
      customerName: customer.name,
      totalDebt: Number(balance.totalInvoices || 0),
      phone: customer.phone || "",
      email: customer.email || "",
      address: customer.address || "",
      invoiceNumbers: customerInvoices.map((sale) => sale.invoiceNumber).join(" "),
      creditLimit,
      openInvoices,
      nearestDueDate,
      overdueAmount: roundMoney(overdueInvoices.reduce((sum, sale) => sum + Number(sale.remainingBalance || 0), 0)),
      dueSoonAmount: roundMoney(dueSoonInvoices.reduce((sum, sale) => sum + Number(sale.remainingBalance || 0), 0)),
      exceededBy: state.financialCoverage?.organizationWide && creditLimit > 0 ? roundMoney(Math.max(balanceAmount - creditLimit, 0)) : 0,
    };
  });
}

function emptyCustomerDebtRow(customer) {
  return {
    customerId: customer.id,
    customerName: customer.name,
    totalDebt: 0,
    totalInvoices: 0,
    totalPaid: 0,
    balance: 0,
    unpaidCount: 0,
    partialCount: 0,
    payments: [],
    unpaidInvoices: [],
    invoiceNumbers: "",
  };
}

function filteredCustomerDebtRows(rows) {
  const debtTerm = getValue("debtSearch").toLowerCase();
  const globalTerm = getSearchTerm();
  const terms = [globalTerm, debtTerm].filter(Boolean);
  const sortBy = getValue("debtSort") || "remaining-desc";
  return rows
    .filter((row) => {
      if (debtFilter === "paid" && !(row.balance <= 0 && row.totalDebt > 0)) return false;
      if (debtFilter === "due" && row.balance <= 0) return false;
      if (debtFilter === "overdue" && row.overdueAmount <= 0) return false;
      if (debtFilter === "dueSoon" && row.dueSoonAmount <= 0) return false;
      const values = [
        row.customerName,
        row.phone,
        row.email,
        row.address,
        row.invoiceNumbers,
      ];
      return terms.every((term) => matchesSearch(values, term));
    })
    .sort((a, b) => compareCustomerDebtRows(a, b, sortBy));
}

function compareCustomerDebtRows(a, b, sortBy) {
  if (sortBy === "customer-asc") return a.customerName.localeCompare(b.customerName);
  if (sortBy === "debt-desc") return b.totalDebt - a.totalDebt;
  if (sortBy === "paid-desc") return b.totalPaid - a.totalPaid;
  if (sortBy === "due-asc") return compareDateText(a.nearestDueDate, b.nearestDueDate) || b.balance - a.balance;
  if (sortBy === "overdue-desc") return b.overdueAmount - a.overdueAmount || compareDateText(a.nearestDueDate, b.nearestDueDate);
  return b.balance - a.balance || a.customerName.localeCompare(b.customerName);
}

function compareDateText(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b);
}

function customerDebtStatus(row) {
  if (row.balance <= 0) return { label: "Paid", tone: "success" };
  if (row.overdueAmount > 0) return { label: "Overdue", tone: "danger" };
  if (row.dueSoonAmount > 0) return { label: "Due soon", tone: "warning" };
  return { label: "Due", tone: "" };
}

function customerCreditLimitLabel(row) {
  if (!state.financialCoverage?.organizationWide) return financialStatusLabel("unauthorized");
  if (!row.creditLimit) return AlnawaaI18n.message("No limit configured");
  if (row.exceededBy > 0) return AlnawaaI18n.msg`Over by ${formatMoney(row.exceededBy)}`;
  return AlnawaaI18n.msg`${formatMoney(Math.max(row.creditLimit - row.balance, 0))} available`;
}

function customerOpenInvoices(customerId) {
  return state.sales
    .filter((sale) => sale.customerId === customerId && Number(sale.remainingBalance || 0) > 0)
    .sort((a, b) => compareDateText(saleDueDate(a), saleDueDate(b)) || b.date.localeCompare(a.date));
}

function saleDueDate(sale) {
  return sale?.dueDate || sale?.date || "";
}

function invoiceAgeLabel(invoiceDate) {
  const days = Math.max(daysBetween(currentDateOnly(), invoiceDate), 0);
  return days === 1 ? AlnawaaI18n.msg`${days} day ago` : AlnawaaI18n.msg`${days} days ago`;
}

function supplierBalances() {
  return state.suppliers.map((supplier) => {
    const purchases = state.purchases.filter((purchase) => purchase.supplierId === supplier.id);
    const payments = state.supplierPayments.filter((payment) => payment.supplierId === supplier.id);
    const totalPurchases = roundMoney(purchases.reduce((sum, purchase) => sum + purchase.total, 0));
    const totalPaid = roundMoney(payments.reduce((sum, payment) => sum + payment.amount, 0));
    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      totalPurchases,
      totalPaid,
      balance: roundMoney(Math.max(totalPurchases - totalPaid, 0)),
      payments,
    };
  });
}

function emptyTableRow(message, columns) {
  return AlnawaaI18n.html`<tr><td colspan="${columns}"><div class="empty-state">${ui(message)}</div></td></tr>`;
}

function getValue(id) {
  return document.getElementById(id)?.value.trim() || "";
}

function getNumber(id) {
  return Number(document.getElementById(id)?.value || 0);
}

function getSearchTerm() {
  return elements.search.value.trim().toLowerCase();
}

function matchesSearch(values, term) {
  if (!term) return true;
  return values.filter(Boolean).some((value) => String(value).toLowerCase().includes(term));
}

function reportFilters() {
  return {
    from: getValue("reportDateFrom"),
    to: getValue("reportDateTo"),
    customerId: getValue("reportCustomer"),
    supplierId: getValue("reportSupplier"),
  };
}

function inDateRange(dateText, from, to) {
  if (!dateText) return false;
  if (from && dateText < from) return false;
  if (to && dateText > to) return false;
  return true;
}

/** @param {string} id */
function resetInitialPaymentDate(id) {
  const input = document.getElementById(id);
  if (input instanceof HTMLInputElement) input.value = localPaymentDate();
}

function localPaymentDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function currentDateOnly() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(endDateText, startDateText) {
  const end = new Date(`${endDateText}T00:00:00`);
  const start = new Date(`${startDateText}T00:00:00`);
  if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) return 0;
  return Math.floor((end - start) / 86400000);
}

function sumByDate(items, field, from, to) {
  return items.filter((item) => inDateRange(item.date, from, to)).reduce((sum, item) => sum + Number(item[field] || 0), 0);
}

function currentMonthStart() {
  return `${new Date().toISOString().slice(0, 7)}-01`;
}

function currentMonthEnd() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
}

function formatMoney(value) {
  return currency.format(value || 0);
}

function formatDate(dateText) {
  if (!dateText) return "N/A";
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(`${dateText}T00:00:00`));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 1000) / 1000;
}

function titleCase(text) {
  return text.replace(/(^|[-_\s])\w/g, (match) => match.toUpperCase()).replace(/[-_]/g, " ");
}

function csvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function localizedError(error) {
  const detail = error.originalMessage || error.message || "Request failed";
  return AlnawaaI18n.has(detail) ? detail : AlnawaaI18n.msg`The request could not be completed. Details: ${detail}`;
}

function toastError(error) { toast(localizedError(error)); }

function toast(message) {
  AlnawaaI18n.setText(elements.toast, message);
  elements.toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => elements.toast.classList.remove("show"), 3200);
}
