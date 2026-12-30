(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingSettings: api });
})(globalThis, function () {
  'use strict';

  /**
   * @typedef {{ id:string,code:string,startDate:string,endDate:string }} FiscalYear
   * @typedef {{ baseCurrency:string,precision:number,cutoverDate:string,updatedAt:string,updatedByName:string,changeReason:string }} Settings
   * @typedef {{ effectiveDate:string,baseCurrency:string,precision:number,authorName:string,reason:string }} PolicyVersion
   * @typedef {{ changedAt:string,cutoverDate:string,authorName:string,reason:string }} SettingsChange
   * @typedef {{ settings:Settings|null,fiscalYears:FiscalYear[],policyVersions:PolicyVersion[],changes:SettingsChange[] }} SettingsSnapshot
   * @typedef {{ method?:string,body?:Record<string,string>,idempotencyKey?:string,signal?:AbortSignal }} RequestOptions
   */
  const runtime = /** @type {typeof globalThis & {
    AccountingWorkspace: Pick<typeof import('./accounting-workspace'), 'createRequestScope'>,
    AlnawaaI18n: typeof import('./localization')
  }} */ (globalThis);

  const base = '/api/accounting-settings';
  /** @type {Record<string,{ method:string,path:string,fields:string[] }>} */
  const actions = {
    configure: { method: 'PUT', path: base, fields: ['cutoverDate', 'effectiveDate', 'reason'] },
    'fiscal-years': { method: 'POST', path: base + '/fiscal-years', fields: ['code', 'startDate', 'endDate'] },
    periods: { method: 'POST', path: base + '/periods', fields: ['fiscalYearId', 'code', 'startDate', 'endDate'] },
    'policy-versions': { method: 'POST', path: base + '/policy-versions', fields: ['effectiveDate', 'reason'] },
  };

  /** @param {{ element:HTMLElement,request:(path:string,options:RequestOptions)=>Promise<unknown>,newKey:()=>string,onSaved:()=>void }} options */
  function mount({ element, request, newKey, onSaved }) {
    /** @param {string} id */
    const find = id => /** @type {HTMLElement} */ (element.querySelector('#' + id));
    const form = /** @type {HTMLFormElement} */ (find('accountingSetup'));
    const fieldset = /** @type {HTMLFieldSetElement} */ (find('accountingSetupFields'));
    const action = /** @type {HTMLSelectElement} */ (find('accountingSetupAction'));
    const details = find('accountingSettingsDetails');
    const feedback = find('accountingSettingsFeedback');
    const reload = /** @type {HTMLButtonElement} */ (find('accountingSettingsReload'));
    const year = /** @type {HTMLSelectElement} */ (find('accountingSetupYear'));
    const controls = /** @type {(HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement)[]} */ (Array.from(form.querySelectorAll('[name]')));
    const scope = runtime.AccountingWorkspace.createRequestScope();
    /** @type {string|null} */
    let session = null;
    /** @type {string|null} */
    let role = null;
    let active = false, pending = false, reading = false, generation = 0;
    /** @type {SettingsSnapshot|null} */
    let data = null;
    /** @type {{ signature:string,key:string }|undefined} */
    let attempt;
    let locale = 'en', message = '', writeDenied = false;
    /** @param {string} key */
    const t = key => runtime.AlnawaaI18n.t('as.' + key, {}, locale);
    /** @param {string} value */
    const date = value => value.slice(0, 10);
    /** @param {string|undefined} value */
    const timestamp = value => value && new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

    /** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string|number|undefined} value */
    function node(tag, value) {
      const item = document.createElement(tag);
      item.textContent = String(value ?? '—');
      return item;
    }
    /** @param {HTMLElement} list @param {string} label @param {string|number|undefined} value */
    function pair(list, label, value, numeric = false) {
      const row = document.createElement('div');
      const displayed = node('dd', value);
      displayed.dir = numeric ? 'ltr' : 'auto';
      row.append(node('dt', t(label)), displayed);
      list.append(row);
    }
    /** @param {HTMLSelectElement} select @param {[string,string][]} rows */
    function options(select, rows) {
      const selected = select.value;
      select.replaceChildren(...rows.map(([value, label]) => {
        const option = node('option', label);
        option.value = value;
        return option;
      }));
      if (rows.some(([value]) => value === selected)) select.value = selected;
    }
    function drawFields(clear = false) {
      const fields = actions[action.value]?.fields ?? [];
      for (const control of controls) {
        if (clear) control.value = '';
        control.disabled = !fields.includes(control.name);
        const label = control.closest('label');
        if (label) label.hidden = control.disabled;
      }
    }
    function draw() {
      details.hidden = !data;
      form.hidden = !data || role !== 'Admin' || writeDenied;
      fieldset.disabled = pending || reading;
      reload.hidden = pending || reading || (Boolean(data) && !writeDenied);
      reload.textContent = t('reload');
      feedback.textContent = message ? t(message) : '';
      element.setAttribute('aria-busy', String(pending || reading));
      const summary = find('accountingSettingsSummary');
      const policies = find('accountingPolicyHistory');
      const changes = find('accountingSettingsHistory');
      summary.replaceChildren();
      policies.replaceChildren();
      changes.replaceChildren();
      if (!data) return;
      const settings = data.settings;
      if (settings) {
        pair(summary, 'cutover', date(settings.cutoverDate), true);
        pair(summary, 'currency', settings.baseCurrency, true);
        pair(summary, 'precision', settings.precision, true);
        pair(summary, 'lastChanged', timestamp(settings.updatedAt));
        pair(summary, 'author', settings.updatedByName);
        pair(summary, 'reason', settings.changeReason);
      } else {
        pair(summary, 'status', t('unconfigured'));
        pair(summary, 'currency', 'LYD', true);
        pair(summary, 'precision', 3, true);
      }

      const available = settings ? ['fiscal-years', ...(data.fiscalYears.length ? ['periods'] : []), 'policy-versions'] : ['configure'];
      options(action, available.map(key => [key, t(key)]));
      options(year, [['', t('chooseYear')], ...data.fiscalYears.map(item => /** @type {[string,string]} */ ([item.id, item.code + ' · ' + date(item.startDate) + ' — ' + date(item.endDate)]))]);
      drawFields();
      for (const entry of [...data.policyVersions].reverse()) {
        const row = document.createElement('dl');
        pair(row, 'effective', date(entry.effectiveDate), true);
        pair(row, 'currency', entry.baseCurrency, true);
        pair(row, 'precision', entry.precision, true);
        pair(row, 'author', entry.authorName);
        pair(row, 'reason', entry.reason);
        policies.append(row);
      }
      for (const entry of [...data.changes].reverse()) {
        const row = document.createElement('dl');
        pair(row, 'changed', timestamp(entry.changedAt));
        pair(row, 'cutover', date(entry.cutoverDate), true);
        pair(row, 'author', entry.authorName);
        pair(row, 'reason', entry.reason);
        changes.append(row);
      }
      if (!policies.childElementCount) policies.append(node('p', t('noPolicies')));
      if (!changes.childElementCount) changes.append(node('p', t('noChanges')));
    }

    /** @param {unknown} error */
    function status(error) {
      return error && typeof error === 'object' && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 0;
    }
    async function load(result = '') {
      const token = scope.begin();
      reading = true;
      message = 'loading';
      draw();
      try {
        const response = await request(base, { signal: token.signal });
        if (!token.current()) return;
        data = /** @type {SettingsSnapshot} */ (response);
        message = result;
      } catch (error) {
        if (!token.current()) return;
        data = null;
        const code = status(error);
        message = code === 401 || code === 403 ? 'readDenied'
          : result === 'saved' ? 'savedRefreshFailed' : code === 503 ? 'unavailable' : 'readError';
      } finally {
        if (token.current()) {
          reading = false;
          draw();
        }
      }
    }

    /** @param {Record<string,string>} body */
    function validation(body) {
      if ('reason' in body && !body.reason) return 'reasonRequired';
      if (body.startDate > body.endDate) return 'rangeError';
      if (body.effectiveDate > body.cutoverDate) return 'initialDate';
      if (body.fiscalYearId) {
        const selected = data?.fiscalYears.find(item => item.id === body.fiscalYearId);
        if (!selected || body.startDate < date(selected.startDate) || body.endDate > date(selected.endDate)) return 'insideYear';
      }
      return '';
    }

    action.addEventListener('change', () => {
      message = '';
      feedback.textContent = '';
      drawFields(true);
    });
    reload.addEventListener('click', () => {
      writeDenied = false;
      load();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!active || !data || role !== 'Admin' || reading || pending || writeDenied) return;
      const definition = actions[action.value];
      if (!definition || (action.value === 'configure' ? data.settings : !data.settings)) return;
      const values = new FormData(form);
      const body = Object.fromEntries(definition.fields.map(name => [name, String(values.get(name) ?? '').trim()]));
      message = validation(body);
      if (message) {
        feedback.textContent = t(message);
        return;
      }
      const signature = JSON.stringify([definition.path, body]);
      if (attempt?.signature !== signature) attempt = { signature, key: newKey() };
      const version = generation;
      const focused = document.activeElement;
      pending = true;
      message = 'saving';
      draw();
      try {
        await request(definition.path, { method: definition.method, body, idempotencyKey: attempt.key });
        if (version !== generation) return;
        attempt = undefined;
        form.reset();
        pending = false;
        onSaved();
        await load('saved');
      } catch (error) {
        if (version !== generation) return;
        pending = false;
        const code = status(error);
        if (code === 401 || code === 403) {
          attempt = undefined;
          writeDenied = true;
          form.reset();
          await load('writeDenied');
        } else if (code === 409) {
          attempt = undefined;
          await load('conflict');
        } else {
          const rejected = code >= 400 && code < 500;
          if (rejected) attempt = undefined;
          message = rejected ? 'invalid' : 'retrySave';
          draw();
        }
      } finally {
        if (version === generation && focused instanceof HTMLElement && form.contains(focused) && document.activeElement === document.body) {
          const target = form.hidden || details.hidden ? reload : focused.matches(':disabled') || focused.closest('[hidden]') ? action : focused;
          target.focus({ preventScroll: true });
        }
      }
    });

    return {
      /** @param {string|null} nextSession @param {string|null} nextRole @param {boolean} visible */
      context(nextSession, nextRole, visible) {
        const nextActive = Boolean(nextSession && visible);
        if (session === nextSession && role === nextRole && active === nextActive) return;
        if (session !== nextSession || role !== nextRole) attempt = undefined;
        generation++;
        scope.cancel();
        session = nextSession;
        role = nextRole;
        active = nextActive;
        pending = reading = writeDenied = false;
        data = null;
        message = '';
        form.reset();
        action.replaceChildren();
        year.replaceChildren();
        if (active) load();
        else draw();
      },
      /** @param {string} next */
      language(next) {
        if (locale === next && element.dataset.settingsLocalized) return;
        locale = next;
        element.dataset.settingsLocalized = 'true';
        for (const label of element.querySelectorAll('[data-settings-text]')) label.textContent = t(label.getAttribute('data-settings-text') || '');
        draw();
      },
      busy: () => pending,
    };
  }

  return { mount };
});
