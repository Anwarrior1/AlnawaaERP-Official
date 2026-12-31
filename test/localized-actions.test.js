const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../public/app.js'), 'utf8');
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
function action(name, overrides = {}) {
  const start = source.indexOf(`async function ${name}(`);
  assert.notEqual(start, -1);
  const rest = source.slice(start);
  const end = rest.slice(1).search(/\n(?:async )?function /);
  const code = end < 0 ? rest : rest.slice(0, end + 1);
  const requests = [], messages = [], confirmations = [], prompts = [];
  const confirmation = deferred(), prompt = deferred();
  const context = {
    pendingLocalizedActions: new Set(), currentUser: { id: 'owner' }, csrfToken: 'session-a',
    AlnawaaI18n: { msg(strings, ...values) { return strings.reduce((s, p, i) => s + p + (values[i] ?? ''), ''); } },
    localizedDialogs: { confirm(message) { confirmations.push(message); return confirmation.promise; }, prompt(...args) { prompts.push(args); return prompt.promise; } },
    api: async (path, options) => { requests.push({ path, options }); return {}; }, reloadData: async () => {},
    toast: m => messages.push(m), toastError: e => messages.push(e.message), state: { sales: [{ id: 'sale-1', invoiceNumber: 'INV-1' }] },
    selectedInvoiceId: 'other', elements: { invoiceDialog: { open: false } },
    ...overrides,
  };
  vm.createContext(context); vm.runInContext(`${code}\nthis.run = ${name};`, context);
  return { context, run: context.run, requests, messages, confirmations, prompts, confirmation, prompt };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
test('all destructive handlers await only the shared dialog adapter', () => {
  assert.doesNotMatch(source, /confirmocalizedDialogs|promptlocalizedDialogs/);
  assert.doesNotMatch(source, /(?<!await )localizedDialogs\.(?:confirm|prompt)\(/);
});
test('void remains pending until explicit consent; duplicate invocation cannot queue twice', async () => {
  const h = action('deleteRecord');
  const first = h.run('/api/purchases/one', 'Confirm', 'Deleted', undefined, true);
  await tick(); assert.equal(h.requests.length, 0); assert.equal(h.confirmations.length, 1);
  await h.run('/api/purchases/one', 'Confirm', 'Deleted', undefined, true);
  assert.equal(h.confirmations.length, 1);
  h.confirmation.resolve(true); await tick(); assert.equal(h.prompts.length, 1); assert.equal(h.requests.length, 0);
  h.prompt.resolve('  audit reason  '); await first;
  assert.equal(h.requests.length, 1); assert.equal(h.requests[0].path, '/api/purchases/one');
  assert.equal(JSON.stringify(h.requests[0].options), JSON.stringify({ method: 'DELETE', body: { reason: 'audit reason' } }));
  assert.equal(h.context.pendingLocalizedActions.size, 0);
});
test('cancellation at either void stage and invalid reasons cannot mutate', async () => {
  for (const [consent, reason] of [[false, null], [true, null], [true, ' x ']]) {
    const h = action('deleteRecord'); const pending = h.run('/api/expenses/one', 'Confirm', 'Deleted', undefined, true);
    h.confirmation.resolve(consent); h.prompt.resolve(reason); await pending;
    assert.equal(h.requests.length, 0); assert.equal(h.context.pendingLocalizedActions.size, 0);
  }
});
test('session changes while confirmation or reason is open cancel the original action', async () => {
  for (const stage of ['confirmation', 'reason']) {
    const h = action('deleteSale'); const pending = h.run('sale-1');
    if (stage === 'confirmation') h.context.currentUser = { id: 'other-owner' };
    h.confirmation.resolve(true); await tick();
    if (stage === 'reason') h.context.csrfToken = 'session-b';
    h.prompt.resolve('approved reason'); await pending;
    assert.equal(h.requests.length, 0);
  }
});
test('a confirmed void retains its original invoice identity despite view changes', async () => {
  const h = action('deleteSale'); const pending = h.run('sale-1');
  h.context.selectedInvoiceId = 'sale-2'; h.confirmation.resolve(true); await tick(); h.prompt.resolve('precise reason'); await pending;
  assert.equal(h.requests[0].path, '/api/sales/sale-1');
  assert.equal(h.context.selectedInvoiceId, 'sale-2');
});
test('server rejection stays rejection and guard is released without retry', async () => {
  let attempts = 0;
  const h = action('deleteRecord', { api: async () => { attempts++; throw new Error('Period is locked'); } });
  const pending = h.run('/api/purchases/one', 'Confirm', 'Deleted', undefined, true);
  h.confirmation.resolve(true); h.prompt.resolve('audit reason'); await pending;
  assert.equal(attempts, 1); assert.deepEqual(h.messages, ['Period is locked']); assert.equal(h.context.pendingLocalizedActions.size, 0);
});
test('every entity confirmation cancels with zero mutation requests', async () => {
  const fixtures = [
    ['deleteBonusReportRecord', ['sale-1', 0], { bonusReportRecord: () => ({ bonus: { quantity: 1, name: 'Save' }, sale: { invoiceNumber: 'INV-1' } }) }],
    ['deleteUser', ['user-1'], { state: { users: [{ id: 'user-1', name: 'Delete' }] } }],
    ['deletePartner', ['partner-1'], { findPartner: () => ({ id: 'partner-1', name: 'Active' }) }],
    ['deletePartnerProductLink', ['link-1'], { selectedPartnerId: 'partner-1', findPartner: () => ({ id: 'partner-1', name: 'Active' }), partnerProductLinks: () => [{ id: 'link-1', medicineId: 'medicine-1' }], findMedicine: () => ({ name: 'Cash' }) }],
    ['deleteMedicalRep', ['rep-1'], { state: { medicalReps: [{ id: 'rep-1', name: 'Search' }] } }],
    ['removeCustomerFromMedicalRep', ['rep-1', 'customer-1'], { state: { customers: [{ id: 'customer-1', name: 'Save' }] } }],
    ['transferCustomerToMedicalRep', ['customer-1', 'rep-1'], { state: { customers: [{ id: 'customer-1', name: 'Save' }], medicalReps: [{ id: 'rep-1', name: 'Search' }] }, assignCustomerToMedicalRep: () => assert.fail('cancelled transfer') }],
    ['deleteSale', ['sale-1'], {}], ['resetSystemData', [], {}],
  ];
  for (const [name, args, overrides] of fixtures) {
    const h = action(name, overrides); const pending = h.run(...args);
    h.confirmation.resolve(false); await pending;
    assert.equal(h.requests.length, 0, name); assert.equal(h.prompts.length, 0, name); assert.equal(h.context.pendingLocalizedActions.size, 0, name);
  }
});
test('duplicate void stays guarded while its network request is pending', async () => {
  const reply = deferred(); let attempts = 0;
  const h = action('deleteRecord', { api: async () => { attempts++; return reply.promise; } });
  const first = h.run('/api/purchases/one', 'Confirm', 'Deleted'); h.confirmation.resolve(true); await tick();
  await h.run('/api/purchases/one', 'Confirm', 'Deleted'); assert.equal(attempts, 1); assert.equal(h.confirmations.length, 1);
  reply.resolve({}); await first; assert.equal(h.context.pendingLocalizedActions.size, 0);
});
test('product-link deletion freezes both original IDs while awaiting consent', async () => {
  const partner = { id: 'partner-1', name: 'Save' }, link = { id: 'link-1', medicineId: 'medicine-1' };
  const h = action('deletePartnerProductLink', { selectedPartnerId: 'partner-1', editingPartnerLinkId: null, findPartner: () => partner, partnerProductLinks: () => [link], findMedicine: () => ({ name: 'Delete' }) });
  const pending = h.run('link-1'); h.context.selectedPartnerId = 'partner-2'; partner.id = 'partner-2'; link.id = 'link-2';
  h.confirmation.resolve(true); await pending; assert.equal(h.requests[0].path, '/api/partners/partner-1/product-links/link-1');
});
test('transfer freezes both original IDs rather than mutated entity references', async () => {
  const customer = { id: 'customer-1', name: 'Save' }, target = { id: 'rep-1', name: 'Cash' }, assigned = [];
  const h = action('transferCustomerToMedicalRep', { state: { customers: [customer], medicalReps: [target] }, assignCustomerToMedicalRep: async (...ids) => assigned.push(ids) });
  const pending = h.run('customer-1', 'rep-1'); customer.id = 'customer-2'; target.id = 'rep-2'; h.confirmation.resolve(true); await pending;
  assert.deepEqual(assigned, [['rep-1', 'customer-1']]);
});
test('reset password stage remains explicit and preserves literal RESET token', async () => {
  const h = action('resetSystemData', { render() {} }); const pending = h.run();
  h.confirmation.resolve(true); await tick(); assert.equal(h.requests.length, 0); assert.equal(h.prompts[0][3].type, 'password');
  h.prompt.resolve('actual password'); await pending;
  assert.equal(h.requests[0].path, '/api/reset');
  assert.equal(JSON.stringify(h.requests[0].options.body), JSON.stringify({ confirmation: 'RESET', currentPassword: 'actual password' }));
});

test('JSON data controls and their picker/dialog helpers are withdrawn', () => {
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
 for(const id of ['exportData','importData','downloadBackup','importBackupFile','importDialog','confirmImport','cancelImport','closeImportDialog','importFileName','importFileMeta']){
  assert.doesNotMatch(html,new RegExp('id=["\\x27]'+id+'["\\x27]'));
  assert.ok(!source.includes(id),id+' must not remain in UI source');
 }
 for(const name of ['downloadBackup','openImportFilePicker','handleImportFileSelection','closeImportDialog','importSelectedBackup','formatFileSize'])assert.ok(!source.includes('function '+name+'('),name);
 assert.ok(!source.includes('selectedImportFile'));
});
test('actual startup event binding succeeds without JSON controls and retains report exports', () => {
 const ts=require('typescript'),tree=ts.createSourceFile('app.js',source,ts.ScriptTarget.Latest,true);
 const fn=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name.text==='bindBaseEvents');assert.ok(fn);
 const removed=new Set(['exportData','importData','downloadBackup','importBackupFile','importDialog','confirmImport','cancelImport','closeImportDialog','importFileName','importFileMeta']);
 const bound=[],ctx={};
 const stub=new Proxy(function(){return stub;},{get:()=>stub});
 function visit(n){if(ts.isIdentifier(n))ctx[n.text]=stub;ts.forEachChild(n,visit);}visit(fn);
 const element=id=>({addEventListener:(event,callback)=>bound.push({id,event,callback})});
 ctx.document={addEventListener:()=>{},getElementById:id=>removed.has(id)?null:element(id),querySelectorAll:()=>[]};
 ctx.elements=new Proxy({},{get:(_,id)=>{assert.ok(!removed.has(id),'removed element access: '+id);return element(id);}});
 vm.runInNewContext(fn.getText(tree)+';bindBaseEvents();',ctx);
 for(const id of ['exportReportCsv','printReport','downloadReceiptPdf','resetDemo'])assert.ok(bound.some(b=>b.id===id),id);
 assert.ok(bound.every(b=>!removed.has(b.id)));
});
test('unrelated report/accounting controls and internal JSON API transport remain', () => {
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
 for(const id of ['exportReportCsv','printReport','resetDemo','auditLog'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(source,/async function api\(/);
 assert.ok(source.includes('JSON.stringify'));
 assert.ok(source.includes('accountingWorkspace'));
 const sales=fs.readFileSync(require.resolve('../public/sales-analytics.js'),'utf8');
 assert.ok(sales.includes('xlsx')&&sales.includes('pdf'));
});
