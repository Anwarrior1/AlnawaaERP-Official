(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingPeriodControls: api });
})(globalThis, function () {
  'use strict';
  const controls = '/api/accounting-controls';
  /** @type {Record<string,string>} */
  const templates = {
    selection: "{code} · {start} to {end} · {status}",
    lockConsequence: "Lock {code}? Posting dates in this period will be blocked. Existing posted entries remain intact.",
    requestConsequence: "Request reopening for {code}? The period stays locked until independent approval and application.",
    approveConsequence: "Approve reopening for {code}? A different administrator must apply the approved request.",
    applyConsequence: "Apply reopening for {code}? Eligible posting dates become available again. Earlier approvals tied to this period may require renewed review.",
    voidConsequence: "Void the reopening request for {code}? The period status stays the same and the request remains in the history."
  };
  /**
   * @typedef {{id:string,code:string,status:string,startDate:string,endDate:string}} Period
   * @typedef {{id:string,periodId:string,status:string,revision:number,createdById:string,updatedById:string,approvedById?:string,createdByName?:string,approvedByName?:string,updatedByName?:string,createdAt?:string,updatedAt?:string,approvedAt?:string,appliedAt?:string,reason?:string,approvalReason?:string,voidReason?:string}} Reopening
   * @typedef {{registry:Record<string,string[]>,activePolicy:null|{denials:{role:string,permission:string}[]}}} Policy
   * @typedef {{period:{id:string,status:string},sealedThrough:string|null}} Close
   * @typedef {{kind:'lock'|'request'|'approve'|'apply'|'void',record?:Reopening}} Action
   * @typedef {{sequence:string,at:string,action:string,actorName?:string,reason:string}} Audit
   * @typedef {{signal?:AbortSignal,method?:string,body?:Record<string,string|number>,idempotencyKey?:string}} Options
   */
  const runtime = /** @type {typeof globalThis & { AccountingWorkspace: Pick<typeof import('./accounting-workspace'),'createRequestScope'>, AlnawaaI18n: typeof import('./localization') }} */ (globalThis);

  /** @param {{period:Period,role:string|null,session:string|null,status:Policy|null,records:Reopening[]|null,close:Close|null}} input @returns {Action[]} */
  function availableActions({ period, role, session, status, records, close }) {
    if (role !== 'Admin' || !session || !status || !status.registry ||
        (status.activePolicy !== null && !Array.isArray(status.activePolicy?.denials))) return [];
    /** @param {string} permission */
    const allowed = permission => status.registry[permission]?.includes(role) &&
      !status.activePolicy?.denials.some(denial => denial.role === role && denial.permission === permission);
    const reopenable = status.activePolicy !== null && period.status === 'locked' &&
      close?.period?.id === period.id && close.period.status === 'locked' &&
      (close.sealedThrough === null || (/^\d{4}-\d{2}-\d{2}$/.test(close.sealedThrough) && period.startDate.slice(0,10) > close.sealedThrough));
    const outstanding = records?.filter(row => row.periodId === period.id && ['draft','approved'].includes(row.status)) ?? [];
    /** @type {Action[]} */
    const result = [];
    if (period.status === 'open' && allowed('settings.lock')) result.push({kind:'lock'});
    if (reopenable && records && records.length < 200 && !outstanding.length && allowed('controls.configure')) result.push({kind:'request'});
    for (const record of outstanding) {
      if (!record.id || !Number.isInteger(record.revision) || record.revision < 1) continue;
      if (reopenable && record.status === 'draft' && record.createdById && record.updatedById &&
          record.createdById !== session && record.updatedById !== session && allowed('controls.approve')) result.push({kind:'approve',record});
      if (reopenable && record.status === 'approved' && record.approvedById &&
          record.approvedById !== session && allowed('controls.reopen') && allowed('settings.reopen')) result.push({kind:'apply',record});
      if (allowed('controls.void')) result.push({kind:'void',record});
    }
    return result;
  }

  /** @param {Action} action @param {Period} period @param {string} value @returns {{path:string,body:Record<string,string|number>}|null} */
  function mutation(action, period, value) {
    const reason = value.trim();
    if (!reason || reason.length > 2000) return null;
    if (action.kind === 'lock') return { path:'/api/accounting-settings/lock', body:{id:period.id,reason} };
    if (action.kind === 'request') return { path:controls+'/reopenings', body:{periodId:period.id,reason} };
    const record = action.record;
    if (!record?.id || record.periodId !== period.id || !Number.isInteger(record.revision) || record.revision < 1) return null;
    return { path:controls+'/reopenings/'+encodeURIComponent(record.id)+'/'+action.kind, body:{expectedRevision:record.revision,reason} };
  }

  /** @param {{element:HTMLElement,request:(path:string,options:Options)=>Promise<unknown>,newKey:()=>string,onChanged:()=>void}} options */
  function mount({ element, request, newKey, onChanged }) {
    const scope = runtime.AccountingWorkspace.createRequestScope();
    /** @param {string} id */
    const find = id => /** @type {HTMLElement} */ (element.querySelector('#'+id));
    const dialog = /** @type {HTMLDialogElement} */ (find('periodActionDialog'));
    const form = /** @type {HTMLFormElement} */ (find('periodActionForm'));
    const reason = /** @type {HTMLTextAreaElement} */ (find('periodActionReason'));
    const fieldset = /** @type {HTMLFieldSetElement} */ (form.querySelector('fieldset'));
    const confirm = /** @type {HTMLButtonElement} */ (find('periodActionConfirm'));
    /** @type {string|null} */
    let session = null;
    /** @type {string|null} */
    let role = null;
    /** @type {Period|null} */
    let period = null;
    /** @type {Policy|null} */
    let policy = null;
    /** @type {Close|null} */
    let close = null;
    /** @type {Reopening[]|null} */
    let records = null;
    /** @type {Audit[]|null} */
    let events = null;
    /** @type {string|null} */
    let nextCursor = null;
    /** @type {Action|null} */
    let selected = null;
    /** @type {HTMLElement|null} */
    let opener = null;
    /** @type {{ signature:string,key:string }|null} */
    let retry = null;
    let locale = 'en', notice = '', dialogNotice = '', reading = false, auditReading = false, pending = false, calendarLoading = false, refused = false, uncertain = false, auditError = false, generation = 0;
    /** @param {string} key @param {Record<string,string|number>} [params] */
    const t = (key, params = {}) => runtime.AlnawaaI18n.t(templates[key] ?? 'pc.'+key,params,locale);
    const actions = () => period && !reading && !calendarLoading && !refused
      ? availableActions({period,role,session,status:policy,records,close}) : [];
    /** @param {unknown} error */
    const code = error => error && typeof error==='object' && 'statusCode' in error && typeof error.statusCode==='number' ? error.statusCode : 0;

    /** @param {string} text @param {string} value @param {HTMLElement} target */
    function line(text, value, target) {
      const row = document.createElement('p'), data = document.createElement('bdi');
      row.append(t(text)+(value?' · ':''));
      data.textContent = value;
      row.append(data);
      target.append(row);
    }
    /** @param {string|undefined} value */
    function dateTime(value) {
      if (!value) return '';
      const date = new Date(value);
      return Number.isNaN(date.valueOf()) ? '' : new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(date);
    }
    /** @param {Action} action @param {HTMLElement} target */
    function actionButton(action, target) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mini-button';
      button.textContent = t(action.kind);
      button.addEventListener('click', () => {
        if (dialog.open || !period || pending) return;
        selected = action;
        opener = button;
        reason.value = '';
        dialogNotice = '';
        uncertain = false;
        drawDialog();
        dialog.showModal();
        reason.focus();
      });
      target.append(button);
    }
    function drawDialog() {
      fieldset.disabled = pending;
      reason.readOnly = uncertain;
      find('periodActionTitle').textContent = selected ? t(selected.kind) : '';
      find('periodActionDescription').textContent = selected && period ? t(selected.kind+'Consequence',{code:period.code}) : '';
      find('periodActionFeedback').textContent = dialogNotice ? t(dialogNotice) : '';
      confirm.textContent = t(uncertain?'retryAction':'confirm');
    }
    function draw() {
      const selection = find('periodControlSelection');
      find('periodControlDetails').hidden = !period;
      if (!period) {
        selection.textContent = t('choosePeriod');
        for (const id of ['periodControlActions','periodRequestHistory','periodAuditHistory']) find(id).replaceChildren();
        return;
      }
      const state = close?.period?.id===period.id && close.sealedThrough && period.startDate.slice(0,10)<=close.sealedThrough ? 'sealed' : period.status;
      selection.textContent = t('selection',{code:period.code,start:period.startDate.slice(0,10),end:period.endDate.slice(0,10),status:t(state)});
      find('periodControlFeedback').textContent = notice ? t(notice) : reading ? t('loading') : '';
      const reload = /** @type {HTMLButtonElement} */ (find('periodControlReload'));
      reload.disabled = pending || reading || calendarLoading;
      const allowed = actions();
      const buttons = find('periodControlActions');
      const requests = find('periodRequestHistory');
      const audit = find('periodAuditHistory');
      buttons.replaceChildren();
      requests.replaceChildren();
      audit.replaceChildren();
      for (const action of allowed.filter(action => !action.record)) actionButton(action,buttons);
      const matching = records?.filter(row => row.periodId === period?.id) ?? [];
      if (records?.length === 200) line('boundedHistory', '', requests);
      if (!reading && !matching.length) line(records ? 'noRequests' : 'requestHistoryUnavailable','',requests);
      for (const row of matching) {
        const item = document.createElement('div');
        item.className = 'period-control-entry';
        line('requestState',t(row.status),item);
        line('reference',row.id,item);
        line('revision',String(row.revision),item);
        if (row.createdByName) line('requestedBy',row.createdByName+' · '+dateTime(row.createdAt),item);
        if (row.reason) line('reason',row.reason,item);
        if (row.approvedByName) line('approvedBy',row.approvedByName+' · '+dateTime(row.approvedAt),item);
        if (row.approvalReason) line('reason',row.approvalReason,item);
        if (row.appliedAt || row.voidReason) line('updatedBy',(row.updatedByName ?? '')+' · '+dateTime(row.appliedAt ?? row.updatedAt),item);
        if (row.voidReason) line('reason',row.voidReason,item);
        for (const action of allowed.filter(action => action.record === row)) actionButton(action,item);
        requests.append(item);
      }
      if (!reading && !events?.length) line(events ? 'noAudit' : 'auditUnavailable','',audit);
      for (const event of events ?? []) {
        const item = document.createElement('div');
        item.className = 'period-control-entry';
        line('auditEvent',runtime.AlnawaaI18n.has('pc.'+event.action)?t(event.action):event.action,item);
        if (event.actorName) line('updatedBy',event.actorName+' · '+dateTime(event.at),item);
        line('reason',event.reason,item);
        audit.append(item);
      }
      if (auditError) line('auditPageError','',audit);
      const more = /** @type {HTMLButtonElement} */ (find('periodAuditMore'));
      more.hidden = !nextCursor;
      more.disabled = pending || reading || auditReading || calendarLoading;
      const hint = find('periodControlHint');
      hint.textContent = !reading && role==='Admin' && !allowed.length
        ? t(!policy || (period.status==='locked' && (!close || !records)) ? 'evidenceUnavailable'
          : state==='sealed' ? 'sealedHint'
          : period.status==='locked' && policy.activePolicy===null ? 'inactive' : 'unavailableActions') : '';
      drawDialog();
    }

    /** @param {string} [cursor] */
    function auditPath(cursor) {
      const query = new URLSearchParams({kind:'audit',entityType:'AccountingPeriod',entityId:period?.id ?? '',limit:'25'});
      if (cursor) query.set('cursor',cursor);
      return controls+'?'+query;
    }
    function load() {
      if (!period) return;
      const token = scope.begin();
      const id = period.id;
      reading = true;
      auditReading = false;
      auditError = false;
      policy = close = records = events = nextCursor = null;
      draw();
      const options = { signal:token.signal };
      Promise.allSettled([
        request(controls+'?kind=status', options),
        request(controls+'?kind=reopenings&limit=200', options),
        request('/api/financial-statements/closes?'+new URLSearchParams({periodId:id,limit:'1'}), options),
        request(auditPath(), options),
      ]).then(([statusResult,reopenResult,closeResult,auditResult]) => {
        if (!token.current()) return;
        if (statusResult.status==='fulfilled') policy = /** @type {Policy} */ (statusResult.value);
        if (reopenResult.status==='fulfilled') {
          const value = /** @type {{records?:Reopening[]}|null} */ (reopenResult.value);
          records = Array.isArray(value?.records) ? value.records : null;
        }
        if (closeResult.status==='fulfilled') {
          const value = /** @type {Close|null} */ (closeResult.value);
          close = value?.period?.id === id && (value.sealedThrough===null || /^\d{4}-\d{2}-\d{2}$/.test(value.sealedThrough)) ? value : null;
        }
        if (auditResult.status==='fulfilled') {
          const value = /** @type {{events?:Audit[],nextCursor?:string}|null} */ (auditResult.value);
          events = Array.isArray(value?.events) ? value.events : null;
          nextCursor = events && value?.nextCursor || null;
        }
        reading = false;
        draw();
      });
    }
    find('periodControlReload').addEventListener('click', () => {
      notice = '';
      refused = false;
      onChanged();
      load();
    });
    find('periodAuditMore').addEventListener('click', async () => {
      if (!period || !nextCursor || !events || reading || calendarLoading || auditReading) return;
      const version = generation;
      const token = scope.begin();
      auditReading = true;
      auditError = false;
      draw();
      try {
        const page = /** @type {{events:Audit[],nextCursor:string|null}} */ (await request(auditPath(nextCursor),{signal:token.signal}));
        if (!token.current() || version !== generation) return;
        events = [...events,...page.events];
        nextCursor = page.nextCursor;
      } catch {
        if (token.current()) auditError = true;
      } finally {
        if (token.current()) { auditReading = false; draw(); }
      }
    });
    find('periodActionCancel').addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      selected = null;
      reason.value = '';
      if (opener?.isConnected) opener.focus({preventScroll:true});
      else if (period) find('periodControlReload').focus({preventScroll:true});
      opener = null;
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!selected || !period || pending || !actions().some(action => action.kind===selected?.kind &&
          action.record?.id===selected?.record?.id && action.record?.revision===selected?.record?.revision)) return;
      const operation = mutation(selected,period,reason.value);
      if (!operation) {
        dialogNotice = 'reasonRequired';
        drawDialog();
        return;
      }
      const signature = JSON.stringify(operation);
      if (retry?.signature !== signature) retry = {signature,key:newKey()};
      const version = generation;
      pending = true;
      dialogNotice = 'saving';
      drawDialog();
      try {
        await request(operation.path,{method:'POST',body:operation.body,idempotencyKey:retry.key});
        if (version !== generation) return;
        retry = null;
        pending = false;
        dialog.close();
        notice = 'saved';
        onChanged();
        load();
      } catch (error) {
        if (version !== generation) return;
        pending = false;
        const status = code(error);
        if (status===401 || status===403 || status===404 || status===409) {
          retry = null;
          refused = status===401 || status===403;
          notice = refused ? 'denied' : 'conflict';
          dialog.close();
          onChanged();
          load();
        } else {
          uncertain = status===0 || status>=500;
          if (!uncertain) retry = null;
          dialogNotice = uncertain ? 'uncertain' : 'invalid';
          drawDialog();
          (uncertain ? confirm : reason).focus();
        }
      }
    });

    element.hidden = false;
    return {
      /** @param {string|null} nextSession @param {string|null} nextRole @param {Period|null} nextPeriod @param {boolean} loading */
      context(nextSession,nextRole,nextPeriod,loading) {
        const sameUser = session===nextSession && role===nextRole;
        if (sameUser && period?.id===nextPeriod?.id) {
          const changed = period?.status!==nextPeriod?.status || calendarLoading!==loading;
          period = nextPeriod;
          calendarLoading = loading;
          if (changed) draw();
          return;
        }
        generation++;
        scope.cancel();
        if (!sameUser) retry = null;
        session = nextSession;
        role = nextRole;
        period = nextPeriod;
        calendarLoading = loading;
        pending = reading = auditReading = refused = false;
        policy = close = records = events = nextCursor = null;
        notice = '';
        if (dialog.open) dialog.close();
        if (period) load();
        else draw();
      },
      /** @param {string} next */
      language(next) {
        if (locale===next && element.dataset.periodLocalized) return;
        locale = next;
        element.dataset.periodLocalized = 'true';
        for (const label of element.querySelectorAll('[data-period-text]')) label.textContent = t(label.getAttribute('data-period-text') || '');
        draw();
      },
      busy: () => pending || dialog.open,
    };
  }

  return { availableActions, mutation, mount };
});
