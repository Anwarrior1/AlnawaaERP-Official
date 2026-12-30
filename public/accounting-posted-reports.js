(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory(require('./accounting-workspace'));
  else root.AccountingPostedReports=factory(root.AccountingWorkspace);
})(typeof globalThis!=='undefined'?globalThis:this,function(foundation){
  'use strict';
  const {formatAccountingAmount:money,createRequestScope,createPaginationState}=foundation;
  const totalKeys=['openingDebit','openingCredit','periodDebit','periodCredit','closingDebit','closingCredit'];
  function exact(value){if(typeof value!=='string')throw Error('Expected exact amount');money(value);}
  function validate(data,kind,periodId,accountId){
    if(data.currency!=='LYD'||data.precision!==3||data.period?.id!==periodId)throw Error('Mismatched accounting report');
    const balance=b=>{if(!b)throw Error('Missing balance');for(const key of ['signed','debit','credit'])exact(b[key]);};
    if(kind==='trial'){
      const totals=data.totals?.trialBalance;
      if(!totals||typeof totals.balanced!=='boolean'||!Array.isArray(data.rows))throw Error('Missing Trial Balance totals');
      totalKeys.forEach(key=>exact(totals[key]));for(const key of ['opening','movement','closing'])exact(totals.differences?.[key]);
      for(const row of data.rows){balance(row.openingBalance);balance(row.closingBalance);exact(row.periodDebit);exact(row.periodCredit);}
    }else{
      if(data.account?.id!==accountId||!Array.isArray(data.lines))throw Error('Mismatched ledger account');
      balance(data.openingBalance);balance(data.closingBalance);exact(data.periodDebit);exact(data.periodCredit);
      for(const line of data.lines){exact(line.debit);exact(line.credit);balance(line.runningBalance);}
    }
    return data;
  }
  function createReportController({request,onChange}){
    const tokens={trial:createRequestScope(),ledger:createRequestScope()},pages={trial:createPaginationState(),ledger:createPaginationState()};
    let session=null,period=null,active=false,accountId='',directLedger=false,ledgerOnly=false,ledgerAllowed=true,independentPicker=false,state={trial:{phase:'idle'},ledger:{phase:'idle'}};
    const emit=()=>onChange({...state,accountId,period,directLedger,ledgerOnly,ledgerAllowed,previousTrial:pages.trial.hasPrevious(),previousLedger:pages.ledger.hasPrevious()});
    async function load(kind){
      if(!active||!session||!period||(kind==='ledger'&&(!accountId||!ledgerAllowed))||(kind==='trial'&&ledgerOnly))return;
      const token=tokens[kind].begin();state={...state,[kind]:{phase:'loading',...(state[kind].data?{data:state[kind].data}:{})}};emit();
      const params=new URLSearchParams({periodId:period.id,limit:'25'});
      if(kind==='ledger')params.set('accountId',accountId);
      if(pages[kind].cursor())params.set('cursor',pages[kind].cursor());
      const requestedPeriod=period.id,requestedAccount=accountId;
      try{
        const data=await request(`${kind==='trial'?'/api/financial-statements/trial-balance':'/api/general-ledger'}?${params}`,{signal:token.signal});
        if(!token.current())return;
        validate(data,kind,requestedPeriod,requestedAccount);
        state={...state,[kind]:{phase:'ready',data}};emit();
      }catch(error){
        if(!token.current())return;
        const phase=[401,403].includes(error.statusCode)?'forbidden':error.statusCode===503?'unavailable':[400,409].includes(error.statusCode)?'cursor':error.statusCode===404?'missing':'error';
        state={...state,[kind]:{phase}};
        // A denied statement read must not leave an older ledger selected from that statement visible.
        if(kind==='trial'&&phase==='forbidden'&&!directLedger&&!independentPicker){tokens.ledger.cancel();state.ledger={phase:'idle'};accountId='';pages.ledger.clear();}
        emit();
      }
    }
    return {
      context(next){
        const changed=session!==next.session||period?.id!==next.period?.id||ledgerOnly!==Boolean(next.ledgerOnly);
        const opening=next.active&&!active;
        const accessChanged=ledgerAllowed!==(next.ledgerAllowed!==false);
        session=next.session;period=next.period;active=Boolean(next.active&&session&&period);
        ledgerOnly=Boolean(next.ledgerOnly);ledgerAllowed=next.ledgerAllowed!==false;independentPicker=next.ledgerOptions!==undefined;
        if(changed||!active){
          directLedger=false;tokens.trial.cancel();tokens.ledger.cancel();accountId='';
          pages.trial.clear();pages.ledger.clear();state={trial:{phase:'idle'},ledger:{phase:'idle'}};
        }else if(accessChanged&&!ledgerAllowed){
          directLedger=false;tokens.ledger.cancel();accountId='';pages.ledger.clear();state.ledger={phase:'idle'};
        }
        pages.trial.use({session,period:period?.id,report:'trial'});
        if(active&&!ledgerOnly&&(changed||opening))load('trial');
        else if(changed||opening||accessChanged||!active)emit();
      },
      directAccount(id){
        if(!active||!session||!period||!ledgerAllowed||!id)return false;
        directLedger=true;tokens.ledger.cancel();accountId=id;pages.ledger.clear();pages.ledger.use({session,period:period.id,report:`ledger:${id}`});
        state={...state,ledger:{phase:'idle'}};emit();load('ledger');return true;
      },
      account(id){
        if(!active||!ledgerAllowed)return;
        directLedger=ledgerOnly;tokens.ledger.cancel();accountId=id;pages.ledger.use({session,period:period?.id,report:`ledger:${id}`});
        state={...state,ledger:{phase:'idle'}};emit();if(id)load('ledger');
      },
      page(kind,forward){if(state[kind].phase!=='ready')return;if(forward){if(!state[kind].data.nextCursor)return;pages[kind].next(state[kind].data.nextCursor);}else pages[kind].previous();load(kind);},
      retry(kind){if(['cursor','missing'].includes(state[kind].phase))pages[kind].clear();load(kind);},
    };
  }
  const i18n = typeof module === 'object' && module.exports ? require('./localization') : globalThis.AlnawaaI18n;
  const labels={
  "overview": "Posted Accounting Overview",
  "trial": "Trial Balance",
  "ledger": "General Ledger",
  "choose": "Select an accounting period to load posted reports.",
  "chooseAccount": "Select an account",
  "account": "Account",
  "picker": "Account",
  "ledgerPickerHint": "Choose an account for the selected accounting period.",
  "pickerHint": "Choose an account from the current Trial Balance page. Use Trial Balance pagination to see other accounts.",
  "directPickerHint": "Opened from Chart of Accounts. You can also choose an account from the current Trial Balance page.",
  "directOnlyPickerHint": "Opened from Chart of Accounts. Return to the chart to choose another account.",
  "selectedAccount": "Selected account",
  "opening": "Opening balances",
  "movement": "Period movements",
  "closing": "Closing balances",
  "debit": "Debit",
  "credit": "Credit",
  "openingDebit": "Opening debit",
  "openingCredit": "Opening credit",
  "periodDebit": "Period debit",
  "periodCredit": "Period credit",
  "closingDebit": "Closing debit",
  "closingCredit": "Closing credit",
  "balanced": "Debits equal credits",
  "difference": "Debit/credit difference",
  "openingDifference": "Opening difference",
  "movementDifference": "Movement difference",
  "closingDifference": "Closing difference",
  "coverage": "Coverage and reconciliation warnings",
  "coverageNote": "Equality verifies double entry; it does not prove that every operational transaction has been posted.",
  "noWarnings": "The server returned no coverage warnings.",
  "loading": "Loading posted report…",
  "forbidden": "You do not have permission to view this accounting report.",
  "unavailable": "Posted reports require an available PostgreSQL accounting service.",
  "error": "The report could not be loaded. Previous figures have been cleared.",
  "cursor": "The report cursor is no longer valid. Retry from the first page.",
  "missing": "The selected account or period is unavailable. Refresh the accounting calendar.",
  "retry": "Retry",
  "previous": "Previous page",
  "next": "Next page",
  "totals": "Full report totals — all pages",
  "noAccounts": "No posting accounts are available. No balances have been estimated.",
  "zero": "Server totals show no opening balances and no period movements.",
  "noLines": "No posted journal movements in this period. Opening balances may still exist.",
  "noRows": "No accounts on this page.",
  "code": "Code",
  "name": "Account name",
  "inactive": "Inactive",
  "date": "Posting date",
  "journal": "Journal reference",
  "source": "Source reference",
  "description": "Description / narration",
  "running": "Running balance",
  "normal": "Normal side",
  "abnormal": "Abnormal balance",
  "zeroSide": "Zero",
  "timestamp": "Database snapshot",
  "pagingNote": "Each page and ledger request has its own database snapshot.",
  "lineCount": "Total journal lines",
  "api": "Journal API reference",
  "reversal": "Reversal of original journal",
  "referenceNote": "Open a journal reference to view its read-only details. The selected report period and ledger page are retained.",
  "selectedPeriod": "Accounting period",
  "locked": "Locked",
  "open": "Open",
  "refresh": "Refresh reports"
};
  const warnings={
  "operational-bank-opening-not-independently-reconciled": "Operational bank opening summaries have not been independently reconciled.",
  "incomplete-accounting-period-coverage": "Accounting period coverage is incomplete.",
  "report-opening-precedes-accounting-cutover": "The report opens before the accounting cutover date.",
  "inventory-opening-or-movement-review-required": "Inventory openings or movements require review.",
  "scheduled-depreciation-not-posted": "Scheduled depreciation remains unposted.",
  "scheduled-expense-revenue-allocations-not-posted": "Scheduled expense/revenue allocations remain unposted.",
  "retained-equity-income-expense-journals-require-review": "Retained-equity and income/expense journal treatment requires review.",
  "financial-statement-policy-unconfigured": "Financial statement policy is unconfigured. Posted journal balances remain visible.",
  "unmapped-bank-accounts-no-estimated-balance": "Some bank accounts are unmapped; no balances were estimated.",
  "operational-source-references-without-posted-journals": "Some operational source references have no posted journals.",
  "cash-flow-purpose-unclassified-or-stale": "Cash-flow classifications are missing or stale."
};
  function formatReportDate(value, locale = 'en', timestamp = false) {
    const raw = String(value ?? '');
    if (!timestamp && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const date = new Date(timestamp ? raw : raw + 'T00:00:00Z');
    if (Number.isNaN(date.getTime()) || (!timestamp && date.toISOString().slice(0, 10) !== raw)) return raw;
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LY' : 'en-GB', {
      calendar: 'gregory', timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric',
      ...(timestamp ? { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' } : {}),
    }).format(date);
  }
  function mount({element,request,onJournalOpen,onLedgerDenied=()=>{}}){
    let locale='en',view={trial:{phase:'idle'},ledger:{phase:'idle'},accountId:''},selectedAccount=null,pendingFocus=null;
    /** @type {{id:string,code:string,name:string,active:boolean}[]|null|undefined} */
    let ledgerOptions;
    const t=key=>i18n.t(labels[key]||key,{},locale);
    const bindings=new Map();
    function translated(el,render,attribute){let items=bindings.get(el);if(!items){items=new Map();bindings.set(el,items);}items.set(attribute,render);if(attribute)el.setAttribute(attribute,render());else el.textContent=render();return el;}
    function refreshBindings(){for(const [el,items] of bindings){if(!element.contains(el)){bindings.delete(el);continue;}for(const [attribute,render] of items){if(attribute)el.setAttribute(attribute,render());else el.textContent=render();}}}
    const find=id=>{const el=document.getElementById(id);return element.contains(el)?el:null;};
    // Static trusted structure; every server value below is assigned via textContent.
    element.innerHTML=`
      <p id="postedChoosePeriod" class="accounting-status" data-posted-copy="choose"></p>
      <div id="postedReportContent" hidden>
        <section id="postedOverviewSection" aria-labelledby="postedOverviewHeading">
          <div class="accounting-report-heading"><h4 id="postedOverviewHeading" data-posted-copy="overview"></h4><button type="button" id="postedRefresh" class="mini-button" data-posted-copy="refresh"></button></div>
          <p id="postedPeriodScope" class="accounting-report-meta"></p>
          <p id="postedTrialStatus" role="status" aria-live="polite"></p><button type="button" id="postedTrialRetry" class="mini-button" data-posted-copy="retry" hidden></button>
          <div id="postedOverview" hidden></div>
        </section>
        <section class="accounting-report-section" id="postedTrialSection" aria-labelledby="postedTrialHeading">
          <h4 id="postedTrialHeading" data-posted-copy="trial"></h4>
          <div class="table-wrap accounting-report-table" role="region" aria-labelledby="postedTrialHeading" tabindex="0">
            <table id="postedTrialTable"><caption data-posted-copy="trial"></caption><thead><tr>
              <th scope="col" data-posted-copy="code"></th><th scope="col" data-posted-copy="name"></th>
              <th scope="col" class="accounting-numeric" data-posted-copy="openingDebit"></th><th scope="col" class="accounting-numeric" data-posted-copy="openingCredit"></th>
              <th scope="col" class="accounting-numeric" data-posted-copy="periodDebit"></th><th scope="col" class="accounting-numeric" data-posted-copy="periodCredit"></th>
              <th scope="col" class="accounting-numeric" data-posted-copy="closingDebit"></th><th scope="col" class="accounting-numeric" data-posted-copy="closingCredit"></th>
            </tr></thead><tbody id="postedTrialRows"></tbody><tfoot id="postedTrialTotals"></tfoot></table>
          </div>
          <div class="accounting-pager"><button id="postedTrialPrevious" type="button" class="mini-button" data-posted-copy="previous"></button><button id="postedTrialNext" type="button" class="mini-button" data-posted-copy="next"></button></div>
        </section>
        <section class="accounting-report-section" id="postedLedgerSection" aria-labelledby="postedLedgerHeading">
          <h4 id="postedLedgerHeading" tabindex="-1" data-posted-copy="ledger"></h4>
          <div class="accounting-ledger-picker"><label for="postedAccount" data-posted-copy="picker"></label><select id="postedAccount" aria-describedby="postedAccountHint"></select><p id="postedAccountHint" class="accounting-report-meta"></p></div>
          <p id="postedLedgerStatus" role="status" aria-live="polite"></p><button id="postedLedgerRetry" type="button" class="mini-button" data-posted-copy="retry" hidden></button>
          <div id="postedLedgerSummary" hidden></div>
          <div class="table-wrap accounting-report-table" role="region" aria-labelledby="postedLedgerHeading" tabindex="0">
            <table id="postedLedgerTable"><caption data-posted-copy="ledger"></caption><thead><tr>
              <th scope="col" data-posted-copy="date"></th><th scope="col" data-posted-copy="journal"></th><th scope="col" data-posted-copy="source"></th><th scope="col" data-posted-copy="description"></th>
              <th scope="col" class="accounting-numeric" data-posted-copy="debit"></th><th scope="col" class="accounting-numeric" data-posted-copy="credit"></th><th scope="col" class="accounting-numeric" data-posted-copy="running"></th>
            </tr></thead><tbody id="postedLedgerRows"></tbody></table>
          </div>
          <div class="accounting-pager"><button id="postedLedgerPrevious" type="button" class="mini-button" data-posted-copy="previous"></button><button id="postedLedgerNext" type="button" class="mini-button" data-posted-copy="next"></button></div>
          <p class="accounting-report-meta" data-posted-copy="referenceNote"></p>
        </section>
        <p class="accounting-report-meta" data-posted-copy="pagingNote"></p>
      </div>`;
    function node(tag,text,className){const el=document.createElement(tag);if(typeof text==='function')translated(el,text);else if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
    function amount(value){const el=node('bdi',()=>money(value,locale),'accounting-amount');el.dir='ltr';return el;}
    function cell(row,value,numeric=false){const td=node('td',undefined,numeric?'accounting-numeric':undefined);td.append(numeric?amount(value):node('span',value));row.append(td);return td;}
    function messageRow(target,text,span){const tr=node('tr'),td=node('td',text);td.colSpan=span;tr.append(td);target.replaceChildren(tr);}
    function dateNode(value,timestamp=false){const el=node('time',()=>formatReportDate(value,locale,timestamp),'accounting-date');el.dateTime=value;el.dir='auto';return el;}
    function snapshot(data){const p=node('p',undefined,'accounting-report-meta accounting-snapshot');p.append(node('span',()=>t('timestamp')+': '),dateNode(data.generatedAt,true));return p;}
    function periodScope(period){const p=node('p',undefined,'accounting-report-meta accounting-period-scope');const code=node('bdi',period.code);code.dir='ltr';p.append(node('span',()=>t('selectedPeriod')+': '),code,node('span',' · '),dateNode(period.startDate.slice(0,10)),node('span',' — '),dateNode(period.endDate.slice(0,10)),node('span',()=> ' · '+t(period.status)));return p;}
    function balanceNode(balance){const el=node('span');el.append(amount(balance.side==='credit'?balance.credit:balance.side==='debit'?balance.debit:balance.signed),node('span',()=> ' '+t(balance.side==='zero'?'zeroSide':balance.side)));if(balance.side!=='zero'&&balance.side!==balance.normalSide)el.append(node('small',()=> ' · '+t('abnormal'),'accounting-abnormal'));return el;}
    function journalLink(href,label,id){if(typeof href!=='string'||!/^\/api\/journals\/[A-Za-z0-9_%.-]+$/.test(href))return node('span',label);let journalId;try{journalId=decodeURIComponent(href.slice('/api/journals/'.length));}catch{return node('span',label);}
      if(onJournalOpen){const button=node('button',label,'accounting-account-link');button.type='button';button.id=id;button.dir='ltr';translated(button,()=>i18n.t('Open journal details',{},locale)+': '+(typeof label==='function'?label():label),'aria-label');button.addEventListener('click',()=>onJournalOpen(journalId,button));return button;}
      const a=node('a',label);a.id=id;a.href=href;a.target='_blank';a.rel='noopener';translated(a,()=>t('api')+': '+(typeof label==='function'?label():label),'aria-label');return a;}
    function overview(data){
      const target=find('postedOverview'),totals=data.totals.trialBalance;target.replaceChildren();target.append(snapshot(data));
      const cards=node('div',undefined,'accounting-overview-cards');
      for(const [name,dr,cr] of [['opening','openingDebit','openingCredit'],['movement','periodDebit','periodCredit'],['closing','closingDebit','closingCredit']]){
        const dl=node('dl',undefined,'accounting-balance-card accounting-balance-card--'+name);dl.append(node('dt',()=>t(name)));
        for(const key of [dr,cr]){const dd=node('dd');dd.append(node('span',()=>t(key)),amount(totals[key]));dl.append(dd);}cards.append(dl);
      }
      target.append(cards,node('p',()=>totals.balanced?t('balanced'):t('difference'),totals.balanced?'accounting-equality':'accounting-abnormal'));
      const differences=node('dl',undefined,'accounting-differences');for(const key of ['opening','movement','closing']){const item=node('div');item.append(node('dt',()=>t(key+'Difference')));const dd=node('dd');dd.append(amount(totals.differences[key]));item.append(dd);differences.append(item);}target.append(differences);
      if(totalKeys.every(key=>totals[key]==='0.000'))target.append(node('p',()=>t('zero')));
      target.append(node('h5',()=>t('coverage')),node('p',()=>t('coverageNote'),'accounting-report-meta'));
      const list=node('ul',undefined,'accounting-coverage');for(const code of data.warnings||[])list.append(node('li',()=>warnings[code]?i18n.t(warnings[code],{},locale):String(code)));
      if(!list.children.length)list.append(node('li',()=>t('noWarnings')));target.append(list);
    }
    function draw(state){
      const focusedBefore=document.activeElement;
      const previous=view;view=state;if(!state.accountId||previous.accountId!==state.accountId)selectedAccount=null;
      const active=Boolean(state.period&&(state.trial.phase!=='idle'||state.directLedger||state.ledgerOnly));find('postedChoosePeriod').hidden=active;find('postedReportContent').hidden=!active;
      if(!active){for(const id of ['postedOverview','postedLedgerSummary','postedTrialRows','postedTrialTotals','postedLedgerRows','postedAccount'])find(id).replaceChildren();pendingFocus=null;return;}
      find('postedOverviewSection')?.toggleAttribute('hidden',Boolean(state.ledgerOnly));
      find('postedTrialSection')?.toggleAttribute('hidden',Boolean(state.ledgerOnly));
      find('postedLedgerSection')?.toggleAttribute('hidden',state.ledgerAllowed===false&&!state.ledgerOnly);
      find('postedPeriodScope').replaceChildren(...Array.from(periodScope(state.period).childNodes));
      translated(find('postedAccountHint'),()=>t(ledgerOptions!==undefined?'ledgerPickerHint':state.directLedger?(state.trial.phase==='ready'?'directPickerHint':'directOnlyPickerHint'):'pickerHint'));
      for(const kind of ['trial','ledger']){
        const cap=kind==='trial'?'Trial':'Ledger',part=state[kind],data=part.data;
        if(part.phase==='loading'&&previous[kind].phase!=='loading'&&element.contains(document.activeElement))pendingFocus=document.activeElement.id;
        translated(find('posted'+cap+'Status'),()=>part.phase==='idle'?(kind==='ledger'?t(state.ledgerAllowed===false?'forbidden':'chooseAccount'):''):part.phase==='ready'?'':t(part.phase));
        find('posted'+cap+'Retry').hidden=!['forbidden','unavailable','error','cursor','missing'].includes(part.phase);
        find('posted'+cap+'Table').setAttribute('aria-busy',String(part.phase==='loading'));
        find('posted'+cap+'Previous').disabled=part.phase!=='ready'||!state['previous'+cap];find('posted'+cap+'Next').disabled=part.phase!=='ready'||!data?.nextCursor;
      }
      const trial=state.trial.data;find('postedOverview').hidden=!trial;find('postedRefresh').disabled=state.trial.phase==='loading';find('postedTrialTotals').replaceChildren();
      if(trial){
        overview(trial);const tr=node('tr');const th=node('th',()=>t('totals'));th.scope='row';th.colSpan=2;tr.append(th);totalKeys.forEach(key=>cell(tr,trial.totals.trialBalance[key],true));find('postedTrialTotals').append(tr);
        if(state.trial.phase==='ready'){
          find('postedTrialRows').replaceChildren();
          for(const row of trial.rows){const tr=node('tr');cell(tr,row.account.code).dir='ltr';const td=cell(tr,'');const button=node('button',row.account.name,'accounting-account-link');button.type='button';button.id='postedAccountLink-'+row.account.id;button.addEventListener('click',()=>{controller.account(row.account.id);find('postedLedgerHeading').focus();find('postedLedgerSection').scrollIntoView({block:'start'});});if(state.ledgerAllowed!==false)td.replaceChildren(button);else td.textContent=row.account.name;if(!row.account.active)td.append(node('small',()=> ' · '+t('inactive')));for(const value of [row.openingBalance.debit,row.openingBalance.credit,row.periodDebit,row.periodCredit,row.closingBalance.debit,row.closingBalance.credit])cell(tr,value,true);find('postedTrialRows').append(tr);}
          if(!trial.rows.length)messageRow(find('postedTrialRows'),()=>t(state.previousTrial?'noRows':'noAccounts'),8);
        }else messageRow(find('postedTrialRows'),()=>t('loading'),8);
      }else messageRow(find('postedTrialRows'),()=>t(state.trial.phase),8);
      const accounts=ledgerOptions===undefined?(trial?.rows||[]).map(row=>row.account):[...(ledgerOptions||[])],fromPage=accounts.find(a=>a.id===state.accountId);if(fromPage)selectedAccount=fromPage;if(state.ledger.data)selectedAccount=state.ledger.data.account;
      if(state.ledgerAllowed!==false&&selectedAccount&&!accounts.some(a=>a.id===selectedAccount.id))accounts.push(selectedAccount);
      const select=find('postedAccount');select.replaceChildren(node('option',()=>t('chooseAccount')));select.options[0].value='';
      for(const a of accounts){const option=node('option',()=>a.code+' — '+a.name+(a.active?'':' · '+t('inactive')));option.value=a.id;select.append(option);}select.value=state.accountId;select.disabled=state.ledgerAllowed===false||!accounts.length||(ledgerOptions===undefined&&state.trial.phase!=='ready');
      const ledger=state.ledger.data,summary=find('postedLedgerSummary');summary.hidden=!ledger;summary.replaceChildren();
      if(ledger){const scope=node('div',undefined,'accounting-ledger-scope'),identity=node('p',undefined,'accounting-ledger-account');identity.append(node('span',()=>t('selectedAccount')+': '));const code=node('bdi',ledger.account.code,'accounting-account-code');code.dir='ltr';identity.append(code,node('span',' — '),node('span',ledger.account.name,'accounting-account-name'));scope.append(identity,periodScope(state.period));summary.append(scope,snapshot(ledger));const dl=node('dl',undefined,'accounting-ledger-balances');for(const [key,balance] of [['opening',ledger.openingBalance],['closing',ledger.closingBalance]]){const div=node('div',undefined,'accounting-balance-card accounting-balance-card--'+key);div.append(node('dt',()=>t(key)));const dd=node('dd');dd.append(balanceNode(balance));div.append(dd);dl.append(div);}for(const key of ['periodDebit','periodCredit']){const div=node('div',undefined,'accounting-balance-card accounting-balance-card--'+(key==='periodDebit'?'debit':'credit'));div.append(node('dt',()=>t(key)));const dd=node('dd');dd.append(amount(ledger[key]));div.append(dd);dl.append(div);}summary.append(dl,node('p',()=>t('normal')+': '+t(ledger.closingBalance.normalSide)),node('p',()=>t('lineCount')+': '+ledger.lineCount));}
      if(ledger&&state.ledger.phase==='ready'){
        find('postedLedgerRows').replaceChildren();for(const line of ledger.lines){const tr=node('tr');const date=cell(tr,'');date.replaceChildren(dateNode(line.date));const journal=cell(tr,'');journal.replaceChildren(journalLink(line.journalHref,line.journalNumber||line.journalId,'postedJournal-'+line.id));if(line.originalJournalHref)journal.append(node('br'),journalLink(line.originalJournalHref,()=>t('reversal'),'postedOriginalJournal-'+line.id));cell(tr,line.source?line.source.type+' / '+line.source.id:'—');cell(tr,[line.description,line.narration].filter(Boolean).join(' · '));cell(tr,line.debit,true);cell(tr,line.credit,true);const running=cell(tr,'');running.className='accounting-numeric';running.replaceChildren(balanceNode(line.runningBalance));find('postedLedgerRows').append(tr);}if(!ledger.lines.length)messageRow(find('postedLedgerRows'),()=>t('noLines'),7);
      }else messageRow(find('postedLedgerRows'),()=>t(state.ledger.phase==='idle'?(state.ledgerAllowed===false?'forbidden':'chooseAccount'):state.ledger.phase),7);
      refreshBindings();
      if(focusedBefore.id && !focusedBefore.isConnected && previous.period?.id===state.period?.id){
        const current=find(focusedBefore.id);if(current && !current.disabled && !current.closest('[hidden]'))current.focus({preventScroll:true});
      }
      if(pendingFocus&&state.trial.phase!=='loading'&&state.ledger.phase!=='loading'){
        if(document.activeElement===document.body){let target=find(pendingFocus);if(target?.disabled&&pendingFocus.endsWith('Next'))target=find(pendingFocus.replace('Next','Previous'));if(!target||target.disabled||target.closest('[hidden]'))target=state.ledgerOnly?find('postedLedgerHeading'):find('postedTrialRetry').hidden?find('postedRefresh'):find('postedTrialRetry');target?.focus({preventScroll:true});}pendingFocus=null;
      }
    }
    const controller=createReportController({request,onChange:(/** @type {{ledger:{phase:string}}} */ state)=>{
      const newlyDenied=state.ledger.phase==='forbidden'&&view.ledger.phase!=='forbidden';
      draw(state);
      if(newlyDenied)onLedgerDenied();
    }});
    for(const kind of ['trial','ledger']){const cap=kind==='trial'?'Trial':'Ledger';find('posted'+cap+'Previous').addEventListener('click',()=>controller.page(kind,false));find('posted'+cap+'Next').addEventListener('click',()=>controller.page(kind,true));find('posted'+cap+'Retry').addEventListener('click',()=>controller.retry(kind));}
    find('postedAccount').addEventListener('change',event=>controller.account(event.target.value));find('postedRefresh').addEventListener('click',()=>{controller.retry('trial');if(view.accountId)controller.retry('ledger');});
    function language(next){locale=next;element.querySelectorAll('[data-posted-copy]').forEach(el=>{el.textContent=t(el.dataset.postedCopy);});refreshBindings();}
    language(locale);draw(view);
    return {language,focusLedger(){find('postedLedgerHeading')?.focus({preventScroll:true});},openAccount(accountId){const opened=controller.directAccount(accountId);if(opened){find('postedLedgerHeading').focus({preventScroll:true});find('postedLedgerSection').scrollIntoView({block:'start'});}return opened;},context(context){
      const previousOptions=ledgerOptions,previousView=view;
      ledgerOptions=context.ledgerOptions;
      language(context.language||locale);controller.context(context);
      if(ledgerOptions!==previousOptions&&view===previousView)draw(view);
    }};
  }
  return {createReportController,formatReportDate,mount};
});
