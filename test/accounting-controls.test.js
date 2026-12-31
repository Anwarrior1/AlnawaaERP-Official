"use strict";
const{test}=require("node:test"),assert=require("node:assert/strict"),{permissionFor,httpPermission,normalizeDenials}=require("../lib/accounting-control-permissions");
test("AC15 maps separate configuration, editing, approval, posting, reversal and locking capabilities",()=>{
 assert.equal(permissionFor("journals","update"),"journals.edit");assert.equal(permissionFor("journals","post"),"journals.post");assert.equal(permissionFor("inventory","configure"),"inventory.configure");assert.equal(permissionFor("financial-statements","seal-close"),"financial-statements.lock");assert.equal(permissionFor("cash-bank","complete-reconciliation"),"cash-bank.reconcile");assert.equal(permissionFor("receivables","allocate"),"receivables.allocate");
});
test("AC15 HTTP checks cover accounting reads and writes before durable replay",()=>{
 assert.equal(httpPermission("POST","/api/receivables/allocations"),"receivables.allocate");assert.equal(httpPermission("POST","/api/payables/allocations"),"payables.allocate");assert.equal(httpPermission("PUT","/api/journals/j1"),"journals.edit");
 assert.equal(httpPermission("POST","/api/journals/j1/reverse"),"journals.reverse");assert.equal(httpPermission("GET","/api/receivables/aging"),"receivables.read");assert.equal(httpPermission("POST","/api/cash-bank/movements/m1/approve"),"cash-bank.approve");assert.equal(httpPermission("PUT","/api/accounting-settings"),"settings.configure");assert.equal(httpPermission("POST","/api/financial-statements/closes/c1/seal"),"financial-statements.lock");assert.equal(httpPermission("GET","/api/medicines"),null);
});
test("AC15 denial policies cannot invent roles/capabilities or disable control administration",()=>{
 assert.deepEqual(normalizeDenials([{role:"Accountant",permission:"journals.post"}]),[{role:"Accountant",permission:"journals.post"}]);for(const rows of[[{role:"Accountant",permission:"constructor"}],[{role:"Unknown",permission:"journals.post"}],[{role:"Sales",permission:"unknown.grant"}],[{role:"Admin",permission:"controls.approve"}],[{role:"Accountant",permission:"journals.post"},{role:"Accountant",permission:"journals.post"}]])assert.throws(()=>normalizeDenials(rows));
});

test("AC15 checks the effective reports grant on both ledger reads and retains the alias's statement grant", async () => {
 const {assertAccountingRequest} = require("../lib/accounting-controls");
 const canonical = "/api/general-ledger";
 const options = canonical + "/options";
 const alias = "/api/financial-statements/general-ledger";
 const statements = "/api/financial-statements/trial-balance";
 const actor = {id:"fixture-reader"};
 for (const [grants, allowed] of [
   [["reports.read", "financial-statements.read"], [canonical, options, alias, statements]],
   [["financial-statements.read"], [statements]],
   [["reports.read"], [canonical, options]],
   [[], []],
 ]) {
   const prisma = {$queryRaw: async (parts, ...params) => {
     if (parts[0].includes("to_regprocedure")) return [{installed:true}];
     const permissions = params.filter((_, i) => i % 2 === 1);
     assert.ok(params.filter((_, i) => i % 2 === 0).every(id => id === actor.id));
     if (permissions.length === 2) assert.match(parts.join("?"), /\bAND\b/);
     return [{allowed:permissions.every(permission => grants.includes(permission))}];
   }};
   for (const path of [canonical, options, alias, statements]) {
     const authorize = () => assertAccountingRequest(prisma, actor, "GET", path);
     if (allowed.includes(path)) await authorize();
     else await assert.rejects(authorize, {statusCode:403}, path);
   }
 }
});
