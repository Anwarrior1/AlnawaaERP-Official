'use strict';

// Loopback-only visual fixture. The application server has no route to these data.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const publicRoot = path.join(__dirname, '../../public');

const point = label => ({ label });
const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'].map(point);
const chart = (id, title, kind, dimension, points, series, options = {}) => ({
  id, title, type: 'chart', chart: { kind, dimension, points, series, unit: 'money', ...options },
});
const series = (label, values) => ({ label, values: values.split(' ') });
const purchaseActivity = chart('ops.purchasing-activity', 'Purchasing Activity', 'area', 'Month', months, [
  series('Purchase orders', '38 42 39 54 51 62'),
], { unit: 'count' });
const aging = (id, title, samples) => chart(id, title, 'stacked', 'Age bucket',
  ['Current', '1–30', '31–60', '61+'].map(point),
  samples.map((values, index) => series(['Group A', 'Group B'][index], values)));

const sampleWarnings = ['incomplete-accounting-period-coverage', 'cash-flow-purpose-unclassified-or-stale'];
const views = {
  operations: [
    { id: 'ops.sales-total', title: 'Sales — All time', type: 'money', amount: '312480.650' },
    { id: 'ops.purchase-total', title: 'Purchases — All time', type: 'money', amount: '186240.375' },
    chart('ops.sales-purchases-trend', 'Sales vs Purchases Trend', 'line', 'Month', months, [
      series('Sales', '42800.125 48410.450 45900.175 57290.875 55130.725 62949.300'),
      series('Purchases', '21400.500 28970.810 27600.065 34110.750 32840.000 41318.250'),
    ]),
    chart('ops.inventory-health', 'Inventory Health', 'donut', 'Status',
      ['Healthy stock', 'Low stock', 'Near expiry', 'Expired'].map(point),
      [series('Batch count', '132 24 13 4')], { unit: 'count' }),
    chart('ops.sales-by-category', 'Sales by Category', 'bar', 'Category',
      ['Medicines', 'Supplements', 'Equipment', 'Personal care'].map(point),
      [series('Sales', '182750.375 54750.125 43520.050 31460.100')], { orientation: 'horizontal' }),
    purchaseActivity,
    { id: 'ops.stock-alerts', title: 'Stock Alerts', type: 'stock', asOf: '2026-11-21', rows: [
      { name: 'Sample item A', batch: 'DEMO-A', quantity: 5, expiry: '2027-03-12', status: 'low-stock' },
      { name: 'Sample item B', batch: 'DEMO-B', quantity: 18, expiry: '2026-12-15', status: 'near-expiry' },
    ] },
    { id: 'ops.recent-sales', title: 'Recent Sales', type: 'sales', rows: [
      { invoiceNumber: 'DEMO-108', date: '2026-11-21', amount: '1240.500' },
      { invoiceNumber: 'DEMO-107', date: '2026-11-20', amount: '880.250' },
    ] },
  ],
  executive: [
    { id: 'posted.income-summary', title: 'Posted income summary', type: 'statement', scope: { code: 'DEMO-NOV', from: '2026-11-01', to: '2026-11-30' },
      amounts: { income: '60940.650', expenses: '45480.300', netProfit: '15460.350' } },
    chart('posted.revenue-profit-trend', 'Posted Revenue and Profit Trend', 'line', 'Month', months, [
      series('Revenue', '38370.125 45150.750 43720.350 54620.670 52960.450 60940.650'),
      series('Posted net result', '8140.450 10480.625 9430.875 13750.500 12920.000 15460.350'),
    ]),
    chart('posted.cash-flow', 'Posted Cash Flow', 'bar', 'Activity',
      ['fs.operating', 'fs.investing', 'fs.financing'].map(point), [
        series('Cash inflows', '55640.125 2100.500 10980.375'),
        series('Cash outflows', '-38370.650 -14880.000 -6640.250'),
      ]),
    aging('posted.receivables-aging', 'Receivables Aging', ['18450.600 9800.450 4400.250 1940.150', '14080.300 6480.125 2140.400 720.000']),
    aging('posted.payables-aging', 'Payables Aging', ['15700.300 7800.250 3600.000 1650.400', '9790.550 4410.125 1380.600 380.250']),
    { id: 'posted.financial-health', title: 'Financial Health Indicators', type: 'indicators', indicators: [
      { label: 'Current ratio', value: '1.82×' }, { label: 'Operating cash coverage', value: '1.35×' },
      { label: 'Posted net margin', value: '25.37%' },
    ] },
    { id: 'posted.coverage-warnings', title: 'Accounting Coverage Warnings', type: 'warnings', warnings: sampleWarnings },
  ],
};
const demoSeries = views.operations.find(widget => widget.id === 'ops.sales-purchases-trend').chart.series;
views.operations[0].sparkline = demoSeries[0].values;
views.operations[1].sparkline = demoSeries[1].values;
const rangeable = ['ops.sales-purchases-trend', 'ops.purchasing-activity', 'posted.revenue-profit-trend'];
const chartRanges = [
  { id: 'six', title: 'June – November', pointCount: 6 },
  { id: 'three', title: 'September – November', pointCount: 3 },
];
for (const [view, widgets] of Object.entries(views)) {
  for (const widget of widgets) {
    Object.assign(widget, { illustrative: true, rangeable: rangeable.includes(widget.id), status: 'ready', basis: view === 'operations' ? 'operational' : 'posted-general-ledger' });
  }
}

