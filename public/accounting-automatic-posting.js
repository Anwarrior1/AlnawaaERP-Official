(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, {AccountingAutomaticPosting:api});
})(globalThis, function () {
  'use strict';

  /** @typedef {Record<string,unknown>} Data */
  /** @typedef {{id:string,code:string}} Period */
  /** @typedef {{view:string,id?:string,source?:string,cursor?:string|null,periodId?:string}} Target */
  const runtime = /** @type {typeof globalThis & {AccountingWorkspace:typeof import('./accounting-workspace'),AlnawaaI18n:typeof import('./localization')}} */ (globalThis);
  const base = '/api/automatic-posting';
  const pageSize = 25;
  const legacySources = ['sale','purchase','customer-payment','supplier-payment','expense','salary-payment','withdrawal','internal-transfer','account-transaction'];
  const sources = [...legacySources,'sales','purchases','receivables','payables','cash-bank','inventory','fixed-assets','expenses-revenue','tax-currencies'];
  /** @type {Record<string,string>} */
  const sourceViews = {sale:'invoices',purchase:'purchases',expense:'expenses'};

  /** @param {unknown} value */
  function record(value) {
    return /** @type {Data} */ (value && typeof value==='object' && !Array.isArray(value) ? value : {});
  }
  /** @param {unknown} value */
  const rows = value => Array.isArray(value) ? value.map(record) : [];
  /** @param {unknown} value @returns {value is string} */
  const id = value => typeof value==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value);

  /** @param {Target} target */
  function reportPath({view,id:operation,source,cursor,periodId}) {
    const query = new URLSearchParams();
    let path = base;
    if (view==='detail') {
      if (!id(operation)) return null;
      path += '/operations/'+encodeURIComponent(operation);
    } else if (view==='operations'||view==='exceptions') {
      path += '/operations';
      if (source && sources.includes(source)) query.set('sourceType',source);
    } else if (view==='legacy') {
      if (!source || !legacySources.includes(source)) return null;
      path += '/legacy-review';
      query.set('sourceType',source);
    } else if (view==='policies') {
      path += '/policies';
    } else if (view==='reconciliation') {
      if (!id(periodId)) return null;
      path += '/reconciliation';
      query.set('periodId',periodId);
    } else if (view!=='status') return null;
    if (['operations','exceptions','detail','legacy','policies'].includes(view)) {
      query.set('limit',String(view==='policies'?pageSize+1:pageSize));
      if (id(cursor)) query.set('cursor',cursor);
    }
    return path+(query.size?'?'+query:'');
  }

  /** @param {string} target @param {Data} reply */
  function validReport(target,reply) {
    if (target==='status') return reply.state==='disabled'||reply.state==='enabled'&&id(record(reply.policy).id);
    if (target==='detail') return [reply.facts,reply.aliases,reply.plans,reply.events].every(Array.isArray);
    if (target==='reconciliation') return typeof reply.fullyReconciled==='boolean'&&typeof record(reply.canonical).complete==='boolean';
    const list = target==='exceptions'?reply.operations:target==='legacy'?reply.records:reply[target];
    return Array.isArray(list);
  }

  /** @param {Data} plan @param {Data[]} events */
  function executionEvidence(plan,events) {
    // The detail route returns recent events newest first. Plan status is the authoritative posted outcome.
    if (plan.status==='posted') return 'posted';
    if (plan.status!=='approved') return '';
    const latest = events.find(event=>event.planId===plan.id &&
      (event.action==='attempt-failed'||event.action==='execution-requested'));
    return latest?.action==='attempt-failed'?'attempt-failed':latest?.action==='execution-requested'?'execution-requested':'awaitingService';
  }

  /** @param {{element:HTMLElement,request:(url:string,options:{signal:AbortSignal})=>Promise<unknown>,onJournal:(id:string)=>void,onOperational:(view:string,id:string)=>void,canOpenOperational:(view:string)=>boolean}} options */
  function mount({element,request,onJournal,onOperational,canOpenOperational}) {
    /** @param {string} selector */
    function get(selector) {
      const node = element.querySelector(selector);
      if (!(node instanceof HTMLElement)) throw new Error('Automatic posting workspace markup is incomplete');
      return node;
    }
    const output=get('#automaticOutput'), heading=get('#automaticHeading');
    const status=get('#automaticStatus');
    const report=/** @type {HTMLSelectElement} */ (get('#automaticReport'));
    const source=/** @type {HTMLSelectElement} */ (get('#automaticSource'));
    const sourceControl=get('#automaticSourceControl');
    const reload=/** @type {HTMLButtonElement} */ (get('#automaticReload'));
    const back=/** @type {HTMLButtonElement} */ (get('#automaticBack'));
    const previous=/** @type {HTMLButtonElement} */ (get('#automaticPrevious'));
    const next=/** @type {HTMLButtonElement} */ (get('#automaticNext'));
    const scopes={list:runtime.AccountingWorkspace.createPaginationState(),detail:runtime.AccountingWorkspace.createPaginationState()};
    const requests=runtime.AccountingWorkspace.createRequestScope();
    let locale='en', view='status', sourceType='', detailId='', notice='', active=false, busy=false;
    /** @type {string|null} */ let session=null;
    /** @type {string|null} */ let role=null;
    /** @type {Period|null} */ let period=null;
    /** @type {Data|null} */ let data=null;
    /** @type {string|null} */ let nextCursor=null;

    /** @param {string} key */
    const t=key=>runtime.AlnawaaI18n.t('auto.'+key,{},locale);
    /** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [value] */
    function node(tag,value) {
      const result=document.createElement(tag);
      if (value!==undefined) result.textContent=value;
      return result;
    }
    /** @param {unknown} value */
    function display(value) {
      if (typeof value==='boolean') return t(value?'yes':'no');
      if (typeof value==='number') return String(value);
      return typeof value==='string'?value:'';
    }
    /** @param {HTMLElement} parent @param {string} key @param {unknown} value */
    function metric(parent,key,value) {
      const text=display(value);
      if (!text) return;
      const pair=node('div'), readable=node('bdi',text);
      const dd=node('dd');
      dd.append(readable);pair.append(node('dt',t(key)),dd);parent.append(pair);
    }
    /** @param {HTMLElement} parent @param {Data} item @param {string[]} keys */
    function fields(parent,item,keys) {
      const list=node('dl');list.className='subledger-metrics subledger-filters';
      for (const key of keys) metric(list,key,item[key]);
      if (list.childElementCount) parent.append(list);
    }
    /** @param {HTMLElement} parent @param {string} label */
    function card(parent,label) {
      const box=node('section');box.className='subledger-row';
      box.append(node('h5',label));parent.append(box);return box;
    }
    /** @param {string} label @param {()=>void} run */
    function button(label,run) {
      const control=node('button',label);control.type='button';control.className='mini-button';
      control.addEventListener('click',run);return control;
    }
    /** @param {string} label @param {unknown} value */
    function translated(label,value) {
      if (typeof value!=='string') return '';
      const key=label+value;
      return runtime.AlnawaaI18n.has('auto.'+key)?t(key):value;
    }
    /** @param {HTMLElement} parent @param {string} label @param {unknown} value */
    function evidence(parent,label,value) {
      if (value==null) return;
      const detail=node('details');detail.className='subledger-group';
      detail.append(node('summary',t(label)),node('pre',JSON.stringify(value,null,2)));
      parent.append(detail);
    }
    /** @param {HTMLElement} parent @param {Data} event */
    function eventFields(parent,event) {
      fields(parent,{...event,action:translated('event.',event.action)},['action','at','actorName','reason','planId']);
      if (event.action==='attempt-failed') {
        const snapshot=record(event.snapshot);
        fields(parent,{...snapshot,stage:translated('event.',snapshot.stage)},['stage','factId','policyId','requestId']);
        parent.append(node('p',t('failureHint')));
      }
    }
    /** @param {HTMLElement} parent @param {Data} operation */
    function sourceFields(parent,operation) {
      fields(parent,{...operation,sourceType:translated('source.',operation.sourceType),event:translated('event.',operation.event),origin:translated('event.',operation.origin)},['sourceType','sourceId','event','eligible','origin','policyId']);
    }
    /** @param {Data} reply */
    function drawStatus(reply) {
      const state=card(output,reply.state==='enabled'?t('enabled'):t('disabled'));
      state.append(node('p',reply.state==='enabled'?t('enabledHint'):t('disabledHint')));
      const policy=record(reply.policy);
      fields(state,{...policy,policyId:policy.id,currency:reply.currency,precision:reply.precision,historicalBackfill:reply.historicalBackfill},
        ['policyId','sequence','cutoverDate','serviceActorId','currency','precision','historicalBackfill']);
    }
    /** @param {Data} reply */
    function drawOperations(reply) {
      if (view==='exceptions') output.append(node('p',t('exceptionsHint')));
      const operations=rows(reply.operations).filter(item=>view!=='exceptions'||Object.keys(record(item.review)).length);
      if (!operations.length) output.append(node('p',t(view==='exceptions'?'noExceptions':'empty')));
      for (const operation of operations) {
        if (!id(operation.id)) continue;
        const operationId=operation.id;
        const box=card(output,translated('source.',operation.sourceType));
        sourceFields(box,operation);
        const current=rows(operation.plans).find(plan=>plan.originalPlanId==null && (plan.status==='draft'||plan.status==='approved'||plan.status==='posted'));
        box.append(node('p',current?translated('event.',current.status):t('captured')));
        const failure=record(operation.review);
        if (failure.action==='attempt-failed') {
          const history=node('details');history.className='subledger-group';
          history.append(node('summary',t('lastFailure')));eventFields(history,failure);box.append(history);
        }
        box.append(button(t('openTrace'),()=>{detailId=operationId;scopes.detail.clear();focusHeading();load();}));
      }
    }
    /** @param {Data} reply */
    function drawDetail(reply) {
      const operation=record(reply.operation);
      const trace=card(output,t('sourceTrace'));
      sourceFields(trace,operation);
      const operational=typeof operation.sourceType==='string' && Object.hasOwn(sourceViews,operation.sourceType)?sourceViews[operation.sourceType]:'';
      if (operational&&canOpenOperational(operational)&&id(operation.sourceId)) {
        const sourceId=operation.sourceId;
        trace.append(button(t('openOperational'),()=>onOperational(operational,sourceId)));
      }
      for (const alias of rows(reply.aliases)) sourceFields(trace,alias);
      const facts=card(output,t('facts'));
      for (const fact of rows(reply.facts)) {
        const snapshot=record(fact.snapshot), factBlock=node('article');factBlock.className='subledger-group';
        fields(factBlock,{...fact,factId:fact.id},['factId','version','at','sourceHash','reason']);
        evidence(factBlock,'snapshot',snapshot);facts.append(factBlock);
      }
      if (!rows(reply.facts).length) facts.append(node('p',t('empty')));
      const events=rows(reply.events);
      const plans=card(output,t('plans'));
      for (const plan of rows(reply.plans)) {
        const box=node('article');box.className='subledger-group';
        fields(box,{...plan,planId:plan.id,planStatus:translated('event.',plan.status),execution:translated('event.',executionEvidence(plan,events))},
          ['planId','planStatus','execution','version','revision','postingDate','policyId','factId','originalPlanId','fingerprint','createdByName','approvedByName','postedAt','reason','approvalReason','voidReason']);
        evidence(box,'planEvidence',plan.semantics);
        for (const role of rows(plan.roles)) {
          const line=node('article');line.className='subledger-line';
          fields(line,{...role,module:translated('source.',role.module)},['role','module','workflowType','workflowId','journalEntryId']);
          if (id(role.journalEntryId)) {
            const journal=role.journalEntryId;
            if (role.journalHref==='/api/journals/'+encodeURIComponent(journal)) line.append(button(t('openJournal'),()=>onJournal(journal)));
          }
          box.append(line);
        }
        plans.append(box);
      }
      if (!rows(reply.plans).length) plans.append(node('p',t('empty')));
      const audit=card(output,t('events'));
      for (const event of events) {
        const box=node('article');box.className='subledger-group';eventFields(box,event);audit.append(box);
      }
      if (!events.length) audit.append(node('p',t('empty')));
    }
    /** @param {Data} reply */
    function drawPolicies(reply) {
      for (const policy of rows(reply.policies).slice(0,pageSize)) {
        const box=card(output,t('policyVersion'));
        fields(box,{...policy,policyId:policy.id,policyStatus:translated('event.',policy.status)},
          ['policyId','policyStatus','sequence','revision','cutoverDate','serviceActorId','createdByName','approvedByName','reason','approvalReason','voidReason']);
        evidence(box,'configuration',policy.configuration);
      }
      if (!rows(reply.policies).length) output.append(node('p',t('empty')));
    }
    /** @param {Data} reply */
    function drawLegacy(reply) {
      output.append(node('p',t('legacyHint')));
      if (reply.historicalReviewQueue === true) {
        const link = node('a', locale === 'ar' ? 'قائمة مراجعة العمليات التاريخية' : 'Historical Review Queue');
        link.href = '/historical-review.html';
        output.append(link);
      }
      for (const item of rows(reply.records)) {
        const box=card(output,t('unverified'));
        fields(box,{sourceId:item.id,date:item.date},['sourceId','date']);
      }
      if (!rows(reply.records).length) output.append(node('p',t('empty')));
    }
    /** @param {Data} reply */
    function drawReconciliation(reply) {
      const canonical=card(output,t('canonical'));
      fields(canonical,{...record(reply.canonical),period:period?.code,fullyReconciled:reply.fullyReconciled},
        ['period','postedPlans','expectedRoles','actualRoles','complete','pendingEligibleOperations','fullyReconciled']);
      const payroll=record(reply.payroll), box=card(output,t('payroll'));
      fields(box,payroll,['reconciled']);
      for (const account of rows(payroll.accounts)) {
        const formatted={...account};
        for (const key of ['registeredPayrollBalance','generalLedgerBalance']) {
          const value=formatted[key];
          if (typeof value==='string'&&/^-?\d+(?:\.\d{1,3})?$/.test(value)) formatted[key]=runtime.AccountingWorkspace.formatAccountingAmount(value,locale);
        }
        fields(box,formatted,['accountId','registeredPayrollBalance','generalLedgerBalance']);
      }
      if (!rows(payroll.accounts).length) box.append(node('p',t('empty')));
      const coverage=card(output,t('coverage'));
      for (const [module,value] of Object.entries(record(reply.subledgers))) {
        const row=node('article');row.className='subledger-group';row.append(node('h6',translated('source.',module)));
        const evidence=record(value);
        fields(row,{...evidence,coverageStatus:translated('event.',evidence.status)},['coverageStatus','postedScopeReconciled','fullyReconciled']);coverage.append(row);
      }
      if (!Object.keys(record(reply.subledgers)).length) coverage.append(node('p',t('empty')));
    }
    function focusHeading() {heading.focus({preventScroll:true});}
    function setStatus() {status.textContent=notice?t(notice):'';}
    function draw() {
      output.replaceChildren();
      setStatus();
      output.setAttribute('aria-busy',String(busy));
      back.hidden=!detailId;
      reload.disabled=busy;
      const pagination=detailId?scopes.detail:scopes.list;
      previous.disabled=busy||!pagination.hasPrevious();
      next.disabled=busy||!nextCursor;
      if (!data) return;
      if (detailId) drawDetail(data);
      else if (view==='status') drawStatus(data);
      else if (view==='policies') drawPolicies(data);
      else if (view==='legacy') drawLegacy(data);
      else if (view==='reconciliation') drawReconciliation(data);
      else drawOperations(data);
    }
    async function load() {
      if (!active) return;
      requests.cancel();data=null;nextCursor=null;
      const target=detailId?'detail':view, pagination=detailId?scopes.detail:scopes.list;
      pagination.use({session,report:[target,detailId,sourceType,role],period:target==='reconciliation'?period?.id:null});
      const path=reportPath({view:target,id:detailId,source:sourceType,cursor:pagination.cursor(),periodId:period?.id});
      busy=Boolean(path);notice=path?'loading':target==='reconciliation'?'choosePeriod':'chooseSource';draw();
      if (!path) return;
      const token=requests.begin();
      try {
        const reply=record(await request(path,{signal:token.signal}));
        if (!token.current()) return;
        if (!validReport(target,reply)) throw new Error('Invalid automatic posting report');
        if (target==='detail' && record(reply.operation).id!==detailId) throw new Error('Mismatched automatic posting operation');
        if (target==='reconciliation' && record(reply.period).id!==period?.id) throw new Error('Mismatched automatic posting reconciliation period');
        data=reply;
        const policies=rows(reply.policies), lastPolicy=policies.length>pageSize?policies[pageSize-1]?.id:null;
        const cursor=target==='policies'?lastPolicy:reply.nextCursor;
        nextCursor=id(cursor)?cursor:null;notice='';
      } catch (error) {
        if (!token.current()) return;
        const code=Number(record(error).statusCode);
        notice=code===401||code===403?'denied':code===503?'unavailable':code===404?'missing':code===400?'invalidScope':'error';
      }
      busy=false;draw();
    }
    function menus() {
      for (const option of Array.from(report.options)) {
        option.textContent=t(option.value);
        if (option.value==='policies') option.hidden=option.disabled=role!=='Admin';
      }
      report.value=view;
      sourceControl.hidden=!['operations','exceptions','legacy'].includes(view);
      const kinds=['', ...(view==='legacy'?legacySources:sources)];
      const options=Array.from(source.options);
      if (kinds.length!==options.length || kinds.some((kind,index)=>options[index].value!==kind)) {
        source.replaceChildren(...kinds.map(kind=>{const option=node('option');option.value=kind;return option;}));
        source.value=sourceType;
      }
      for (const option of Array.from(source.options)) {
        option.textContent=option.value?translated('source.',option.value):t(view==='legacy'?'chooseSource':'allSources');
      }
    }
    report.addEventListener('change',()=>{view=report.value;sourceType='';detailId='';scopes.list.clear();menus();source.value=sourceType;load();});
    source.addEventListener('change',()=>{sourceType=source.value;detailId='';scopes.list.clear();load();});
    back.addEventListener('click',()=>{detailId='';focusHeading();load();});
    reload.addEventListener('click',()=>{focusHeading();load();});
    previous.addEventListener('click',()=>{(detailId?scopes.detail:scopes.list).previous();focusHeading();load();});
    next.addEventListener('click',()=>{if(nextCursor){(detailId?scopes.detail:scopes.list).next(nextCursor);focusHeading();load();}});
    return {
      /** @param {string|null} nextSession @param {string|null} nextRole @param {boolean} visible @param {Period|null} nextPeriod */
      context(nextSession,nextRole,visible,nextPeriod) {
        const changed=session!==nextSession||role!==nextRole, opening=visible&&!active;
        const scopeChanged=period?.id!==nextPeriod?.id&&view==='reconciliation';
        session=nextSession;role=nextRole;period=nextPeriod;active=Boolean(visible&&session);
        if (changed) {view='status';sourceType='';detailId='';scopes.list.clear();scopes.detail.clear();menus();source.value=sourceType;}
        if (active&&(changed||opening||scopeChanged)) load();
        else if (!active&&(busy||data||notice)) {requests.cancel();data=null;notice='';nextCursor=null;busy=false;draw();}
      },
      /** @param {string} nextLocale */
      language(nextLocale) {
        if (locale===nextLocale&&element.dataset.automaticLocalized) return;
        locale=nextLocale;element.dataset.automaticLocalized='true';
        for(const item of element.querySelectorAll('[data-automatic-label]')) item.textContent=t(item.getAttribute('data-automatic-label')??'');
        const expanded=Array.from(output.querySelectorAll('details')).map(item=>item.open);
        const controls=Array.from(output.querySelectorAll('button,summary'));
        const focus=controls.findIndex(node=>node===document.activeElement);
        menus();draw();
        output.querySelectorAll('details').forEach((item,index)=>{item.open=Boolean(expanded[index]);});
        if (focus>=0) /** @type {HTMLElement|null} */ (output.querySelectorAll('button,summary').item(focus))?.focus({preventScroll:true});
      },
      focus:focusHeading,
    };
  }
  return {reportPath,executionEvidence,mount};
});
