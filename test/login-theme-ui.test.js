"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");

test("login theme action reuses the ERP theme and persisted preference", () => {
  const buttons = new Map(["themeToggle", "loginThemeToggle"].map(id=>[id, {
    dataset: {}, innerHTML: "", children: new Map(), querySelector(selector) { if (!this.children.has(selector)) this.children.set(selector, {innerHTML:"",textContent:""}); return this.children.get(selector); }, setAttribute(name,value) {this[name]=value;},
  }]));
  let dark; const preferences = {};
  const context = vm.createContext({currentTheme: "light", currentLanguage: "en", t: String, AlnawaaI18n: {setText(node,value){node.textContent=value;}},
    iconSvg: name=>`<svg>${name}</svg>`, escapeHtml: String, toast: ()=>{},
    document: {getElementById: id=>buttons.get(id), body: {classList: {toggle: (name,value)=>{assert.equal(name,"theme-dark");dark=value;}}}},
    localStorage: {setItem: (key,value)=>{preferences[key]=value;}},
  });
  vm.runInContext(source.slice(source.indexOf("function applyTheme()"), source.indexOf("function renderUserMenu()")), context);
  vm.runInContext(source.slice(source.indexOf("function toggleTheme()"), source.indexOf("function canUseFeature(")), context);
  context.toggleTheme();
  assert.equal(dark,true); assert.equal(preferences.alnawaa_theme,"dark");
  assert.match(buttons.get("loginThemeToggle").innerHTML,/sun/);
  assert.equal(buttons.get("loginThemeToggle")["aria-label"],"Switch to light mode");
  context.toggleTheme();
  assert.equal(dark,false); assert.equal(preferences.alnawaa_theme,"light");
  assert.match(buttons.get("loginThemeToggle").innerHTML,/moon/);
  assert.match(source,/getElementById\("loginThemeToggle"\)\.addEventListener\("click", toggleTheme\)/);
});
