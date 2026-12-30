(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./localization-catalog'));else root.AlnawaaI18n=factory(root.AlnawaaCatalog);})(typeof globalThis!=='undefined'?globalThis:this,function(catalog){
 'use strict';
 function createI18n(entries={}){
  let locale='en';const gaps=new Set(),bindings=new Map(),markupCache=new WeakMap(),prepared=new WeakSet();
  const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const reverse=new Map();for(const[key,entry]of Object.entries(entries))if(!reverse.has(entry.ar))reverse.set(entry.ar,key);
  const patterns=[];for(const[key,entry]of Object.entries(entries)){if(!/\{\w+\}/.test(key)||!/[A-Za-z\u0600-\u06ff]/.test(key.replace(/\{\w+\}/g,'')))continue;for(const lang of ['en','ar']){const names=[];const source=escape(entry[lang]).replace(/\\\{(\w+)\\\}/g,(_,name)=>{names.push(name);return '([\\s\\S]*?)';});patterns.push({key,names,regex:new RegExp('^'+source+'$')});}}
  patterns.sort((a,b)=>b.key.replace(/\{\w+\}/g,'').length-a.key.replace(/\{\w+\}/g,'').length);
  function match(text,key){for(const p of patterns){if(key&&p.key!==key)continue;const m=p.regex.exec(text);if(m)return{key:p.key,params:Object.fromEntries(p.names.map((name,i)=>[name,m[i+1]]))};}return null;}
  function resolve(value,params){if(value?.kind==='uiMessage')return{key:value.key,params:value.params};const text=String(value??'');if(entries[text])return{key:text,params};if(reverse.has(text))return{key:reverse.get(text),params};return match(text)||{key:text,params};}
  function t(value,params={},lang=locale){const r=resolve(value,params),entry=entries[r.key];if(!entry&&r.key.trim())gaps.add(r.key);return (entry?entry[lang==='ar'?'ar':'en']:r.key).replace(/\{(\w+)\}/g,(all,name)=>Object.hasOwn(r.params,name)?(r.params[name]?.kind==='uiMessage'?t(r.params[name],{},lang):String(r.params[name])):all);}
  function bind(node,key,params={},attribute=null){const r=resolve(key,params);let items=bindings.get(node);if(!items){items=new Map();bindings.set(node,items);}items.set(attribute,r);const value=t(r.key,r.params);if(attribute)node.setAttribute(attribute,value);else node.textContent=value;return node;}
  function localize(rootNode){
   if(typeof document==='undefined')return;
   for(const el of (rootNode||document).querySelectorAll('[data-l10n]')){if(!bindings.get(el)?.has(null)){const key=el.dataset.l10n,r=match(el.textContent,key);let params=r?.params||{};if(el.dataset.l10nParams){try{params=JSON.parse(el.dataset.l10nParams);}catch{}}bind(el,key,params);}}
   for(const[node,items]of bindings){if(!node.isConnected){bindings.delete(node);continue;}for(const[attr,r]of items){const value=(r.prefix||'')+t(r.key,r.params)+(r.suffix||'');if(attr)node.setAttribute(attr,value);else if(node.textContent!==value)node.textContent=value;}}
  }
  function prepareStatic(rootNode){
   if(prepared.has(rootNode))return;prepared.add(rootNode);const doc=rootNode.ownerDocument||rootNode;
   const walker=doc.createTreeWalker(rootNode,1|4);const nodes=[];let n;while((n=walker.nextNode()))nodes.push(n);
   for(const node of nodes){if(node.nodeType===3){const parent=node.parentElement;if(!parent||parent.closest('script,style,textarea,pre,code,[contenteditable],[data-l10n-data]'))continue;const raw=node.textContent,key=raw.trim();if(['x','LYD 0.000'].includes(key))continue;if(/[A-Za-z\u0600-\u06ff]/.test(key)){const lead=raw.match(/^\s*/)[0],trail=raw.match(/\s*$/)[0];bind(node,key);const items=bindings.get(node);if(lead||trail){const r=items.get(null);r.prefix=lead;r.suffix=trail;node.textContent=lead+t(r.key,r.params)+trail;}}}
    else if(node.nodeType===1){for(const attr of ['placeholder','title','aria-label','alt']){const value=node.getAttribute(attr);if(value&&/[A-Za-z\u0600-\u06ff]/.test(value)&&!['MED-001','B-2026-01','supply@example.com','customer@example.com','user@alnawaaerp.com','your@email.com','x'].includes(value))bind(node,value,{},attr);}}}
  }
  function html(strings,...values){
   let cache=markupCache.get(strings);
   if(!cache){cache={};markupCache.set(strings,cache);}
   if(!cache[locale]){
    const descriptors=[];
    const template=document.createElement('template');
    template.innerHTML=strings.reduce((out,part,i)=>out+part+(i<values.length?'L10NTOKEN'+i+'END':''),'');
    function describe(source){
     const indexes=[];
     const key=source.trim().replace(/L10NTOKEN(\d+)END/g,(_,index)=>{indexes.push(Number(index));return '{p'+(indexes.length-1)+'}';});
     const params=Object.fromEntries(indexes.map((index,i)=>['p'+i,'L10NTOKEN'+index+'END']));
     const marker='L10NBIND'+descriptors.length+'END';descriptors.push(indexes);
     return {key,params,marker};
    }
    const walker=document.createTreeWalker(template.content,4),texts=[];let node;
    while((node=walker.nextNode()))texts.push(node);
    for(const node of texts){
     const raw=node.textContent;
     if(raw.trim()==='x'||!/[A-Za-z\u0600-\u06ff]/.test(raw.replace(/L10NTOKEN\d+END/g,''))||node.parentElement?.closest('script,style,code,pre,textarea,[contenteditable],[data-l10n-data]'))continue;
     const {key,params,marker}=describe(raw);
     const el=['OPTION','TITLE'].includes(node.parentElement?.tagName)?node.parentElement:document.createElement('span');
     el.dataset.l10n=key;el.dataset.l10nParams=marker;el.textContent=t(key,params);
     if(el!==node.parentElement)node.replaceWith(el);
    }
    for(const el of template.content.querySelectorAll('*'))for(const attr of ['title','aria-label','placeholder','alt']){
     const raw=el.getAttribute(attr);if(!raw||raw==='x'||!/[A-Za-z\u0600-\u06ff]/.test(raw.replace(/L10NTOKEN\d+END/g,'')))continue;
     const {key,params,marker}=describe(raw);
     el.setAttribute('data-l10n-'+attr,key);el.setAttribute('data-l10n-'+attr+'-params',marker);el.setAttribute(attr,t(key,params));
    }
    cache[locale]={source:template.innerHTML,descriptors};
   }
   const compiled=cache[locale];
   // Persist exact interpolation provenance, never rediscover it from translated text.
   const esc=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
   return compiled.source.replace(/L10N(TOKEN|BIND)(\d+)END/g,(_,kind,index)=>{
    if(kind==='TOKEN')return String(values[Number(index)]);
    const params=Object.fromEntries(compiled.descriptors[Number(index)].map((slot,i)=>{
     const decoder=document.createElement('template');decoder.innerHTML=String(values[slot]??'');
     return ['p'+i,decoder.content.textContent];
    }));
    return esc(JSON.stringify(params));
   });
  }
  function markup(value, tag='span', attributes='') {
   const r=resolve(value,{}), esc=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
   if(!['span','option','bdi'].includes(tag))throw new TypeError('Unsupported localization element');
   return '<'+tag+' data-l10n="'+esc(r.key)+'" data-l10n-params="'+esc(JSON.stringify(r.params))+'"'+attributes+'>'+esc(t(r.key,r.params))+'</'+tag+'>';
  }
  function refresh(rootNode){
   localize(rootNode);if(typeof document==='undefined')return;
   for(const el of (rootNode||document).querySelectorAll('[data-l10n-title],[data-l10n-aria-label],[data-l10n-placeholder],[data-l10n-alt]'))for(const attr of ['title','aria-label','placeholder','alt'])if(el.hasAttribute('data-l10n-'+attr)){
    let params={};try{params=JSON.parse(el.getAttribute('data-l10n-'+attr+'-params')||'{}');}catch{}
    bind(el,el.getAttribute('data-l10n-'+attr),params,attr);
   }
  }
  return {t,html,markup,has(value){return Boolean(entries[resolve(value,{}).key]);},message(key,params={}){return {kind:'uiMessage',key,params};},msg(strings,...values){const key=strings.reduce((s,part,i)=>s+part+(i<values.length?'{p'+i+'}':''),'');const params=Object.fromEntries(values.map((v,i)=>['p'+i,v]));return{kind:'uiMessage',key,params,toString(){return t(key,params);}};},prepareStatic,localize:refresh,setText:bind,setLocale(next){locale=next==='ar'?'ar':'en';},getLocale:()=>locale,missing:()=>[...gaps],createI18n};
 }
 const instance=createI18n(catalog||{});return {...instance,createI18n};
});
