(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./accounting-workspace'),require('./localization'));else root.AccountingAccountManagement=factory(root.AccountingWorkspace,root.AlnawaaI18n);})(globalThis,function(foundation,i18n){
'use strict';
const FIELDS=['code','name','type','parentId','isPosting','active'];
const TYPES=['asset','liability','equity','income','expense'];
const reasonKeys={account_used:'am.used',account_has_children:'am.children',account_referenced:'am.referenced',inactive_ancestor:'am.ancestor',account_inactive:'am.inactive',accounting_unconfigured:'am.unconfigured',legacy_permission_denied:'am.denied',account_control_policy_denied:'am.denied'};
const errorKeys={ACCOUNT_REVISION_CONFLICT:'am.stale',ACCOUNT_CODE_DUPLICATE:'am.duplicate',ACCOUNT_CLASSIFICATION_PROTECTED:'am.used',ACCOUNT_HIERARCHY_CONFLICT:'am.hierarchy',ACCOUNT_DELETE_BLOCKED:'am.referenced',ACCOUNT_CONCURRENT_MODIFICATION:'am.stale',ACCOUNT_WRITE_CONFLICT:'am.conflict',ACCOUNT_NOT_FOUND:'am.missing',ACCOUNT_VALIDATION_FAILED:'am.validation',ACCOUNT_IDEMPOTENCY_CONFLICT:'am.keyConflict',ACCOUNT_REQUEST_IN_PROGRESS:'am.uncertain',ACCOUNT_IDEMPOTENCY_UNRESOLVED:'am.unresolved'};
function parentOptions(accounts,baseline,values){
 const map=new Map(accounts.map(a=>[a.id,a]));
 return accounts.filter(a=>{if(a.isPosting||a.type!==values.type||a.companyId!==(baseline?.companyId||'default'))return false;const seen=new Set();let n=a;while(n){if(n.id===baseline?.id||seen.has(n.id))return false;seen.add(n.id);n=map.get(n.parentId);}return true;});
}
function mutationBody(form){
 const {action,baseline,values,cap}=form,body={reason:values.reason.trim()};
 if(action!=='create')body.expectedRevision=baseline.revision;
 if(action==='delete')return body;
 if(['activate','deactivate'].includes(action)){body.active=action==='activate';return body;}
 for(const key of FIELDS)if(cap.fields[key]?.available&&(action==='create'||values[key]!==baseline[key]))body[key]=values[key];
 return body;
}
function createController({request,newKey,confirm=async()=>false,onChange=()=>{},onSaved=()=>{},onDenied=()=>{}}){
 const capScope=foundation.createRequestScope(),formScope=foundation.createRequestScope();
 let session=null,active=false,account=null,generation=0,serial=0;
 let state={phase:'idle',global:null,selected:null,form:null,receipt:null,notice:null};
 const emit=()=>onChange({...state});
 const valid=(cap,id)=>{if(!cap?.advisory||cap.scope?.userId!==session||cap.scope.accountId!==(id||null)||!['create','edit','activate','deactivate','delete'].every(k=>typeof cap.actions?.[k]?.available==='boolean'&&typeof cap.actions[k].authorized==='boolean'&&typeof cap.actions[k].eligible==='boolean'&&cap.actions[k].available===(cap.actions[k].authorized&&cap.actions[k].eligible))||!FIELDS.every(k=>typeof cap.fields?.[k]?.available==='boolean'&&typeof cap.fields[k].authorized==='boolean'&&typeof cap.fields[k].eligible==='boolean'&&cap.fields[k].available===(cap.fields[k].authorized&&cap.fields[k].eligible)))throw Error('am.unavailable');return cap;};
 function clear(phase='idle'){generation++;capScope.cancel();formScope.cancel();state={phase,global:null,selected:null,form:null,receipt:null,notice:null};emit();}
 function denied(){clear('denied');onDenied();}
 async function refresh(){
  if(!active||!session)return;const token=capScope.begin(),id=account?.id;state.phase='loading';state.global=null;state.selected=null;emit();
  try{const [global,selected]=await Promise.all([request('/api/ledger-accounts/capabilities',{signal:token.signal}),id?request('/api/ledger-accounts/'+encodeURIComponent(id)+'/capabilities',{signal:token.signal}):null]);if(!token.current())return;state.global=valid(global,null);state.selected=selected?valid(selected,id):null;state.phase='ready';emit();}
  catch(e){if(!token.current())return;if([401,403].includes(e.statusCode)){denied();return;}state.phase='error';state.global=null;state.selected=null;emit();}
 }
 async function guard(){
  const form=state.form;if(state.phase==='opening'){formScope.cancel();state.phase='ready';emit();return true;}if(form?.busy||form?.uncertain)return false;if(!form)return true;
  if(form.dirty){form.guardPromise ||= Promise.resolve(confirm('am.discard')).finally(()=>{form.guardPromise=null;});if(!await form.guardPromise)return false;}
  if(state.form!==form)return false;formScope.cancel();state.form=null;emit();return true;
 }
 async function open(action){
  if(!await guard())return;const id=action==='create'?null:account?.id;if(action!=='create'&&!id)return;
  const token=formScope.begin(),epoch=generation;state.phase='opening';emit();
  try{
   const [list,detail,capability]=await Promise.all([request('/api/ledger-accounts',{signal:token.signal}),id?request('/api/ledger-accounts/'+encodeURIComponent(id),{signal:token.signal}):null,request('/api/ledger-accounts/'+(id?encodeURIComponent(id)+'/':'')+'capabilities',{signal:token.signal})]);
   if(!token.current()||epoch!==generation)return;const cap=valid(capability,id),baseline=detail?.account||null;
   if(!cap.actions[action]?.available){state.phase='ready';state.notice='am.denied';emit();refresh();return;}
   if(!Array.isArray(list.accounts)||id&&(baseline?.id!==id||baseline.revision!==cap.scope.accountRevision))throw Error('am.stale');
   const accounts=list.accounts;const values=baseline?Object.fromEntries(FIELDS.map(k=>[k,baseline[k]])):{code:'',name:'',type:'asset',parentId:null,isPosting:true,active:true};values.reason='';
   state.form={id:++serial,version:0,action,baseline,values,cap,accounts,dirty:false,busy:false,uncertain:false,attempt:null,error:null,conflict:null,review:null};state.phase='ready';state.notice=null;emit();
  }catch(e){if(!token.current()||epoch!==generation)return;if([401,403].includes(e.statusCode)){denied();return;}state.phase='error';state.notice=e.message==='am.stale'?'am.stale':'am.unavailable';emit();}
 }
 async function conflict(form,key){
  form.error=key;form.conflict={loading:true};emit();const epoch=generation;
  try{const id=form.baseline?.id;const [detail,cap,list]=await Promise.all([id?request('/api/ledger-accounts/'+encodeURIComponent(id)):null,request('/api/ledger-accounts/'+(id?encodeURIComponent(id)+'/':'')+'capabilities'),request('/api/ledger-accounts')]);
   if(epoch!==generation||state.form!==form)return;valid(cap,id);if(!cap.actions[form.action]?.authorized){denied();return;}
   form.conflict={current:detail?.account||null,cap,accounts:list.accounts};if(detail?.account&&detail.account.revision!==cap.scope.accountRevision)form.conflict={error:'am.stale'};emit();
  }catch(e){if(epoch!==generation||state.form!==form)return;if([401,403].includes(e.statusCode)){denied();return;}form.conflict={error:e.statusCode===404?'am.missing':'am.unavailable'};emit();}
 }
 async function submit(){
  const form=state.form;if(!form||form.busy||form.conflict||!session||!active)return;
  if(!form.values.reason.trim()||form.values.reason.length>2000){form.error='am.reasonRequired';emit();return;}
  const epoch=generation;
  if(!form.attempt){
   if(['create','edit'].includes(form.action)){
    const v=form.values;if(!v.name.trim()||v.name.length>200||[...v.name].some(character=>character.charCodeAt(0)<32||character.charCodeAt(0)===127)||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,39}$/.test(v.code)||!TYPES.includes(v.type)){form.error='am.validation';emit();return;}
    if(v.parentId&&!parentOptions(form.accounts,form.baseline,v).some(a=>a.id===v.parentId)){form.error='am.invalidParent';emit();return;}
   }
   if(form.action==='delete'&&!form.confirmed){form.error='am.confirmDelete';emit();return;}
   form.busy=true;form.error=null;emit();
   try{const id=form.baseline?.id,cap=valid(await request('/api/ledger-accounts/'+(id?encodeURIComponent(id)+'/':'')+'capabilities'),id);if(epoch!==generation||state.form!==form)return;
    if(!cap.actions[form.action]?.authorized){denied();return;}
    if(id&&cap.scope.accountRevision!==form.baseline.revision){form.busy=false;await conflict(form,'am.stale');return;}
    if(!cap.actions[form.action]?.available){form.busy=false;await conflict(form,reasonKeys[cap.actions[form.action].restrictionCodes?.[0]]||'am.conflict');return;}
    if(form.action==='edit'&&FIELDS.some(k=>form.values[k]!==form.baseline[k]&&!cap.fields[k].available)){form.busy=false;await conflict(form,'am.fieldsChanged');return;}
    form.cap=cap;const body=mutationBody(form);if(form.action==='edit'&&Object.keys(body).length===2){form.busy=false;form.error='am.noChanges';emit();return;}
    form.attempt={path:'/api/ledger-accounts'+(id?'/'+encodeURIComponent(id):''),options:{method:form.action==='create'?'POST':form.action==='delete'?'DELETE':'PATCH',body,idempotencyKey:newKey()}};
   }catch(e){if(epoch!==generation||state.form!==form)return;form.busy=false;if([401,403].includes(e.statusCode)){denied();return;}form.error='am.unavailable';emit();return;}
  }
  form.busy=true;form.error=null;emit();
  try{const response=await request(form.attempt.path,form.attempt.options);if(epoch!==generation||state.form!==form)return;
   state.receipt={action:form.action,code:response.account?.code||form.baseline.code,name:response.account?.name||form.baseline.name,revision:response.account?.revision??null,id:response.account?.id||form.baseline.id};state.form=null;state.notice=form.action==='delete'?'am.deleted':'am.saved';emit();onSaved(form.action==='delete'?'':response.account.id);refresh();
  }catch(e){if(epoch!==generation||state.form!==form)return;form.busy=false;
   if([401,403].includes(e.statusCode)){denied();return;}
   if(!e.statusCode||e.statusCode>=500||['ACCOUNT_IDEMPOTENCY_UNRESOLVED','ACCOUNT_REQUEST_IN_PROGRESS'].includes(e.code)){form.uncertain=true;form.error=e.code==='ACCOUNT_IDEMPOTENCY_UNRESOLVED'?'am.unresolved':'am.uncertain';emit();return;}
   form.attempt=null;form.uncertain=false;if(e.statusCode===409){await conflict(form,errorKeys[e.code]||'am.conflict');return;}
   form.error=errorKeys[e.code]||'am.validation';emit();
  }
 }
 return{context(next){const changed=session!==next.session,idChanged=account?.id!==next.account?.id;session=next.session||null;active=Boolean(next.active&&session);account=next.account||null;if(changed||!active){clear();if(active)refresh();}else if(idChanged||state.phase==='idle')refresh();},open,guard,refresh,submit,
  update(key,value){const f=state.form;if(!f||f.busy||f.uncertain||f.conflict)return;if(key==='reason'||key==='confirmed'||f.cap.fields[key]?.available){if(key==='confirmed')f.confirmed=value;else f.values[key]=value;f.dirty=true;f.error=null;f.attempt=null;emit();}},
  reconcile(){const f=state.form,c=f?.conflict;if(!c||c.loading||c.error||!c.cap.actions[f.action]?.available)return;f.review={baseline:f.baseline,proposed:{...f.values},current:c.current};f.baseline=c.current;f.cap=c.cap;f.accounts=c.accounts;for(const key of FIELDS)if(!f.cap.fields[key]?.available&&c.current)f.values[key]=c.current[key];f.conflict=null;f.attempt=null;f.error=null;f.version++;emit();},
  retryConflict(){if(state.form)conflict(state.form,state.form.error||'am.conflict');},
  editing:()=>Boolean(state.form||state.phase==='opening'),dirty:()=>Boolean(state.form&&(state.form.dirty||state.form.busy||state.form.uncertain)),state:()=>state};
}
function mount({actions,selectionActions,request,confirm,newKey,onSaved,onDenied,onLanguageToggle,onThemeToggle}){
 let locale='en',snapshot={},rendered='',opener=null;const bindings=new Map(),controls={};
 const t=key=>i18n.t(key,{},locale),node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);return el;};
 const text=(tag,key)=>{const el=node(tag);bindings.set(el,key);el.textContent=t(key);return el;};
 const raw=value=>{const el=node('bdi',value??'—');el.dir='auto';return el;};
 const button=(key,fn,id)=>{const el=text('button',key);el.type='button';el.className='mini-button';if(id)el.id=id;el.addEventListener('click',fn);return el;};
 const dialog=node('dialog');dialog.id='accountManagementDialog';dialog.className='localized-action-dialog account-management-dialog';dialog.dataset.accountingLocalized='true';dialog.dataset.l10nData='true';dialog.setAttribute('aria-labelledby','accountManagementTitle');
 const title=node('h2');title.id='accountManagementTitle';const identity=node('p');identity.className='account-management-identity';
 const eligibilityHint=node('p');eligibilityHint.className='account-management-help';
 const consequence=node('p');consequence.id='accountManagementConsequences';dialog.setAttribute('aria-describedby',consequence.id);
 const form=node('form'),grid=node('div');grid.className='account-management-grid';
 const status=node('p');status.id='accountManagementStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const comparison=node('section');comparison.id='accountManagementConflict';comparison.className='account-management-conflict';
 const footer=node('div');footer.className='dialog-actions';
 const cancel=button('am.cancel',()=>controller.guard(),'accountManagementCancel'),save=text('button','am.save');save.id='accountManagementSave';bindings.delete(save);save.type='submit';save.className='button';footer.append(cancel,save);
 const header=node('div');header.className='account-management-header';const preferences=node('div');preferences.className='button-row';if(onLanguageToggle)preferences.append(button('Switch language',onLanguageToggle,'accountManagementLanguage'));if(onThemeToggle)preferences.append(button('Toggle theme',onThemeToggle,'accountManagementTheme'));header.append(title,preferences);
 form.append(grid,status,comparison,footer);dialog.append(header,identity,consequence,eligibilityHint,form);document.body.append(dialog);
 function explain(cap){return [...new Set([...(cap?.restrictionCodes||[]),...(cap?.authorizationCodes||[])])].map(c=>reasonKeys[c]||'am.protected');}
 function refreshText(){for(const[el,key]of bindings){if(!el.isConnected){bindings.delete(el);continue;}el.textContent=t(key);}}
 function parents(f){const control=controls.parentId;if(!control)return;control.replaceChildren();const option=text('option','am.root');option.value='';control.append(option);
  const choices=parentOptions(f.accounts,f.baseline,f.values);for(const a of choices){const o=node('option',a.code+' — '+a.name);o.value=a.id;o.dir='auto';control.append(o);}
  if(f.values.parentId&&!choices.some(a=>a.id===f.values.parentId)){const a=f.accounts.find(a=>a.id===f.values.parentId);const o=node('option',(a?.code||'')+' — '+(a?.name||f.values.parentId)+' · '+t('am.invalidParent'));o.value=f.values.parentId;control.append(o);}
  control.value=f.values.parentId||'';
 }
 function build(f){
  grid.replaceChildren();for(const k of Object.keys(controls))delete controls[k];const editing=['create','edit'].includes(f.action);
  title.textContent=t('am.'+f.action);identity.replaceChildren();if(f.baseline)identity.append(raw(f.baseline.code),node('span',' — '),raw(f.baseline.name));
  consequence.textContent=t(f.action==='delete'?'am.deleteWarning':f.action==='deactivate'?'am.deactivateWarning':f.action==='activate'?'am.activateWarning':'am.editWarning');
  if(editing)for(const key of FIELDS){
   const wrapper=node('div'),label=text('label',({code:'Account code',name:'Account name',type:'Account type',parentId:'Parent account',active:'Status',isPosting:'am.classification'})[key]);label.htmlFor='accountManage-'+key;
   const select=['type','parentId','active','isPosting'].includes(key),control=node(select?'select':'input');control.id=label.htmlFor;control.autocomplete='off';control.dir=key==='code'?'ltr':'auto';
   if(select&&key!=='parentId'){const choices=key==='type'?TYPES:key==='active'?['true','false']:['true','false'];for(const value of choices){const o=text('option',key==='type'?value:key==='active'?(value==='true'?'Active':'Inactive'):(value==='true'?'Posting account':'Group account'));o.value=value;control.append(o);}}
   if(!select){control.type='text';control.required=true;control.maxLength=key==='code'?40:200;if(key==='code')control.pattern='[A-Za-z0-9][A-Za-z0-9_.-]{0,39}';}
   controls[key]=control;control.value=String(f.values[key]??'');const protectedField=!f.cap.fields[key]?.available;
   control.dataset.protected=String(protectedField);if(protectedField){if(select)control.disabled=true;else control.readOnly=true;control.setAttribute('aria-readonly','true');}
   wrapper.append(label,control);const help=node('small');help.className='account-management-help';help.id=control.id+'-help';control.setAttribute('aria-describedby',help.id);
   if(protectedField){const keys=explain(f.cap.fields[key]);help.append(...(keys.length?keys:['am.protected']).map(k=>text('span',k)));}else if(key==='parentId')help.append(text('span','am.parentHelp'));else if(key==='active')help.append(text('span','am.deactivateWarning'));
   wrapper.append(help);grid.append(wrapper);control.addEventListener(select?'change':'input',()=>{const value=['active','isPosting'].includes(key)?control.value==='true':key==='parentId'?control.value||null:control.value;controller.update(key,value);if(key==='type')parents(controller.state().form);});
  }
  eligibilityHint.replaceChildren(...(f.cap.warnings||[]).map(code=>text('span',reasonKeys[code]||'am.protected')));
  if(editing)parents(f);
  const reasonWrapper=node('div');reasonWrapper.className='account-management-wide';const reasonLabel=text('label','am.changeReason'),reason=node('textarea');reason.id='accountManage-reason';reasonLabel.htmlFor=reason.id;reason.required=true;reason.maxLength=2000;reason.rows=3;reason.dir='auto';reason.value=f.values.reason;controls.reason=reason;reason.addEventListener('input',()=>controller.update('reason',reason.value));reasonWrapper.append(reasonLabel,reason);grid.append(reasonWrapper);
  if(f.action==='delete'){const label=node('label'),check=node('input');check.id='accountManage-confirm';check.type='checkbox';check.required=true;check.checked=Boolean(f.confirmed);check.addEventListener('change',()=>controller.update('confirmed',check.checked));controls.confirmed=check;label.className='account-management-confirm';label.append(check,text('span','am.confirmDelete'));grid.append(label);}
 }
 function drawComparison(f){comparison.replaceChildren();if(!f?.conflict&&!f?.review){comparison.hidden=true;return;}comparison.hidden=false;const c=f.conflict;
  comparison.append(text('h3',c?'am.compare':'am.reviewed'));
  if(c?.loading){comparison.append(text('p','am.loading'));return;}
  if(c?.error){comparison.append(text('p',c.error),button('Retry',()=>controller.retryConflict()));return;}
  const info=f.review||{baseline:f.baseline,proposed:f.values,current:c.current};const table=node('table');table.className='account-management-comparison';const head=node('tr');for(const k of ['am.field','am.original','am.proposed','am.current'])head.append(text('th',k));table.append(head);
  for(const key of ['revision',...FIELDS]){const row=node('tr');row.append(text('th',({revision:'Revision',code:'Account code',name:'Account name',type:'Account type',parentId:'Parent account',active:'Status',isPosting:'am.classification'})[key]));for(const value of [info.baseline?.[key],info.proposed[key],info.current?.[key]]){const cell=node('td');if(typeof value==='boolean')cell.append(text('span',key==='active'?(value?'Active':'Inactive'):(value?'Posting account':'Group account')));else if(key==='type'&&TYPES.includes(value))cell.append(text('span',value));else if(key==='parentId'&&value){const parent=(c?.accounts||f.accounts).find(a=>a.id===value);cell.append(raw(parent?parent.code+' — '+parent.name:value));}else{const datum=raw(value);if(['revision','code'].includes(key))datum.dir='ltr';cell.append(datum);}row.append(cell);}table.append(row);}
  const scroll=node('div');scroll.className='account-management-comparison-scroll';scroll.tabIndex=0;scroll.append(table);comparison.append(scroll);
  if(c?.cap.actions[f.action]?.available)comparison.append(button('am.reconcile',()=>controller.reconcile(),'accountManagementReconcile'));
 }
 function draw(state){snapshot=state;actions.setAttribute('aria-busy',String(['loading','opening'].includes(state.phase)));selectionActions.setAttribute('aria-busy',String(['loading','opening'].includes(state.phase)));actions.replaceChildren();selectionActions.replaceChildren();
  if(state.phase==='ready'){
   const create=state.global?.actions.create;if(create?.authorized){const add=button('am.create',()=>{opener=document.activeElement;controller.open('create');},'accountAdd');add.disabled=!create.available;actions.append(add);if(!create.available)for(const k of explain(create))actions.append(text('small',k));}
   const cap=state.selected;if(cap)for(const action of ['edit','activate','deactivate','delete']){const item=cap.actions[action];if(!item?.authorized)continue;if(item.available){selectionActions.append(button('am.'+action,()=>{opener=document.activeElement;controller.open(action);},'accountAction-'+action));}else if(action==='delete'){for(const key of explain(item))selectionActions.append(text('small',key));}}
  }else if(['error','denied','opening'].includes(state.phase)){actions.append(text('small',state.phase==='denied'?'am.denied':state.phase==='opening'?'am.loading':'am.unavailable'));if(state.phase==='error')actions.append(button('Retry',()=>controller.refresh()));}
  if(state.notice)actions.append(text('span',state.notice));if(state.receipt){const receipt=node('span');receipt.className='account-management-receipt';receipt.append(raw(state.receipt.code),node('span',' — '),raw(state.receipt.name));actions.append(receipt);}
  const f=state.form;if(!f){const hadForm=Boolean(rendered);if(dialog.open)dialog.close();for(const key of Object.keys(controls)){controls[key].value='';if(controls[key].type==='checkbox')controls[key].checked=false;delete controls[key];}grid.replaceChildren();comparison.replaceChildren();identity.replaceChildren();eligibilityHint.replaceChildren();title.textContent='';consequence.textContent='';status.textContent='';rendered='';if(hadForm&&opener){const target=document.getElementById(opener.id)||document.getElementById('chartHeading')||opener;if(target.isConnected)target.focus({preventScroll:true});opener=null;}return;}
  const key=f.id+':'+f.version;if(key!==rendered){rendered=key;build(f);if(!dialog.open)dialog.showModal();(controls.name||controls.reason).focus({preventScroll:true});}
  dialog.setAttribute('aria-busy',String(f.busy));for(const control of Object.values(controls)){control.disabled=Boolean(f.busy||f.uncertain||f.conflict||control.dataset.protected==='true'&&control.tagName==='SELECT');}
  cancel.disabled=Boolean(f.busy||f.uncertain);save.disabled=Boolean(f.busy||f.conflict);save.textContent=t(f.busy?'am.saving':f.uncertain?'am.retryExact':f.action==='delete'?'am.delete':f.action==='activate'?'am.activate':f.action==='deactivate'?'am.deactivate':'am.save');save.classList.toggle('danger',f.action==='delete');
  status.textContent=f.error?t(f.error):f.dirty?t('am.unsaved'):'';drawComparison(f);refreshText();
 }
 const controller=createController({request,confirm,newKey:newKey||(()=>crypto.randomUUID().replaceAll('-','')),onChange:draw,onSaved,onDenied});
 form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())controller.submit();});
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();controller.guard();}else if(e.key==='Tab'&&!e.ctrlKey&&!e.altKey&&!e.metaKey){const stops=[...dialog.querySelectorAll('button,input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);const first=stops[0],last=stops.at(-1);if(first&&((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last))){e.preventDefault();(e.shiftKey?last:first).focus();}}});
 dialog.addEventListener('cancel',e=>{e.preventDefault();controller.guard();});
 dialog.addEventListener('close',()=>{if(controller.state().form&&!dialog.open){dialog.showModal();controller.guard();}});
 window.addEventListener('beforeunload',event=>{if(controller.dirty()){event.preventDefault();event.returnValue='';}});
 window.addEventListener('focus',()=>{if(!controller.editing())controller.refresh();});
 return{context:controller.context,guard:controller.guard,editing:controller.editing,dirty:controller.dirty,
  language(next){locale=next;refreshText();const f=snapshot.form;if(f){title.textContent=t('am.'+f.action);consequence.textContent=t(f.action==='delete'?'am.deleteWarning':f.action==='deactivate'?'am.deactivateWarning':f.action==='activate'?'am.activateWarning':'am.editWarning');status.textContent=f.error?t(f.error):f.dirty?t('am.unsaved'):'';save.textContent=t(f.busy?'am.saving':f.uncertain?'am.retryExact':f.action==='delete'?'am.delete':f.action==='activate'?'am.activate':f.action==='deactivate'?'am.deactivate':'am.save');drawComparison(f);}}};
}
return{parentOptions,mutationBody,createController,mount};
});
