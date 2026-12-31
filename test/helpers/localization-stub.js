'use strict';
// Rendering-controller unit tests do not have a DOM. Keep their existing
// English markup assertions; real binding/DOM behavior has Chrome coverage.
const {createI18n}=require('../../public/localization');
const catalog=require('../../public/localization-catalog');
module.exports={...createI18n(catalog),html(strings,...values){return strings.reduce((out,part,i)=>out+part+(i<values.length?String(values[i]):''),'');},setText(node,value){node.textContent=String(value);return node;}};
