"use strict";
const modules=["settings","accounts","journals","reports","receivables","payables","cash-bank","sales","purchases","inventory","fixed-assets","expenses-revenue","tax-currencies","financial-statements","controls","automatic-posting","payroll"];
const actions=["read","configure","draft","edit","approve","post","reverse","void","allocate","reconcile","lock","reopen","opening"];
const registry=Object.fromEntries(modules.flatMap(m=>actions.map(a=>[`${m}.${a}`,a==="read"?["Admin","Accountant",...(["settings","accounts","journals","reports","receivables","payables","cash-bank","sales","purchases","inventory"].includes(m)?["Manager"]:[])]:["configure","approve","reverse","void","lock","reopen"].includes(a)?["Admin"]:["Admin","Accountant"]])));
// Chart maintenance remains inside the accepted AC02 ceiling; controls never grants beyond it.
registry["accounts.configure"]=["Admin","Accountant"];
for(const a of actions)registry[`controls.${a}`]=a==="read"?["Admin","Accountant"]:["Admin"];
/** @param {string} module @param {string} action */
function permissionFor(module,action){if(module==="accounts"&&action!=="read")return"accounts.configure";if(module==="financial-statements"&&action==="classify")return"financial-statements.draft";let a;
 if(["read","configure","approve","post","reverse","void","allocate","lock","reopen"].includes(action))a=action;
 else if(["mapping","classify","category","currency","exchange-rate","tax-code","tax-rate","seed-defaults","fiscal-years","periods","policy-versions"].includes(action))a="configure";
 else if(["update","delete"].includes(action))a="edit";
 else if(["create-reconciliation","complete-reconciliation","match"].includes(action))a="reconcile";
 else if(action==="void-reconciliation"||action==="cancel-document"||action.startsWith("void-"))a="void";
 else if(action.startsWith("approve-"))a="approve";
 else if(action==="seal-close")a="lock";
 else if(["create","register","create-close","create-classification","adopt"].includes(action))a="draft";
 else throw Object.assign(new Error("Unknown accounting action"),{statusCode:400});
 const key=`${module}.${a}`;if(!registry[key])throw Object.assign(new Error("Unknown accounting module"),{statusCode:400});return key;
}
/** @type {Partial<Record<string, string>>} */
const moduleAliases = {"accounting-settings":"settings","ledger-accounts":"accounts","general-ledger":"reports","trial-balance":"reports","sales-accounting":"sales","purchase-accounting":"purchases","inventory-accounting":"inventory","accounting-controls":"controls"};

/** @param {string | undefined} method @param {string} path */
function httpPermission(method,path){
 const match=path.match(/^\/api\/(accounting-settings|ledger-accounts|journals|general-ledger|trial-balance|receivables|payables|cash-bank|sales-accounting|purchase-accounting|inventory-accounting|fixed-assets|expenses-revenue|tax-currencies|financial-statements|accounting-controls|automatic-posting)(?:\/|$)/);if(!match)return null;
 const module=moduleAliases[match[1]]??match[1];
 if(method==="GET")return`${module}.read`;
 const tail=path.split("/").at(-1) ?? "";
 if(["receivables","payables"].includes(module)&&tail==="allocations")return`${module}.allocate`;
 if(module==="automatic-posting")return `automatic-posting.${["activate","approve"].includes(tail)?"approve":tail==="prepare"?"draft":tail==="execute"?"post":tail==="reverse"?"reverse":tail==="void"?"void":"configure"}`;
 if(module==="controls")return`controls.${["activate","approve","journal-approvals"].includes(tail)?"approve":tail==="apply"?"reopen":tail==="execute"?"reverse":tail==="void"?"void":"configure"}`;
 if(module==="settings")return`settings.${tail==="lock"?"lock":tail==="reopen"?"reopen":"configure"}`;
 if(module==="accounts")return"accounts.configure";
 if(["approve","post","reverse","void","allocate","adopt","lock"].includes(tail))return permissionFor(module,tail);
 if(tail==="seal")return`${module}.lock`;
 if(module==="cash-bank"&&/\/reconciliations(?:\/|$)/.test(path))return"cash-bank.reconcile";
 if(["configuration","mappings","categories","classifications","currencies","exchange-rates","tax-codes","tax-rates"].includes(tail))return`${module}.configure`;
 if(method==="PUT"||method==="PATCH"||method==="DELETE")return`${module}.edit`;
 return`${module}.draft`;
}
function normalizeDenials(rows){if(!Array.isArray(rows)||rows.length>500)throw Object.assign(new Error("Explicit denial array required"),{statusCode:400});const seen=new Set();return rows.map(r=>{if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["role","permission"].includes(k))||!["Admin","Accountant","Manager","Pharmacist","Sales"].includes(r.role)||!Object.hasOwn(registry,r.permission)||(r.role==="Admin"&&r.permission.startsWith("controls.")))throw Object.assign(new Error("Invalid denial or protected control administration capability"),{statusCode:400});const key=`${r.role}:${r.permission}`;if(seen.has(key))throw Object.assign(new Error("Duplicate permission denial"),{statusCode:400});seen.add(key);return{role:r.role,permission:r.permission};}).sort((a,b)=>`${a.role}:${a.permission}`.localeCompare(`${b.role}:${b.permission}`));}
module.exports={registry,permissionFor,httpPermission,normalizeDenials};
