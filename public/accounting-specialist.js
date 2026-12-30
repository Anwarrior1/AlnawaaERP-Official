(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingSpecialist: api });
})(globalThis, function () {
  'use strict';

  /** @typedef {Parameters<typeof import('./accounting-specialist-contracts').readPath>[2]} Inputs */
  /** @typedef {Parameters<typeof import('./accounting-specialist-contracts').canWrite>[3]} Policy */
  /** @typedef {NonNullable<Parameters<typeof import('./accounting-specialist-contracts').writeRequest>[3]>} ActionContext */
  /** @typedef {{id:string,label?:string,name?:string}} DirectoryRow */
  /** @typedef {{id:string,startDate:string,endDate:string,code?:string}} Period */
  /** @typedef {{area:string,view:string,id?:string,filters?:Inputs,source?:{kind:string,id:string}}} Target */
  /** @typedef {{[key:string]:unknown}} RecordData */
  /** @typedef {{node:HTMLElement,value:string,label:string}} Entry */
  /** @typedef {{name:string,context:ActionContext,initial:Inputs}} Mutation */
  /** @typedef {{element:HTMLElement,request:(path:string,options?:{signal?:AbortSignal,method?:string,body?:RecordData,idempotencyKey?:string})=>Promise<unknown>,
    newKey:()=>string,getDirectory:(key:string)=>DirectoryRow[],getPeriods:()=>Period[],
    onJournal:(id:string)=>void,onLedger:(id:string)=>void,onSource:(kind:string,id:string)=>void,refreshInventory:()=>Promise<void>}} Options */
  const runtime = /** @type {typeof globalThis & {AccountingSpecialistContracts:typeof import('./accounting-specialist-contracts'), AccountingWorkspace:typeof import('./accounting-workspace'), AlnawaaI18n:typeof import('./localization')}} */ (globalThis);
  const C=runtime.AccountingSpecialistContracts;
  const W=runtime.AccountingWorkspace;
  /** @param {unknown} value @returns {RecordData} */
  const record = value => value && typeof value==='object'&&!Array.isArray(value) ? /** @type {RecordData} */ (value) : {};
  /** @param {unknown} value */
  const records = value => Array.isArray(value) ? value.map(record) : [];
  /** @param {unknown} value */
  const string = value => typeof value==='string' ? value : '';
  const today = () => new Date().toISOString().slice(0,10);
  /** @param {unknown} error */
  const statusOf = error => Number(/** @type {{statusCode?:number}|null} */ (error)?.statusCode);
  const longFields=new Set(['description','evidence','evidenceReason','expiryReviewReason','reason']);
  const compoundFields = new Set(['allocations','periodIds','returns']);
  const directories = {medicineId:'medicines',saleId:'sales',purchaseId:'purchases',expenseId:'expenses'};
  const pickers = {
    categoryId:['assets','categories','rows'], classificationId:['expenses','classifications','rows'],
    currencyCode:['tax','currencies','currencies'], taxCodeId:['tax','taxCodes','rows'],
    exchangeRateId:['tax','exchangeRates','rows'], taxRateId:['tax','taxRates','rows'],
  };
  const enumLabels = new Set(['kind','mode','method','state','status','basis','treatment','taxMode','convention','sourceType','type','physicalQuantityBasis','operationalCoverageBasis']);
  const amountLabels = new Set([
    'amount', 'openingValue', 'movementValue', 'closingValue', 'totalValue', 'generalLedgerValue', 'value',
    'difference', 'signed', 'cost', 'carryingValue', 'accumulatedDepreciation', 'residualValue',
    'assetBalance', 'glBalance', 'subledgerBalance', 'recognized', 'funded', 'settled', 'accruedBalance',
    'deferralBalance', 'unrecognized', 'generalLedger', 'expected', 'baseGross', 'baseNet', 'baseTax',
    'recoverableTax', 'nonrecoverableTax', 'outputTax', 'recoverableInputTax', 'nonrecoverableInputTax',
    'netTaxLiability', 'realizedFX', 'unrealizedFX', 'carryingDelta', 'fxGain', 'cashBase',
    'roundingResidual', 'debit', 'credit',
  ]);
  const metadata = [
    'asOf', 'from', 'to', 'basis', 'configured', 'physicalQuantityBasis', 'operationalCoverageBasis',
    'entryCount', 'openingQuantity', 'movementQuantity', 'closingQuantity', 'openingValue', 'movementValue',
    'closingValue', 'totalValue', 'generalLedgerValue', 'difference', 'postedScopeReconciled', 'reconciled',
    'fullyReconciled', 'baseCurrency', 'basePrecision',
  ];
  const rowFields = [
    'id', 'name', 'code', 'sku', 'batch', 'expiry', 'journalNumber', 'reference', 'type', 'sourceType',
    'sourceId', 'sourceReference', 'sourceDate', 'description', 'kind', 'state', 'status', 'mode', 'method',
    'convention', 'evidence', 'evidenceReason', 'expiryReviewReason', 'reason', 'approvedAt',
    'approvedByName', 'approvalReason', 'postedByName', 'reversedByName', 'postingDate', 'effectiveDate',
    'inServiceDate', 'date', 'dueDate', 'at', 'action', 'createdByName', 'updatedByName', 'actorName',
    'revision', 'lockVersion', 'reversedOn', 'reversalDate', 'currencyCode', 'precision', 'count', 'number',
    'treatment', 'taxMode', 'rate', 'ratePpm', 'recoverablePpm', 'amount', 'quantity', 'physicalQuantity',
    'physicalQuantityDifference', 'beforeStock', 'afterStock', 'entityType', 'stock', 'value',
    'residualValue', 'usefulLifeMonths', 'annualRateBps', 'location', 'custodianReference', 'archived',
    'reversed', 'capitalized', 'disposed', 'nextNumber', 'voidedAt', 'accountId', 'originalId',
    'returnedMovementId', 'originalMovementId', 'taxCodeId', 'taxRateId', 'exchangeRateId', 'periodId',
    'medicineId', 'categoryId', 'classificationId', 'costAccountId', 'accumulatedAccountId',
    'expenseAccountId', 'gainAccountId', 'lossAccountId', 'inventoryAccountId', 'cogsAccountId',
    'writeoffAccountId', 'adjustmentAccountId', 'varianceAccountId', 'openingAccountId',
    'recognitionAccountId', 'accruedAccountId', 'deferralAccountId', 'receivableAccountId',
    'payableAccountId', 'outputAccountId', 'inputAccountId', 'jurisdiction', 'partyReference', 'cost',
    'accumulatedDepreciation', 'carryingValue', 'closingValue', 'assetBalance', 'glBalance',
    'subledgerBalance', 'difference', 'generalLedger', 'expected', 'recognized', 'funded', 'settled',
    'accruedBalance', 'deferralBalance', 'unrecognized', 'foreignAmount', 'foreignGross', 'foreignNet',
    'foreignTax', 'foreignOutstanding', 'baseGross', 'baseNet', 'baseTax', 'recoverableTax',
    'nonrecoverableTax', 'outputTax', 'recoverableInputTax', 'nonrecoverableInputTax', 'netTaxLiability',
    'realizedFX', 'unrealizedFX', 'carryingDelta', 'fxGain', 'cashBase', 'roundingResidual', 'signed',
    'debit', 'credit',
  ];
  // Render the documented report sections and display fields. Internal snapshots may contain unrelated operational records.
  const sectionKeys = [
    'settings', 'base', 'totals', 'totalsByKind', 'expense', 'revenue', 'accounts', 'batches', 'entries',
    'unreviewedBatches', 'pendingSources', 'acquisitionReclassifications', 'unattributedJournals',
    'workflows', 'workflow', 'asset', 'document', 'activeWorkflows', 'schedule', 'events', 'sourceEvents',
    'stockEvents', 'movements', 'rows', 'currencies', 'currency', 'taxRate', 'exchangeRate', 'calculation',
    'pendingReturns', 'category', 'classification', 'purchaseWorkflow', 'adoptedJournal', 'components',
    'product', 'productSnapshot', 'opening', 'source', 'sourceJournal', 'state',
  ];

  /** @param {Options} options */
  function mount({element,request,newKey,getDirectory,getPeriods,onJournal,onLedger,onSource,refreshInventory}) {
    /** @template {HTMLElement} T @param {string} id @returns {T} */
    function find(id) { return /** @type {T} */ (element.querySelector('#'+id)); }
    const areaSelect=/** @type {HTMLSelectElement} */ (find('specialistArea'));
    const reportSelect=/** @type {HTMLSelectElement} */ (find('specialistReport'));
    const filterForm=/** @type {HTMLFormElement} */ (find('specialistFilters'));
    const filterFields=find('specialistFilterFields'), result=find('specialistResult'), actions=find('specialistActions');
    const dialog=/** @type {HTMLDialogElement} */ (find('specialistDialog'));
    const form=/** @type {HTMLFormElement} */ (find('specialistMutation'));
    const fields=find('specialistMutationFields');
    const submit=/** @type {HTMLButtonElement} */ (find('specialistConfirm'));
    const cancel=/** @type {HTMLButtonElement} */ (find('specialistCancel'));
    const readScope=W.createRequestScope(), modalScope=W.createRequestScope();
    /** @type {Target} */
    let target={area:'inventory',view:'valuation'};
    /** @type {Target[]} */
    let trail=[];
    /** @type {Inputs} */
    let query={};
    /** @type {RecordData|null} */
    let data=null;
    /** @type {Policy} */
    let policy=null;
    /** @type {string|null} */
    let user=null;
    /** @type {string|null} */
    let role=null;
    /** @type {Period|null} */
    let period=null;
    /** @type {Mutation|null} */
    let mutation=null;
    let returnObservation=null;
    /** @type {{signature:string,key:string}|null} */
    let retry=null;
    /** @type {Record<string,RecordData[]|undefined>} */
    let choices={};
    let ledgerAllowed=true;
    let active=false,pending=false,epoch=0,language='en',status='',feedback='';

    /** @param {string} key */
    const lookupKey=key=>{
      const scoped='sp.'+key, sub='sl.'+key;
      return runtime.AlnawaaI18n.has(scoped)?scoped:runtime.AlnawaaI18n.has(sub)?sub:key;
    };
    /** @param {string} key */
    const t=key=>{
      return runtime.AlnawaaI18n.t(lookupKey(key),{},language);
    };
    /** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [text] */
    function el(tag,text) {
      const node=document.createElement(tag);
      if(text!==undefined)node.textContent=text;
      return node;
    }
    /** @param {string} key @param {()=>void} activate */
    function button(key,activate) {
      const node=el('button',t(key));node.type='button';node.className='mini-button';node.addEventListener('click',activate);
      return node;
    }
    /** @param {string} key */
    function message(key) {status=key;find('specialistStatus').textContent=key?t(key):'';}
    /** @param {string} key */
    function modalMessage(key) {feedback=key;find('specialistFeedback').textContent=key?t(key):'';}
    /** @param {number} code */
    const failure=code=>code===401||code===403?'denied':code===503?'unavailable':code===404?'missing':code===409?'readConflict':'loadError';

    /** @param {string} key @param {unknown} value */
    function display(key,value) {
      if(value===null)return t('notAvailable');
      if(typeof value==='boolean')return t(value?'yes':'no');
      if(typeof value==='number')return String(value);
      if(typeof value!=='string')return '';
      if(enumLabels.has(key)&&runtime.AlnawaaI18n.has(lookupKey(value)))return t(value);
      if(amountLabels.has(key)&&/^-?\d+(\.\d{1,3})?$/.test(value))return W.formatAccountingAmount(value,language);
      if(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(value)&&key!=='at')return value.slice(0,10);
      return value;
    }
    /** @param {RecordData} row @param {string[]} keys */
    function pairs(row,keys) {
      const output=el('dl');output.className='subledger-metrics';
      for(const key of keys) {
        const value=row[key];
        if(value===undefined || value==='')continue;
        const text=display(key,value);
        if(!text)continue;
        const cell=el('div'), valueNode=el('dd',text);
        valueNode.dir=typeof value==='number'||/^-?\d|^LYD\b/.test(text)?'ltr':'auto';
        cell.append(el('dt',t(key)),valueNode);output.append(cell);
      }
      return output;
    }
    /** @param {Target} next */
    function drill(next) {
      trail.push({...target,filters:{...query,cursor:undefined}});
      open(next,false);
      find('specialistHeading').focus({preventScroll:true});
    }
    /** @param {string} name @param {RecordData} row @param {HTMLElement} parent */
    function links(name,row,parent) {
      const bar=el('div');bar.className='button-row subledger-toolbar';
      const {area,view}=target, id=row.id;
      const journal=string(row.journalEntryId)||string(row.journalId)||
        (['unattributedJournals','adoptedJournal','sourceJournal'].includes(name)?string(id):'');
      if(C.id(journal))bar.append(button('journal',()=>onJournal(journal)));
      const reversal=string(row.reversalJournalId)||string(record(record(row.journalEntry).reversal).id);
      if(C.id(reversal)) {
        bar.append(button('reversalJournal',()=>onJournal(reversal)));
      }
      const cogs=row.cogsAccountId;
      if(ledgerAllowed&&C.id(cogs))bar.append(button('postedCogs',()=>{
        if(period)onLedger(cogs);
        else message('selectPeriod');
      }));
      const batch=row.medicineId;
      if(C.id(batch)&&['batches','unreviewedBatches'].includes(name)) {
        bar.append(button('ledger',()=>drill({area,view:'ledger',filters:{medicineId:batch}})),
          button('stockEvents',()=>drill({area,view:'stockEvents',filters:{medicineId:batch}})));
        if(name==='unreviewedBatches')actionButton(bar,'opening',{sourceId:batch},{medicineId:batch});
      }
      const workflowId=string(row.workflowId)||string(row.postedWorkflowId)||
        (['workflows','activeWorkflows'].includes(name)||name==='rows'&&view==='workflows'?string(id):'');
      if(C.id(workflowId)&&view!=='workflow')bar.append(button('workflow',()=>drill({area,view:'workflow',id:workflowId})));
      if(C.id(id)&&name==='rows'&&view==='register')bar.append(button('asset',()=>drill({area,view:'asset',id})));
      const documentId=string(row.documentId)||(name==='rows'&&['documents','subledger','fxReport'].includes(view)?string(id):'');
      if(C.id(documentId)&&area!=='inventory'&&area!=='assets'&&view!=='document')bar.append(button('document',()=>drill({area,view:'document',id:documentId})));
      const original=row.originalTaxDocumentId||row.originalId;
      if(C.id(original)&&area==='tax')bar.append(button('originalTaxDocument',()=>drill({area,view:'document',id:original})));
      const snapshot=record(row.sourceSnapshot), payload=record(row.payload), source=record(row.source), sourcePayload=record(source.payload);
      const note=record(record(record(row.snapshot).source).note);
      const fallbackId=name==='pendingSources'?string(id):'';
      const kind=string(snapshot.type)||string(row.type)||string(row.sourceType);
      const purchaseId=string(row.purchaseId)||string(payload.purchaseId)||string(sourcePayload.purchaseId)||string(note.purchaseId)||
        (kind.startsWith('purchase')?string(snapshot.operationId)||string(row.operationId)||fallbackId:'');
      const saleId=string(row.saleId)||string(payload.saleId)||string(sourcePayload.saleId)||string(note.saleId)||
        (kind.startsWith('sale')?string(snapshot.operationId)||string(row.operationId)||fallbackId:'');
      const expenseId=string(snapshot.expenseId)||(kind==='expense'?string(snapshot.operationId):'');
      if(C.id(purchaseId))bar.append(button('purchaseSource',()=>onSource('purchase',purchaseId)));
      if(C.id(saleId))bar.append(button('saleSource',()=>onSource('sale',saleId)));
      if(C.id(expenseId))bar.append(button('expenseSource',()=>onSource('expense',expenseId)));
      if(name==='rows'&&view==='depreciationSchedule'&&!row.postedWorkflowId&&typeof row.number==='number') {
        actionButton(bar,'depreciation',{id:target.id},{number:row.number,postingDate:string(row.dueDate).slice(0,10)});
      }
      if(bar.childElementCount)parent.append(bar);
    }
    /** @param {string} name @param {RecordData} row @param {number} depth */
    function card(name,row,depth) {
      const panel=el('div');panel.className='subledger-row';
      const shown=pairs(row,rowFields);
      if(shown.childElementCount)panel.append(shown);
      links(name,row,panel);
      if(target.area==='inventory'&&['workflows','workflow'].includes(name)) {
        const journal=record(row.journalEntry);
        const account=record(data?.settings).cogsAccountId;
        if(journal.status==='posted'&&C.id(account)){
          const lines=records(journal.lines).filter(line=>line.accountId===account);
          if(lines.length)appendSection(panel,'postedCogsLines',lines,3);
        }
      }
      if(depth<3)for(const key of sectionKeys) {
        const value=row[key];
        if(value&&typeof value==='object')appendSection(panel,key,value,depth+1);
      }
      return panel;
    }
    /** @param {HTMLElement} parent @param {string} key @param {unknown} value @param {number} [depth] */
    function appendSection(parent,key,value,depth=0) {
      const list=Array.isArray(value)?records(value):[record(value)];
      const holder=el('section');holder.className='subledger-group specialist-group';
      const cards=el('div');cards.className='specialist-cards';
      for(const row of list) {
        const panel=card(key,row,depth);
        if(panel.childElementCount)cards.append(panel);
      }
      const collection=key==='opening'?'openingEvidence':key==='rows'&&target.view!=='quote'?target.view:key;
      holder.append(el('h6',t(collection)));
      if(cards.childElementCount)holder.append(cards);
      else if(Array.isArray(value))holder.append(el('p',t('empty')));
      else return;
      parent.append(holder);
    }
    function render() {
      result.replaceChildren();actions.replaceChildren();
      find('specialistBack').hidden=!trail.length&&!C.areas[target.area].views[target.view].parent;
      find('specialistMore').hidden=!data?.nextCursor;
      if(!data)return;
      const summary=pairs(data,metadata);
      if(summary.childElementCount)result.append(summary);
      if(target.source) {
        const source=target.source;
        result.append(el('p',t('sourceWorkflowScope')));
        result.append(button(source.kind==='sale'?'saleSource':'purchaseSource',()=>onSource(source.kind,source.id)));
      }
      for(const key of sectionKeys) {
        const value=data[key];
        if(value===undefined||value===null)continue;
        if(key==='workflows'&&target.source) {
          const source=target.source;
          const owner=source.kind+'Id';
          appendSection(result,key,records(value).filter(row=>
            record(row.payload)[owner]===source.id||record(record(record(row.snapshot).source).note)[owner]===source.id));
          const cogs=record(data.settings).cogsAccountId;
          if(ledgerAllowed&&source.kind==='sale'&&C.id(cogs))result.append(button('postedCogs',()=>period?onLedger(cogs):message('selectPeriod')));
        } else if(key!=='schedule'||!['asset','document'].includes(target.view))appendSection(result,key,value);
      }
      if(!result.childElementCount)result.append(el('p',t('empty')));
      renderActions(data);
    }
    /** @param {HTMLElement} parent @param {string} name @param {ActionContext} [context] @param {Inputs} [initial] */
    function actionButton(parent,name,context={},initial={}) {
      if(C.canWrite(target.area,name,role,policy))parent.append(button(name,()=>showAction({name,context,initial})));
    }
    /** @param {RecordData} report */
    function renderActions(report) {
      const {area,view,id,source}=target;
      const scope=(/** @type {string} */ (query.asOf)||period?.endDate.slice(0,10)||today());
      const detail=(/** @type {string} */ (id));
      const add=(/** @type {string} */ name,/** @type {ActionContext} */ context={},/** @type {Inputs} */ initial={})=>actionButton(actions,name,context,initial);
      if(view==='workflow') {
        const row=record(report.workflow);
        if(!C.id(row.id)||typeof row.revision!=='number'||row.state==='reversed')return;
        const context={id:row.id,revision:row.revision};
        if(row.status==='draft') {
          if(![row.createdById,row.updatedById].includes(user))add('approve',context);
          add('void',context);
        }
        if(row.status==='approved'){add('post',context);add('void',context);}
        if(row.status==='posted')add('reverse',context);
        return;
      }
      if(area==='inventory') {
        if(view==='configuration'&&!report.configured)add('inventoryPolicy');
        if(view==='workflows') {
          if(source)add(source.kind==='sale'?'issue':'receipt',{sourceId:source.id},{[source.kind+'Id']:source.id});
          else for(const name of Object.keys(C.actions.inventory).filter(key=>key!=='inventoryPolicy'))add(name);
        }
      }
      if(area==='assets') {
        if(view==='categories')add('createCategory');
        if(view==='register')add('registerAsset');
        if(view==='asset') {
          const asset=record(report.asset), state=record(report.state);
          actions.append(button('depreciationSchedule',()=>drill({area,view:'depreciationSchedule',id:detail,filters:{asOf:scope}})),
            button('assetEvents',()=>drill({area,view:'assetEvents',id:detail})),
            button('workflows',()=>drill({area,view:'workflows',filters:{assetId:detail}})));
          if(C.id(asset.id)&&!state.disposed) {
            const id=asset.id;
            if(state.capitalized){
              const next=records(report.schedule).find(row=>row.number===state.nextNumber);
              if(next&&typeof next.number==='number')add('depreciation',{id},{number:next.number,postingDate:string(next.dueDate).slice(0,10)});
              add('transfer',{id});add('disposal',{id});
            }else add('capitalize',{id});
          }
        }
      }
      if(area==='expenses') {
        if(view==='classifications')add('classify');
        if(view==='documents') {
          const expenseId=target.filters?.expenseId;
          const source=C.id(expenseId)?{sourceId:expenseId}:{};
          add('paid-expense',source,C.id(expenseId)?{expenseId}:{});
          for(const name of ['accrual','prepaid','deferred','recurring'])add(name);
        }
        if(view==='document') {
          const document=record(report.document), mode=string(document.mode);
          actions.append(button('recognitionSchedule',()=>drill({area,view:'recognitionSchedule',id:detail,filters:{asOf:scope}})),
            button('documentEvents',()=>drill({area,view:'documentEvents',id:detail})),
            button('workflows',()=>drill({area,view:'workflows',filters:{documentId:detail}})));
          const workflowNames=mode==='paid-expense'?['adopt']:['prepaid','deferred'].includes(mode)?['fund','allocate']:['recognize','settle'];
          if(C.id(document.id)&&mode)for(const name of workflowNames){
            const state=record(report.state);
            const installment=(name==='recognize'&&mode==='recurring'||name==='allocate')&&typeof state.nextNumber==='number';
            add(name,{id:document.id,mode},installment?{number:/** @type {number} */ (state.nextNumber)}:{});
          }
        }
      }
      if(area==='tax') {
        const setup={configuration:'taxPolicy',currencies:'createCurrency',exchangeRates:'createExchangeRate',taxCodes:'createTaxCode',taxRates:'createTaxRate'};
        const setupAction=setup[/** @type {keyof typeof setup} */ (view)];
        if(setupAction&&(view!=='configuration'||!report.settings))add(setupAction,{},view==='taxRates'&&query.taxCodeId?{taxCodeId:query.taxCodeId}:{});
        if(view==='documents'){add('taxExternal');add('taxAdopt');}
        if(view==='document') {
          const document=record(report.document), state=record(report.state);
          actions.append(button('documentEvents',()=>drill({area,view:'documentEvents',id:detail})),
            button('workflows',()=>drill({area,view:'workflows',filters:{documentId:detail}})));
          if(!C.id(document.id)||document.voidedAt)return;
          if(!state.recognized)add('recognize',{id:document.id});
          if(state.recognized&&document.mode==='external'&&/[1-9]/.test(string(state.foreignOutstanding))) {
            add('settle',{id:document.id}, {currencyCode:string(document.currencyCode)});
            if(document.currencyCode!=='LYD')add('revalue',{id:document.id},{currencyCode:string(document.currencyCode)});
          }
          if(state.recognized&&!document.originalId&&C.taxKinds.includes(string(document.kind))&&
              !(document.kind==='expense'&&document.mode==='adopt')) {
            add(document.mode==='adopt'?'taxReturnAdopt':'taxReturnExternal',{id:document.id,kind:string(document.kind),mode:string(document.mode)});
          }
          if(!state.recognized&&typeof document.lockVersion==='number')add('cancelDocument',{id:document.id,revision:document.lockVersion});
        }
      }
    }

    /** @param {string} view */
    function defaultQuery(view) {
      const now=today();
      return {asOf:period?.endDate.slice(0,10)||now,date:period?.endDate.slice(0,10)||now,from:period?.startDate.slice(0,10)||now.slice(0,8)+'01',to:period?.endDate.slice(0,10)||now,
        ...(view==='quote'?{currencyCode:'LYD'}:{})};
    }
    /** @param {HTMLFormElement} node @returns {Inputs} */
    const values = node=>Object.fromEntries(Array.from(new FormData(node),([key,value])=>[key,String(value).trim()]));
    /** @param {string} key @param {string} value @param {boolean} required @param {DirectoryRow[]|null} [options] */
    function control(key,value,required,options=null,scope='filters') {
      const label=el('label'),caption=el('span',t(key));caption.dataset.specialistLabel=key;
      const useSelect=Boolean(options&&(Object.hasOwn(C.enums,key)||key==='expenseSourceKind'));
      /** @type {HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement} */
      const node=useSelect?el('select'):longFields.has(key)||compoundFields.has(key)?el('textarea'):el('input');
      node.name=key;node.required=required;
      if(node instanceof HTMLSelectElement&&options) {
        const first=el('option',t('select'));first.value='';node.append(first);
        for(const row of options) {
          const option=el('option',row.label??row.name??row.id);option.value=row.id;node.append(option);
        }
        if(value&&!options.some(row=>row.id===value)){const option=el('option',value);option.value=value;node.append(option);}
      } else if(node instanceof HTMLInputElement) {
        node.type=C.dateFields.has(key)?'date':'text';
        node.maxLength=200;if(key.endsWith('Id')||C.dateFields.has(key)||C.amountFields.has(key))node.dir='ltr';
        if(C.amountFields.has(key))node.inputMode='decimal';
        if(Object.hasOwn(C.integerLimits,key))node.inputMode='numeric';
      } else if(node instanceof HTMLTextAreaElement) {
        node.rows=compoundFields.has(key)?4:2;
        node.maxLength=compoundFields.has(key)?200000:2000;
        if(compoundFields.has(key)) {
          const help=el('small',t(key+'Help'));help.id='specialist-help-'+key;
          help.dataset.specialistLabel=key+'Help';node.setAttribute('aria-describedby',help.id);
          if(key!=='returns'&&getPeriods().length) {
            const list=el('details'), reference=el('ul');
            list.append(el('summary',t('periodIdsList')));
            for(const period of getPeriods())reference.append(el('li',(period.code??period.startDate)+' · '+period.id));
            list.append(reference);label.append(list);
          }
          label.append(caption,node,help);node.value=value;return label;
        }
      }
      node.value=value;
      label.prepend(caption,node);
      if(options&&node instanceof HTMLInputElement) {
        const list=el('datalist');list.id='specialist-'+scope+'-'+key;
        for(const row of options) {
          const item=el('option');item.value=row.id;item.label=row.label??row.name??row.id;list.append(item);
        }
        node.setAttribute('list',list.id);label.append(list);
      }
      return label;
    }
    /** @param {string} key @param {RecordData[]} rows */
    function rowOptions(key,rows) {
      return rows.flatMap(row=>{
        const code=key==='currencyCode'?row.code:row.id;
        if(typeof code!=='string'||!code)return [];
        const info=[row.code,row.name,row.date,row.effectiveDate,row.rate,row.reference].filter(value=>typeof value==='string');
        return [{id:code,label:info.length?info.map(value=>String(value).replace('T00:00:00.000Z','')).join(' · '):code}];
      });
    }
    /** @param {string} key @param {string} [name] */
    function optionsFor(key,name='') {
      if(key==='kind'&&target.area==='tax')return (name?C.taxKinds:[...C.taxKinds,'sale-return','purchase-return','expense-return']).map(id=>({id,label:t(id)}));
      if(Object.hasOwn(C.enums,key))return C.enums[key].map(id=>({id,label:t(id)}));
      const dir=directories[/** @type {keyof typeof directories} */ (key)];
      if(dir){const found=getDirectory(dir);if(found.length)return found;}
      const rows=choices[key];
      if(rows?.length)return rowOptions(key,rows);
      return null;
    }
    /** @param {HTMLSelectElement} select @param {string[]} keys @param {string} value */
    function menu(select,keys,value) {
      const existing = Array.from(select.options);
      if (keys.length === existing.length && keys.every((key,index)=>existing[index].value===key)) {
        existing.forEach(option=>{option.textContent=t(option.value);});
      } else {
        select.replaceChildren(...keys.map(key=>{const option=el('option',t(key));option.value=key;return option;}));
      }
      select.value=value;
    }
    function renderFilters() {
      const views=C.areas[target.area].views;
      menu(areaSelect,Object.keys(C.areas),target.area);
      menu(reportSelect,Object.keys(views).filter(key=>!views[key].parent),views[target.view].parent?rootView(target.view):target.view);
      filterFields.replaceChildren(...views[target.view].filters.filter(key=>key!=='cursor').map(key=>
        control(key,String(query[key]??''),target.view==='quote'&&key!=='exchangeRateId'||['medicineId','from','to'].includes(key),optionsFor(key))));
      syncQuoteCurrency();
    }
    /** @param {string} view */
    function rootView(view) {
      const views=C.areas[target.area].views;
      let parent=views[view].parent;
      while(parent&&views[parent].parent)parent=views[parent].parent;
      return parent??view;
    }
    function syncQuoteCurrency() {
      if(target.view!=='quote')return;
      const node=/** @type {HTMLInputElement|HTMLSelectElement|null} */ (filterFields.querySelector('[name="exchangeRateId"]'));
      if(!node)return;
      node.disabled=values(filterForm).currencyCode==='LYD';
      node.required=!node.disabled;
      if(node.disabled)node.value='';
      const label=node.closest('label');if(label)label.hidden=node.disabled;
    }
    /** @param {string} key @param {AbortSignal} signal @returns {Promise<RecordData[]>} */
    async function loadPicker(key,signal) {
      const spec=pickers[/** @type {keyof typeof pickers} */ (key)];
      const path=spec?C.readPath(spec[0],spec[1],{}):
        key==='ledgerAccounts'?'/api/ledger-accounts':key==='mappingId'?'/api/cash-bank/mappings':null;
      if(!path)return [];
      const response=record(await request(path,{signal}));
      if(key==='ledgerAccounts')return records(response.accounts).filter(row=>row.active&&row.isPosting);
      if(key==='mappingId') {
        return records(response.mappings).map(row=>({...row,name:getDirectory('bankAccounts').find(item=>item.id===row.bankAccountId)?.name??row.id}));
      }
      return records(response[spec[2]]);
    }
    /** @param {string[]} keys @param {AbortSignal} signal */
    async function loadChoices(keys,signal) {
      const results=await Promise.allSettled(keys.map(key=>loadPicker(key,signal)));
      return Object.fromEntries(keys.map((key,index)=>{
        const row=results[index];return [key,row.status==='fulfilled'?row.value:undefined];
      }));
    }
    /** @param {string} [notice] */
    async function load(notice='') {
      if(!active||!user)return;
      const token=readScope.begin();
      data=null;policy=null;render();
      const path=C.readPath(target.area,target.view,{...query,id:target.id});
      const lookup=[...new Set(C.areas[target.area].views[target.view].filters.filter(key=>Object.hasOwn(pickers,key)))];
      const lookupResult=loadChoices(lookup,token.signal);
      if(!path) {
        message(target.view==='quote'&&!query.amount?'quoteHelp':'filtersRequired');
        element.setAttribute('aria-busy','false');
        const supplied=await lookupResult;
        if(token.current()&&lookup.length){Object.assign(choices,supplied);query={...query,...values(filterForm)};renderFilters();}
        return;
      }
      message('loading');element.setAttribute('aria-busy','true');
      const policyResult=request('/api/accounting-controls',{signal:token.signal}).then(value=>/** @type {Policy} */ (value),()=>null);
      try {
        const report=record(await request(path,{signal:token.signal}));
        if(!token.current())return;
        data=report;render();message(notice);
        const [access,supplied]=await Promise.all([policyResult,lookupResult]);
        if(!token.current())return;
        policy=access;Object.assign(choices,supplied);
        if(lookup.length&&document.activeElement&&!filterFields.contains(document.activeElement)){
          query={...query,...values(filterForm)};renderFilters();
        }
        render();
      }catch(error) {
        if(token.current()){choices={};message(failure(statusOf(error)));}
      }finally{
        if(token.current())element.setAttribute('aria-busy','false');
      }
    }
    /** @param {Target} next @param {boolean} [reset] */
    function open(next,reset=true) {
      if(!Object.hasOwn(C.areas,next.area)||!Object.hasOwn(C.areas[next.area].views,next.view)||pending||dialog.open)return;
      if(reset)trail=[];
      target=next;
      query={...defaultQuery(next.view),...next.filters};
      choices={};renderFilters();load();
    }

    /** @param {Mutation} next */
    async function showAction(next) {
      if(!active||dialog.open||pending||!C.canWrite(target.area,next.name,role,policy))return;
      const spec=C.specification(target.area,next.name);
      if(!spec)return;
      mutation=next;const version=epoch;
      const token=modalScope.begin();
      const names=spec.fields.map(key=>key.replace(/\?$/,''));
      const keySet=new Set(names.filter(key=>Object.hasOwn(pickers,key)||key==='mappingId'));
      if(names.some(key=>key.endsWith('AccountId')))keySet.add('ledgerAccounts');
      if(next.name==='opening')next.initial.postingDate=today();
      updateDialog();fields.replaceChildren();submit.disabled=true;
      returnObservation=null;
      modalMessage(keySet.size?'loading':'');
      dialog.showModal();
      const loaded=keySet.size?await loadChoices([...keySet],token.signal):{};
      if(!token.current()||version!==epoch||!dialog.open)return;
      const failed=[...keySet].some(key=>loaded[key]===undefined);
      if(failed){modalMessage('choicesUnavailable');return;}
      Object.assign(choices,loaded);
      for(const raw of spec.fields) {
        const key=raw.replace(/\?$/,'');
        const account=key.endsWith('AccountId')&&choices.ledgerAccounts;
        const options=account?rowOptions(key,account):optionsFor(key,next.name);
        const date=key==='postingDate'?period?.startDate.slice(0,10)||today():today();
        const initial=String(next.initial[key]??(C.dateFields.has(key)?date:''));
        const label=control(key,initial,!raw.endsWith('?'),options,'mutation');
        const input=label.querySelector('input');
        if(input&&next.context.sourceId&&initial===next.context.sourceId&&Object.hasOwn(directories,key))input.readOnly=true;
        fields.append(label);
      }
      if(target.area==='expenses'&&['accrual','prepaid','deferred','recurring'].includes(next.name)) {
        const modes=next.name==='accrual'?C.enums.kind:next.name==='deferred'?['revenue']:['expense'];
        fields.prepend(control('expenseSourceKind',modes.length===1?modes[0]:'',true,modes.map(id=>({id,label:t(id)}))));
      }
      const analytics=globalThis.AlnawaaSalesAnalytics;
      if(analytics?.canObserveRestock(target.area,next.name,record(data?.workflow))) {
        const directory=getDirectory('returnAttributionWarehouses'), reps=getDirectory('returnAttributionRepresentatives');
        if(directory.length||reps.length) {
          returnObservation=analytics.returnEditor(t,directory,reps);
          fields.append(returnObservation.element);
        }
      }
      syncAction();
      submit.disabled=false;modalMessage('');
      (/** @type {HTMLElement|null} */ (fields.querySelector('label:not([hidden]) :is(input:not(:disabled),select:not(:disabled),textarea:not(:disabled))')) ?? cancel).focus();
    }
    function syncAction() {
      if(!mutation)return;
      const input=values(form);
      /** @param {string} field @param {boolean} enabled @param {boolean} required */
      function visibility(field,enabled,required) {
        const node=/** @type {HTMLInputElement|HTMLSelectElement|null} */ (fields.querySelector('[name="'+field+'"]'));
        if(!node)return;
        node.disabled=!enabled;node.required=required&&enabled;
        const label=node.closest('label');if(label)label.hidden=!enabled;
      }
      if(mutation.name==='registerAsset')visibility('annualRateBps',input.method==='reducing-balance',true);
      if(mutation.name==='taxExternal')visibility('exchangeRateId',Boolean(input.currencyCode)&&input.currencyCode!=='LYD',true);
      if(mutation.name==='recognize'&&target.area==='expenses')visibility('number',mutation.context.mode==='recurring',true);
      if(mutation.name==='settle'&&target.area==='tax')visibility('exchangeRateId',mutation.initial.currencyCode!=='LYD',mutation.initial.currencyCode!=='LYD');
    }
    function updateDialog() {
      if(!mutation)return;
      find('specialistDialogTitle').textContent=t(mutation.name);
      find('specialistConsequence').textContent=t(['post','reverse','cancelDocument'].includes(mutation.name)?'financialConsequence':'confirmationConsequence');
    }
    form.addEventListener('change',syncAction);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!mutation||pending||!active||!C.canWrite(target.area,mutation.name,role,policy))return;
      const input=values(form);
      const {name,context}=mutation;
      const operation=C.writeRequest(target.area,name,input,{...context,sourceKind:string(input.expenseSourceKind)});
      if(!operation){modalMessage('invalid');return;}
      const attribution=returnObservation?.value();
      if(attribution)operation.body={...operation.body,returnAttribution:attribution};
      const signature=JSON.stringify(operation);
      if(retry?.signature!==signature)retry={signature,key:newKey()};
      const version=epoch;pending=true;cancel.disabled=submit.disabled=true;modalMessage('saving');
      try {
        const response=record(await request(operation.path,{method:operation.method,body:operation.body,idempotencyKey:retry.key}));
        if(version!==epoch)return;
        retry=null;
        const inventoryChange=target.area==='inventory'&&['post','reverse'].includes(name);
        const refreshFailed=inventoryChange && await refreshInventory().then(()=>false,()=>true);
        if(version!==epoch)return;
        pending=false;dialog.close();
        find('specialistHeading').focus({preventScroll:true});
        const created=record(response.workflow);
        if(C.id(created.id)&&!Object.hasOwn(C.transitions,name)&&target.view!=='workflow'){
          trail.push({...target,filters:query});
          target={area:target.area,view:'workflow',id:created.id};
          renderFilters();
        }
        load(refreshFailed?'savedRefresh':'saved');
      }catch(error){
        if(version!==epoch)return;
        pending=false;
        const code=statusOf(error);
        if(code===401||code===403||code===409||code===404){
          retry=null;dialog.close();
          if(code===401||code===403){data=null;policy=null;render();message('denied');}
          else {find('specialistHeading').focus({preventScroll:true});load('conflict');}
        } else if(!code||code>=500)modalMessage('retryExact');
        else {retry=null;modalMessage('invalid');}
      }finally{
        if(version===epoch){cancel.disabled=submit.disabled=false;}
      }
    });
    cancel.addEventListener('click',()=>{if(!pending)dialog.close();});
    dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
    dialog.addEventListener('close',()=>{
      if(!dialog.open){modalScope.cancel();mutation=null;returnObservation=null;fields.replaceChildren();modalMessage('');}
    });
    filterForm.addEventListener('submit',event=>{
      event.preventDefault();query={...query,...values(filterForm),cursor:undefined};load();
    });
    filterFields.addEventListener('change',()=>{
      if(target.view==='quote')syncQuoteCurrency();
      readScope.cancel();data=null;policy=null;render();element.setAttribute('aria-busy','false');message('filtersRequired');
    });
    areaSelect.addEventListener('change',()=>open({area:areaSelect.value,view:Object.keys(C.areas[areaSelect.value].views)[0]}));
    reportSelect.addEventListener('change',()=>open({area:target.area,view:reportSelect.value}));
    find('specialistBack').addEventListener('click',()=>{
      const previous=trail.pop();const parent=C.areas[target.area].views[target.view].parent;
      if(previous||parent)open(previous??{area:target.area,view:parent??target.view,id:target.id},false);
      find('specialistHeading').focus({preventScroll:true});
    });
    find('specialistMore').addEventListener('click',()=>{if(data?.nextCursor){query={...query,cursor:string(data.nextCursor)};load();}});

    return {
      /** @param {string|null} session @param {string|null} nextRole @param {boolean} visible @param {Period|null} nextPeriod @param {boolean} [nextLedgerAllowed] */
      context(session,nextRole,visible,nextPeriod,nextLedgerAllowed=true){
        const ledgerChanged=ledgerAllowed!==nextLedgerAllowed;
        ledgerAllowed=nextLedgerAllowed;
        const changed=session!==user||nextRole!==role, wasActive=active, periodChanged=period?.id!==nextPeriod?.id;
        user=session;role=nextRole;active=Boolean(visible&&session);period=nextPeriod;
        if(changed||wasActive&&!active) {
          epoch++; readScope.cancel();modalScope.cancel();policy=null;data=null;choices={};pending=false;
          cancel.disabled=false;submit.disabled=false;if(dialog.open)dialog.close();
          element.setAttribute('aria-busy','false');
          if(changed){retry=null;query={};target={area:'inventory',view:'valuation'};trail=[];}
          render();message('');
        }
        if(active&&(changed||!wasActive)) {
          query={...defaultQuery(target.view),...query,...target.filters,cursor:undefined};renderFilters();load();
        } else if(active&&periodChanged&&!dialog.open){
          query={...query,...defaultQuery(target.view),...target.filters,cursor:undefined};renderFilters();load();
        } else if(active&&data&&ledgerChanged)render();
      },
      open,
      busy:()=>pending||dialog.open,
      /** @param {string} next */
      language(next){
        if(next===language&&element.dataset.specialistLocalized)return;
        language=next;element.dataset.specialistLocalized='true';
        for(const node of element.querySelectorAll('[data-specialist-text]'))node.textContent=t(node.getAttribute('data-specialist-text')??'');
        const views=C.areas[target.area].views;
        menu(areaSelect,Object.keys(C.areas),target.area);
        menu(reportSelect,Object.keys(views).filter(key=>!views[key].parent),views[target.view].parent?rootView(target.view):target.view);
        render();message(status);modalMessage(feedback);updateDialog();
        for(const root of [filterFields,fields]) {
          for(const node of root.querySelectorAll('[data-specialist-label]')) node.textContent=t(node.getAttribute('data-specialist-label')??'');
          for(const select of root.querySelectorAll('select')) {
            const options=optionsFor(select.name,root===fields ? mutation?.name??'' : '');
            for(const option of select.options) {
              if(!option.value)option.textContent=t('select');
              else if(options)option.textContent=options.find(row=>row.id===option.value)?.label??option.textContent;
            }
          }
          for(const list of root.querySelectorAll('datalist')) {
            const input=Array.from(root.querySelectorAll('input')).find(node=>node.list===list);
            const options=input?optionsFor(input.name,root===fields ? mutation?.name??'' : ''):null;
            if(options)for(const option of list.options)option.label=options.find(row=>row.id===option.value)?.label??option.label;
          }
        }
      },
    };
  }
  return {mount};
});
