'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness(){
 const requests=[],fields=new Map(),classes=hidden=>({values:new Set(hidden?['hidden']:[]),add(x){this.values.add(x);},remove(x){this.values.delete(x);},contains(x){return this.values.has(x);}});
 const elements={appShell:{classList:classes(true)},loginScreen:{classList:classes(false)},loginError:{textContent:''},loginForm:{attributes:new Map(),setAttribute(name,value){this.attributes.set(name,value);},removeAttribute(name){this.attributes.delete(name);}}};
 const context={authenticationEpoch:0,state:null,currentUser:null,csrfToken:'',activeView:'dashboard',pendingIdempotencyKeys:new Map(),Date,AbortSignal,globalThis:{crypto},
  elements,document:{getElementById(id){if(!fields.has(id))fields.set(id,{value:id==='loginEmail'?'synthetic@example.org':id==='loginPassword'?'Synthetic password':''});return fields.get(id);}},
  // Dialog and workspace cleanup stays outside this VM's authentication slice.
  closeMedicineDialog(){},purchaseEditor:undefined,supplierEditor:undefined,saleEditor:undefined,
  clientEditor:undefined,medicalRepEditor:undefined,dashboardWorkspace:undefined,
  salesAnalyticsWorkspace:{reset(){}},saleWarehouseEditor:{reset(){}},
  accountingWorkspace:{isEditing:()=>false,reset(){}},renderUserMenu(){},hydrateSelects(){},setDefaultFormValues(){},applyFeatureVisibility(){},applyLanguage(){},setView(){},toast(){},localizedError:e=>e.message,
  AlnawaaI18n:{setText:(el,value)=>{el.textContent=value;},msg:parts=>parts.join('')},
  fetch(url,request){return new Promise(resolve=>requests.push({url,request,resolve(status,payload){resolve({status,ok:status>=200&&status<300,headers:{get:()=> 'application/json'},json:async()=>payload});}}));},
 };
 vm.createContext(context);vm.runInContext(source.slice(source.indexOf('async function checkSession('),source.indexOf('function setView(')),context);
 const take=url=>{const i=requests.findIndex(r=>r.url===url);assert.notEqual(i,-1,'Missing request '+url);return requests.splice(i,1)[0];};
 async function boot(){await tick();const r=requests.find(r=>r.url==='/api/bootstrap');if(r){take('/api/bootstrap').resolve(200,{synthetic:true});await tick();}}
 async function login(id='new-user'){const pending=context.login({preventDefault(){}});take('/api/login').resolve(200,{user:{id,name:id},csrfToken:'csrf-'+id});await boot();await pending;}
 return{c:context,requests,take,boot,login,visible:()=>!elements.appShell.classList.contains('hidden')};
}
test('authentication epoch ignores delayed anonymous startup failure after successful login',async()=>{
 const h=harness(),old=h.c.checkSession(),me=h.take('/api/me');await h.login();assert.equal(h.visible(),true);me.resolve(401,{error:'Anonymous startup'});await old;assert.equal(h.visible(),true);assert.equal(h.c.currentUser.id,'new-user');assert.equal(h.c.csrfToken,'csrf-new-user');
});
test('delayed successful startup session check cannot restore authentication after logout',async()=>{
 const h=harness(),old=h.c.checkSession(),me=h.take('/api/me'),out=h.c.logout();const request=h.take('/api/logout');request.resolve(200,{});await out;me.resolve(200,{user:{id:'old-user'},csrfToken:'old-token'});await h.boot();await old;assert.equal(h.visible(),false);assert.equal(h.c.currentUser,null);assert.equal(h.c.state,null);assert.equal(h.c.csrfToken,'');
});
test('delayed successful login response cannot restore authentication after logout',async()=>{
 const h=harness(),pending=h.c.login({preventDefault(){}}),response=h.take('/api/login'),out=h.c.logout();h.take('/api/logout').resolve(200,{});await out;response.resolve(200,{user:{id:'late-user'},csrfToken:'late-token'});await h.boot();await pending;assert.equal(h.visible(),false);assert.equal(h.c.currentUser,null);assert.equal(h.c.state,null);
});
test('delayed authenticated bootstrap cannot restore application state after logout',async()=>{
 const h=harness(),pending=h.c.login({preventDefault(){}});h.take('/api/login').resolve(200,{user:{id:'old-user'},csrfToken:'old-token'});await tick();const bootstrap=h.take('/api/bootstrap'),out=h.c.logout();h.take('/api/logout').resolve(200,{});await out;bootstrap.resolve(200,{secret:'stale state'});await pending;assert.equal(h.visible(),false);assert.equal(h.c.state,null);assert.equal(h.c.currentUser,null);
});
test('repeated session checks accept only the latest request, including late successful responses',async()=>{
 const h=harness(),first=h.c.checkSession(),old=h.take('/api/me'),second=h.c.checkSession();h.take('/api/me').resolve(200,{user:{id:'latest-user'},csrfToken:'latest-token'});await h.boot();await second;old.resolve(200,{user:{id:'old-user'},csrfToken:'old-token'});await h.boot();await first;assert.equal(h.c.currentUser.id,'latest-user');assert.equal(h.c.csrfToken,'latest-token');assert.equal(h.visible(),true);
});
test('stale protected API 401 cannot hide a newer login; current 401 still clears expired authentication',async()=>{
 const h=harness();await h.login('first');const pending=h.c.api('/api/private').catch(e=>e),response=h.take('/api/private');await h.login('second');response.resolve(401,{error:'Old session expired'});assert.equal((await pending).name,'AbortError');assert.equal(h.visible(),true);assert.equal(h.c.currentUser.id,'second');
 const expired=h.c.api('/api/private').catch(e=>e);h.take('/api/private').resolve(401,{error:'Current session expired'});assert.equal((await expired).statusCode,401);assert.equal(h.visible(),false);assert.equal(h.c.currentUser,null);assert.equal(h.c.csrfToken,'');assert.equal(h.c.state,null);
});
test('current forbidden responses and failed login remain visible errors rather than suppressed authentication failures',async()=>{
 const h=harness();await h.login();const denied=h.c.api('/api/private').catch(e=>e);h.take('/api/private').resolve(403,{error:'Permission denied'});assert.equal((await denied).statusCode,403);assert.equal(h.visible(),true);
 h.c.showLogin();const failed=h.c.login({preventDefault(){}});h.take('/api/login').resolve(401,{error:'Invalid credentials'});await failed;assert.equal(h.visible(),false);assert.equal(h.c.currentUser,null);assert.equal(h.c.elements.loginError.textContent,'Invalid credentials');
});
test('late logout completion cannot clear a newer successful login and genuine current session checks still expire',async()=>{
 const h=harness();await h.login('first');const out=h.c.logout(),response=h.take('/api/logout');await h.login('second');response.resolve(200,{});await out;assert.equal(h.c.currentUser?.id,'second');assert.equal(h.visible(),true);
 const check=h.c.checkSession();h.take('/api/me').resolve(401,{error:'Expired'});await check;assert.equal(h.c.currentUser,null);assert.equal(h.visible(),false);
});
test('a stale CSRF refresh cannot retry a mutation under a newer authentication generation',async()=>{
 const h=harness();await h.login('first');const operation=h.c.api('/api/private',{method:'PATCH',body:{reason:'Synthetic'}}).catch(e=>e);h.take('/api/private').resolve(403,{error:'Token invalid',code:'CSRF_TOKEN_INVALID'});await tick();const refresh=h.take('/api/me');await h.login('second');refresh.resolve(200,{user:{id:'first'},csrfToken:'stale-refresh'});await operation;assert.equal(h.requests.filter(r=>r.url==='/api/private').length,0);assert.equal(h.c.currentUser.id,'second');assert.equal(h.visible(),true);
});
test('an older failed login cannot overwrite a newer successful login or its error state',async()=>{
 const h=harness(),old=h.c.login({preventDefault(){}}),failed=h.take('/api/login');await h.login('latest-user');failed.resolve(401,{error:'Obsolete credentials'});await old;assert.equal(h.visible(),true);assert.equal(h.c.currentUser.id,'latest-user');assert.equal(h.c.elements.loginError.textContent,'');
});
test('logout retains same-user CSRF recovery and clears local authentication after the server request settles',async()=>{
 const h=harness();await h.login('first');const out=h.c.logout(),first=h.take('/api/logout');assert.equal(first.request.headers['X-CSRF-Token'],'csrf-first');first.resolve(403,{error:'Token rotated',code:'CSRF_TOKEN_INVALID'});await tick();h.take('/api/me').resolve(200,{user:{id:'first'},csrfToken:'fresh-token'});await tick();const retry=h.take('/api/logout');assert.equal(retry.request.headers['X-CSRF-Token'],'fresh-token');retry.resolve(200,{});await out;assert.equal(h.c.currentUser,null);assert.equal(h.c.csrfToken,'');assert.equal(h.visible(),false);
});
test('a logout confirmation begun in an older session cannot log out a newer login',async()=>{
 const h=harness();await h.login('first');let confirm;h.c.accountingWorkspace.isEditing=()=>true;h.c.accountingWorkspace.beforeLeave=()=>new Promise(resolve=>{confirm=resolve;});const out=h.c.logout();await h.login('second');confirm(true);await tick();const staleLogout=h.requests.find(r=>r.url==='/api/logout');if(staleLogout)h.take('/api/logout').resolve(200,{});await out;assert.equal(staleLogout,undefined);assert.equal(h.c.currentUser.id,'second');assert.equal(h.visible(),true);
});
test('current logout resets both sales workspaces and preserves authentication cleanup',async()=>{
 const h=harness();await h.login();let analytics=0,warehouses=0;
 h.c.salesAnalyticsWorkspace={reset(){analytics++;}};h.c.saleWarehouseEditor={reset(){warehouses++;}};
 const pending=h.c.logout();h.take('/api/logout').resolve(200,{});await pending;
 assert.equal(analytics,1);assert.equal(warehouses,1);assert.equal(h.c.currentUser,null);assert.equal(h.visible(),false);
});