function previewPage() {
  const source = fs.readFileSync(path.join(publicRoot, 'index.html'), 'utf8');
  const dashboard = source.match(/<section\b[^>]*\bid="dashboardView"[^>]*>[\s\S]*?(?=<section\b[^>]*\bid="inventoryView")/)?.[0];
  if (!dashboard) throw Error('Dashboard template could not be found');
  return `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Dashboard visual preview</title>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/localization.css"><link rel="stylesheet" href="/dashboard-glass.css"><link rel="stylesheet" href="/preview.css">
</head><body><main class="dashboard-preview ui-kit"><header class="preview-header">
  <div class="preview-brand"><img src="/assets/alnawaa-mark.png" width="42" height="42" alt="">
  <div><p data-preview-label="Alnawaa Medical Group">Alnawaa Medical Group</p><h1 data-preview-label="Dashboard visual preview">Dashboard visual preview</h1></div></div>
  <div class="preview-actions"><button id="previewLanguage" class="button ghost" type="button" lang="ar">العربية</button><button id="previewTheme" class="button ghost" type="button" data-preview-label="Dark mode">Dark mode</button></div>
</header><p class="preview-notice" data-preview-label="Illustrative data only. No ERP database is connected.">Illustrative data only. No ERP database is connected.</p>
${dashboard.replace('id="dashboardView"', 'id="dashboardView" data-dashboard-effects="off"')}
</main>
<script src="/localization-catalog.js"></script><script src="/localization.js"></script>
<script src="/accounting-workspace.js"></script><script src="/dashboard-charts.js"></script><script src="/dashboard.js"></script>
<script src="/preview.js"></script></body></html>`;
}

const previewCss = `
.dashboard-preview { width: min(1440px, calc(100% - 32px)); margin-inline: auto; padding-block: 18px 24px; }
.preview-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-block-end: 14px; }
.preview-brand { display: flex; align-items: center; gap: 12px; }
.preview-brand img { border-radius: 50%; background: #fff; object-fit: contain; }
.preview-brand h1 { margin: 0; font-size: clamp(1.25rem, 3vw, 1.9rem); }
.preview-brand p { margin: 0; font-size: .875rem; color: var(--ui-muted); }
.preview-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.preview-notice { margin-block: 0 18px; padding: 10px 14px; border: 1px solid var(--line); border-radius: var(--radius); background: color-mix(in srgb, var(--accent) 8%, var(--surface)); color: var(--text); }
.dashboard-preview #dashboardView { margin: 0; }
`;

