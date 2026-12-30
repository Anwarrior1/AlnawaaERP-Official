(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./accounting-workspace'),require('./localization'));
  else root.AccountingJournals=factory(root.AccountingWorkspace,root.AlnawaaI18n);
})(typeof globalThis!=='undefined'?globalThis:this,function(foundation,i18n){
  'use strict';
  const {createRequestScope,createPaginationState,formatAccountingAmount}=foundation;
  function validateJournal(journal,detail=false){
    const exact=value=>{if(typeof value!=='string'||!/^\d+\.\d{3}$/.test(value))throw Error('Invalid journal amount');};
    if(!journal||typeof journal.id!=='string'||!['draft','posted'].includes(journal.status)||!['draft','posted','reversed'].includes(journal.state)||!/^\d{4}-\d{2}-\d{2}/.test(journal.postingDate)||!journal.totals||typeof journal.totals.balanced!=='boolean')throw Error('Invalid journal response');
    exact(journal.totals.debit);exact(journal.totals.credit);
    if(detail){if(!Array.isArray(journal.lines))throw Error('Missing journal lines');for(const line of journal.lines){exact(line.debit);exact(line.credit);}}
    return journal;
  }
  function createJournalController({request,onChange,onBackLedger=()=>{}}){
    const scopes={list:createRequestScope(),detail:createRequestScope()},pages=createPaginationState();
    let session=null,active=false,selectedId='',origin='list',list={phase:'idle'},detail={phase:'idle'};
    const emit=()=>onChange({list,detail,selectedId,origin,previous:pages.hasPrevious()});
    const failed=error=>[401,403].includes(error.statusCode)?'forbidden':error.statusCode===404?'missing':error.statusCode===503?'unavailable':[400,409].includes(error.statusCode)?'cursor':'error';
    async function load(kind){
      if(!active||!session||(kind==='detail'&&!selectedId))return;
      const token=scopes[kind].begin(),id=selectedId;
      if(kind==='list')list={phase:'loading'};else detail={phase:'loading'};emit();
      const url=kind==='detail'?'/api/journals/'+encodeURIComponent(id):'/api/journals'+(pages.cursor()?'?'+new URLSearchParams({cursor:pages.cursor()}):'');
      try{
        const data=await request(url,{signal:token.signal});if(!token.current())return;
        if(kind==='detail'){
          validateJournal(data.journal,true);if(data.journal.id!==id||!Array.isArray(data.events))throw Error('Mismatched journal detail');detail={phase:'ready',data};
        }else{
          if(!Array.isArray(data.journals)||data.journals.length>100||!(data.nextCursor===null||typeof data.nextCursor==='string'))throw Error('Invalid journal page');
          data.journals.forEach(journal=>validateJournal(journal));list={phase:'ready',data};
        }
        emit();
      }catch(error){
        if(!token.current())return;const phase=failed(error);
        if(phase==='forbidden'){scopes.list.cancel();scopes.detail.cancel();list={phase};detail={phase};}
        else if(kind==='list')list={phase};else detail={phase};emit();
      }
    }
    return {
      context(next){
        const changed=session!==next.session,opening=Boolean(next.active)&&!active;
        if(changed){scopes.list.cancel();scopes.detail.cancel();pages.clear();if(session!==null)selectedId='';origin=selectedId?origin:'list';list={phase:'idle'};detail={phase:'idle'};}
        session=next.session;active=Boolean(session&&next.active);pages.use({session,report:'journals'});
        if(!active){scopes.list.cancel();scopes.detail.cancel();list={phase:'idle'};detail={phase:'idle'};emit();}
        else if(changed||opening)load(selectedId?'detail':'list');
      },
      open(id,from){if(typeof id!=='string'||!id||id.length>160)return;selectedId=id;if(from)origin=from;scopes.detail.cancel();detail={phase:'idle'};emit();load('detail');},
      back(){scopes.detail.cancel();selectedId='';detail={phase:'idle'};const ledger=origin==='ledger'||origin==='subledger'||origin==='specialist'||origin==='financial'||origin==='automatic';origin='list';emit();if(ledger)onBackLedger();else if(list.phase!=='ready')load('list');},
      showList(){scopes.detail.cancel();selectedId='';origin='list';detail={phase:'idle'};emit();if(list.phase!=='ready'&&list.phase!=='loading')load('list');},
      page(forward){if(list.phase!=='ready')return;if(forward){if(!list.data.nextCursor)return;pages.next(list.data.nextCursor);}else if(pages.hasPrevious())pages.previous();else return;load('list');},
      retry(kind){if(kind==='list'&&['cursor','missing'].includes(list.phase))pages.clear();load(kind);},
    };
  }
  function mount({element,request,onBackLedger}){
    let locale='en',view={list:{phase:'idle'},detail:{phase:'idle'},selectedId:'',origin:'list',previous:false},pendingFocus=false,returnButton=null,listScroll=0,pagingFocus=null;
    const bindings=new Map(),find=id=>element.querySelector('#'+id),t=key=>i18n.t(key,{},locale);
    const translated=(node,key)=>{bindings.set(node,typeof key==='function'?key:()=>t(key));node.textContent=bindings.get(node)();return node;};
    function node(tag,value,classes){const result=document.createElement(tag);if(classes)result.className=classes;if(typeof value==='function')translated(result,value);else if(value!==undefined)result.textContent=String(value??'—');return result;}
    function label(tag,key,classes){return translated(node(tag,undefined,classes),key);}
    function data(value,direction='auto'){const result=node('bdi',value??'—');result.dir=direction;return result;}
    function amount(value){const el=translated(node('bdi',undefined,'accounting-amount'),()=>formatAccountingAmount(value,locale));el.dir='ltr';return el;}
    function refresh(){for(const [el,render] of bindings){if(!element.contains(el)){bindings.delete(el);continue;}const text=render();if(el.textContent!==text)el.textContent=text;}}
    function button(key,callback){const result=label('button',key,'mini-button');result.type='button';result.addEventListener('click',callback);return result;}
    function field(target,key,value,direction='auto'){
      if(value===null||value===undefined||value==='')return;const item=node('div');item.append(label('dt',key));const dd=node('dd');dd.append(data(value,direction));item.append(dd);target.append(item);
    }
    function snapshot(target,key,value){const disclosure=node('details',undefined,'journal-snapshot');disclosure.append(label('summary',key));
      if(value&&typeof value==='object'&&Object.keys(value).length){const pre=node('pre',JSON.stringify(value,null,2));pre.dir='auto';pre.tabIndex=0;disclosure.append(pre);}else disclosure.append(label('p','No snapshot supplied'));target.append(disclosure);
    }
    function open(id,origin,opener){if(opener)returnButton=opener;if(!view.selectedId)listScroll=find('journalListRegion').scrollLeft;pendingFocus=true;controller.open(id,origin);}
    function journalButton(journal){const result=button(()=>journal.journalNumber||t('Unnumbered draft'),event=>open(journal.id,'list',event.currentTarget));result.classList.add('accounting-account-link');result.id='journalOpen-'+journal.id;result.dir='ltr';return result;}
    function status(journal){return label('span',()=>t(journal.state),'journal-status journal-status-'+journal.state);}
    function totals(target,journal){const row=node('dl',undefined,'journal-totals');for(const [key,value] of [['Debit total',journal.totals.debit],['Credit total',journal.totals.credit]]){const item=node('div');item.append(label('dt',key));const dd=node('dd');dd.tabIndex=0;dd.append(amount(value));item.append(dd);row.append(item);}target.append(row,label('p',()=>t(journal.totals.balanced?'Debits equal credits':'Unbalanced draft'),'accounting-report-meta'));}
    // Trusted structure only; all API values are text nodes, never markup or URLs.
    element.innerHTML=`<section id="journalList" aria-labelledby="journalListHeading">
      <div class="accounting-report-heading"><h4 id="journalListHeading" tabindex="-1"></h4><button type="button" id="journalRefresh" class="mini-button"></button></div>
      <p id="journalScopeNote" class="accounting-report-meta"></p><p id="journalPagingNote" class="accounting-report-meta"></p>
      <p id="journalListStatus" role="status" aria-live="polite"></p><button type="button" id="journalListRetry" class="mini-button" hidden></button>
      <div id="journalListRegion" class="table-wrap accounting-report-table journal-table" role="region" aria-labelledby="journalListHeading" tabindex="0"><table id="journalListTable"><caption></caption><thead><tr></tr></thead><tbody id="journalRows"></tbody></table></div>
      <div class="button-row journal-pagination"><button type="button" id="journalPrevious" class="mini-button"></button><button type="button" id="journalNext" class="mini-button"></button></div>
      </section><section id="journalDetail" aria-labelledby="journalDetailHeading" hidden>
      <div class="accounting-report-heading"><h4 id="journalDetailHeading" tabindex="-1"></h4><button type="button" id="journalBack" class="mini-button"></button></div>
      <p id="journalDetailStatus" role="status" aria-live="polite"></p><button type="button" id="journalDetailRetry" class="mini-button" hidden></button><div id="journalDetailContent"></div></section>`;
    translated(find('journalListHeading'),'Journal Entries');translated(find('journalRefresh'),'Refresh journals');translated(find('journalListRetry'),'Retry');translated(find('journalDetailRetry'),'Retry');
    translated(find('journalScopeNote'),'The journal API lists all periods and statuses; the selected report period is retained.');translated(find('journalPagingNote'),'The API supports cursor pagination only. No search or period filters are applied.');
    translated(find('journalPrevious'),'Previous page');translated(find('journalNext'),'Next page');translated(find('journalDetailHeading'),'Journal details');translated(find('journalListTable').querySelector('caption'),'All journals');
    for(const key of ['Journal number','Posting date','Status','Description','Source reference','Debit total','Credit total']){const th=label('th',key);th.scope='col';find('journalListTable').querySelector('thead tr').append(th);}
    function message(kind,phase){
      if(phase==='idle'||phase==='ready')return '';
      if(phase==='loading')return t(kind==='list'?'Loading journal entries…':'Loading journal details…');
      if(phase==='forbidden')return t('You do not have permission to view journals.');
      if(phase==='unavailable')return t('Journals require an available PostgreSQL service.');
      if(phase==='missing')return t('Journal not found.');if(phase==='cursor')return t('The journal cursor is unavailable. Reload the first page.');
      return t(kind==='list'?'Journal entries could not be loaded.':'Journal details could not be loaded.');
    }
    function cell(tr,value){const td=node('td');if(value instanceof Node)td.append(value);else td.append(data(value));tr.append(td);return td;}
    function renderDetail(journal,events){
      const content=find('journalDetailContent');content.append(data(journal.journalNumber||journal.id,'ltr'),status(journal),node('p',journal.description));
      const meta=node('dl',undefined,'journal-metadata');for(const [key,value,dir] of [['Journal number',journal.journalNumber,'ltr'],['Posting date',journal.postingDate.slice(0,10),'ltr'],['Revision',journal.revision,'ltr'],['Created by',journal.createdByName],['Created at',journal.createdAt,'ltr'],['Updated by',journal.updatedByName],['Updated at',journal.updatedAt,'ltr'],['Posted by',journal.postedByName],['Posted at',journal.postedAt,'ltr']])field(meta,key,value,dir);content.append(meta);
      const relationships=node('div',undefined,'journal-relationships');
      for(const [key,id,reference] of [['Original journal',journal.originalJournalId,journal.originalJournalId],['Reversal journal',journal.reversal?.status==='posted'?journal.reversal.id:null,journal.reversal?.journalNumber]])if(id){const line=node('p'),link=button(()=>reference||id,()=>open(id));link.dir='ltr';line.append(label('span',()=>t(key)+': '),link);relationships.append(line);}
      if(journal.reversalReason){const reason=node('dl');field(reason,'Reversal reason',journal.reversalReason);relationships.append(reason);}content.append(relationships);
      const source=node('dl',undefined,'journal-metadata');field(source,'Source reference',journal.sourceType&&journal.sourceId?journal.sourceType+' / '+journal.sourceId:null,'ltr');if(!source.children.length)source.append(label('p','No source reference'));content.append(source);snapshot(content,journal.status==='posted'?'Immutable source snapshot':'Source snapshot',journal.sourceSnapshot);
      content.append(label('h5','Server journal totals'));totals(content,journal);content.append(label('h5','Journal lines'));const region=node('div',undefined,'table-wrap accounting-report-table journal-table');region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label',t('Journal lines'));region.dataset.journalLines='true';
      const table=node('table'),thead=node('thead'),heading=node('tr');for(const key of ['Account code','Account name','Narration','Debit','Credit','Account snapshot']){const th=label('th',key);th.scope='col';heading.append(th);}thead.append(heading);table.append(thead);const body=node('tbody');
      for(const line of journal.lines){const account=journal.status==='posted'?line.accountSnapshot:line.account;const tr=node('tr');cell(tr,data(account?.code??line.accountId,'ltr'));cell(tr,account?.name??'—');cell(tr,line.narration||'—');cell(tr,amount(line.debit));cell(tr,amount(line.credit));snapshot(cell(tr,''),'Account snapshot',line.accountSnapshot);body.append(tr);}table.append(body);region.append(table);content.append(region);
      if(events.length){const evidence=node('details',undefined,'journal-snapshot');evidence.append(label('summary','Lifecycle events'));for(const event of events){const item=node('section',undefined,'journal-event'),dl=node('dl',undefined,'journal-metadata');if(['draft-create','draft-delete','post','reverse','draft-edit','line-insert','line-update','line-delete'].includes(event.action)){const entry=node('div'),value=node('dd');entry.append(label('dt','Event'));value.append(label('span',event.action));entry.append(value);dl.append(entry);}else field(dl,'Event',event.action);field(dl,'Actor',event.actorName);field(dl,'Timestamp',event.at,'ltr');item.append(dl);snapshot(item,'Event snapshot',event.snapshot);evidence.append(item);}content.append(evidence);}else content.append(label('p','No lifecycle events returned.'));
    }
    function draw(next){
      const previous=view;view=next;find('journalList').hidden=Boolean(view.selectedId);find('journalDetail').hidden=!view.selectedId;
      translated(find('journalBack'),()=>t(view.origin==='ledger'?'Back to General Ledger':view.origin==='subledger'?'Back to posted subledgers':view.origin==='specialist'?'Back to inventory and specialist reports':view.origin==='financial'?'Back to financial statements':view.origin==='automatic'?'Back to automatic posting':'Back to journal list'));
      for(const kind of ['list','detail']){const cap=kind==='list'?'List':'Detail',part=view[kind];translated(find('journal'+cap+'Status'),()=>message(kind,part.phase));find('journal'+cap+'Retry').hidden=!['forbidden','unavailable','missing','cursor','error'].includes(part.phase);find('journal'+cap).setAttribute('aria-busy',String(part.phase==='loading'));}
      find('journalPrevious').disabled=view.list.phase!=='ready'||!view.previous;find('journalNext').disabled=view.list.phase!=='ready'||!view.list.data?.nextCursor;find('journalRefresh').disabled=view.list.phase==='loading';
      if(previous.list!==view.list){find('journalRows').replaceChildren();if(view.list.phase==='ready'){
        for(const journal of view.list.data.journals){const tr=node('tr');cell(tr,journalButton(journal));cell(tr,data(journal.postingDate.slice(0,10),'ltr'));const stateCell=cell(tr,status(journal));stateCell.append(label('small',journal.totals.balanced?'Debits equal credits':'Unbalanced draft','journal-balance-note'));cell(tr,journal.description);cell(tr,journal.sourceType&&journal.sourceId?data(journal.sourceType+' / '+journal.sourceId,'ltr'):label('span','No source reference'));cell(tr,amount(journal.totals.debit));cell(tr,amount(journal.totals.credit));find('journalRows').append(tr);}
        if(!view.list.data.journals.length){const tr=node('tr'),td=cell(tr,label('span','No journals on this page.'));td.colSpan=7;find('journalRows').append(tr);}
      }}
      if(previous.detail!==view.detail){find('journalDetailContent').replaceChildren();if(view.detail.phase==='ready')renderDetail(view.detail.data.journal,view.detail.data.events);}
      refresh();
      if(pagingFocus&&view.list.phase!=='loading'){
        if(document.activeElement===document.body||document.activeElement.id===pagingFocus){
          let target=find(pagingFocus);if(target.disabled)target=find(pagingFocus==='journalNext'?'journalPrevious':'journalNext');
          if(target.disabled)target=find('journalListRetry').hidden?find('journalListHeading'):find('journalListRetry');target.focus({preventScroll:true});
        }
        pagingFocus=null;
      }
      if(view.selectedId&&pendingFocus&&!element.closest('[hidden]')){find('journalDetailHeading').focus({preventScroll:true});find('journalDetail').scrollIntoView({block:'start'});pendingFocus=false;}
      if(previous.selectedId&&!view.selectedId&&view.origin==='list'){find('journalListRegion').scrollLeft=listScroll;if(returnButton?.isConnected)returnButton.focus({preventScroll:true});else find('journalListHeading').focus({preventScroll:true});}
    }
    const controller=createJournalController({request,onChange:draw,onBackLedger});
    find('journalPrevious').addEventListener('click',()=>{pagingFocus='journalPrevious';controller.page(false);});find('journalNext').addEventListener('click',()=>{pagingFocus='journalNext';controller.page(true);});find('journalRefresh').addEventListener('click',()=>controller.retry('list'));find('journalListRetry').addEventListener('click',()=>controller.retry('list'));find('journalDetailRetry').addEventListener('click',()=>controller.retry('detail'));find('journalBack').addEventListener('click',()=>controller.back());
    return {
      context:next=>controller.context(next),
      open(id,origin){open(id,origin);},showList:()=>controller.showList(),
      language(next){locale=next;refresh();for(const region of element.querySelectorAll('[data-journal-lines]'))region.setAttribute('aria-label',t('Journal lines'));},
    };
  }
  return {createJournalController,validateJournal,mount};
});
