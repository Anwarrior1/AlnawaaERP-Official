"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");

test("actual feature visibility never hides renderer panels carrying data-view",()=>{
  const panels=["operations","executive"].map(view=>({dataset:{view},classList:{hidden:false,toggle(key,on){if(key==="hidden")this.hidden=on}}}));
  const nav={dataset:{view:"inventory"},classList:{toggle(){}}};
  const selections=[];
  const source=fs.readFileSync(require.resolve("../public/app"),"utf8");
  const context={state:{},canUseFeature:key=>["dashboard","inventory"].includes(key),syncSidebarSelection:()=>{},
    document:{querySelectorAll(selector){selections.push(selector);if(selector==='[data-view]')return [nav,...panels];if(selector==='button[data-view]')return [nav];return [];}}};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf("function applyFeatureVisibility()"),source.indexOf("function bindBarcodeInput(")),context);
  context.applyFeatureVisibility();context.applyFeatureVisibility();
  assert.ok(panels.every(p=>!p.classList.hidden),"Dashboard card panels must not be mistaken for feature-navigation buttons");
  assert.ok(selections.includes('button[data-view]'));
});
