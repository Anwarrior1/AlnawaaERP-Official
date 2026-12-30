(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingSubledgerContracts: api });
})(globalThis, function () {
  'use strict';

  /** @typedef {{base:string,scope:string,directory:string,party?:string,source?:string}} Module */
  /** @typedef {{subject?:string,from?:string,to?:string,asOf?:string,cursor?:string,sourceType?:string,sourceId?:string}} ReadFilters */
  /** @typedef {{invoiceId:string,amount:string}} Allocation */
  /** @typedef {{externalId:string,date:string,amount:string,reference:string}} StatementLine */
  /** @typedef {{[key:string]:unknown,id?:string,revision?:number,reason?:string,kind?:string,mode?:string,reference?:string,
   * amount?:string,postingDate?:string,recognitionDate?:string,description?:string,sourceType?:string,sourceId?:string,
   * dueDate?:string,startDate?:string,endDate?:string,date?:string,mappingId?:string,destinationMappingId?:string,
   * discountAmount?:string,acquisitionTreatment?:string,legacyPaymentId?:string,paymentSide?:string,transition?:string,
   * lines?:StatementLine[],allocations?:Allocation[]}} Mutation */
  /** @typedef {{registry:Record<string,string[]>,activePolicy:null|{denials:{role:string,permission:string}[]}}} Policy */
  /** @type {Record<string,Module>} */
  const modules = {
    ar: { base:'/api/receivables', scope:'receivables', party:'customerId', directory:'customers', source:'saleId' },
    ap: { base:'/api/payables', scope:'payables', party:'supplierId', directory:'suppliers', source:'purchaseId' },
    cash: { base:'/api/cash-bank', scope:'cash-bank', directory:'mappings' },
    sale: { base:'/api/sales-accounting', scope:'sales', party:'customerId', directory:'sales', source:'saleId' },
    purchase: { base:'/api/purchase-accounting', scope:'purchases', party:'supplierId', directory:'purchases', source:'purchaseId' },
  };
  const partyReports = ['aging','statement','reconciliation','legacy','workflows','configuration'];
  const sourceReports = ['invoice','workflows','reconciliation','configuration'];
  /** @type {Record<string,string[]>} */
  const reports = { ar:partyReports,ap:partyReports,cash:['mappings','ledger','unreconciled','movements','reconciliations'],sale:sourceReports,purchase:sourceReports };
  /** @param {string} key */
  const isParty = key => key==='ar'||key==='ap';
  /** @param {string} key */
  const isSource = key => key==='sale'||key==='purchase';
  /** @param {unknown} value @returns {value is string} */
  const id = value => typeof value==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value);
  /** @param {unknown} value @returns {value is string} */
  const date = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value>='0001-01-01' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  /** @param {unknown} value @returns {value is string} */
  const decimal = value => typeof value==='string' && /^-?\d{1,11}(\.\d{1,3})?$/.test(value);
  /** @param {unknown} value @returns {value is string} */
  const positive = value => decimal(value) && !value.startsWith('-') && /[1-9]/.test(value);
  /** @param {unknown} value @returns {value is string} */
  const reference = value => typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/.test(value);
  /** @param {unknown} value @returns {value is string} */
  const txt = value => typeof value==='string' && Boolean(value.trim()) && value.length<=2000;
  /** @param {string} key @param {string} view @param {ReadFilters} [options] */
  function readPath(key, view, { subject,from,to,asOf,cursor,sourceType,sourceId }={}) {
    if (!Object.hasOwn(modules,key)) return null;
    const meta = modules[key];
    let path = meta.base+'/'+view;
    const query = new URLSearchParams();
    if (view==='source') {
      if (isSource(key) || !/^[a-z][a-z0-9-]{0,39}$/.test(sourceType ?? '') || !txt(sourceId) || sourceId.length>160) return null;
      return meta.base+'/sources/'+encodeURIComponent(sourceType ?? '')+'/'+encodeURIComponent(sourceId);
    }
    if (!reports[key].includes(view) && !(isParty(key)||isSource(key)?view==='workflow':view==='movement'||view==='bankDetail')) return null;
    if (view==='statement') {
      if (!id(subject)) return null;
      path = meta.base+'/'+meta.directory+'/'+encodeURIComponent(subject)+'/statement';
    }
    if (['invoice','workflow','movement','bankDetail'].includes(view)) {
      if (!id(subject)) return null;
      const routes = /** @type {Record<string,string>} */ ({invoice:'invoices',workflow:'workflows',movement:'movements',bankDetail:'reconciliations'});
      const collection = routes[view];
      path = meta.base+'/'+collection+'/'+encodeURIComponent(subject);
    }
    if (key==='cash' && ['ledger','unreconciled'].includes(view)) {
      if (!id(subject)) return null;
      path = meta.base+'/accounts/'+encodeURIComponent(subject)+'/'+view;
    }
    if (view==='statement'||view==='ledger'||(view==='reconciliation'&&isSource(key))) {
      if (!date(from)||!date(to)||from>to) return null;
      query.set('from',from);query.set('to',to);
    }
    if (['aging','legacy','unreconciled','mappings'].includes(view)||(view==='reconciliation'&&isParty(key))) {
      if (!date(asOf)) return null;
      query.set('asOf',asOf);
    }
    if (subject && ((isParty(key)&&['aging','legacy'].includes(view)) || view==='reconciliations')) {
      if (!id(subject)) return null;
      query.set(view==='reconciliations'?'mappingId':meta.party ?? '',subject);
    }
    if (cursor && ['workflows','movements','ledger'].includes(view)) query.set('cursor',cursor);
    return path+(query.size?'?'+query:'');
  }

  /** @type {Record<string,string[]>} */
  const creditKinds = {ar:['credit-note','credit-adjustment'],ap:['debit-note','debit-adjustment']};
  /** @type {Record<string,string[]>} */
  const debitKinds = {ar:['invoice','debit-adjustment'],ap:['invoice','credit-adjustment']};
  const cashKinds = ['deposit','withdrawal','transfer','expense-payment','payroll-payment','owner-withdrawal','employee-advance'];
  /** @type {Record<string,string[]>} */
  const sourceKinds = {'expense-payment':['expense'],'payroll-payment':['salary-payment'],transfer:['internal-transfer'],withdrawal:['withdrawal'],'owner-withdrawal':['withdrawal']};
  /** @param {{kind?:string,snapshot?:{operationalFingerprint?:Record<string,string>},allocations?:{invoiceId:string}[]}} row @param {string} key @param {string} sourceId @param {{arDocumentId?:string,apDocumentId?:string}|null} original */
  function linkedSettlement(row,key,sourceId,original) {
    if (row?.kind!=='payment' || !original || !id(sourceId) || !isSource(key)) return false;
    const fp = row.snapshot?.operationalFingerprint;
    if (fp) return fp[modules[key].source ?? '']===sourceId;
    const documentId = original[key==='sale'?'arDocumentId':'apDocumentId'];
    return Boolean(id(documentId) && row.allocations?.some(item=>item.invoiceId===documentId));
  }
  /** @param {Allocation[]|undefined} rows */
  function allocationRows(rows) {
    if (!Array.isArray(rows)||!rows.length||rows.length>100) return null;
    const seen = new Set();
    for (const row of rows) {
      if (!id(row.invoiceId)||!positive(row.amount)||seen.has(row.invoiceId)) return null;
      seen.add(row.invoiceId);
    }
    return rows.map(({invoiceId,amount})=>({invoiceId,amount}));
  }
  /** @param {string} key @param {string} action @param {Mutation} data */
  function writeRequest(key, action, data) {
    if (!Object.hasOwn(modules,key)) return null;
    const {base,party='',source=''} = modules[key];
    /** @param {string[]} keys */
    const pick = keys => Object.fromEntries(keys.filter(k=>data[k]!==undefined&&data[k]!=='').map(k=>[k,data[k]]));
    /** @param {string} suffix @param {Record<string,unknown>} body */
    const send = (suffix,body,method='POST') => ({method,path:base+'/'+suffix,body});
    /** @param {string[]} keys @param {(value:unknown)=>boolean} check */
    const ok = (keys,check) => keys.every(k=>check(data[k]));
    const rev = typeof data.revision==='number'&&Number.isInteger(data.revision)&&data.revision>0;
    if (action==='configure') {
      const keys = isParty(key)?['accountId']:key==='sale'?['revenueAccountId','discountAccountId','returnsAccountId','receivableAccountId']:['acquisitionAccountId','discountAccountId','returnsAccountId','payableAccountId'];
      if (key==='cash'||!ok(keys,id)||!txt(data.reason)||(key==='purchase'&&!['expense','inventory-clearing'].includes(data.acquisitionTreatment ?? ''))) return null;
      return send('configuration',pick([...keys,'reason',...(key==='purchase'?['acquisitionTreatment']:[])]),'PUT');
    }
    if (isParty(key)) {
      if (action==='adjust') {
        if (![...creditKinds[key],...debitKinds[key].filter(kind=>kind!=='invoice')].includes(data.kind ?? '')||!ok([party,'counterAccountId'],id)||
            !positive(data.amount)||!date(data.postingDate)||!reference(data.reference)||!txt(data.description)||(data.dueDate&&!date(data.dueDate))) return null;
        const note = data.kind?.endsWith('-note');
        return send(note?(key==='ar'?'credit-notes':'debit-notes'):'adjustments',pick([party,'counterAccountId','reference','amount','postingDate','description',
          ...(!note?['kind']:[]),...(debitKinds[key].includes(data.kind ?? '')?['dueDate']:[])]));
      }
      if (action==='allocate') {
        const credit = key==='ar'?'creditDocumentId':'paymentDocumentId';
        const allocations = allocationRows(data.allocations);
        if (!id(data[credit])||!date(data.date)||!reference(data.reference)||!txt(data.reason)||!allocations) return null;
        return send('allocations',{...pick([credit,'date','reason','reference']),allocations});
      }
      if (action==='adopt' && id(data.journalId)&&txt(data.reason)) return send('references',pick(['journalId','reason']));
      if (action==='documentReverse' && data.kind!=='payment' && id(data.id)&&date(data.postingDate)&&txt(data.reason)) {
        return send('documents/'+data.id+'/reverse',pick(['postingDate','reason']));
      }
    }
    if (key==='cash') {
      if (action==='map' && ok(['bankAccountId','ledgerAccountId'],id)&&txt(data.reason)) return send('mappings',{...pick(['bankAccountId','ledgerAccountId','reason']),allowNegative:data.allowNegative===true});
      if (action==='movement') {
        const counterpart = data.kind==='transfer'?'destinationMappingId':'counterAccountId';
        if (!cashKinds.includes(data.kind ?? '')||!ok(['mappingId',counterpart],id)||!date(data.postingDate)||!txt(data.description)) return null;
        if (data.kind==='transfer'&&data.mappingId===data.destinationMappingId) return null;
        const employee = data.kind==='employee-advance'?['employeeReference','employeeName']:[];
        if (!ok(employee,txt)) return null;
        const fields = pick(['kind','mappingId',counterpart,'postingDate','description',...employee]);
        if (data.sourceId) {
          if (!sourceKinds[data.kind ?? '']?.includes(data.sourceType ?? '')||!id(data.sourceId)) return null;
          return send('movements',{...fields,source:{type:data.sourceType,id:data.sourceId}});
        }
        if (!reference(data.reference)||!positive(data.amount)) return null;
        return send('movements',{...fields,...pick(['reference','amount'])});
      }
      if (action==='reconcile') {
        const {lines} = data;
        if (!id(data.mappingId)||!reference(data.code)||!txt(data.statementReference)||!txt(data.reason)||
            !ok(['startDate','endDate'],date)||(data.startDate ?? '')>(data.endDate ?? '')||!ok(['openingBalance','closingBalance'],decimal)||
            !Array.isArray(lines)||lines.length>500) return null;
        const refs = new Set();
        for (const row of lines) {
          if (!reference(row.externalId)||refs.has(row.externalId.toUpperCase())||!date(row.date)||row.date<(data.startDate ?? '')||row.date>(data.endDate ?? '')||
              !decimal(row.amount)||!/[1-9]/.test(row.amount)||!txt(row.reference)) return null;
          refs.add(row.externalId.toUpperCase());
        }
        return send('reconciliations',{...pick(['mappingId','code','statementReference','startDate','endDate','openingBalance','closingBalance','reason']),
          lines:lines.map(({externalId,date,amount,reference})=>({externalId,date,amount,reference}))});
      }
      if (action==='match'&&ok(['id','statementLineId','journalLineId'],id)&&txt(data.reason)) return send('reconciliations/'+data.id+'/matches',pick(['statementLineId','journalLineId','reason']));
      if (['complete','voidReconciliation'].includes(action)&&id(data.id)&&rev&&txt(data.reason)) return send('reconciliations/'+data.id+'/'+(action==='complete'?'complete':'void'),{expectedRevision:data.revision,...pick(['reason',...(action==='complete'?['duplicateReviewReason']:[])])});
      if (action==='movementReverse'&&id(data.journalEntryId)&&date(data.postingDate)&&txt(data.reason)) return send('journals/'+data.journalEntryId+'/reverse',pick(['postingDate','reason']));
    }
    if (isSource(key)&&action==='recognize') {
      const kinds = key==='sale'?['invoice','return','credit-note']:['invoice','return','debit-note'];
      if (!kinds.includes(data.kind ?? '')||!['credit','cash'].includes(data.mode ?? '')||!id(data[source])||!date(data.recognitionDate)||!txt(data.description)) return null;
      const baseFields = [source,'mode','recognitionDate','description'];
      const cash = data.mode==='cash', invoice = data.kind==='invoice';
      if (cash && (!id(data.mappingId)||(!invoice&&key==='purchase'))) return null;
      if (invoice) {
        const cashReference = key==='sale'?'cashReceiptReference':'cashPaymentReference';
        if (cash&&!reference(data[cashReference])) return null;
        if (!cash&&key==='purchase'&&!date(data.dueDate)) return null;
        if (data.discountAmount && (!decimal(data.discountAmount)||data.discountAmount.startsWith('-'))) return null;
        return send('invoices',pick([...baseFields,'discountAmount','legacyReviewReason',...(cash?['mappingId',cashReference]:key==='purchase'?['dueDate']:[])]));
      }
      if (!positive(data.amount)||!reference(data.reference)) return null;
      return send(data.kind==='return'?'returns':data.kind+'s',pick([...baseFields,'reference','amount',...(cash?['mappingId']:[])]));
    }
    if ((isSource(key)||key==='cash')&&action==='payment') {
      const owner = data.paymentSide==='ap'?'ap':'ar';
      if (!id(data.mappingId)||!date(data.postingDate)||!txt(data.description)) return null;
      const suffix = isSource(key) && id(data[source])?'invoices/'+String(data[source])+'/payments':key==='cash'?(owner==='ar'?'customer-receipts':'supplier-payments'):null;
      if (!suffix) return null;
      if (data.legacyPaymentId) return isSource(key)&&id(data.legacyPaymentId)?send(suffix,pick(['mappingId','postingDate','description','legacyPaymentId'])):null;
      if (!positive(data.amount)||!reference(data.reference)||(key==='cash'&&!id(data[modules[owner].party ?? '']))) return null;
      return send(suffix,pick(['mappingId','postingDate','description','reference','amount',...(key==='cash'?[modules[owner].party ?? '']:[])]));
    }
    if (action==='settlementTransition') {
      if (!id(data.id)||!['approve','post','void','reverse'].includes(data.transition ?? '')||(!isSource(key)&&key!=='cash')) return null;
      if (data.transition==='reverse') return isSource(key)&&date(data.postingDate)&&txt(data.reason)
        ?send('payments/'+data.id+'/reverse',pick(['postingDate','reason'])):null;
      if (!rev||(data.transition!=='post'&&!txt(data.reason))) return null;
      const group = isSource(key)?'payments':data.paymentSide==='ap'?'supplier-payments':'customer-receipts';
      return send(group+'/'+data.id+'/'+data.transition,{expectedRevision:data.revision,...(data.transition==='post'?{}:pick(['reason']))});
    }
    if (!['approve','post','void','reverse'].includes(action)||!id(data.id)||!rev||(action!=='post'&&!txt(data.reason))) return null;
    if (isParty(key)&&data.kind==='payment') return null;
    if (action==='reverse'&&(!isSource(key)||!date(data.recognitionDate))) return null;
    return send((key==='cash'?'movements':'workflows')+'/'+data.id+'/'+action,{expectedRevision:data.revision,
      ...(action==='post'?{}:pick(['reason',...(action==='reverse'?['recognitionDate']:[])]))});
  }

  const accountantActions = new Set(['adjust','allocate','movement','reconcile','match','recognize','payment','post']);
  /** @param {string|null} role @param {Policy|null} status @param {string[]} requirements @param {boolean} adminOnly */
  function allowed(role,status,requirements,adminOnly) {
    if (!(role==='Admin'||(role==='Accountant'&&!adminOnly))||!status?.registry||
        (status.activePolicy!==null&&!Array.isArray(status.activePolicy?.denials))) return false;
    return requirements.every(permission=>status.registry[permission]?.includes(role)&&
      !status.activePolicy?.denials.some(row=>row.role===role&&row.permission===permission));
  }
  return {modules,reports,isParty,isSource,id,date,decimal,positive,creditKinds,debitKinds,cashKinds,sourceKinds,linkedSettlement,readPath,writeRequest,allowed,accountantActions};
});
