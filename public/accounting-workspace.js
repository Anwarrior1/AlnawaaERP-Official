(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccountingWorkspace = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const copy = {
  "navigation": "Accounting workspace",
  "operational": "Operational Summary",
  "posted": "Posted Accounting",
  "title": "Posted Accounting",
  "intro": "Review posted reports, manage accounts, and set up the fiscal calendar.",
  "settings": "Calendar and Settings",
  "subledgers": "Posted subledgers",
  "financial": "Financial statements and close",
  "ledger": "General Ledger",
  "automatic": "Automatic posting",
  "financialBack": "Back to financial statements",
  "loading": "Loading accounting calendar…",
  "forbidden": "You do not have permission to view accounting configuration.",
  "unavailable": "Posted Accounting requires an available PostgreSQL accounting service.",
  "error": "The accounting calendar could not be loaded.",
  "unconfigured": "Accounting is not configured. An administrator must complete fiscal setup before posted reports can be used.",
  "noYears": "No fiscal years are configured.",
  "noPeriods": "No accounting periods are configured for this fiscal year.",
  "retry": "Retry",
  "year": "Fiscal year",
  "period": "Accounting period",
  "choose": "Select a period",
  "open": "Open",
  "locked": "Locked",
  "previousYears": "Previous fiscal years page",
  "nextYears": "Next fiscal years page",
  "previousPeriods": "Previous periods page",
  "nextPeriods": "Next periods page",
  "currency": "Base currency",
  "precision": "Decimal places",
  "cutover": "Accounting cutover date",
  "range": "Selected period",
  "status": "Period status",
  "foundation": "Workspace foundation",
  "future": "Posted overview, Trial Balance and General Ledger will be added in UI-01B after approval. No accounting balances are calculated here yet.",
  "unavailableAmount": "Not available",
  "readOnly": "Read only"
};
  const i18n = typeof module === 'object' && module.exports ? require('./localization') : globalThis.AlnawaaI18n;
  function formatAccountingAmount(value, locale = 'en') {
    if (value == null) return i18n.t(copy.unavailableAmount, {}, locale);
    if (typeof value !== 'string' || !/^-?\d+(?:\.\d{1,3})?$/.test(value)) throw new TypeError('Accounting amounts must be exact decimal strings with at most three decimal places');
    const negative = value.startsWith('-');
    const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
    const integer = whole.replace(/^0+(?=\d)/, '');
    const decimals = fraction.padEnd(3, '0');
    const sign = negative && (integer !== '0' || decimals !== '000') ? '-' : '';
    return `${locale === 'ar' ? 'د.ل' : 'LYD'} ${sign}${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimals}`;
  }
  function createRequestScope() {
    let generation = 0, controller;
    return {
      begin() {
        if (controller) controller.abort();
        controller = new AbortController();
        const token = ++generation, signal = controller.signal;
        return {signal,current:() => token === generation && !signal.aborted};
      },
      cancel() { generation++; if (controller) controller.abort(); },
    };
  }
  function createPaginationState() {
    let key, stack = [null];
    return {
      use(scope) { const next = JSON.stringify([scope.session,scope.report,scope.year ?? null,scope.period ?? null]); if (next !== key) { key = next; stack = [null]; } },
      next(cursor) { if (cursor) stack.push(cursor); },
      previous() { if (stack.length > 1) stack.pop(); },
      cursor:() => stack.at(-1),
      hasPrevious:() => stack.length > 1,
      clear() { key = undefined; stack = [null]; },
    };
  }
  function createCalendarController({request,onChange}) {
    const scope = createRequestScope(), years = createPaginationState(), periods = createPaginationState(), reports = createPaginationState();
    let session = null, visible = false, fiscalYearId = '', periodId = '', state = {phase:'idle'};
    const emit = () => onChange({...state,periodId,previousYears:years.hasPrevious(),previousPeriods:periods.hasPrevious()});
    const reportScope = () => reports.use({session,report:'posted',year:fiscalYearId,period:periodId});
    async function load() {
      if (!session || !visible) return;
      const token = scope.begin();
      state = {phase:'loading'}; emit();
      const params = new URLSearchParams({limit:'20'});
      if (fiscalYearId) params.set('fiscalYearId',fiscalYearId);
      if (years.cursor()) params.set('yearCursor',years.cursor());
      if (periods.cursor()) params.set('periodCursor',periods.cursor());
      try {
        const data = await request(`/api/accounting-settings/calendar?${params}`,{signal:token.signal});
        if (!token.current()) return;
        fiscalYearId = data.selectedFiscalYear?.id || '';
        periods.use({session,report:'periods',year:fiscalYearId});
        if (!data.periods.items.some(p => p.id === periodId)) periodId = '';
        reportScope();
        state = {phase:data.status === 'unconfigured' ? 'unconfigured' : 'ready',data}; emit();
      } catch (error) {
        if (!token.current()) return;
        state = {phase:error.statusCode === 403 ? 'forbidden' : error.statusCode === 503 ? 'unavailable' : 'error'}; emit();
      }
    }
    return {
      context(nextSession,nextVisible) {
        const changed = session !== nextSession, opening = nextVisible && !visible;
        if (changed) { scope.cancel(); session = nextSession; fiscalYearId = '';periodId = '';years.clear();periods.clear();reports.clear();state = {phase:'idle'}; }
        visible = Boolean(nextVisible && session);
        years.use({session,report:'years'});
        if (!visible) {scope.cancel();state = {phase:'idle'};emit();}
        else if (changed || opening) load();
      },
      year(id) { fiscalYearId = id;periodId = '';periods.clear();reportScope();load(); },
      period(id) {periodId = id;reportScope();emit();},
      page(kind,forward) {
        const pager = kind === 'years' ? years : periods;
        if (forward) {const next = state.data?.[kind === 'years' ? 'fiscalYears' : 'periods'].nextCursor;if (!next) return;pager.next(next);} else pager.previous();
        if (kind === 'years') {fiscalYearId = '';periods.clear();}
        periodId = '';reportScope();load();
      },
      retry:load,
      reset() {this.context(null,false);},
      reportPagination:reports,
    };
  }
  function mount({element,request,confirm,newKey,onLanguageToggle,onThemeToggle,getDirectory=()=>[],onOperational=/** @type {(view:string,id:string|null)=>void} */ (()=>{}),canOpenOperational=/** @type {(feature:string)=>boolean} */ (()=>false),refreshInventory=async()=>{},onEnterAccounting=()=>true,onSidebarNavigate=()=>{},onNavigationChange=/** @type {(reveal?:boolean)=>void} */ (()=>{})}) {
    let locale = 'en', active = false, tab = 'operational', lastState = {phase:'idle'}, pendingFocus = null;
    /** @type {string|null} */
    let session = null;
    /** @type {string|null} */
    let role = null;
    /** @type {HTMLElement|null} */
    const sidebar = element.ownerDocument.getElementById('accountingSidebarDestinations');
    const byId = id => element.querySelector(`#${id}`) || sidebar?.querySelector(`#${id}`);
    const tabs = Array.from(element.querySelectorAll('[data-accounting-tab]'));
    const status = byId('accountingCalendarStatus'), controls = byId('accountingCalendarControls'), metadata = byId('accountingCalendarMetadata');
    const year = byId('accountingFiscalYear'), period = byId('accountingPeriod');
    const ledgerAccess=createRequestScope();
    /** @type {{id:string,code:string,name:string,active:boolean}[]|null} */
    let ledgerOptions=null;
    let ledgerAccessKey='';
    const canOpenLedger=()=>ledgerOptions!==null;
    let postedSection = 'reports', ledgerReturn = null, chartLedger = false, specialistLedger = false, financialLedger = false, journalReturn = 'reports';
    const chart = globalThis.AccountingChart?.mount({element:byId('accountingChartSurface'),request,confirm,newKey,onLanguageToggle,onThemeToggle,onLedger(id){if(!canOpenLedger())return;specialistLedger=false;financialLedger=false;chartLedger=true;selectPostedSection('reports');postedReports.openAccount(id);}});
    bindSidebarSection('accountingChartButton',()=>{chartLedger=false;selectPostedSection('chart');});
    byId('accountingChartBack').addEventListener('click',()=>navigate(()=>{chartLedger=false;selectPostedSection('chart');chart?.focus();}));
    const journals = globalThis.AccountingJournals?.mount({element:byId('accountingJournalSurface'),request,onBackLedger(){
      selectPostedSection(journalReturn);
      if(journalReturn==='subledgers')byId('subledgerHeading').focus({preventScroll:true});
      if(journalReturn==='specialist')byId('specialistHeading').focus({preventScroll:true});
      if(journalReturn==='automatic')automatic?.focus();
      if(journalReturn==='financial')byId('financialHeading').focus({preventScroll:true});
      if(ledgerReturn?.isConnected){ledgerReturn.focus({preventScroll:true});ledgerReturn.scrollIntoView({block:'center'});}
    }});
    const postedReports = globalThis.AccountingPostedReports.mount({
      element: byId('accountingPostedReports'), request,
      onLedgerDenied(){ledgerAccess.cancel();ledgerOptions=null;syncLedgerVisibility();},
      onJournalOpen:journals?(id,opener)=>{
        journalReturn=postedSection==='ledger'?'ledger':'reports';
        ledgerReturn=opener;journals.open(id,'ledger');selectPostedSection('journals');
      }:undefined,
    });
    const settingsRuntime = /** @type {typeof globalThis & { AccountingSettings?:typeof import('./accounting-settings') }} */ (globalThis);
    const settings = settingsRuntime.AccountingSettings?.mount({
      element: byId('accountingSettingsSurface'), request, newKey, onSaved: () => controller.retry(),
    });
    const periodRuntime = /** @type {typeof globalThis & { AccountingPeriodControls?:typeof import('./accounting-period-controls') }} */ (globalThis);
    const periodControls = periodRuntime.AccountingPeriodControls?.mount({
      element: byId('accountingPeriodControls'), request, newKey, onChanged: () => controller.retry(),
    });
    const subledgerRuntime = /** @type {typeof globalThis & {AccountingSubledgers?:typeof import('./accounting-subledgers')}} */ (globalThis);
    const subledgers = subledgerRuntime.AccountingSubledgers?.mount({
      element: byId('accountingSubledgerSurface'), request, newKey, getDirectory, onOperational, onSpecialist:openSpecialist,
      onJournal(id) {
        if (!journals) return;
        journalReturn='subledgers';ledgerReturn=null;journals.open(id,'subledger');selectPostedSection('journals');
      },
    });
    const specialistRuntime = /** @type {typeof globalThis & {AccountingSpecialist?:typeof import('./accounting-specialist')}} */ (globalThis);
    const specialist = specialistRuntime.AccountingSpecialist?.mount({
      element:byId('accountingSpecialistSurface'),request,newKey,getDirectory,
      getPeriods:()=>visiblePeriods,refreshInventory,
      onJournal(id){
        if(!journals)return;
        journalReturn='specialist';ledgerReturn=null;journals.open(id,'specialist');selectPostedSection('journals');
      },
      onLedger(id){
        if(!canOpenLedger())return;
        specialistLedger=true;chartLedger=false;financialLedger=false;selectPostedSection('reports');postedReports.openAccount(id);
      },
      onSource(kind,id){
        if(kind==='expense'){onOperational('expenses',id);return;}
        if(!subledgers)return;
        selectPostedSection('subledgers');subledgers.open(kind,'invoice',id);
        byId('subledgerHeading').focus({preventScroll:true});
      },
    });
    /** @param {Parameters<NonNullable<typeof specialist>['open']>[0]} target */
    function openSpecialist(target){
      if(!specialist||!session||!active)return;
      return navigate(()=>{
        selectTab('posted');selectPostedSection('specialist');specialist.open(target);
        byId('specialistHeading').focus({preventScroll:true});
      });
    }
    const financialRuntime=/** @type {typeof globalThis & {AccountingFinancialStatements?:typeof import('./accounting-financial-statements')}} */ (globalThis);
    const financial=financialRuntime.AccountingFinancialStatements?.mount({
      element:byId('accountingFinancialSurface'),request,newKey,
      onJournal(id){
        if(!journals)return;
        journalReturn='financial';ledgerReturn=null;journals.open(id,'financial');selectPostedSection('journals');
      },
      onLedger(id){
        if(!canOpenLedger())return;
        financialLedger=true;chartLedger=false;specialistLedger=false;selectPostedSection('reports');postedReports.openAccount(id);
      },
      onReconcile(key,asOf){
        const party=key==='receivables'?'ar':key==='payables'?'ap':key==='cashBank'?'cash':null;
        if(party&&subledgers){
          selectPostedSection('subledgers');subledgers.open(party,party==='cash'?'mappings':'reconciliation','',null,asOf);
          byId('subledgerHeading').focus({preventScroll:true});return;
        }
        const area=key==='inventory'?'inventory':key==='fixedAssets'?'assets':key==='expensesRevenue'?'expenses':key==='taxCurrencies'?'tax':null;
        if(area)openSpecialist({area,view:'reconciliation',filters:{asOf}});
      },
      onSealed:()=>controller.retry(),
    });
    /** @typedef {{ id:string,code:string,startDate:string,endDate:string,status:string }} Period */
    /** @type {Period|null} */
    let controlledPeriod = null;
    /** @type {Period[]} */
    let visiblePeriods=[];
    /** @type {{id:string,code:string,startDate:string,endDate:string}|null} */
    let visibleYear=null;
    const settingsBusy = () => Boolean(settings?.busy() || periodControls?.busy() || subledgers?.busy() || specialist?.busy() || financial?.busy());
    function syncPeriodControls() {
      if (!periodControls) return;
      const visible = active && tab === 'posted' && postedSection === 'settings';
      periodControls.context(session,role,visible ? controlledPeriod : null,lastState.phase === 'loading');
    }
    function navigate(fn,cancel){
      if(settingsBusy()) return cancel?.();
      if(!chart?.editing()) return fn();
      return chart.beforeLeave().then(ok=>ok?fn():cancel?.());
    }
    const automaticRuntime=/** @type {typeof globalThis & {AccountingAutomaticPosting?:typeof import('./accounting-automatic-posting')}} */ (globalThis);
    const automatic=automaticRuntime.AccountingAutomaticPosting?.mount({
      element:byId('accountingAutomaticSurface'),request,onOperational,canOpenOperational,
      onJournal(id) {
        if(!journals)return;
        journalReturn='automatic';ledgerReturn=null;journals.open(id,'automatic');selectPostedSection('journals');
      },
    });
    function syncAutomatic() {
      const allowed=Boolean(automatic&&session&&(role==='Admin'||role==='Accountant'));
      byId('accountingAutomaticButton').hidden=!allowed;
      automatic?.context(session,role,allowed&&active&&tab==='posted'&&postedSection==='automatic',lastState.phase==='ready'?controlledPeriod:null);
    }
    function syncSubledgers() {
      subledgers?.context(session,role,active && tab === 'posted' && postedSection === 'subledgers',controlledPeriod);
      specialist?.context(session,role,active && tab === 'posted' && postedSection === 'specialist',controlledPeriod,canOpenLedger());
      financial?.context(session,role,active && tab === 'posted' && postedSection === 'financial',controlledPeriod,visibleYear,canOpenLedger());
    }
    function syncSettings() { syncSubledgers(); settings?.context(session,role,active && tab === 'posted' && postedSection === 'settings'); syncPeriodControls(); }
    function syncJournals(){byId('accountingPostedPanel').querySelector('.accounting-readonly').hidden=postedSection==='chart'||(postedSection==='settings'&&role==='Admin')||(['subledgers','specialist','financial'].includes(postedSection)&&(role==='Admin'||role==='Accountant'));chart?.context({session,active:active&&tab==='posted'&&(postedSection==='chart'||chartLedger),period:lastState.phase==='ready'?controlledPeriod:null,ledgerAllowed:canOpenLedger()});journals?.context({session,active:active&&tab==='posted'&&postedSection==='journals'});}
    function syncNavigation(reveal=false){
      for(const button of sidebar?.querySelectorAll('[data-accounting-destination]') || []){
        const selected=active&&tab==='posted'&&button.getAttribute('data-accounting-destination')===postedSection&&!button.hasAttribute('hidden');
        button.classList.toggle('active',selected);
        if(selected)button.setAttribute('aria-current','page');
        else button.removeAttribute('aria-current');
      }
      onNavigationChange(reveal);
    }
    /** @param {string} id @param {()=>void} open */
    function bindSidebarSection(id,open){
      const button=byId(id);
      if(!(button instanceof HTMLButtonElement))return;
      button.addEventListener('click',()=>{
        if(button.hidden||button.disabled||!onEnterAccounting())return;
        return navigate(()=>{
          if(tab!=='posted')selectTab('posted');
          open();
          onSidebarNavigate();
        });
      });
    }
    function selectPostedSection(next){
      const changed=postedSection!==next;
      postedSection=next;byId('accountingChartSurface').hidden=next!=='chart';byId('accountingChartBack').hidden=!chartLedger||next!=='reports';byId('accountingReportsSurface').hidden=!['reports','financial','ledger'].includes(next);byId('accountingJournalSurface').hidden=next!=='journals';
      byId('accountingSettingsSurface').hidden=next!=='settings';
      byId('accountingSubledgerSurface').hidden=next!=='subledgers';
      byId('accountingSpecialistBack').hidden=!specialistLedger||next!=='reports';
      byId('accountingSpecialistSurface').hidden=next!=='specialist';
      byId('accountingAutomaticSurface').hidden=next!=='automatic';
      byId('accountingFinancialSurface').hidden=next!=='financial';
      byId('accountingFinancialBack').hidden=!financialLedger||next!=='reports';
      byId('accountingJournalNavigation').hidden=!['accountingChartBack','accountingSpecialistBack','accountingFinancialBack'].some(id=>!byId(id).hidden);
      syncJournals();syncSettings();syncPostedReports();syncAutomatic();syncNavigation(changed);
    }
    function syncPostedReports(){
      const ready=lastState.phase==='ready';
      byId('accountingPostedReports').hidden=!['reports','ledger'].includes(postedSection)||!ready||!visiblePeriods.length;
      postedReports.context({
        session, active:active&&tab==='posted'&&ready, period:controlledPeriod, language:locale,
        ledgerOnly:postedSection==='ledger'||postedSection==='journals'&&journalReturn==='ledger',
        ledgerAllowed:canOpenLedger(),ledgerOptions,
      });
    }
    function syncLedgerVisibility(){
      byId('accountingLedgerButton').hidden=!canOpenLedger();
      syncJournals();syncSubledgers();syncPostedReports();syncNavigation();
    }
    async function refreshLedgerAccess(){
      const key=active&&tab==='posted'&&session?JSON.stringify([session,role]):'';
      if(key===ledgerAccessKey)return;
      ledgerAccessKey=key;ledgerAccess.cancel();ledgerOptions=null;syncLedgerVisibility();
      if(!key)return;
      const token=ledgerAccess.begin();
      try {
        const data=await request('/api/general-ledger/options',{signal:token.signal});
        if(!token.current()||!Array.isArray(data?.accounts)||!data.accounts.every((/** @type {unknown} */ item)=>{
          const account=/** @type {{id?:unknown,code?:unknown,name?:unknown,active?:unknown}|null} */ (item);
          return typeof account?.id==='string'&&typeof account.code==='string'&&typeof account.name==='string'&&typeof account.active==='boolean';
        }))return;
        ledgerOptions=data.accounts;syncLedgerVisibility();
      }catch{
        // Missing or denied discovery leaves ledger controls unavailable.
      }
    }
    bindSidebarSection('accountingLedgerButton',()=>{
      if(!canOpenLedger())return;
      chartLedger=false;specialistLedger=false;financialLedger=false;
      selectPostedSection('ledger');postedReports.focusLedger();
    });
    bindSidebarSection('accountingAutomaticButton',()=>{
      if(byId('accountingAutomaticButton').hidden)return;
      selectPostedSection('automatic');automatic?.focus();
    });
    byId('accountingFinancialButton').hidden=!financial;
    function showFinancial(){
      financialLedger=false;selectPostedSection('financial');byId('financialHeading').focus({preventScroll:true});
    }
    bindSidebarSection('accountingFinancialButton',showFinancial);
    byId('accountingFinancialBack').addEventListener('click',()=>navigate(showFinancial));
    byId('accountingSpecialistButton').hidden=!specialist;
    bindSidebarSection('accountingSpecialistButton',()=>{
      specialistLedger=false;selectPostedSection('specialist');byId('specialistHeading').focus({preventScroll:true});
    });
    byId('accountingSpecialistBack').addEventListener('click',()=>navigate(()=>{
      specialistLedger=false;selectPostedSection('specialist');byId('specialistHeading').focus({preventScroll:true});
    }));
    bindSidebarSection('accountingReportsButton',()=>selectPostedSection('reports'));
    bindSidebarSection('accountingJournalsButton',()=>{journals?.showList();selectPostedSection('journals');});
    bindSidebarSection('accountingSettingsButton',()=>selectPostedSection('settings'));
    bindSidebarSection('accountingSubledgerButton',()=>selectPostedSection('subledgers'));
    function text(key) { return i18n.t(copy[key] || key, {}, locale); }
    function options(select, rows, selected, placeholder) {
      const entries = placeholder ? [['',text('choose')],...rows.map(r => [r.id,r.code])] : rows.map(r => [r.id,r.code]);
      select.replaceChildren(...entries.map(([value,label]) => { const option = document.createElement('option');option.value=value;option.textContent=label;return option; }));
      select.value = selected;
    }
    function restoreFocus() {
      if (pendingFocus && document.activeElement === document.body) {
        let target = byId(pendingFocus);
        if (target?.disabled && pendingFocus.includes('Next')) target = byId(pendingFocus.replace('Next','Previous'));
        if (!target || target.disabled || target.closest('[hidden]')) target = byId('accountingCalendarRetry');
        if (target.hidden) target = byId('accountingPostedTab');
        target.focus({preventScroll:true});
      }
      pendingFocus = null;
    }
    function draw(state) {
      if (state.phase === 'loading' && controls.contains(document.activeElement)) pendingFocus = document.activeElement.id;
      if (state.phase === 'idle') pendingFocus = null;
      const ready = state.phase === 'ready', data = state.data;
      const selectedPeriod = ready ? data.periods.items.find((/** @type {Period} */ item) => item.id === state.periodId) ?? null : null;
      if (state.phase !== 'loading') {controlledPeriod=selectedPeriod;visiblePeriods=ready?data.periods.items:[];visibleYear=ready?(data.selectedFiscalYear??null):null;}
      lastState = state;syncJournals();syncPeriodControls();syncSubledgers();syncAutomatic();
      syncPostedReports();
      byId('accountingPostedPanel').setAttribute('aria-busy',state.phase === 'loading' ? 'true' : 'false');
      controls.hidden = !ready || !data.selectedFiscalYear;
      metadata.hidden = !ready || !data.settings;
      byId('accountingCalendarRetry').hidden = !['error','unavailable','forbidden'].includes(state.phase);
      let message = '';
      if (['loading','forbidden','unavailable','error','unconfigured'].includes(state.phase)) message = text(state.phase);
      else if (ready && !data.selectedFiscalYear) message = text('noYears');
      else if (ready && !data.periods.items.length) message = text('noPeriods');
      status.textContent = message; status.hidden = !message;
      if (!ready) { year.replaceChildren();period.replaceChildren();metadata.querySelectorAll('dd').forEach(item => { item.textContent = ''; });if (state.phase !== 'loading') restoreFocus();return; }
      if (data.selectedFiscalYear) {
        const rows = data.fiscalYears.items.some(y => y.id === data.selectedFiscalYear.id) ? data.fiscalYears.items : [data.selectedFiscalYear,...data.fiscalYears.items];
        options(year,rows,data.selectedFiscalYear.id,false);
        options(period,data.periods.items,state.periodId,true);
        period.disabled = !data.periods.items.length;
      }
      for (const [kind, collection] of [['Years','fiscalYears'],['Periods','periods']]) {
        byId(`accountingPrevious${kind}`).disabled = !state[`previous${kind}`];
        byId(`accountingNext${kind}`).disabled = !data[collection].nextCursor;
      }
      byId('accountingBaseCurrency').textContent = data.settings.baseCurrency;
      byId('accountingPrecision').textContent = String(data.settings.precision);
      byId('accountingCutover').textContent = data.settings.cutoverDate.slice(0,10);
      const chosen = selectedPeriod;
      byId('accountingPeriodRange').textContent = chosen ? `${chosen.startDate.slice(0,10)} — ${chosen.endDate.slice(0,10)}` : text('choose');
      byId('accountingPeriodStatus').textContent = chosen ? text(chosen.status) : text('choose');
      restoreFocus();
    }
    const controller = createCalendarController({request,onChange:draw});
    function selectTab(next) {
      const changed = tab !== next;
      tab = next;
      tabs.forEach(button => {const selected = button.dataset.accountingTab === tab;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected ? 0 : -1;});
      byId('accountingOperationalPanel').hidden = tab !== 'operational';
      byId('accountingPostedPanel').hidden = tab !== 'posted';
      syncSettings();syncAutomatic();refreshLedgerAccess();
      controller.context(session,active && tab === 'posted');
      syncNavigation(changed);
    }
    tabs.forEach((button,index) => {
      button.addEventListener('click',() => navigate(()=>selectTab(button.dataset.accountingTab)));
      button.addEventListener('keydown',event => {
        let next;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length-1;
        else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          const step = (event.key === 'ArrowRight' ? 1 : -1) * (locale === 'ar' ? -1 : 1);
          next = (index + step + tabs.length) % tabs.length;
        }
        if (next !== undefined) {event.preventDefault();navigate(()=>{selectTab(tabs[next].dataset.accountingTab);tabs[next].focus();});}
      });
    });
    year.addEventListener('change',() => navigate(()=>controller.year(year.value),()=>{year.value=lastState.data?.selectedFiscalYear?.id||'';}));
    period.addEventListener('change',() => navigate(()=>controller.period(period.value),()=>{period.value=lastState.periodId||'';}));
    byId('accountingCalendarRetry').addEventListener('click',()=>navigate(controller.retry));
    for (const kind of ['Years','Periods']) {
      byId(`accountingPrevious${kind}`).addEventListener('click',() => navigate(()=>controller.page(kind.toLowerCase(),false)));
      byId(`accountingNext${kind}`).addEventListener('click',() => navigate(()=>controller.page(kind.toLowerCase(),true)));
    }
    function language(next) {
      locale = next; element.dataset.accountingLocalized = 'true';
      element.querySelectorAll('[data-accounting-text]').forEach(node => {node.textContent = text(node.dataset.accountingText);});
      sidebar?.querySelectorAll('[data-accounting-text]').forEach(node => {
        const label=text(node.getAttribute('data-accounting-text'));
        const caption=node.querySelector(".nav-label") || node;
        if(caption.textContent!==label)caption.textContent=label;
      });
      element.querySelector('[role="tablist"]').setAttribute('aria-label',text('navigation'));
      byId('accountingJournalNavigation').setAttribute('aria-label',text('navigation'));
      postedReports.language(locale);journals?.language(locale);chart?.language(locale);settings?.language(locale);periodControls?.language(locale);subledgers?.language(locale);specialist?.language(locale);financial?.language(locale);automatic?.language(locale);
      // Locale is presentation state: keep existing option objects, selected values,
      // focus, paging scope and any in-flight read untouched.
      const state = lastState, data = state.data;
      let message = '';
      if (['loading','forbidden','unavailable','error','unconfigured'].includes(state.phase)) message = text(state.phase);
      else if (state.phase === 'ready' && !data.selectedFiscalYear) message = text('noYears');
      else if (state.phase === 'ready' && !data.periods.items.length) message = text('noPeriods');
      status.textContent = message;
      if (state.phase === 'ready') {
        const placeholder = Array.from(period.options).find(option => option.value === '');
        if (placeholder) placeholder.textContent = text('choose');
        const chosen = data.periods.items.find(item => item.id === state.periodId);
        if (!chosen) byId('accountingPeriodRange').textContent = text('choose');
        byId('accountingPeriodStatus').textContent = chosen ? text(chosen.status) : text('choose');
      }
    }
    language(locale); selectTab(tab);
    return {
      /** @param {{ userId?:string,role?:string|null,visible:boolean,language?:string }} options */
      context({userId,role:nextRole=null,visible,language:lang}) {
        if (lang) language(lang);
        const nextSession=userId || null,nextActive=Boolean(visible);
        if(session===nextSession && active===nextActive && role===nextRole)return;
        const sessionChanged=session!==nextSession;
        session=nextSession;active=nextActive;role=nextRole;
        if(sessionChanged){lastState={phase:'idle'};controlledPeriod=null;visibleYear=null;visiblePeriods=[];}
        refreshLedgerAccess();
        if(sessionChanged){chartLedger=false;specialistLedger=false;financialLedger=false;ledgerReturn=null;selectPostedSection('reports');}
        if(postedSection==='automatic'&&role!=='Admin'&&role!=='Accountant')selectPostedSection('reports');
        syncJournals();syncSettings();syncAutomatic();controller.context(session,active && tab === 'posted');syncNavigation();
      },
      /** @param {string} area @param {string} view @param {string} [id] */
      openSubledger(area,view,id) {
        if(!subledgers||!session||!active)return;
        return navigate(()=>{
          selectTab('posted');
          selectPostedSection('subledgers');
          subledgers.open(area,view,id);
          byId('subledgerHeading').focus({preventScroll:true});
        });
      },
      openSpecialist,
      openOperational:()=>navigate(()=>{selectTab('operational');onSidebarNavigate();}),
      isEditing:()=>Boolean(settingsBusy() || chart?.editing()),
      beforeLeave:()=>settingsBusy() ? Promise.resolve(false) : chart ? chart.beforeLeave() : Promise.resolve(true),
      reset() {session=null;role=null;active=false;controller.reset();selectTab('operational');},
    };
  }
  return {formatAccountingAmount,createRequestScope,createPaginationState,createCalendarController,mount};
});
