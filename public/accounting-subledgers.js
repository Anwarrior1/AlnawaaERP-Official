(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root,{AccountingSubledgers:api});
})(globalThis, function () {
  'use strict';
  /**
   * @typedef {NonNullable<Parameters<typeof import('./accounting-subledger-contracts').allowed>[1]>} Policy
   * @typedef {Parameters<typeof import('./accounting-subledger-contracts').writeRequest>[2]} Mutation
   * @typedef {{id:string,startDate:string,endDate:string}} Period
   * @typedef {{id:string,label?:string,name?:string}} DirectoryRow
   * @typedef {{id:string,active:boolean,isPosting:boolean,code:string,name:string}} Account
   * @typedef {{id:string,ledgerAccountId:string,bankAccountId:string,accountName?:string,code?:string}} Mapping
   * @typedef {{[key:string]:unknown,id:string,journalHref?:string,journalId?:string,journalEntryId?:string,discountJournalEntryId?:string,
   * reversalJournalId?:string,type?:string,sourceType?:string,sourceId?:string,documentId?:string,status?:string,state?:string,kind?:string,revision?:number,
   * createdById?:string,updatedById?:string,snapshot?:{operationalFingerprint?:Record<string,string>,costReference?:Record<string,unknown>},
   * postedDocument?:Row,allocations?:{invoiceId:string}[],counterAccountId?:string,customerName?:string,supplierName?:string,
   * outstanding?:string,amount?:string,date?:string,reference?:string,journalNumber?:string}} Row
   * @typedef {{[key:string]:unknown,configured?:boolean,nextCursor?:string,mappings?:Mapping[],workflow?:Row,workflows?:Row[],
   * movement?:Row,credits?:Row[],payments?:Row[],openItems?:Row[],outstanding?:Row[],duplicateCandidates?:unknown[],
   * reconciliation?:Row & {lines?:Row[],matches?:{statementLineId:string}[]},
   * state?:{statementDifference?:string,bookDifference?:string,unmatchedStatementCount?:number},
   * source?:{basis?:string,record?:Record<string,unknown>&{payments?:({id:string,receiptNumber?:string,voucherNumber?:string,date?:string,amount?:string})[]}},
   * original?:{arDocumentId?:string,apDocumentId?:string,mode?:string,reversedOn?:string}}} Report
   * @typedef {{policy?:Policy,mappings?:{mappings:Mapping[]},ar?:Report,ap?:Report}} Facts
   * @typedef {[string,string]} Choice
   * @typedef {{[key:string]:Choice[]|Row[]|undefined,credits?:Row[],invoices?:Row[]}} CustomOptions
   * @typedef {{action:string,context:Mutation,keys:string[],custom:CustomOptions,label:string,owner:string,lists:Record<string,HTMLElement>}} Modal
   * @typedef {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} Field
   * @typedef {{signal?:AbortSignal,method?:string,body?:Record<string,unknown>,idempotencyKey?:string}} RequestOptions
   */
  const runtime = /** @type {typeof globalThis & {
    AccountingSubledgerContracts: typeof import('./accounting-subledger-contracts'),
    AccountingWorkspace: typeof import('./accounting-workspace'),
    AlnawaaI18n: typeof import('./localization'),
  }} */ (globalThis);
  const C = runtime.AccountingSubledgerContracts;
  const unit = runtime.AccountingWorkspace;
  /** @type {Record<string,string>} */
  const featureFor = { ar:'customerDebts', ap:'suppliers', cash:'banking', sale:'invoices', purchase:'purchases' };
  /** @type {Record<string,string>} */
  const actionPermission = {
    configure:'configure',adjust:'draft',allocate:'allocate',adopt:'draft',documentReverse:'reverse',map:'configure',
    movement:'draft',movementReverse:'reverse',reconcile:'reconcile',match:'reconcile',complete:'reconcile',voidReconciliation:'void',
    recognize:'draft',payment:'draft',approve:'approve',post:'post',void:'void',reverse:'reverse',
  };
  /** @type {Record<string,string[]>} */
  const reportGroups = {
    aging:['aging','openItems','credits','payments','legacyCoverage'],
    statement:['totals','transactions','settlement','allocations','legacyCoverage'],
    legacy:['legacyCoverage'],
    reconciliation:['customerBalances','supplierBalances','operationalBridge','unattributedJournals','legacyCoverage','sales','purchase','ledger','ar','ap','cash','taxSourceAdjustments'],
    configuration:['settings','control'],
    mappings:['mappings'],
    ledger:['entries'],
    unreconciled:['unreconciled','duplicateCandidates'],
    movements:['movements'],
    reconciliations:['reconciliations'],
    workflows:['workflows'],
    workflow:['workflow','events'],
    movement:['movement','events'],
    bankDetail:['reconciliation','state','outstanding','duplicateCandidates'],
    invoice:['original','workflows','relatedARCreditsAndPayments','relatedAPNotesAndPayments'],
    source:['document','invoiceLinks'],
  };
  const rowFields = [
    'code','name','accountName','accountType','invoiceNumber','supplierInvoiceCode','description','kind','mode','status','state',
    'date','postingDate','recognitionDate','dueDate','startDate','endDate','at','sourceType','sourceId','reference','externalId',
    'customerName','supplierName','customerId','supplierId','accountId','bankAccountId','ledgerAccountId','mappingId',
    'journalNumber','amount','grossAmount','discountAmount','debit','credit','expectedDebit','expectedCredit','ledgerDebit','ledgerCredit',
    'debitDifference','creditDifference','balance','openingBalance','closingBalance','runningBalance','allocated','outstanding','settlement',
    'allocationStatus','bucket','daysOverdue','reversedOn','allowNegative','revision','actorName','action','reason','approvalReason',
    'completionReason','voidReason','statementReference','documentId','invoiceSourceId','invoiceAmount','paidAmount','coverage','classification','netAmount','creditId','debitId','paymentId','invoiceId','statementLineId','journalLineId','type',
  ];
  const detailFields = ['postedDocument','arDocument','apDocument','lines','matches','events','allocations','invoiceLinks','reversal','costReference','lineIds','statementLineIds'];
  const summaryFields = ['from','to','asOf','generatedAt','basis','configured','balance','unappliedCredit','unappliedDebit','openingBalance','closingBalance','periodDebit','periodCredit','total','controlAccountId','generalLedgerBalance','subledgerBalance','postedBalance','postedArBalance','postedApBalance','fullyReconciled','difference','reconciled','postedScopeReconciled','legacyCoverageComplete','taxesSupported','inventoryPosting','openingVerifiedThrough'];
  const moneyFields = /Amount|Balance|Debit|Credit|Difference|Movement|Gross|Discount|Reference$|^(amount|allocated|outstanding|balance|debit|credit|total|difference|current|days\d|unknownDueDate)/;
  /** @type {Record<string,string>} */
  const parentView={workflow:'workflows',movement:'movements',bankDetail:'reconciliations'};
  const enumFields = new Set(['kind','mode','status','state','settlement','allocationStatus','bucket','basis','type','action','classification','acquisitionTreatment','sourceType']);
  const textFields = new Set(['description','reason','legacyReviewReason','duplicateReviewReason']);
  const dateFields = new Set(['date','postingDate','recognitionDate','dueDate','startDate','endDate']);
  const amountFields = new Set(['amount','discountAmount','openingBalance','closingBalance']);
  const accountFields = /AccountId$/;
  const journalPath = /^\/api\/journals\/([A-Za-z0-9_-]+)$/;

  /** @param {{element:HTMLElement,request:(path:string,options:RequestOptions)=>Promise<unknown>,newKey:()=>string,
   * getDirectory:(key:string)=>DirectoryRow[],onJournal:(id:string)=>void,onOperational:(view:string,id:string|null)=>void,onSpecialist?:(target:{area:string,view:string,id?:string,source?:{kind:string,id:string}})=>void}} options */
  function mount({element,request,newKey,getDirectory,onJournal,onOperational,onSpecialist}) {
    /** @param {string} id */
    const get = id => /** @type {HTMLElement} */ (element.querySelector('#'+id));
    const form = /** @type {HTMLFormElement} */ (get('subledgerFilters'));
    const areaSelect = /** @type {HTMLSelectElement} */ (get('subledgerArea'));
    const viewSelect = /** @type {HTMLSelectElement} */ (get('subledgerView'));
    const subject = /** @type {HTMLSelectElement} */ (get('subledgerSubject'));
    const result = get('subledgerResult');
    const statusText = get('subledgerStatus');
    const pane = get('subledgerActions');
    const dialog = /** @type {HTMLDialogElement} */ (get('subledgerDialog'));
    const mutationForm = /** @type {HTMLFormElement} */ (get('subledgerMutation'));
    const fields = get('subledgerMutationFields');
    const save = /** @type {HTMLButtonElement} */ (get('subledgerConfirm'));
    const closeButton = /** @type {HTMLButtonElement} */ (get('subledgerCancel'));
    const readScope = unit.createRequestScope(), factsScope = unit.createRequestScope(), formScope = unit.createRequestScope();
    let locale='en', active=false, area='ar', view='aging', selected='', errorKey='',pending=false,epoch=0;
    /** @type {string|null} */
    let session=null;
    /** @type {string|null} */
    let role=null;
    /** @type {Period|null} */
    let period=null;
    /** @type {string|undefined} */
    let cursor;
    /** @type {Report|null} */
    let report=null;
    /** @type {Facts} */
    let facts={};
    /** @type {{sourceType:string,sourceId:string}|null} */
    let pathway=null;
    /** @type {Modal|null} */
    let modal=null;
    /** @type {{signature:string,key:string}|null} */
    let retry=null;
    /** @param {string} name */
    const filterInput = name => /** @type {Field} */ (form.elements.namedItem(name));
    /** @param {string} name */
    const mutationInput = name => /** @type {Field|null} */ (mutationForm.elements.namedItem(name));
    /** @param {string} key */
    const t = key => runtime.AlnawaaI18n.t('sl.'+key,{},locale);
    /** @param {string} key */
    const known = key => runtime.AlnawaaI18n.has('sl.'+key);
    /** @param {unknown} value */
    const day = value => typeof value==='string' ? value.slice(0,10) : '';
    const currentDay = () => new Date().toISOString().slice(0,10);
    /** @param {string} key */
    const msg = key => {errorKey=key;statusText.textContent=key?t(key):'';};
    /** @param {unknown} error */
    const statusOf = error => error && typeof error==='object' && 'statusCode' in error && typeof error.statusCode==='number' ? error.statusCode : 0;
    /** @param {number} code */
    const err = code => code===401||code===403?'denied':code===503?'unavailable':code===404?'missing':code===409?'conflict':code===400||code===422?'invalid':'loadError';
    /** @param {string[]} values @param {(value:string)=>string} [label] @returns {Choice[]} */
    const choices = (values, label) => values.map(value=>[value,label?label(value):t(value)]);
    const mappings = () => facts.mappings?.mappings ?? [];
    /** @returns {Choice[]} */
    const mappingOptions = () => mappings().map(row=>[row.id,row.accountName||row.code||row.id]);
    /** @param {string} key */
    const directory = key => getDirectory(key) ?? [];
    /** @param {string} key @returns {Choice[]} */
    const options = key => directory(key).filter(row=>C.id(row.id)).map(row=>[row.id,row.label || row.name || row.id]);
    /** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {unknown} [text] */
    function node(tag, text) {
      const el=document.createElement(tag);
      if (text!==undefined) el.textContent=String(text);
      return el;
    }
    /** @param {string} label @param {()=>void} click */
    function button(label,click,disabled=false) {
      const el=node('button',t(label));el.type='button';el.className='mini-button';el.disabled=disabled;el.addEventListener('click',click);return el;
    }
    /** @param {HTMLSelectElement} select @param {Choice[]} rows @param {string} selectedValue */
    function setOptions(select,rows,selectedValue,blank=false) {
      const choices = blank ? [['',t('select')], ...rows] : rows;
      const existing = Array.from(select.options);
      if (choices.length === existing.length && choices.every(([value],index)=>existing[index].value===value)) {
        choices.forEach(([,label],index)=>{existing[index].textContent=label;});
      } else {
        select.replaceChildren(...choices.map(([value,label])=>{
          const item=node('option',label);item.value=value;return item;
        }));
      }
      if (Array.from(select.options).some(option=>option.value===selectedValue)) select.value=selectedValue;
    }
    function filters() {
      return {from:filterInput('from').value,to:filterInput('to').value,asOf:filterInput('asOf').value,subject:selected,cursor,...(pathway??{})};
    }
    function currentDetails() { return ['workflow','movement','bankDetail','source'].includes(view); }
    function setFilters(resetDates=false) {
      setOptions(areaSelect,choices(Object.keys(C.modules)),area);
      setOptions(viewSelect,choices(C.reports[area]),currentDetails() ? parentView[view] ?? (C.isParty(area)?'aging':'movements') : view);
      const target = C.modules[area].directory;
      const useSubject = !currentDetails() && (view==='statement'||view==='invoice'||['aging','legacy','ledger','unreconciled','reconciliations'].includes(view)&&(C.isParty(area)||area==='cash'));
      setOptions(subject,target==='mappings'?mappingOptions():options(target),selected,true);
      for(const [name,visible] of Object.entries({
        subject:useSubject,
        from:view==='ledger'||view==='statement'||(view==='reconciliation'&&C.isSource(area)),
        to:view==='ledger'||view==='statement'||(view==='reconciliation'&&C.isSource(area)),
        asOf:['aging','legacy','mappings','unreconciled'].includes(view)||(view==='reconciliation'&&C.isParty(area)),
      })) {
        const input=filterInput(name);
        const label=input.closest('label');
        if(label)label.hidden=!visible;input.disabled=!visible;
      }
      if (resetDates) {
        filterInput('from').value=day(period?.startDate)||currentDay();
        filterInput('to').value=day(period?.endDate)||currentDay();
        filterInput('asOf').value=day(period?.endDate)||currentDay();
      }
    }
    /** @param {string} key @param {unknown} value */
    function present(key,value) {
      if (typeof value==='boolean') return t(value?'yes':'no');
      if (value===null||value===undefined||value==='') return '—';
      if (enumFields.has(key) && typeof value==='string' && known(value)) return t(value);
      if (moneyFields.test(key)&&typeof value==='string'&&/^-?\d+(\.\d{1,3})?$/.test(value)) return unit.formatAccountingAmount(value,locale);
      if (dateFields.has(key)&&typeof value==='string') return day(value);
      return String(value);
    }
    /** @param {Record<string,unknown>} value @param {string[]} keys */
    function pairs(value,keys) {
      const list=node('dl');list.className='subledger-metrics';
      for(const key of keys) {
        const data=value[key];
        if((typeof data==='object'&&data!==null)||data===undefined||!known(key))continue;
        const cell=node('div'), val=node('dd',present(key,data));
        val.dir=/^-?\d|^LYD\b/.test(val.textContent)?'ltr':'auto';
        cell.append(node('dt',t(key)),val);list.append(cell);
      }
      return list;
    }
    /** @param {Partial<Row>} row */
    function linkedJournal(row) {
      const match=journalPath.exec(row.journalHref ?? '');
      const id=match?.[1] ?? row.journalEntryId ?? row.journalId;
      return C.id(id)?id:null;
    }
    /** @param {Partial<Row>} row @param {HTMLElement} parent */
    function rowLinks(row,parent,sourceLinks=true) {
      const journal=linkedJournal(row);
      const {discountJournalEntryId,reversalJournalId,id,type,sourceId,sourceType}=row;
      if(journal)parent.append(button('journal',()=>onJournal(journal)));
      if(C.id(discountJournalEntryId))parent.append(button('discountJournal',()=>onJournal(discountJournalEntryId)));
      if(C.id(reversalJournalId))parent.append(button('reversalJournal',()=>onJournal(reversalJournalId)));
      if(sourceLinks&&C.id(id)&&(type==='sale'||type==='purchase'))parent.append(button('invoice',()=>open(type,'invoice',id)));
      if(sourceLinks&&C.id(sourceId)&&(sourceType==='sale'||sourceType==='purchase'))parent.append(button('invoice',()=>open(sourceType,'invoice',sourceId)));
      if(sourceLinks&&sourceType&&sourceId&&!C.isSource(area))parent.append(button('source',()=>open(area,'source','',{sourceType,sourceId})));
    }
    /** @param {string} key @param {unknown[]} rows @param {number} depth */
    function rowsBlock(key,rows,depth) {
      const section=node('section');section.className='subledger-group';
      section.append(node('h6',t(key)));
      if(!rows.length){section.append(node('p',t('empty')));return section;}
      const display=/** @type {Row[]} */ (rows.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)));
      if(!display.length){const list=node('ul');for(const row of rows)list.append(node('li',String(row)));section.append(list);return section;}
      for(const row of display) {
        const card=node('article');card.className='subledger-row';
        card.append(pairs(row,rowFields));
        const links=node('div');links.className='button-row';
        if(key==='workflows'&&C.id(row.id))links.append(button('detail',()=>open(area,'workflow',row.id)));
        if(key==='movements'&&C.id(row.id))links.append(button('detail',()=>open('cash','movement',row.id)));
        if(key==='reconciliations'&&C.id(row.id))links.append(button('detail',()=>open('cash','bankDetail',row.id)));
        if(key==='mappings'&&C.id(row.id))links.append(button('ledger',()=>open('cash','ledger',row.id)),button('unreconciled',()=>open('cash','unreconciled',row.id)));
        rowLinks(row,links,key!=='taxSourceAdjustments');
        const taxId=row.documentId;
        if(key==='taxSourceAdjustments'&&C.id(taxId)&&onSpecialist)links.append(button('taxEvidence',()=>onSpecialist({area:'tax',view:'document',id:taxId})));
        if(links.childElementCount)card.append(links);
        if(depth<2)for(const child of detailFields) if(row[child]&&known(child)) card.append(group(child,row[child],depth+1));
        section.append(card);
      }
      return section;
    }
    /** @param {string} key @param {unknown} data */
    function group(key,data,depth=0) {
      if(Array.isArray(data))return rowsBlock(key,data,depth);
      const value=/** @type {Partial<Row>} */ (data);
      const details=node('details'), summary=node('summary',t(key));
      details.className='subledger-group';details.open=depth===0;
      details.append(summary);
      const keys=[...new Set([...rowFields,...Object.keys(value)])];
      const dl=pairs(value,keys.filter(name=>!['id','sourceHref','journalHref'].includes(name)));
      if(dl.childElementCount)details.append(dl);
      const links=node('div');links.className='button-row';rowLinks(value,links);
      if(links.childElementCount)details.append(links);
      if(depth<3)for(const child of Object.keys(value)){
        if(value[child]&&typeof value[child]==='object'&&known(child))details.append(group(child,value[child],depth+1));
      }
      if(value.snapshot?.costReference&&known('costReference'))details.append(group('costReference',value.snapshot.costReference,depth+1));
      if(details.children.length===1)details.append(node('p',t('empty')));
      return details;
    }
    function drawReport() {
      pane.replaceChildren();result.replaceChildren();
      get('subledgerMore').hidden=!report?.nextCursor;
      get('subledgerBack').hidden=!currentDetails();
      if(!report)return;
      const totals=pairs(report,summaryFields);
      if(totals.childElementCount)result.append(totals);
      if(view==='invoice'&&report.source) {
        const record=report.source.record;
        result.append(group('source',{basis:report.source.basis,...(record?{
          invoiceNumber:record.invoiceNumber,date:record.date,total:record.total,description:record.description,
        }:{})}));
      }
      if(view==='source'&&report.source&&typeof report.source==='object') result.append(pairs(report.source,['date','amount','total','description','reference','invoiceNumber']));
      for(const key of reportGroups[view]??[])if(report[key]&&typeof report[key]==='object')result.append(group(key,report[key]));
      if(view==='source')rowLinks(/** @type {Partial<Row>} */ (report),result);
      drawActions();
    }
    /** @param {string} key */
    function loadFeedback(key) { get('subledgerModalStatus').textContent=key?t(key):''; }
    /** @param {string} key @param {string} next @param {string} [record] @param {{sourceType:string,sourceId:string}|null} [extra] @param {string} [asOf] */
    function open(key,next,record='',extra=null,asOf) {
      if(!active||pending||dialog.open||!C.modules[key])return;
      if(area!==key){area=key;facts={};}
      view=next;selected=record;pathway=extra;cursor=undefined;report=null;setFilters();
      if(C.date(asOf))filterInput('asOf').value=asOf;
      if(C.readPath(area,view,filters()))load();
      else {
        readScope.cancel();factsScope.cancel();element.setAttribute('aria-busy','false');msg('filtersRequired');drawReport();
        if(area==='cash'&&['ledger','unreconciled','reconciliations'].includes(view))loadFacts();
      }
    }
    async function loadFacts() {
      const token=factsScope.begin(), key=area;
      const asOf=filters().asOf||day(period?.endDate)||currentDay();
      /** @type {[string,string|null][]} */
      const tasks=[['policy','/api/accounting-controls?kind=status']];
      if(key==='cash'||C.isSource(key))tasks.push(['mappings',C.readPath('cash','mappings',{asOf})]);
      for(const target of key==='sale'?['ar']:key==='purchase'?['ap']:key==='cash'?['ar','ap']:[]) {
        if(C.isSource(key)&&view!=='invoice')continue;
        if(key==='cash'&&view!=='movements')continue;
        tasks.push([target,C.readPath(target,'workflows')]);
      }
      const values=await Promise.allSettled(tasks.map(([,url])=>url ? request(url,{signal:token.signal}) : Promise.resolve(null)));
      if(!token.current())return;
      facts=Object.fromEntries(tasks.flatMap(([name],i)=>values[i].status==='fulfilled'?[[name,values[i].value]]:[]));
      setFilters();drawReport();
    }
    async function load(success='') {
      const path=C.readPath(area,view,filters());
      if(!path){msg('filtersRequired');return;}
      const token=readScope.begin();
      report=null;
      factsScope.cancel();facts={mappings:facts.mappings};
      drawReport();msg('loading');element.setAttribute('aria-busy','true');
      try {
        const data=await request(path,{signal:token.signal});
        if(!token.current())return;
        report=data&&typeof data==='object'&&!Array.isArray(data)?/** @type {Report} */ (data):null;
        msg(report?success:'loadError');
        if(report&&view==='mappings'){
          if(report.mappings)facts.mappings={mappings:report.mappings};
          if(selected){
            const mapping=report.mappings?.find(row=>row.bankAccountId===selected);
            selected='';
            if(mapping){open('cash','ledger',mapping.id);return;}
          }
        }
      } catch(error) {
        if(token.current())msg(err(statusOf(error)));
      } finally {
        if(token.current()){
          element.setAttribute('aria-busy','false');setFilters();drawReport();
          if(report)loadFacts();
        }
      }
    }

    /** @param {string} action @param {string[]} [extra] */
    function has(action,extra=[],owner=area) {
      const permission=actionPermission[action];
      return Boolean(permission && C.allowed(role,facts.policy ?? null,[C.modules[owner].scope+'.'+permission,...extra],!C.accountantActions.has(action)));
    }
    /** @param {string} key @param {string} action @param {string} [side] */
    function paymentHas(key,action,side) {
      const partyScope=side==='ap'?'payables':'receivables';
      const permission=actionPermission[action];
      const scopes=[partyScope+'.'+permission];
      if(key!=='cash')scopes.push('cash-bank.'+permission);
      return has(action,scopes,key);
    }
    /** @param {HTMLElement} parent @param {string} action @param {Mutation} context @param {string[]} keys @param {CustomOptions} [custom] */
    function addAction(parent,action,context,keys,custom={},label=action,owner=area) {
      parent.append(button(label,()=>showAction(action,context,keys,custom,label,owner)));
    }
    /** @param {HTMLElement} parent @param {Row|undefined} row @param {string} [type] @param {string} [owner] @param {string} [side] */
    function transitions(parent,row,type,owner=area,side) {
      if(!C.id(row?.id)||!Number.isInteger(row.revision)||row.state==='reversed')return;
      const ownsPayment=type==='settlementTransition';
      if(!ownsPayment&&C.isParty(owner)&&row.kind==='payment')return;
      for(const [action,state] of [['approve','draft'],['post','approved'],['void','draft'],['reverse','posted']]) {
        if(action==='void'? !['draft','approved'].includes(row.status ?? ''):row.status!==state)continue;
        if(action==='approve'&&[row.createdById,row.updatedById].includes(session ?? ''))continue;
        if(action==='reverse'&&ownsPayment&&owner==='cash')continue;
        // Ordinary AR/AP reversals are sourced from the posted document, not the queue.
        if(action==='reverse'&&!ownsPayment&&C.isParty(owner))continue;
        if(!(ownsPayment?paymentHas(owner,action,side):has(action==='reverse'&&owner==='cash'?'movementReverse':action,[],owner)))continue;
        const fields=action==='post'?[]:action==='reverse'?[ownsPayment||owner==='cash'?'postingDate':'recognitionDate','reason']:['reason'];
        const context={id:row.id,revision:row.revision,kind:row.kind,journalEntryId:row.journalEntryId};
        const mutation=ownsPayment?'settlementTransition':action==='reverse'&&owner==='cash'?'movementReverse':action;
        addAction(parent,mutation,{...context,...(ownsPayment?{transition:action,paymentSide:side}:{})},fields,{},action,owner);
      }
    }
    function drawActions() {
      if(!report)return;
      const operation=featureFor[area];
      pane.append(button('operational',()=>onOperational(operation,['invoice','statement'].includes(view)?selected:null)));
      if(C.isSource(area)&&view==='invoice'&&C.id(selected)&&onSpecialist){
        const source={kind:area,id:selected};
        pane.append(button('inventorySource',()=>onSpecialist({area:'inventory',view:'workflows',source})));
      }
      if(!facts.policy)return;
      if(C.isParty(area)) {
        const party=C.modules[area].party ?? '';
        if(view==='configuration'&&!report.configured&&has('configure'))addAction(pane,'configure',{},['accountId','reason']);
        if(view==='workflows'&&has('adjust'))addAction(pane,'adjust',{},['kind',party,'counterAccountId','reference','amount','postingDate','dueDate?','description'],{
          kind:choices([...C.creditKinds[area],...C.debitKinds[area].filter(value=>value!=='invoice')]),
        });
        if(view==='workflows'&&has('adopt'))addAction(pane,'adopt',{},['journalId','reason']);
        if(view==='aging'&&has('allocate')) {
          const credits=(report.credits??report.payments??[]).filter(row=>C.positive(row.outstanding));
          if(credits.length)addAction(pane,'allocate',{},[area==='ar'?'creditDocumentId':'paymentDocumentId','date','reference','reason','allocations'],{
            credits, invoices:(report.openItems??[]).filter(row=>C.positive(row.outstanding)),
          });
        }
      }
      if(view==='workflow'&&report.workflow){
        const row=report.workflow;
        transitions(pane,row);
        if(C.isParty(area)&&row.kind!=='payment'&&row.status==='posted'&&row.state!=='reversed'&&C.id(row.postedDocument?.id)&&has('documentReverse')) {
          addAction(pane,'documentReverse',{id:row.postedDocument.id,kind:row.kind},['postingDate','reason']);
        }
      }
      if(area==='cash') {
        if(view==='mappings'&&has('map'))addAction(pane,'map',{},['bankAccountId','ledgerAccountId','allowNegative','reason']);
        if(view==='movements') {
          if(mappings().length&&has('movement'))addAction(pane,'movement',{},['kind','mappingId','destinationMappingId','counterAccountId','postingDate','description','sourceType?','sourceId?','reference','amount','employeeReference','employeeName'],{
            kind:choices(C.cashKinds),sourceType:choices([...new Set(Object.values(C.sourceKinds).flat())]),
          });
          if(mappings().length)for(const side of /** @type {const} */ (['ar','ap'])) if(paymentHas('cash','payment',side)) {
            const name=side==='ar'?'receipt':'supplierPayment';
            addAction(pane,'payment',{paymentSide:side},[C.modules[side].party ?? '','mappingId','postingDate','description','reference','amount'],{},name);
          }
          for(const side of /** @type {const} */ (['ar','ap'])) {
            const rows=facts[side]?.workflows?.filter(row=>row.kind==='payment'&&!row.snapshot?.operationalFingerprint&&
              Array.isArray(row.allocations)&&!row.allocations.length&&mappings().some(mapping=>mapping.ledgerAccountId===row.counterAccountId))??[];
            if(rows.length||facts[side]?.nextCursor)result.append(settlementList(rows,'cash',side));
          }
        }
        if(view==='movement')transitions(pane,report.movement);
        if(view==='reconciliations'&&mappings().length&&has('reconcile'))addAction(pane,'reconcile',selected?{mappingId:selected}:{},[
          ...(selected?[]:['mappingId']),'code','statementReference','startDate','endDate','openingBalance','closingBalance','reason','lines',
        ]);
        const r=report.reconciliation;
        if(view==='bankDetail'&&r?.id&&Number.isInteger(r.revision)&&r.status==='draft') {
          const matched=new Set((r.matches??[]).map(row=>row.statementLineId));
          const unlinked=(r.lines??[]).filter(row=>!matched.has(row.id));
          if(unlinked.length&&report.outstanding?.length&&has('match'))addAction(pane,'match',{id:r.id},['statementLineId','journalLineId','reason'],{
            statementLineId:unlinked.map(row=>/** @type {Choice} */ ([row.id,[row.date,row.amount,row.reference].join(' · ')])),
            journalLineId:report.outstanding.map(row=>/** @type {Choice} */ ([row.id,[row.date,row.amount,row.journalNumber].join(' · ')])),
          });
          const clean=report.state?.statementDifference==='0.000'&&report.state?.bookDifference==='0.000'&&report.state?.unmatchedStatementCount===0;
          if(clean&&r.createdById&&r.createdById!==session&&has('complete'))addAction(pane,'complete',{id:r.id,revision:r.revision},['reason',...(report.duplicateCandidates?.length?['duplicateReviewReason']:[])]);
        }
        if(view==='bankDetail'&&r?.id&&Number.isInteger(r.revision)&&['draft','completed'].includes(r.status ?? '')&&has('voidReconciliation')) {
          addAction(pane,'voidReconciliation',{id:r.id,revision:r.revision},['reason']);
        }
      }
      if(C.isSource(area)) {
        const sale=area==='sale', side=sale?'ar':'ap';
        if(view==='configuration'&&!report.configured&&has('configure'))addAction(pane,'configure',{},sale
          ?['revenueAccountId','discountAccountId','returnsAccountId','receivableAccountId','reason']
          :['acquisitionTreatment','acquisitionAccountId','discountAccountId','returnsAccountId','payableAccountId','reason'],
          {acquisitionTreatment:choices(['expense','inventory-clearing'])});
        if(view==='invoice') {
          const original=report.original ?? null;
          const recognitionActive=(report.workflows??[]).some(row=>row.kind==='invoice'&&['draft','approved','posted'].includes(row.state??row.status??''));
          if(has('recognize')&&(original&&!original.reversedOn||(!original&&!recognitionActive&&report.source?.record))) {
            const kinds=original?['return',sale?'credit-note':'debit-note']:['invoice'];
            addAction(pane,'recognize',{[C.modules[area].source ?? '']:selected},[
              'kind','mode','recognitionDate','description','mappingId',sale?'cashReceiptReference':'cashPaymentReference','dueDate','discountAmount?','legacyReviewReason?','reference','amount',
            ],{kind:choices(kinds),mode:choices(mappings().length&&(sale||!original)?['credit','cash']:['credit'])});
          }
          if(original?.mode==='credit'&&!original.reversedOn&&mappings().length&&paymentHas(area,'payment',side)) {
            const legacy=(report.source?.record?.payments??[]).filter(row=>C.id(row.id));
            addAction(pane,'payment',{[C.modules[area].source ?? '']:selected,paymentSide:side},['legacyPaymentId?','mappingId','postingDate','description','reference','amount'],
              {legacyPaymentId:legacy.map(row=>/** @type {Choice} */ ([row.id,[row.receiptNumber??row.voucherNumber??row.id,day(row.date),row.amount].join(' · ')]))});
          }
          const records=facts[side]?.workflows?.filter(row=>C.linkedSettlement(row,area,selected,original))??[];
          if(records.length||facts[side]?.nextCursor)result.append(settlementList(records,area,side));
        }
      }
    }
    /** @param {Row[]} rows @param {string} owner @param {"ar"|"ap"} side */
    function settlementList(rows,owner,side) {
      const section=node('section');section.className='subledger-group';
      section.append(node('h6',t('settlements')));
      for(const row of rows) {
        const card=node('article');card.className='subledger-row';
        card.append(pairs(row,['status','description','amount','revision','sourceId']));
        const links=node('div');links.className='button-row';
        rowLinks(row.postedDocument??row,links);transitions(links,row,'settlementTransition',owner,side);
        if(links.childElementCount)card.append(links);
        section.append(card);
      }
      const prior=facts[side];
      if(prior?.nextCursor) section.append(button('nextSettlements',async()=>{
        const token=factsScope.begin(), cursor=prior.nextCursor;
        try {
          const url=C.readPath(side,'workflows',{cursor});
          if(!url)return;
          const next=/** @type {Report} */ (await request(url,{signal:token.signal}));
          if(!token.current())return;
          const rows=new Map((prior.workflows??[]).map(row=>[row.id,row]));
          for(const row of next.workflows??[])rows.set(row.id,row);
          facts[side]={...next,workflows:[...rows.values()]};
          drawReport();
        }catch(error){if(token.current())msg(err(statusOf(error)));}
      }));
      return section;
    }

    /** @param {HTMLElement} container @param {string} name @param {Choice[]|null} [items] */
    function field(container,name,items=null,optional=false) {
      const label=node('label'), caption=node('span',t(name));
      const control=node(items?'select':textFields.has(name)?'textarea':'input');
      control.name=name;control.required=!optional;
      if(control instanceof HTMLSelectElement)setOptions(control,items??[],'',true);
      else if(control instanceof HTMLTextAreaElement){control.maxLength=2000;control.rows=2;control.dir='auto';}
      else {
        control.type=dateFields.has(name)?'date':name==='allowNegative'?'checkbox':'text';
        if(control.type==='checkbox')control.required=false;
        else if(control.type==='text'){control.maxLength=200;control.dir='ltr';}
        if(amountFields.has(name))control.inputMode='decimal';
      }
      if(dateFields.has(name))control.value=(name==='startDate'?filterInput('from').value:name==='endDate'?filterInput('to').value:filterInput('asOf').value)||currentDay();
      label.append(caption,control);container.append(label);
      return control;
    }
    /** @param {string} name @param {CustomOptions} custom @param {Account[]} accounts @returns {Choice[]|null} */
    function fieldOptions(name,custom,accounts) {
      if(Array.isArray(custom[name]))return /** @type {Choice[]} */ (custom[name]);
      if((name==='accountId'||accountFields.test(name))&&name!=='bankAccountId')return accounts.map(row=>[row.id,row.code+' · '+row.name]);
      if(name==='bankAccountId')return options('bankAccounts').filter(([id])=>!mappings().some(row=>row.bankAccountId===id));
      if(name==='customerId')return options('customers');
      if(name==='supplierId')return options('suppliers');
      if(['mappingId','destinationMappingId'].includes(name))return mappingOptions();
      if(['creditDocumentId','paymentDocumentId'].includes(name))return (custom.credits??[]).map(row=>[row.id,[row.sourceId,row.customerName??row.supplierName,row.outstanding].filter(Boolean).join(' · ')]);
      return null;
    }
    /** @param {string} name @param {HTMLElement} container @param {CustomOptions} custom */
    function repeated(name,container,custom) {
      const list=node('div');list.className='subledger-line-list';
      const add=button(name==='lines'?'addLine':'addAllocation',append);
      const allocation=name==='allocations';
      function append() {
        if(list.children.length>=(allocation?100:500))return;
        const row=node('div');row.className='subledger-line';
        if(allocation)field(row,'invoiceId',[]);
        else {field(row,'externalId');field(row,'date');field(row,'reference');}
        field(row,'amount');
        row.append(button('removeLine',()=>{row.remove();add.disabled=false;add.focus();}));
        list.append(row);add.disabled=list.children.length>=(allocation?100:500);
        if(allocation)allocationOptions(list,custom);
        (/** @type {Field|null} */ (row.querySelector('input,select')))?.focus();
      }
      container.append(node('h6',t(name)),list,add);
      return list;
    }
    /** @param {HTMLElement} list @param {CustomOptions} custom */
    function allocationOptions(list,custom) {
      const side=area==='ar'?'creditDocumentId':'paymentDocumentId';
      const credit=custom.credits?.find(row=>row.id===mutationInput(side)?.value);
      const party=C.modules[area].party ?? '';
      const eligible=(custom.invoices??[]).filter(row=>credit&&row[party]===credit[party]);
      /** @type {NodeListOf<HTMLSelectElement>} */ (list.querySelectorAll('select[name="invoiceId"]')).forEach(select=>
        setOptions(select,eligible.map(row=>[row.id,[row.sourceId,row.outstanding].join(' · ')]),select.value,true));
    }
    function dynamicFields() {
      if(!modal)return;
      /** @param {string} name */
      const value=name=>mutationInput(name)?.value;
      const {action,owner}=modal, kind=value('kind'), cash=value('mode')==='cash';
      const legacy=Boolean(value('legacyPaymentId'));
      const source=Boolean(value('sourceType'));
      const visible={
        destinationMappingId:kind==='transfer',counterAccountId:action!=='movement'||kind!=='transfer',
        mappingId:action!=='recognize'||cash,
        cashReceiptReference:cash&&kind==='invoice',cashPaymentReference:cash&&kind==='invoice',
        dueDate:action==='adjust'?C.debitKinds[owner].includes(kind ?? ''):!cash&&kind==='invoice'&&owner==='purchase',
        discountAmount:kind==='invoice',legacyReviewReason:kind==='invoice',
        sourceId:source,employeeReference:kind==='employee-advance',employeeName:kind==='employee-advance',
        reference:action==='recognize'?kind!=='invoice':action==='payment'?!legacy:action==='movement'?!source:true,
        amount:action==='recognize'?kind!=='invoice':action==='payment'?!legacy:action==='movement'?!source:true,
      };
      for(const [name,show] of Object.entries(visible)) {
        const control=/** @type {Field|null} */ (fields.querySelector(':scope > label > [name="'+name+'"]'));
        if(control){control.disabled=!show;const label=control.closest('label');if(label)label.hidden=!show;}
      }
      if(action==='allocate'&&modal.lists.allocations)allocationOptions(modal.lists.allocations,modal.custom);
    }
    /** @param {string} action @param {Mutation} context @param {string[]} keys @param {CustomOptions} custom @param {string} label @param {string} owner */
    async function showAction(action,context,keys,custom,label,owner) {
      if(!session||dialog.open||pending)return;
      const version=epoch;
      modal={action,context,keys,custom,label,owner,lists:{}};
      fields.replaceChildren();save.disabled=true;
      get('subledgerModalTitle').textContent=t(label);
      get('subledgerConsequence').textContent=t(['post','reverse','documentReverse','movementReverse','complete'].includes(label)?'financialConsequence':'confirmationConsequence');
      loadFeedback('');
      dialog.showModal();
      const token=formScope.begin();
      /** @type {Account[]} */
      let accounts=[];
      if(keys.some(name=>name==='accountId'||accountFields.test(name)&&name!=='bankAccountId')) {
        try {
          const data=/** @type {{accounts:Account[]}} */ (await request('/api/ledger-accounts',{signal:token.signal}));
          accounts=(data.accounts??[]).filter(row=>row.active&&row.isPosting);
        }catch(error){
          if(token.current()&&version===epoch)loadFeedback(err(statusOf(error)));
          return;
        }
      }
      if(!token.current()||version!==epoch||!dialog.open)return;
      for(const key of keys) {
        const name=key.replace(/\?$/,'');
        if(['lines','allocations'].includes(name))modal.lists[name]=repeated(name,fields,custom);
        else field(fields,name,fieldOptions(name,custom,accounts),key.endsWith('?'));
      }
      dynamicFields();save.disabled=false;
      (/** @type {HTMLElement|null} */ (fields.querySelector('label:not([hidden]) :is(input,textarea,select)')))?.focus();
    }
    function values() {
      /** @type {Mutation} */
      const payload=Object.fromEntries(new FormData(mutationForm));
      for(const key of Object.keys(payload))payload[key]=String(payload[key]).trim();
      if(payload.allowNegative==='on')payload.allowNegative=true;
      for(const [name,list] of Object.entries(modal?.lists??{}))payload[name]=Array.from(list.children).map(row=>
        Object.fromEntries(Array.from(/** @type {NodeListOf<HTMLInputElement|HTMLSelectElement>} */ (row.querySelectorAll('input,select'))).map(input=>[input.name,input.value.trim()])));
      return {...payload,...modal?.context};
    }
    function updateDialogLanguage() {
      if(!modal)return;
      get('subledgerModalTitle').textContent=t(modal.label);
      get('subledgerConsequence').textContent=t(['post','reverse','documentReverse','movementReverse','complete'].includes(modal.label)?'financialConsequence':'confirmationConsequence');
    }
    mutationForm.addEventListener('change',dynamicFields);
    mutationForm.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!modal||pending||!active||!session)return;
      const operation=C.writeRequest(modal.owner,modal.action,values());
      if(!operation){loadFeedback('invalid');return;}
      const signature=JSON.stringify(operation);
      if(retry?.signature!==signature)retry={signature,key:newKey()};
      const version=epoch;
      pending=true;save.disabled=true;closeButton.disabled=true;loadFeedback('saving');
      try {
        await request(operation.path,{method:operation.method,body:operation.body,idempotencyKey:retry.key});
        if(version!==epoch)return;
        retry=null;pending=false;dialog.close();load('saved');
      }catch(error) {
        if(version!==epoch)return;
        pending=false;
        const code=statusOf(error);
        if([401,403,404,409].includes(code)){
          retry=null;dialog.close();
          if(code===401||code===403){report=null;facts={};drawReport();msg('denied');}
          else load('conflict');
        }else if(!code||code>=500)loadFeedback('retryExact');
        else {retry=null;loadFeedback('invalid');}
      }finally{
        if(version===epoch){save.disabled=false;closeButton.disabled=false;}
      }
    });
    closeButton.addEventListener('click',()=>{if(!pending)dialog.close();});
    dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
    dialog.addEventListener('close',()=>{if(!dialog.open){formScope.cancel();modal=null;fields.replaceChildren();loadFeedback('');}});
    areaSelect.addEventListener('change',()=>open(areaSelect.value,C.reports[areaSelect.value][0]));
    viewSelect.addEventListener('change',()=>open(area,viewSelect.value));
    subject.addEventListener('change',()=>{selected=subject.value;open(area,view,selected);});
    for(const name of ['from','to','asOf']) filterInput(name).addEventListener('change',()=>{
      readScope.cancel();factsScope.cancel();report=null;cursor=undefined;facts={mappings:facts.mappings};msg('filtersRequired');drawReport();
    });
    form.addEventListener('submit',event=>{event.preventDefault();cursor=undefined;load();});
    get('subledgerMore').addEventListener('click',()=>{cursor=report?.nextCursor;load();});
    get('subledgerBack').addEventListener('click',()=>open(area,parentView[view]??(C.isParty(area)?'aging':'movements')));
    return {
      /** @param {string|null} user @param {string|null} nextRole @param {boolean} visible @param {Period|null} nextPeriod */
      context(user,nextRole,visible,nextPeriod) {
        const changed=session!==user||role!==nextRole;
        const wasActive=active;
        active=Boolean(visible&&user);
        const periodChanged=period?.id!==nextPeriod?.id;
        period=nextPeriod;
        if(changed||!active) {
          if(changed){retry=null;area='ar';view='aging';selected='';}
          if(changed||wasActive){epoch++;readScope.cancel();factsScope.cancel();formScope.cancel();pending=false;facts={};element.setAttribute('aria-busy','false');report=null;if(changed)pathway=null;cursor=undefined;if(dialog.open)dialog.close();msg('');drawReport();}
        }
        session=user;role=nextRole;
        if(active&&(!wasActive||changed)){setFilters(true);load();}
        else if(active&&periodChanged&&!dialog.open){setFilters(true);cursor=undefined;load();}
      },
      /** @param {string} next */
      language(next) {
        if(next===locale&&element.dataset.subledgerLocalized)return;
        locale=next;element.dataset.subledgerLocalized='true';
        for(const node of element.querySelectorAll('[data-subledger-text]'))node.textContent=t(node.getAttribute('data-subledger-text')||'');
        msg(errorKey);setFilters();drawReport();updateDialogLanguage();
        if(modal)for(const field of fields.querySelectorAll('label')) {
          const caption=field.querySelector('span'), name=field.querySelector('[name]')?.getAttribute('name');
          if(caption&&name)caption.textContent=t(name);
        }
      },
      open,
      busy:()=>pending||dialog.open,
    };
  }
  return {mount};
});
