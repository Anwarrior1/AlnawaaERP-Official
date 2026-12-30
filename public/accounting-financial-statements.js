(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingFinancialStatements: api });
})(globalThis, function () {
  'use strict';

  /** @typedef {Record<string,unknown>} Data */
  /** @typedef {{id:string,code:string,startDate:string,endDate:string,status?:string}} Period */
  /** @typedef {{registry:Record<string,string[]>,activePolicy:null|{denials:{role:string,permission:string}[]}}} Policy */
  /** @typedef {{view:string,id?:string}} Target */
  /** @typedef {{periodId?:string,fiscalYearId?:string}} Scope */
  /** @typedef {{name:string,row:Data,period:Period|null}} Action */
  /** @typedef {{signal?:AbortSignal,method?:string,body?:Data,idempotencyKey?:string}} RequestOptions */
  const runtime = /** @type {typeof globalThis & {AccountingWorkspace:typeof import('./accounting-workspace'),AlnawaaI18n:typeof import('./localization')}} */ (globalThis);
  const base='/api/financial-statements';
  const reports = ['income-statement','balance-sheet','cash-flow','earnings-review','reconciliation','configuration','cash-classifications','closes'];
  const categories = ['operating','investing','financing','fx','internal'];
  const detailParents = /** @type {Record<string,string>} */ ({classification:'cash-classifications',close:'closes'});
  const permissions = /** @type {Record<string,string>} */ ({
    configure:'configure', classify:'draft', createClose:'draft', approve:'approve', seal:'lock', void:'void',
  });
  const warnings = [
    'operational-bank-opening-not-independently-reconciled','incomplete-accounting-period-coverage',
    'report-opening-precedes-accounting-cutover','inventory-opening-or-movement-review-required',
    'scheduled-depreciation-not-posted','scheduled-expense-revenue-allocations-not-posted',
    'retained-equity-income-expense-journals-require-review','financial-statement-policy-unconfigured',
    'unmapped-bank-accounts-no-estimated-balance','operational-source-references-without-posted-journals',
    'cash-flow-purpose-unclassified-or-stale',
  ];
  const gapFields = [
    'unconfiguredAccountingDays','unverifiedBankOpeningSummaries','unreviewedInventoryBatches',
    'pendingDepreciationInstallments','pendingScheduledAllocations','earningsReviewCount',
    'periodEarningsReviewCount','accountingCutover','unmappedBankAccounts',
    'operationalReferencesWithoutJournals','missingSettings',
  ];
  const balanceFields = [
    'assets','liabilities','postedEquity','untransferredEarnings','priorUntransferredEarnings',
    'currentUntransferredEarnings','totalEquity','liabilitiesAndEquity','difference',
  ];
  const cashFields = [
    'opening','operating','investing','financing','fx','internal','unclassified','netMovement',
    'closing','difference','incompleteJournalCount','classificationComplete',
  ];
  const moneyFields = new Set([
    ...balanceFields,...cashFields.filter(key=>!['classificationComplete','incompleteJournalCount'].includes(key)),
    'income','expenses','netProfit','netPnL','debit','credit','net','signed','amount','balance',
    'periodMovement','unclassifiedDebit','unclassifiedCredit','movement','openingDebit','openingCredit',
    'periodDebit','periodCredit','closingDebit','closingCredit',
  ]);
  const states = new Set(['status','classification','category','type','basis','coverageBasis','closingTreatment','cashFlowMethod','untransferredEarningsTreatment']);
  const reconciliationAreas = ['receivables','payables','cashBank','inventory','fixedAssets','expensesRevenue','taxCurrencies'];
  /** @param {unknown} value @returns {Data} */
  const record = value => value && typeof value==='object' && !Array.isArray(value) ? /** @type {Data} */ (value) : {};
  /** @param {unknown} value */
  const rows = value => Array.isArray(value) ? value.map(record) : [];
  /** @param {unknown} value */
  const string = value => typeof value==='string'?value:'';
  /** @param {unknown} value @returns {value is string} */
  const id = value => typeof value==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value);
  /** @param {unknown} value @returns {value is number} */
  const revision = value => typeof value==='number' && Number.isInteger(value) && value>=1 && value<=2147483647;
  /** @param {unknown} value */
  const date = value => string(value).slice(0,10);
  /** @param {unknown} value */
  const statusOf = value => Number(/** @type {{statusCode?:number}|null} */ (value)?.statusCode);
  /** @param {unknown} value */
  const validReason = value => Boolean(string(value).trim()) && string(value).trim().length<=2000;

  /** @param {Target} target @param {Scope} scope @param {string|null} [cursor] */
  function readPath(target,scope,cursor=null) {
    if(Object.hasOwn(detailParents,target.view)){
      if(!id(target.id))return null;
      return base+'/'+detailParents[target.view]+'/'+encodeURIComponent(target.id);
    }
    if(!reports.includes(target.view))return null;
    if(target.view==='configuration')return base+'/configuration';
    if(scope.periodId!==undefined&&scope.fiscalYearId!==undefined||!id(scope.periodId)&&!id(scope.fiscalYearId))return null;
    if(cursor&&(!/^[A-Za-z0-9_-]{1,2000}$/.test(cursor)||target.view==='reconciliation'))return null;
    const query=new URLSearchParams();
    if(id(scope.periodId))query.set('periodId',scope.periodId);
    else if(id(scope.fiscalYearId))query.set('fiscalYearId',scope.fiscalYearId);
    if(cursor)query.set('cursor',cursor);
    return base+'/'+target.view+'?'+query;
  }
  /** @param {Target} target @param {Scope} scope @param {Data} response */
  function matches(target,scope,response) {
    if(target.view==='configuration')return Object.hasOwn(response,'settings');
    if(Object.hasOwn(detailParents,target.view))return record(response[target.view]).id===target.id;
    const scopeId=scope.periodId??'FY:'+scope.fiscalYearId;
    return response.currency==='LYD'&&response.precision===3&&record(response.period).id===scopeId&&
      (target.view==='reconciliation'?Boolean(response.subledgers):Array.isArray(response.rows));
  }
  /** @param {string} prefix @param {string|null} role @param {Policy|null} policy */
  function allowed(prefix,role,policy) {
    const action=permissions[prefix];
    const permission='financial-statements.'+action;
    return Boolean(action&&role&&(role==='Admin'||role==='Accountant'&&action==='draft')&&policy?.registry?.[permission]?.includes(role)&&
      (policy.activePolicy===null||Array.isArray(policy.activePolicy?.denials)&&!policy.activePolicy.denials.some(entry=>entry.role===role&&entry.permission===permission)));
  }

  /** @param {Action} action @param {Data} values */
  function writeRequest(action,values) {
    if(!validReason(values.reason))return null;
    const reason=string(values.reason).trim();
    const {name,row,period}=action;
    if(name==='configure'&&id(values.retainedEarningsAccountId))return {path:base+'/configuration',method:'PUT',body:{retainedEarningsAccountId:values.retainedEarningsAccountId,reason}};
    if(name==='createClose'&&id(period?.id)&&typeof values.acknowledgeIncomplete==='boolean')return {path:base+'/closes',method:'POST',body:{periodId:period.id,reason,acknowledgeIncomplete:values.acknowledgeIncomplete}};
    if(name==='classify'&&id(row.journalId)&&!row.originalJournalId&&!row.internal&&row.classification==='unclassified'){
      if(!Array.isArray(values.allocations)||values.allocations.length<1||values.allocations.length>100)return null;
      const allocations=rows(values.allocations);
      if(!allocations.every(entry=>categories.includes(string(entry.category))&&
        /^-?\d{1,12}(\.\d{1,3})?$/.test(string(entry.amount))&&/[1-9]/.test(string(entry.amount))))return null;
      return {path:base+'/cash-classifications',method:'POST',body:{journalEntryId:row.journalId,reason,allocations:allocations.map(({category,amount})=>({category,amount}))}};
    }
    if(!['approve','void','seal'].includes(name)||!id(row.id)||!revision(row.revision))return null;
    const resource=row.periodId?'closes':'cash-classifications';
    if(name==='seal'&&resource!=='closes')return null;
    if(name==='approve'&&row.status!=='draft'||name==='void'&&!['draft','approved'].includes(string(row.status))||name==='seal'&&row.status!=='approved')return null;
    return {path:`${base}/${resource}/${encodeURIComponent(row.id)}/${name}`,method:'POST',body:{expectedRevision:row.revision,reason}};
  }

  /** @typedef {{element:HTMLElement,request:(path:string,options?:RequestOptions)=>Promise<unknown>,newKey:()=>string,
   * onJournal:(id:string)=>void,onLedger:(id:string)=>void,onReconcile:(key:string,asOf:string)=>void,onSealed:()=>void}} Options */
  /** @param {Options} options */
  function mount({element,request,newKey,onJournal,onLedger,onReconcile,onSealed}) {
    /** @template {HTMLElement} T @param {string} name @returns {T} */
    const get = name=>/** @type {T} */ (element.querySelector('#financial'+name));
    const reportSelect=/** @type {HTMLSelectElement} */ (get('StatementReport'));
    const scopeSelect=/** @type {HTMLSelectElement} */ (get('Scope'));
    const output=get('Output'), status=get('Status');
    const dialog=/** @type {HTMLDialogElement} */ (get('Dialog'));
    const form=/** @type {HTMLFormElement} */ (get('Mutation'));
    const submit=/** @type {HTMLButtonElement} */ (get('Confirm'));
    const cancel=/** @type {HTMLButtonElement} */ (get('Cancel'));
    const fields=get('Fields'), feedback=get('Feedback');
    const requestScope=runtime.AccountingWorkspace.createRequestScope();
    const formScope=runtime.AccountingWorkspace.createRequestScope();
    const paging=runtime.AccountingWorkspace.createPaginationState();
    /** @type {Target} */
    let target={view:'income-statement'};
    /** @type {Target|null} */
    let previous=null;
    /** @type {Period|null} */
    let period=null;
    /** @type {Period|null} */
    let fiscalYear=null;
    /** @type {string|null} */
    let session=null;
    /** @type {string|null} */
    let role=null;
    /** @type {Data|null} */
    let data=null;
    /** @type {Data|null} */
    let reconciliation=null;
    /** @type {Policy|null} */
    let policy=null;
    /** @type {Action|null} */
    let action=null;
    /** @type {{signature:string,key:string}|null} */
    let retry=null;
    let ledgerAllowed=true;
    let locale='en', active=false, pending=false, epoch=0, scopeMode='period', notice='', formNotice='';
    /** @param {string} key */
    const t=key=>{
      const i18n=runtime.AlnawaaI18n;
      const keys=['fs.'+key,'sp.'+key,'sl.'+key,key];
      return i18n.t(keys.find(key=>i18n.has(key))??key,{},locale);
    };
    /** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [value] */
    function el(tag,value) {
      const node=document.createElement(tag);
      if(value!==undefined)node.textContent=value;
      return node;
    }
    /** @param {string} label @param {()=>void} callback */
    function button(label,callback) {
      const node=el('button',label);node.className='mini-button';node.type='button';node.addEventListener('click',callback);return node;
    }
    /** @param {string} key */
    function message(key) {notice=key;status.textContent=key?t(key):'';}
    /** @param {string} key */
    function feedbackMessage(key) {formNotice=key;feedback.textContent=key?t(key):'';}
    /** @param {number} code */
    function errorMessage(code) {
      return code===401||code===403?'denied':code===503?'unavailable':code===404?'missing':[400,409].includes(code)?'reportConflict':'loadError';
    }
    const scope=()=>scopeMode==='year'?{fiscalYearId:fiscalYear?.id}:{periodId:period?.id};
    /** @param {string} key @param {unknown} value */
    function present(key,value) {
      if(value===undefined)return '';
      if(value===null)return moneyFields.has(key)||['postedScopeReconciled','fullyReconciled'].includes(key)?t('withheld'):'';
      if(typeof value==='boolean')return t(value?'yes':'no');
      if(typeof value==='number')return String(value);
      if(typeof value!=='string')return '';
      if(moneyFields.has(key)&&/^-?\d+\.\d{3}$/.test(value))return runtime.AccountingWorkspace.formatAccountingAmount(value,locale);
      if(states.has(key))return t(value);
      return /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(value)?date(value):value;
    }
    /** @param {Data} value @param {string[]} keys */
    function metrics(value,keys) {
      const list=el('dl');list.className='subledger-metrics';
      for(const key of keys) {
        const display=present(key,value[key]);
        if(!display)continue;
        const box=el('div'), item=el('dd',display);
        item.dir=/^-?\d|^LYD\b/.test(display)?'ltr':'auto';
        box.append(el('dt',t(key)),item);list.append(box);
      }
      return list;
    }
    /** @param {HTMLElement} into @param {string} key @param {Data} value @param {string[]} keys */
    function group(into,key,value,keys) {
      const list=metrics(value,keys);
      if(!list.childElementCount)return;
      const box=el('section');box.className='subledger-group';box.append(el('h6',t(key)),list);into.append(box);
    }
    /** @param {HTMLElement} into @param {Data} evidence @param {unknown} [listed] */
    function coverage(into,evidence,listed) {
      const block=el('section');block.className='subledger-group financial-coverage';
      block.append(el('h6',t('coverage')));
      if(Array.isArray(listed)&&listed.length){
        const list=el('ul');
        for(const warning of listed)if(typeof warning==='string')list.append(el('li',warnings.includes(warning)?t(warning):warning));
        block.append(list);
      } else if(Array.isArray(listed))block.append(el('p',t('noWarnings')));
      const info=metrics(evidence,gapFields);
      if(info.childElementCount)block.append(info);
      into.append(block);
    }
    /** @param {HTMLElement} into @param {Data} totals */
    function profit(into,totals) {
      const values=record(totals.profit);
      if(values.status)into.append(el('p',t(string(values.status))));
      group(into,'profit',values,['income','expenses','netProfit']);
      const movements=record(values.postedMovements);
      group(into,'postedMovements',{...movements,netPnL:movements.netProfit},['income','expenses','netPnL']);
    }
    /** @param {HTMLElement} into @param {Data} totals */
    function balance(into,totals) {
      for(const key of ['opening','periodMovement','closing'])group(into,key,record(record(totals.balanceSheet)[key]),balanceFields);
    }
    /** @param {HTMLElement} into @param {Data} row */
    function journals(into,row) {
      const journal=id(row.journalId)?row.journalId:id(row.journalEntryId)?row.journalEntryId:'';
      if(journal)into.append(button(string(row.journalNumber)||t('journal')+' · '+journal,()=>onJournal(journal)));
      const original=row.originalJournalId;
      if(id(original))into.append(button(t('originalJournal'),()=>onJournal(original)));
    }
    /** @param {Target} next */
    function openDetail(next) {
      previous=target;
      select(next);
    }
    /** @param {HTMLElement} into @param {Data} row */
    function accountRow(into,row) {
      const account=record(row.account);
      const code=string(account.code), name=string(account.name), accountId=account.id;
      const linkAvailable=scopeMode==='period'?Boolean(row.generalLedgerHref):rows(row.generalLedgerPeriods).some(item=>item.periodId===period?.id);
      if(ledgerAllowed&&id(accountId)&&period&&linkAvailable)into.append(button(code+' · '+name,()=>onLedger(accountId)));
      else into.append(el('strong',[code,name].filter(Boolean).join(' · ')));
      into.append(metrics(account,['type','active']));
      const amounts={...row,opening:record(row.openingBalance).signed,closing:record(row.closingBalance).signed};
      into.append(metrics(amounts,['opening','periodDebit','periodCredit','periodMovement','closing']));
    }
    /** @param {HTMLElement} into @param {string} name @param {Data} row */
    function actionButton(into,name,row={}) {
      if(allowed(name,role,policy))into.append(button(t(name),()=>showAction({name,row,period})));
    }
    /** @param {Data} row */
    function drawRow(row) {
      const item=el('article');item.className='subledger-row';
      if(['income-statement','balance-sheet'].includes(target.view))accountRow(item,row);
      if(target.view==='cash-flow'){
        journals(item,row);
        item.append(metrics(row,['date','sourceType','sourceId','classification','debit','credit','net']));
        for(const allocation of rows(row.allocations))item.append(metrics(allocation,['category','amount']));
        const classificationId=row.classificationId;
        if(id(classificationId))item.append(button(t('classification'),()=>openDetail({view:'classification',id:classificationId})));
        if(reconciliation&&record(reconciliation.settings).retainedEarningsAccountId&&scopeMode==='period'&&
          openPeriod(reconciliation)&&row.classification==='unclassified'&&!row.originalJournalId&&!row.internal&&id(row.journalId))actionButton(item,'classify',row);
      }
      if(target.view==='earnings-review'){
        if(id(row.id))journals(item,{...row,journalId:row.id});
        item.append(metrics(row,['date','netPnL','status']));
      }
      if(['cash-classifications','closes'].includes(target.view)){
        const rowId=row.id, view=target.view==='closes'?'close':'classification';
        item.append(metrics(row,['status','revision','reason','createdAt','sealedAt']));
        if(id(rowId))item.append(button(t(view),()=>openDetail({view,id:rowId})));
      }
      return item;
    }
    /** @param {Data} report */
    function openPeriod(report) {
      return period?.status==='open'&&record(report.period).id===period.id&&record(report.period).status==='open'&&
        (report.sealedThrough===null||/^\d{4}-\d{2}-\d{2}$/.test(string(report.sealedThrough))&&date(period.endDate)>string(report.sealedThrough));
    }
    /** @param {Data} report */
    function drawReconciliation(report) {
      const totals=record(report.totals);
      group(output,'ledgerCheck',report,['ledgerReconciled','fullyReconciled']);
      const trial=record(totals.trialBalance);
      group(output,'trialCheck',trial,['balanced','openingDebit','openingCredit','periodDebit','periodCredit','closingDebit','closingCredit']);
      group(output,'trialDifferences',record(trial.differences),['opening','movement','closing']);
      group(output,'balanceCheck',record(record(totals.balanceSheet).closing),['assets','liabilitiesAndEquity','difference']);
      group(output,'cashCheck',record(report.cash),['opening','netMovement','closing','difference','classificationComplete']);
      const subledgers=record(report.subledgers), asOf=date(record(report.period).endDate);
      const list=el('div');list.className='financial-grid';
      for(const key of reconciliationAreas){
        const info=record(subledgers[key]);
        if(!Object.keys(info).length)continue;
        const card=el('section');card.className='subledger-group';card.append(el('h6',t(key)),
          metrics(info,['status','postedScopeReconciled','fullyReconciled','difference','balance','unreconciledMappingCount','coverageBasis']));
        if(asOf)card.append(button(t('reconciliationEvidence'),()=>onReconcile(key,asOf)));
        list.append(card);
      }
      output.append(list);
    }
    /** @param {Data} report */
    function drawDetail(report) {
      const row=record(report[target.view]), snapshot=record(row.snapshot), isClose=target.view==='close';
      group(output,target.view,row,['status','revision','createdByName','createdAt','reason','approvedByName','approvedAt','approvalReason','voidReason','sealedAt','sealReason','acknowledgeIncomplete']);
      if(isClose){
        group(output,'snapshotScope',record(snapshot.period),['code','startDate','endDate']);
        group(output,'frozenEvidence',snapshot,['incomplete','journalFingerprint','cashFingerprint']);
        profit(output,record(report.totals));balance(output,record(report.totals));
        group(output,'cashFlowTotals',record(snapshot.cash),cashFields);
        group(output,'cashBalances',record(snapshot.cashBalances),['opening','debit','credit','closing']);
        coverage(output,record(snapshot.gaps));
      }else{
        journals(output,{...snapshot,journalEntryId:row.journalEntryId});
        group(output,'frozenEvidence',snapshot,['journalNumber','date','sourceType','sourceId','debit','credit','net','hash']);
        for(const allocation of rows(row.allocations))group(output,'allocation',allocation,['category','amount']);
      }
      const events=rows(row.events);
      if(events.length){
        const history=el('section');history.className='subledger-group';history.append(el('h6',t('auditHistory')));
        for(const event of events)history.append(metrics({...event,status:event.action},['status','actorName','at','reason']));
        output.append(history);
      }
      if(['draft','approved'].includes(string(row.status))&&(!policy||!reconciliation)&&scopeMode==='period')
        output.append(el('p',t('controlsUnavailable')));
      if(!revision(row.revision)||!reconciliation||!period||scopeMode!=='period'||!record(reconciliation.settings).retainedEarningsAccountId)return;
      const samePeriod=isClose?row.periodId===period.id:date(snapshot.date)>=date(period.startDate)&&date(snapshot.date)<=date(period.endDate);
      if(!samePeriod)return;
      const bar=el('div');bar.className='button-row subledger-toolbar';
      const open=openPeriod(reconciliation);
      if(open&&row.status==='draft'&&string(row.createdById)&&row.createdById!==session)actionButton(bar,'approve',row);
      if(open&&isClose&&row.status==='approved'&&string(row.approvedById))actionButton(bar,'seal',row);
      if(row.status==='draft'||row.status==='approved'&&(isClose||open))actionButton(bar,'void',row);
      if(bar.childElementCount)output.prepend(bar);
    }
    function draw() {
      output.replaceChildren();
      get('Back').hidden=!previous;
      get('Previous').hidden=!data||!paging.hasPrevious();
      get('Next').hidden=!data||!data.nextCursor;
      if(!data)return;
      const report=data;
      const {view}=target;
      if(Object.hasOwn(detailParents,view)){drawDetail(report);return;}
      if(view==='configuration'){
        group(output,'configuration',report,['closingTreatment','cashFlowMethod']);
        group(output,'configuredPolicy',record(report.settings),['retainedEarningsAccountId','reason','createdByName','createdAt']);
        if(!report.settings){output.append(el('p',t('noPolicy')));actionButton(output,'configure');}
        return;
      }
      group(output,'reportScope',{...record(report.period),basis:report.basis,generatedAt:report.generatedAt,sealedThrough:report.sealedThrough??undefined},['code','startDate','endDate','status','basis','generatedAt','sealedThrough']);
      if(report.gaps)coverage(output,record(report.gaps),report.warnings??reconciliation?.warnings);
      const totals=record(report.totals);
      if(view==='income-statement')profit(output,totals);
      if(view==='balance-sheet'){
        balance(output,totals);
        group(output,'postedRetainedEarnings',record(report.postedRetainedEarnings),['accountId','includedInPostedEquity']);
        const retained=record(report.postedRetainedEarnings);
        group(output,'retainedBalances',{opening:record(retained.openingBalance).signed,closing:record(retained.closingBalance).signed},['opening','closing']);
        if(report.untransferredEarningsTreatment)output.append(el('p',t(string(report.untransferredEarningsTreatment))));
        output.append(button(t('earnings-review'),()=>select({view:'earnings-review'})));
      }
      if(view==='earnings-review'){profit(output,totals);output.append(el('p',t('earningsHint')));}
      if(view==='cash-flow'){
        const cash=record(report.cash);
        group(output,'cashFlowTotals',cash,cashFields);
        group(output,'gross',record(cash.gross),['debit','credit','unclassifiedDebit','unclassifiedCredit']);
        output.append(button(t('cash-classifications'),()=>select({view:'cash-classifications'})));
      }
      if(view==='reconciliation'){drawReconciliation(report);return;}
      if(view==='closes'){
        output.append(el('p',t(scopeMode==='year'?'periodOnly':'closeHint')));
        const activeClose=rows(report.rows).some(row=>row.status!=='voided');
        if(scopeMode==='period'&&!activeClose&&!report.nextCursor&&!paging.hasPrevious()&&reconciliation&&
          record(reconciliation.settings).retainedEarningsAccountId&&openPeriod(reconciliation))actionButton(output,'createClose');
      }
      if(['cash-flow','closes','cash-classifications'].includes(view)&&scopeMode==='period'&&(!reconciliation||!policy))
        output.append(el('p',t('controlsUnavailable')));
      const list=el('div');list.className='financial-grid';
      for(const row of rows(report.rows))list.append(drawRow(row));
      if(list.childElementCount)output.append(list);
      else output.append(el('p',t('empty')));
    }

    /** @param {string} [success] */
    async function load(success='') {
      if(!active||!session)return;
      const token=requestScope.begin(), current=target, selection=scope();
      data=null;policy=null;reconciliation=null;draw();
      const url=readPath(current,selection,paging.cursor());
      if(!url){message('chooseScope');element.setAttribute('aria-busy','false');return;}
      message('loading');element.setAttribute('aria-busy','true');
      try {
        const result=record(await request(url,{signal:token.signal}));
        if(!token.current())return;
        if(!matches(current,selection,result))throw Error('Mismatched statement report');
        data=result;draw();message(success);
        const workflow=['cash-flow','cash-classifications','classification','closes','close'].includes(current.view);
        const reconcileUrl=workflow&&scopeMode==='period'?readPath({view:'reconciliation'},selection):null;
        if(current.view==='configuration'||reconcileUrl) {
          const opts={signal:token.signal};
          const [access,check]=await Promise.allSettled([
            request('/api/accounting-controls?kind=status',opts),reconcileUrl?request(reconcileUrl,opts):Promise.resolve(null),
          ]);
          if(!token.current())return;
          if(access.status==='fulfilled')policy=/** @type {Policy|null} */ (access.value);
          if(check.status==='fulfilled'&&matches({view:'reconciliation'},selection,record(check.value)))reconciliation=record(check.value);
          draw();
        }
      }catch(error) {
        if(token.current()){data=null;draw();message(errorMessage(statusOf(error)));}
      }finally {
        if(token.current())element.setAttribute('aria-busy','false');
      }
    }
    function syncMenus() {
      reportSelect.value=detailParents[target.view]??target.view;
      scopeSelect.value=scopeMode;
      scopeSelect.disabled=target.view==='configuration'||Object.hasOwn(detailParents,target.view);
    }
    /** @param {Target} next */
    function select(next) {
      target=next;
      paging.clear();syncMenus();load();
      get('Heading').focus({preventScroll:true});
    }
    /** @param {string} key @param {HTMLElement} input */
    function field(key,input) {
      const label=el('label'), caption=el('span',t(key));caption.dataset.financialLabel=key;label.append(caption,input);return label;
    }
    /** @param {HTMLElement} list */
    function addAllocation(list) {
      if(list.childElementCount>=100)return;
      const line=el('div');line.className='subledger-line';
      const category=el('select');category.name='category';category.required=true;
      const placeholder=el('option',t('select'));placeholder.value='';category.append(placeholder);
      for(const value of categories){const option=el('option',t(value));option.value=value;category.append(option);}
      const amount=el('input');amount.name='amount';amount.inputMode='decimal';amount.required=true;amount.dir='ltr';amount.maxLength=17;
      const remove=button(t('removeAllocation'),()=>{line.remove();get('AddAllocation').focus();});
      remove.dataset.financialLabel='removeAllocation';
      line.append(field('category',category),field('signedAmount',amount),remove);list.append(line);
      category.focus();
    }
    /** @param {Action} next */
    async function showAction(next) {
      if(!active||pending||dialog.open||!allowed(next.name,role,policy))return;
      action=next;fields.replaceChildren();submit.disabled=false;feedbackMessage('');
      get('DialogTitle').textContent=t(next.name);
      get('Consequence').textContent=t(next.name+'Hint');
      if(next.name==='createClose'){
        const acknowledge=el('input');acknowledge.type='checkbox';acknowledge.name='acknowledgeIncomplete';
        const note=el('p',t('acknowledgeHint'));note.dataset.financialLabel='acknowledgeHint';
        fields.append(field('acknowledgeIncomplete',acknowledge),note);
      }
      if(next.name==='classify'){
        group(fields,'gross',next.row,['debit','credit','net']);
        const list=el('div');list.id='financialAllocationRows';
        const add=button(t('addAllocation'),()=>addAllocation(list));add.id='financialAddAllocation';add.dataset.financialLabel='addAllocation';
        fields.append(add,list);
      }
      const reason=el('textarea');reason.name='reason';reason.rows=3;reason.required=true;reason.maxLength=2000;
      fields.append(field('reason',reason));
      dialog.showModal();
      if(next.name==='classify')addAllocation(get('AllocationRows'));
      else reason.focus();
      if(next.name==='configure'){
        submit.disabled=true;feedbackMessage('loading');
        const token=formScope.begin();
        try{
          const response=record(await request('/api/ledger-accounts',{signal:token.signal}));
          if(!token.current()||!dialog.open)return;
          const account=el('select');account.name='retainedEarningsAccountId';account.required=true;
          const placeholder=el('option',t('select'));placeholder.value='';account.append(placeholder);
          for(const row of rows(response.accounts).filter(row=>row.type==='equity'&&row.active&&row.isPosting&&id(row.id))){
            const option=el('option',string(row.code)+' · '+string(row.name));option.value=string(row.id);account.append(option);
          }
          fields.prepend(field('retainedEarningsAccountId',account));account.focus();
          submit.disabled=account.options.length<2;feedbackMessage(submit.disabled?'noEquityAccount':'');
        }catch(error){if(token.current())feedbackMessage(errorMessage(statusOf(error)));}
      }
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!action||!active||pending||!allowed(action.name,role,policy))return;
      const values=/** @type {Data} */ (Object.fromEntries(new FormData(form)));
      values.acknowledgeIncomplete=values.acknowledgeIncomplete==='on';
      values.allocations=Array.from(fields.querySelectorAll('.subledger-line'),line=>{
        const category=line.querySelector('select'), amount=line.querySelector('input');
        return {category:category?.value,amount:amount?.value.trim()};
      });
      const current=action, operation=writeRequest(current,values);
      if(!operation){feedbackMessage('invalid');return;}
      const signature=JSON.stringify(operation);
      if(retry?.signature!==signature)retry={signature,key:newKey()};
      const version=epoch;pending=true;submit.disabled=cancel.disabled=true;feedbackMessage('saving');
      try {
        const response=record(await request(operation.path,{method:operation.method,body:operation.body,idempotencyKey:retry.key}));
        if(version!==epoch)return;
        retry=null;pending=false;dialog.close();get('Heading').focus({preventScroll:true});
        const view=current.name==='createClose'?'close':current.name==='classify'?'classification':null;
        if(view){
          const created=record(response[view]);
          if(id(created.id)){previous=target;target={view,id:created.id};paging.clear();syncMenus();}
        }
        load('saved');
        if(current.name==='seal')onSealed();
      } catch(error) {
        if(version!==epoch)return;
        pending=false;
        const code=statusOf(error);
        if([401,403,404,409].includes(code)){
          retry=null;dialog.close();get('Heading').focus({preventScroll:true});
          if(code===401||code===403){policy=null;data=null;reconciliation=null;draw();message('denied');}
          else load('conflict');
        } else if(!code||code>=500)feedbackMessage('retryExact');
        else {retry=null;feedbackMessage(code===400&&current.name==='classify'?'allocationInvalid':'invalid');}
      }finally {
        if(version===epoch){submit.disabled=false;cancel.disabled=false;}
      }
    });
    cancel.addEventListener('click',()=>{if(!pending)dialog.close();});
    dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
    dialog.addEventListener('close',()=>{if(!dialog.open){formScope.cancel();action=null;fields.replaceChildren();feedbackMessage('');}});
    reportSelect.addEventListener('change',()=>{previous=null;select({view:reportSelect.value});});
    scopeSelect.addEventListener('change',()=>{scopeMode=scopeSelect.value;previous=null;paging.clear();load();});
    get('Back').addEventListener('click',()=>{if(previous){const next=previous;previous=null;select(next);}});
    get('Reload').addEventListener('click',()=>{paging.clear();load();});
    get('Previous').addEventListener('click',()=>{paging.previous();get('Heading').focus({preventScroll:true});load();});
    get('Next').addEventListener('click',()=>{if(typeof data?.nextCursor==='string'){paging.next(data.nextCursor);get('Heading').focus({preventScroll:true});load();}});
    return {
      /** @param {string|null} nextSession @param {string|null} nextRole @param {boolean} visible @param {Period|null} nextPeriod @param {Period|null} nextYear @param {boolean} [nextLedgerAllowed] */
      context(nextSession,nextRole,visible,nextPeriod,nextYear,nextLedgerAllowed=true){
        const ledgerChanged=ledgerAllowed!==nextLedgerAllowed;
        ledgerAllowed=nextLedgerAllowed;
        const changed=nextSession!==session||nextRole!==role, wasActive=active;
        const scopeChanged=period?.id!==nextPeriod?.id||fiscalYear?.id!==nextYear?.id;
        active=Boolean(visible&&nextSession);
        session=nextSession;role=nextRole;period=nextPeriod;fiscalYear=nextYear;
        if(changed||wasActive&&!active||scopeChanged){
          epoch++;requestScope.cancel();formScope.cancel();data=null;reconciliation=null;policy=null;pending=false;paging.clear();
          submit.disabled=cancel.disabled=false;
          if(dialog.open)dialog.close();
          if(changed){target={view:'income-statement'};previous=null;scopeMode='period';}
          if(changed||scopeChanged)retry=null;
          element.setAttribute('aria-busy','false');syncMenus();draw();message('');
        }
        if(active&&(changed||!wasActive||scopeChanged)){
          if(scopeChanged&&Object.hasOwn(detailParents,target.view)){target={view:detailParents[target.view]};previous=null;syncMenus();}
          paging.clear();load();
        } else if(active&&data&&ledgerChanged)draw();
      },
      /** @param {string} next */
      language(next){
        if(locale===next&&element.dataset.financialLocalized)return;
        locale=next;element.dataset.financialLocalized='true';
        for(const node of element.querySelectorAll('[data-financial-label]'))node.textContent=t(node.getAttribute('data-financial-label')??'');
        for(const option of [scopeSelect,reportSelect].flatMap(select=>Array.from(select.options)))option.textContent=t(option.value==='period'?'selectedPeriod':option.value==='year'?'fiscalYear':option.value);
        for(const select of fields.querySelectorAll('select')){
          const options=Array.from(select.options);
          for(const option of options)if(select.name==='category'||!option.value)option.textContent=t(option.value||'select');
        }
        if(action){get('DialogTitle').textContent=t(action.name);get('Consequence').textContent=t(action.name+'Hint');}
        if(data)draw();message(notice);feedbackMessage(formNotice);
      },
      busy:()=>pending||dialog.open,
    };
  }
  return {mount,readPath,matches,allowed,writeRequest};
});
