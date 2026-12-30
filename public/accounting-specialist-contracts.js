(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, { AccountingSpecialistContracts: api });
})(globalThis, function () {
  'use strict';

  /** @typedef {{route:string,filters:string[],parent?:string}} View */
  /** @typedef {{[field:string]:string|number|boolean|undefined}} Inputs */
  /** @typedef {{key:string,scope:string,base:string,views:Record<string,View>}} Area */
  /** @typedef {{route:string,permission:string,fields:string[],method?:string}} Action */
  /** @param {string} route @param {string} [filters] @param {string} [parent] @returns {View} */
  const view = (route, filters = '', parent) => ({ route, filters: filters.split(' ').filter(Boolean), parent });
  /** @type {Record<string,Area>} */
  const areas = {
    inventory: { key:'inventory', scope:'inventory', base:'/api/inventory-accounting', views:{
      valuation:view('valuation','asOf'), ledger:view('ledger','medicineId from to cursor'),
      reconciliation:view('reconciliation','asOf'), stockEvents:view('stock-events','medicineId cursor'),
      workflows:view('workflows','cursor'), configuration:view('configuration'), workflow:view('workflows/:id','','workflows'),
    }},
    assets: { key:'assets', scope:'fixed-assets', base:'/api/fixed-assets', views:{
      register:view('assets','asOf categoryId cursor'), categories:view('categories','cursor'),
      workflows:view('workflows','assetId cursor'), reconciliation:view('reconciliation','asOf'),
      asset:view('assets/:id','asOf','register'), depreciationSchedule:view('assets/:id/schedule','asOf cursor','asset'),
      assetEvents:view('assets/:id/events','cursor','asset'), workflow:view('workflows/:id','','workflows'),
    }},
    expenses: { key:'expenses', scope:'expenses-revenue', base:'/api/expenses-revenue', views:{
      documents:view('documents','asOf kind classificationId cursor'), subledger:view('subledger','asOf kind classificationId cursor'),
      classifications:view('classifications','kind cursor'), workflows:view('workflows','documentId cursor'),
      reconciliation:view('reconciliation','asOf kind classificationId'), document:view('documents/:id','asOf','documents'),
      recognitionSchedule:view('documents/:id/schedule','asOf cursor','document'),
      documentEvents:view('documents/:id/events','cursor','document'), workflow:view('workflows/:id','','workflows'),
    }},
    tax: { key:'tax', scope:'tax-currencies', base:'/api/tax-currencies', views:{
      documents:view('documents','asOf currencyCode kind cursor'), configuration:view('configuration'),
      currencies:view('currencies'), exchangeRates:view('exchange-rates','currencyCode asOf cursor'),
      taxCodes:view('tax-codes','cursor'), taxRates:view('tax-rates','taxCodeId asOf cursor'),
      quote:view('quote','currencyCode exchangeRateId taxRateId date taxMode recoverablePpm amount'),
      taxReport:view('tax-report','from to taxCodeId cursor'), fxReport:view('fx-report','asOf cursor'),
      reconciliation:view('reconciliation','asOf'), workflows:view('workflows','documentId cursor'),
      document:view('documents/:id','asOf','documents'), documentEvents:view('documents/:id/events','cursor','document'),
      workflow:view('workflows/:id','','workflows'),
    }},
  };
  /** @param {unknown} value @returns {value is string} */
  const id = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value);
  /** @param {unknown} value @returns {value is string} */
  const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '0001-01-01' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  /** @param {unknown} value */
  const currency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
  /** @param {unknown} value @param {number} [scale] */
  const exact = (value, scale = 3) => typeof value === 'string' && new RegExp('^\\d{1,' + (scale===3?11:12) + '}(\\.\\d{1,' + scale + '})?$').test(value);
  /** @param {unknown} value @param {number} bound */
  const unsigned = (value, bound) => /^(0|[1-9]\d*)$/.test(String(value)) && Number(value) <= bound;
  const dateFields = new Set(['from','to','asOf','date','postingDate','effectiveDate','inServiceDate','sourceDate']);
  /** @param {string} areaKey @param {string} viewKey @param {Inputs} input */
  function readPath(areaKey, viewKey, input) {
    const area = Object.hasOwn(areas,areaKey) ? areas[areaKey] : null;
    const config = area && Object.hasOwn(area.views,viewKey) ? area.views[viewKey] : null;
    if (!area || !config) return null;
    const { route, filters } = config;
    if (route.includes(':id') && !id(input.id)) return null;
    if (viewKey === 'ledger' && (!id(input.medicineId) || !day(input.from) || !day(input.to))) return null;
    if (viewKey === 'stockEvents' && !id(input.medicineId)) return null;
    if (viewKey === 'taxReport' && (!day(input.from) || !day(input.to))) return null;
    if (input.from && input.to && String(input.from) > String(input.to)) return null;
    if (areaKey === 'inventory' && filters.includes('asOf') && !day(input.asOf)) return null;
    if (viewKey === 'quote' &&
        (!currency(input.currencyCode) || !id(input.taxRateId) || !day(input.date) || !enums.taxMode.includes(String(input.taxMode)) ||
        !unsigned(input.recoverablePpm,1000000) || !exact(input.amount,6) || !/[1-9]/.test(String(input.amount)) ||
        (input.currencyCode === 'LYD' ? Boolean(input.exchangeRateId) : !id(input.exchangeRateId)))) return null;
    const query = new URLSearchParams();
    for (const key of filters) {
      const value = input[key];
      if (value === undefined || value === '') continue;
      if (dateFields.has(key) && !day(value) || key.endsWith('Id') && !id(value) ||
          key === 'currencyCode' && !currency(value)) return null;
      query.set(key,String(value));
    }
    return area.base + '/' + route.replace(':id',encodeURIComponent(String(input.id ?? ''))) + (query.size ? '?' + query : '');
  }

  /** @param {string} route @param {string} permission @param {string} fields @param {string} [method] @returns {Action} */
  const action = (route,permission,fields,method) => ({route,permission,fields:fields.split(' ').filter(Boolean),method});
  const workflow = 'postingDate reference';
  const source = 'sourceReference sourceDate partyReference description';
  const assetAccounts = 'costAccountId accumulatedAccountId expenseAccountId gainAccountId lossAccountId';
  const inventoryEvidence = 'postingDate evidenceReason expiryReviewReason?';
  /** @type {Record<string,Record<string,Action>>} */
  const actions = {
    inventory:{
      inventoryPolicy:action('configuration','configure','effectiveDate inventoryAccountId cogsAccountId writeoffAccountId adjustmentAccountId varianceAccountId openingAccountId reason','PUT'),
      opening:action('movements','opening',inventoryEvidence+' medicineId amount journalId? reference?'),
      receipt:action('movements','draft',inventoryEvidence+' purchaseId'),
      issue:action('movements','draft',inventoryEvidence+' saleId'),
      'sales-return':action('movements','draft',inventoryEvidence+' noteWorkflowId disposition returns'),
      'purchase-return':action('movements','draft',inventoryEvidence+' noteWorkflowId? reference? returns'),
      'adjustment-in':action('movements','draft',inventoryEvidence+' medicineId reference quantity'),
      'adjustment-out':action('movements','draft',inventoryEvidence+' medicineId reference quantity'),
      'write-off':action('movements','draft',inventoryEvidence+' medicineId reference quantity'),
      'value-in':action('movements','draft',inventoryEvidence+' medicineId reference amount'),
      'value-out':action('movements','draft',inventoryEvidence+' medicineId reference amount'),
    },
    assets:{
      createCategory:action('categories','configure','code name '+assetAccounts+' reason'),
      registerAsset:action('assets','draft','code name categoryId purchaseWorkflowId residualValue usefulLifeMonths method annualRateBps? inServiceDate location custodianReference reason'),
      capitalize:action('workflows','draft',workflow),
      depreciation:action('workflows','draft',workflow+' number'),
      transfer:action('workflows','draft',workflow+' categoryId location custodianReference'),
      disposal:action('workflows','draft',workflow+' proceeds proceedsAccountId?'),
    },
    expenses:{
      classify:action('classifications','configure','code name kind recognitionAccountId accruedAccountId deferralAccountId reason'),
      'paid-expense':action('documents','draft','classificationId expenseId evidence'),
      accrual:action('documents','draft','classificationId '+source+' amount evidence'),
      prepaid:action('documents','draft','classificationId '+source+' amount allocations evidence'),
      deferred:action('documents','draft','classificationId '+source+' amount allocations evidence'),
      recurring:action('documents','draft','classificationId '+source+' periodIds periodAmount evidence'),
      adopt:action('workflows','draft',workflow),
      allocate:action('workflows','draft',workflow+' number'),
      recognize:action('workflows','draft',workflow+' number?'),
      fund:action('workflows','draft',workflow+' amount mappingId paymentReference'),
      settle:action('workflows','draft',workflow+' amount mappingId paymentReference'),
    },
    tax:{
      taxPolicy:action('configuration','configure','receivableAccountId payableAccountId gainAccountId lossAccountId reason','PUT'),
      createCurrency:action('currencies','configure','currencyCode name precision reason'),
      createExchangeRate:action('exchange-rates','configure','currencyCode date rate reference evidence'),
      createTaxCode:action('tax-codes','configure','code name jurisdiction outputAccountId inputAccountId reason'),
      createTaxRate:action('tax-rates','configure','taxCodeId effectiveDate ratePpm treatment reference evidence'),
      taxExternal:action('documents','draft','kind '+source+' currencyCode exchangeRateId? taxRateId taxMode recoverablePpm foreignAmount resultAccountId evidence'),
      taxAdopt:action('documents','draft','kind approvedSourceId taxRateId recoverablePpm evidence'),
      taxReturnExternal:action('documents','draft',source+' foreignAmount resultAccountId? evidence'),
      taxReturnAdopt:action('documents','draft','approvedSourceId evidence'),
      recognize:action('workflows','draft',workflow),
      settle:action('workflows','draft',workflow+' foreignAmount mappingId paymentReference exchangeRateId?'),
      revalue:action('workflows','draft',workflow+' exchangeRateId'),
      cancelDocument:action('documents/:id/void','void','reason'),
    },
  };
  /** @type {Record<string,string[]>} */
  const enums = {
    kind:['expense','revenue'], method:['straight-line','reducing-balance'], disposition:['restock','write-off'],
    taxMode:['inclusive','exclusive'], treatment:['standard','zero','exempt','out-of-scope'],
  };
  const taxKinds = ['sale','purchase','expense'];
  /** @type {Record<string,number>} */
  const integerLimits = {quantity:2147483647,number:1200,usefulLifeMonths:1200,annualRateBps:10000,precision:6,ratePpm:1000000,recoverablePpm:1000000};
  const amountFields = new Set(['amount','residualValue','proceeds','periodAmount','foreignAmount','rate']);
  /** @type {Record<string,Action>} */
  const transitions = {
    approve:action('workflows/:id/approve','approve','reason'), post:action('workflows/:id/post','post',''),
    void:action('workflows/:id/void','void','reason'), reverse:action('workflows/:id/reverse','reverse','postingDate reason'),
  };
  /** @param {string} area @param {string} name */
  function specification(area,name) {
    if (!Object.hasOwn(actions,area)) return null;
    return Object.hasOwn(actions[area],name) ? actions[area][name] : Object.hasOwn(transitions,name) ? transitions[name] : null;
  }
  /** @param {string} key @param {string} value */
  function fieldValue(key,value) {
    if (key.endsWith('Id')) return id(value) ? value : null;
    if (dateFields.has(key)) return day(value) ? value : null;
    if (key === 'currencyCode') return currency(value) ? value : null;
    if (Object.hasOwn(integerLimits,key)) {
      return unsigned(value,integerLimits[key]) && (Number(value)>0 || ['precision','ratePpm','recoverablePpm'].includes(key)) ? Number(value) : null;
    }
    if (amountFields.has(key)) {
      const zeroAllowed=['amount','residualValue','proceeds'].includes(key);
      return exact(value,key==='rate'?12:key==='foreignAmount'?6:3)&&(zeroAllowed||/[1-9]/.test(value)) ? value : null;
    }
    if (['reference','sourceReference','paymentReference','code'].includes(key)) return /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/.test(value) ? value.toUpperCase() : null;
    if (Object.hasOwn(enums,key)) return (key==='kind'?[...enums.kind,...taxKinds]:enums[key]).includes(value) ? value : null;
    return value.length<=2000 ? value : null;
  }
  /** @param {string} key @param {string} value */
  function parseRows(key,value) {
    const lines = value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    if (!lines.length || lines.length > (key==='returns'?100:1200)) return null;
    const ids = new Set();
    const result = [];
    for (const line of lines) {
      const [record, amount, extra] = line.split(/\s+/);
      if (extra || !id(record) || ids.has(record)) return null;
      ids.add(record);
      if (key==='periodIds' && !amount) result.push(record);
      else if (key==='allocations' && exact(amount) && /[1-9]/.test(amount)) result.push({periodId:record,amount});
      else if (key==='returns' && unsigned(amount,2147483647) && Number(amount)>0) result.push({movementId:record,quantity:Number(amount)});
      else return null;
    }
    return result;
  }
  /** @param {string} area @param {string} name @param {Inputs} input @param {{id?:string,revision?:number,mode?:string,kind?:string,sourceKind?:string,sourceId?:string}} [context] */
  function writeRequest(area,name,input,context={}) {
    const spec = specification(area,name);
    if (!spec || spec.route.includes(':id')&&!id(context.id)) return null;
    /** @type {Record<string,unknown>} */
    const body = {};
    for (const field of spec.fields) {
      const key = field.replace(/\?$/,'');
      const value = String(input[key] ?? '').trim();
      if (!value && (field.endsWith('?') || name==='taxExternal' && key==='exchangeRateId' && input.currencyCode==='LYD')) continue;
      if (!value) return null;
      const parsed = ['allocations','periodIds','returns'].includes(key) ? parseRows(key,value) : fieldValue(key,value);
      if (parsed === null) return null;
      body[key] = parsed;
    }
    if (context.sourceId) {
      const identityField=area==='inventory'?(name==='issue'?'saleId':name==='receipt'?'purchaseId':'medicineId'):'expenseId';
      if (body[identityField]!==context.sourceId) return null;
    }
    if (Object.hasOwn(transitions,name) || name==='cancelDocument') {
      const min = name==='cancelDocument'?0:1;
      if (typeof context.revision!=='number' || !Number.isInteger(context.revision) || context.revision<min || context.revision>2147483647) return null;
      body[name==='cancelDocument'?'expectedVersion':'expectedRevision']=context.revision;
    } else if (area==='inventory') {
      if (name==='inventoryPolicy') body.method='recorded-transaction-cost';
      else body.kind=name;
      if (name==='opening' && body.postingDate!==new Date().toISOString().slice(0,10)) return null;
      if (name==='purchase-return' && !body.noteWorkflowId&&!body.reference) return null;
    } else if (area==='assets') {
      if (name==='registerAsset') {
        if ((body.method==='reducing-balance')!==('annualRateBps' in body)) return null;
        body.convention='monthly-full-month';
      }
      if (spec.route==='workflows') {
        if (!id(context.id)) return null;
        Object.assign(body,{kind:name,assetId:context.id});
      }
    } else if (area==='expenses') {
      if (spec.route==='documents') {
        body.mode=name;
        if (name!=='paid-expense') {
          if (!enums.kind.includes(context.sourceKind ?? '')) return null;
          if (['prepaid','recurring'].includes(name)&&context.sourceKind!=='expense' || name==='deferred'&&context.sourceKind!=='revenue') return null;
          setExternalSource(body,'external-'+context.sourceKind);
        }
      }
      if (spec.route==='workflows') {
        if (!id(context.id)) return null;
        const installment = name==='allocate' || name==='recognize'&&context.mode==='recurring';
        if ((name==='recognize'||name==='allocate') && installment!==('number' in body)) return null;
        Object.assign(body,{kind:name,documentId:context.id});
      }
    } else if (area==='tax') {
      if (name==='taxPolicy') Object.assign(body,{baseCurrency:'LYD',precision:3});
      if (name==='createCurrency') { body.code=body.currencyCode; delete body.currencyCode; }
      if (name==='taxExternal'||name==='taxAdopt') {
        if (!taxKinds.includes(String(body.kind)) || body.kind==='sale'&&body.recoverablePpm!==0) return null;
        body.mode=name==='taxExternal'?'external':'adopt';
        if (name==='taxExternal') {
          if ((body.currencyCode!=='LYD')!==('exchangeRateId' in body)) return null;
          setExternalSource(body,'external-'+body.kind);
        } else {
          Object.assign(body,{currencyCode:'LYD',taxMode:'inclusive',source:{type:body.kind,id:body.approvedSourceId}});
          delete body.approvedSourceId;
        }
      }
      if (name==='taxReturnExternal'||name==='taxReturnAdopt') {
        if (!id(context.id)||!taxKinds.includes(context.kind ?? '') || context.mode!==(name==='taxReturnAdopt'?'adopt':'external')) return null;
        body.originalId=context.id;
        if (name==='taxReturnExternal') setExternalSource(body,'external-'+context.kind+'-return');
        else {
          body.source={type:context.kind+'-return',id:body.approvedSourceId};
          delete body.approvedSourceId;
        }
      }
      if (spec.route==='workflows') {
        if (!id(context.id)) return null;
        Object.assign(body,{kind:name,documentId:context.id});
      }
    }
    return {path:areas[area].base+'/'+spec.route.replace(':id',encodeURIComponent(context.id ?? '')),method:spec.method ?? 'POST',body};
  }
  /** @param {Record<string,unknown>} body @param {string} type */
  function setExternalSource(body,type) {
    body.source = {type,reference:body.sourceReference,date:body.sourceDate,partyReference:body.partyReference,description:body.description};
    for (const field of ['sourceReference','sourceDate','partyReference','description']) delete body[field];
  }

  /** @param {string} area @param {string} name @param {string|null} role @param {{registry?:Record<string,string[]>,activePolicy?:null|{denials?:{role:string,permission:string}[]}}|null} policy */
  function canWrite(area,name,role,policy) {
    const spec=specification(area,name);
    if (!spec || !role || !policy?.registry || policy.activePolicy!==null&&!Array.isArray(policy.activePolicy?.denials)) return false;
    const scope=areas[area].scope;
    const permissions=[scope+'.'+spec.permission];
    // Opening demands both the ordinary inventory draft right and its specific policy right.
    if (name==='opening') permissions.push(scope+'.draft');
    return permissions.every(permission=>policy.registry?.[permission]?.includes(role) &&
      !policy.activePolicy?.denials?.some(denial=>denial.role===role && denial.permission===permission));
  }

  return {areas,actions,transitions,enums,taxKinds,dateFields,amountFields,integerLimits,id,day,readPath,specification,writeRequest,canWrite};
});