function previewScript() {
  return `(() => {
    const views = ${JSON.stringify(views)};
    const chartRanges = ${JSON.stringify(chartRanges)};
    const layout = {defaultView: 'operations', views: Object.entries(views).map(([id, widgets]) => ({id, widgets}))};
    const catalog = globalThis.AlnawaaI18n;
    const workspace = globalThis.AlnawaaDashboard.mount({
      element: document.getElementById('dashboardView'),
      request: async path => {
        const url = new URL(path, location.href);
        if (url.pathname === '/api/dashboard/layout') return layout;
        if (url.pathname === '/api/dashboard/metrics') return {widgets: views[url.searchParams.get('view')], chartRanges};
        throw new Error('Fixture navigation disabled');
      },
      translate: catalog.t,
      formatAmount: globalThis.AccountingWorkspace.formatAccountingAmount,
      navigate: () => {},
    });
    let language = 'en', theme = 'light';
    const languageButton = document.getElementById('previewLanguage');
    const themeButton = document.getElementById('previewTheme');
    catalog.prepareStatic(document.querySelector('.dashboard-preview'));
    const apply = () => {
      catalog.setLocale(language);
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
      document.body.classList.toggle('rtl', language === 'ar');
      document.body.classList.toggle('theme-dark', theme === 'dark');
      catalog.localize(document.querySelector('.dashboard-preview'));
      languageButton.textContent = language === 'ar' ? 'English' : 'العربية';
      languageButton.lang = language === 'ar' ? 'en' : 'ar';
      themeButton.textContent = catalog.t(theme === 'dark' ? 'Light mode' : 'Dark mode');
      workspace.context('illustrative', true, language);
    };
    themeButton.addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; apply(); });
    languageButton.addEventListener('click', () => { language = language === 'ar' ? 'en' : 'ar'; apply(); });
    apply();
  })();`;
}

const assets = new Map([
  ...['styles.css', 'localization.css', 'dashboard-glass.css'].map(file => ['/' + file, ['text/css', file]]),
  ...['localization-catalog.js', 'localization.js', 'accounting-workspace.js', 'dashboard-charts.js', 'dashboard.js']
    .map(file => ['/' + file, ['text/javascript', file]]),
  ...['cairo-statement-regular.ttf', 'cairo-statement-semibold.ttf'].map(file => ['/fonts/' + file, ['font/ttf', 'fonts/' + file]]),
  ['/assets/alnawaa-mark.png', ['image/png', 'assets/alnawaa-mark.png']],
]);

async function startDashboardVisualPreview({ phase } = {}) {
  const immersive = phase === '2d';
  const next = phase === '2c' || immersive;
  const nextRoot = path.join(__dirname, 'dashboard-next');
  let html = next ? fs.readFileSync(path.join(nextRoot, 'index.html'), 'utf8') : previewPage();
  const js = next ? null : previewScript();
  const nextAssets = new Map([
    ['/next.css', ['text/css', 'styles.css']],
    ['/next-charts.js', ['text/javascript', 'charts.js']],
    ['/next-preview.js', ['text/javascript', 'preview.js']],
  ]);
  if (immersive) {
    html = html.replace('Phase 2C', 'Phase 2D')
      .replace('<html lang=', '<html data-phase="2d" lang=')
      .replace('</head>', '<link rel="stylesheet" href="/immersive.css"></head>')
      .replace('<script defer src="/next-preview.js">', '<script defer src="/immersive.js"></script><script defer src="/next-preview.js">');
    nextAssets.set('/immersive.css', ['text/css', 'immersive.css']);
    nextAssets.set('/immersive.js', ['text/javascript', 'immersive.js']);
  }
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    if (request.method !== 'GET') { response.writeHead(405).end(); return; }
    if (pathname === '/') { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html); return; }
    if (!next && pathname === '/preview.js') { response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(js); return; }
    if (!next && pathname === '/preview.css') { response.writeHead(200, { 'Content-Type': 'text/css' }).end(previewCss); return; }
    if (next && pathname === '/next-data.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' })
        .end(`globalThis.AlNawaaPreviewData = ${JSON.stringify({ views, chartRanges })};`);
      return;
    }
    const nextAsset = next && nextAssets.get(pathname);
    if (nextAsset) {
      const [type, file] = nextAsset;
      response.writeHead(200, { 'Content-Type': type }).end(fs.readFileSync(path.join(nextRoot, file)));
      return;
    }
    const asset = assets.get(pathname);
    if (!asset) { response.writeHead(404).end(); return; }
    const [type, file] = asset;
    response.writeHead(200, { 'Content-Type': type }).end(fs.readFileSync(path.join(publicRoot, file)));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise(resolve => server.close(resolve)),
  };
}

module.exports = { startDashboardVisualPreview };
if (require.main === module) startDashboardVisualPreview({ phase: process.argv[2] }).then(({ url }) => console.log(url)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
