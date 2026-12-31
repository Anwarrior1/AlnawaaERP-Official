const test = require('node:test');
const assert = require('node:assert/strict');
const { createQueue, validationMessage } = require('../public/localized-dialogs');

test('queue binds consent to the original request and settles each request once', async () => {
  const shown = [];
  const queue = createQueue((request, settle) => shown.push({ request, settle }));
  const first = queue.add({ kind: 'confirm', message: 'first' });
  const second = queue.add({ kind: 'prompt', message: 'second' });
  assert.equal(shown.length, 1);
  assert.equal(shown[0].request.message, 'first');
  shown[0].settle(false);
  shown[0].settle(true);
  assert.equal(await first, false);
  assert.equal(shown.length, 2);
  shown[1].settle(null);
  assert.equal(await second, null);
  assert.equal(queue.current(), null);
});

test('queue does not approve opening, refreshing or enqueueing a request', async () => {
  let settle;
  const queue = createQueue((request, done) => { settle = done; });
  let result = 'pending';
  const promise = queue.add({ kind: 'confirm' }).then(value => { result = value; });
  await Promise.resolve();
  assert.equal(result, 'pending');
  assert.equal(queue.current().kind, 'confirm');
  settle(true);
  await promise;
  assert.equal(result, true);
});

test('validation uses browser validity predicates and preserves numeric constraint strings', () => {
  const control = { validity: { valid: false, rangeUnderflow: true }, min: '0.001', max: '99.999' };
  assert.deepEqual(validationMessage(control), { key: 'validation.rangeUnderflow', params: { min: '0.001' } });
  control.validity = { valid: false, stepMismatch: true };
  control.step = '0.001';
  assert.deepEqual(validationMessage(control), { key: 'validation.stepMismatch', params: { step: '0.001' } });
  control.validity = { valid: true };
  assert.equal(validationMessage(control), null);
});

test('validation covers required, type, pattern, length and custom rejection without relaxing them', () => {
  for (const flag of ['valueMissing', 'typeMismatch', 'patternMismatch', 'tooLong', 'tooShort', 'rangeOverflow', 'badInput', 'customError']) {
    const control = { validity: { valid: false, [flag]: true }, maxLength: 8, minLength: 3, max: '10' };
    assert.equal(validationMessage(control).key, `validation.${flag}`);
  }
  assert.equal(validationMessage({ validity: { valid: false } }).key, 'validation.invalid');
});

// Minimal document adapter tests controller behavior; real focus containment/Tab are browser checks.
function documentFixture() {
  class Node {
    constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.events = {}; this.isConnected = true; this.value = ''; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    append(...nodes) { this.children.push(...nodes); }
    addEventListener(type, fn) { (this.events[type] ||= []).push(fn); }
    emit(type, extra = {}) { const event = { target: this, preventDefault() { this.defaultPrevented = true; }, ...extra }; for (const fn of this.events[type] || []) fn(event); return event; }
    showModal() { this.open = true; }
    close() { this.open = false; this.emit('close'); }
    focus() { doc.activeElement = this; }
    insertAdjacentElement(position, node) { this.errorNode = node; }
    remove() { this.isConnected = false; }
  }
  const doc = new Node('document');
  doc.createElement = tag => new Node(tag);
  doc.body = new Node('body');
  doc.activeElement = new Node('opener');
  return doc;
}

test('mounted prompt preserves its node, password, focus and return value during locale refresh', async () => {
  const { mount } = require('../public/localized-dialogs');
  const doc = documentFixture();
  const opener = doc.activeElement;
  let language = 'en';
  const controller = mount({ document: doc, t: (key, params, locale) => `${locale}:${key}`, locale: () => language });
  const result = controller.prompt('restore.password', '', {}, { type: 'password' });
  const dialog = doc.body.children[0];
  const [title, body, input] = dialog.children;
  input.value = 'secret';
  input.focus();
  language = 'ar';
  controller.refresh();
  assert.equal(dialog.open, true);
  assert.equal(dialog.children[2], input);
  assert.equal(input.type, 'password');
  assert.equal(input.value, 'secret');
  assert.equal(doc.activeElement, input);
  assert.equal(title.textContent, 'ar:dialog.promptTitle');
  assert.equal(body.textContent, 'ar:restore.password');
  assert.equal(dialog.emit('keydown', { key: 'Enter', target: input }).defaultPrevented, true);
  dialog.emit('cancel');
  assert.equal(await result, null);
  assert.equal(doc.activeElement, opener);
});

test('mounted confirm requires explicit acceptance; old close events cannot cancel next request', async () => {
  const { mount } = require('../public/localized-dialogs');
  const doc = documentFixture();
  const controller = mount({ document: doc, t: key => key });
  const first = controller.confirm('first');
  const second = controller.confirm('second');
  const dialog = doc.body.children[0];
  const [cancel, accept] = dialog.children[3].children;
  assert.equal(doc.activeElement, cancel);
  accept.emit('click');
  assert.equal(await first, true);
  dialog.emit('close');
  assert.equal(dialog.open, true);
  assert.equal(dialog.children[1].textContent, 'second');
  dialog.emit('cancel');
  assert.equal(await second, false);
});

test('field errors preserve described-by references and clear after valid edits without custom validity', () => {
  const { mount } = require('../public/localized-dialogs');
  const doc = documentFixture();
  const controller = mount({ document: doc, t: key => key });
  const field = doc.createElement('input');
  field.validity = { valid: false, valueMissing: true };
  field.setAttribute('aria-describedby', 'hint');
  const invalid = doc.emit('invalid', { target: field });
  assert.equal(invalid.defaultPrevented, true);
  assert.equal(field.getAttribute('aria-invalid'), 'true');
  assert.match(field.getAttribute('aria-describedby'), /^hint localizedValidation/);
  const errorNode = field.errorNode;
  controller.refresh();
  assert.equal(field.errorNode, errorNode);
  field.validity = { valid: true };
  doc.emit('input', { target: field });
  assert.equal(field.getAttribute('aria-describedby'), 'hint');
  assert.equal(field.getAttribute('aria-invalid'), null);
  assert.equal(errorNode.isConnected, false);
});
