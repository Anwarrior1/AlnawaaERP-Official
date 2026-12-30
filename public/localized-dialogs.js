(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AlnawaaDialogs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The resolver belongs to one request. A stale click/close can never approve its successor.
  function createQueue(show) {
    const pending = [];
    let active = null;
    function next() {
      if (active || !pending.length) return;
      const entry = pending.shift();
      active = entry;
      let settled = false;
      show(entry.request, value => {
        if (settled || active !== entry) return;
        settled = true;
        active = null;
        entry.resolve(value);
        next();
      });
    }
    return {
      add(request) { return new Promise(resolve => { pending.push({ request, resolve }); next(); }); },
      current() { return active ? active.request : null; },
    };
  }

  function validationMessage(control) {
    const v = control.validity;
    if (!v || v.valid) return null;
    const rules = [
      ['valueMissing'], ['typeMismatch'], ['patternMismatch'],
      ['tooLong', 'maxLength'], ['tooShort', 'minLength'],
      ['rangeUnderflow', 'min'], ['rangeOverflow', 'max'], ['stepMismatch', 'step'],
      ['badInput'], ['customError'],
    ];
    for (const [flag, param] of rules) {
      if (v[flag]) return { key: `validation.${flag}`, params: param ? { [param]: control[param] } : {} };
    }
    return { key: 'validation.invalid', params: {} };
  }

  function mount({ t, locale, document: suppliedDocument } = {}) {
    const doc = suppliedDocument || document;
    if (typeof t !== 'function') throw new TypeError('A shared catalog translator is required.');
    const translate = (key, params) => t(key, params || {}, typeof locale === 'function' ? locale() : locale);
    const dialog = doc.createElement('dialog');
    dialog.id = 'localizedActionDialog';
    dialog.className = 'localized-action-dialog';
    dialog.setAttribute('aria-labelledby', 'localizedActionTitle');
    dialog.setAttribute('aria-describedby', 'localizedActionMessage');
    const title = doc.createElement('h2');
    title.id = 'localizedActionTitle';
    const body = doc.createElement('p');
    body.id = 'localizedActionMessage';
    const input = doc.createElement('input');
    input.id = 'localizedActionInput';
    input.setAttribute('aria-labelledby', body.id);
    input.autocomplete = 'off';
    const actions = doc.createElement('div');
    actions.className = 'dialog-actions';
    const cancel = doc.createElement('button');
    cancel.type = 'button';
    cancel.className = 'button ghost';
    const accept = doc.createElement('button');
    accept.type = 'button';
    accept.className = 'button danger';
    actions.append(cancel, accept);
    dialog.append(title, body, input, actions);
    doc.body.append(dialog);
    let finish = null;
    let opener = null;
    function refresh() {
      const request = queue.current();
      if (!request) return;
      title.textContent = translate(`dialog.${request.kind}Title`);
      body.textContent = translate(request.message, request.params);
      cancel.textContent = translate('dialog.cancel');
      accept.textContent = translate(request.kind === 'confirm' ? 'dialog.confirm' : 'dialog.ok');
      // Do not replace nodes, touch input.value, close/reopen, or move focus here.
    }
    const queue = createQueue((request, settle) => {
      opener = doc.activeElement;
      input.hidden = request.kind !== 'prompt';
      input.type = request.options?.type === 'password' ? 'password' : 'text';
      input.value = request.defaultValue || '';
      cancel.hidden = request.kind === 'alert';
      refresh();
      const cancellation = request.kind === 'prompt' ? null : false;
      finish = value => {
        if (!finish) return;
        finish = null;
        if (dialog.open) dialog.close();
        const restore = opener;
        opener = null;
        if (restore?.isConnected) restore.focus({ preventScroll: true });
        settle(value);
      };
      if (typeof dialog.showModal !== 'function') { finish(cancellation); return; }
      try { dialog.showModal(); } catch (_) { finish(cancellation); return; }
      // Destructive consent never receives initial focus. Prompt Enter is not consent.
      (request.kind === 'alert' ? accept : cancel).focus();
    });
    cancel.addEventListener('click', () => finish?.(queue.current()?.kind === 'prompt' ? null : false));
    accept.addEventListener('click', event => {
      if (event.detail > 1) return;
      const request = queue.current();
      if (request && finish) finish(request.kind === 'prompt' ? input.value : true);
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish?.(queue.current()?.kind === 'prompt' ? null : false);
    });
    // External close is always cancellation; delayed native close events from a previous
    // request must not cancel a newly opened queued request.
    dialog.addEventListener('close', () => {
      if (!dialog.open) finish?.(queue.current()?.kind === 'prompt' ? null : false);
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.target === input || event.repeat)) event.preventDefault();
    });

    const errors = new Map();
    let errorSequence = 0;
    function clear(control) {
      const record = errors.get(control);
      if (!record) return;
      const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== record.node.id);
      if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
      else control.removeAttribute('aria-describedby');
      if (record.previousInvalid === null) control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid', record.previousInvalid);
      record.node.remove();
      errors.delete(control);
    }
    function present(control) {
      if (!control || !control.validity || control.willValidate === false) return;
      const message = validationMessage(control);
      if (!message) { clear(control); return; }
      let record = errors.get(control);
      if (!record) {
        const node = doc.createElement('span');
        node.id = `localizedValidation${++errorSequence}`;
        node.className = 'field-validation-error';
        node.setAttribute('aria-live', 'polite');
        record = { node, previousInvalid: control.getAttribute('aria-invalid') };
        errors.set(control, record);
        control.insertAdjacentElement('afterend', node);
        control.setAttribute('aria-describedby', [control.getAttribute('aria-describedby'), node.id].filter(Boolean).join(' '));
      }
      control.setAttribute('aria-invalid', 'true');
      record.node.textContent = translate(message.key, message.params);
    }
    let focusPending = false;
    doc.addEventListener('invalid', event => {
      if (!event.target.validity) return;
      event.preventDefault(); // Suppress browser prose only; browser rejection remains in force.
      present(event.target);
      if (!focusPending) {
        focusPending = true;
        const first = event.target;
        queueMicrotask(() => { focusPending = false; if (first.isConnected) first.focus(); });
      }
    }, true);
    for (const eventName of ['input', 'change']) {
      doc.addEventListener(eventName, event => { if (errors.has(event.target)) present(event.target); }, true);
    }
    const validation = {
      clear,
      validate(form) { return form.checkValidity(); },
      refresh() {
        for (const control of errors.keys()) {
          if (!control.isConnected) clear(control);
          else present(control);
        }
      },
    };
    return {
      confirm(message, params = {}) { return queue.add({ kind: 'confirm', message, params: { ...params } }); },
      prompt(message, defaultValue = '', params = {}, options = {}) {
        return queue.add({ kind: 'prompt', message, defaultValue, params: { ...params }, options: { ...options } });
      },
      alert(message, params = {}) { return queue.add({ kind: 'alert', message, params: { ...params } }); },
      refresh() { refresh(); validation.refresh(); },
      validation,
    };
  }
  return { mount, createQueue, validationMessage };
});
