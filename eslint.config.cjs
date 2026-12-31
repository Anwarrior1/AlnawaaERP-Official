const js = require('@eslint/js');
const globals = require('globals');

const nodeFiles = [
  'server.js', 'lib/**/*.{js,cjs,mjs}', 'scripts/**/*.{js,cjs,mjs}',
  'test/**/*.{js,cjs,mjs}', 'eslint.config.cjs',
];
const browserFiles = ['public/**/*.js'];
const umdFiles = [
  'public/accounting-account-management.js', 'public/accounting-chart.js',
  'public/accounting-journals.js', 'public/accounting-posted-reports.js', 'public/accounting-settings.js', 'public/accounting-period-controls.js', 'public/accounting-subledger-contracts.js', 'public/accounting-subledgers.js',
  'public/accounting-financial-statements.js', 'public/accounting-automatic-posting.js',
  'public/accounting-specialist-contracts.js', 'public/accounting-specialist.js',
  'public/accounting-workspace.js', 'public/customer-statement-layout.js',
  'public/localization-catalog.js', 'public/localization.js',
  'public/localized-dialogs.js', 'public/profit-calculation.js',
];
const rules = {
  ...js.configs.recommended.rules,
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-unused-vars': ['error', {
    args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true,
  }],
};

module.exports = [
  { ignores: [
    '**/node_modules/**', '**/.git/**', 'floorplan/**', 'docs/**',
    'public/assets/**', 'public/fonts/**', 'fonts/**', 'refs/**',
    'data/**', 'backups/**', 'coverage/**', 'dist/**', 'build/**',
  ] },
  { files: [...nodeFiles, ...browserFiles],
    linterOptions: { reportUnusedDisableDirectives: 'error' }, rules },
  { files: nodeFiles, languageOptions: {
    ecmaVersion: 2022, sourceType: 'commonjs', globals: globals.node,
  } },
  { files: ['**/*.mjs'], languageOptions: { sourceType: 'module' } },
  { files: browserFiles, languageOptions: {
    ecmaVersion: 2022, sourceType: 'script', globals: globals.browser,
  } },
  { files: ['test/fixtures/dashboard-next/charts.js', 'test/fixtures/dashboard-next/immersive.js'],
    languageOptions: { sourceType: 'module', globals: globals.browser } },
  { files: umdFiles, languageOptions: {
    globals: { module: 'readonly', require: 'readonly' },
  } },
  { files: ['public/app.js'], languageOptions: { globals: {
    AlnawaaI18n: 'readonly', AlnawaaDialogs: 'readonly', AlnawaaDashboard: 'readonly',
    AccountingWorkspace: 'readonly', CustomerStatementLayout: 'readonly',
    calculateProfit: 'readonly', profitUnits: 'readonly', presentProfitUnits: 'readonly',
  } } },
];
