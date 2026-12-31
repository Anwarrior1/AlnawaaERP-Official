'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict');
const {createI18n}=require('../public/localization');
const catalog={Hello:{en:'Hello',ar:'مرحباً'},'Paid {p0} for {p1}':{en:'Paid {p0} for {p1}',ar:'دُفع {p0} مقابل {p1}'},'Example':{en:'Example',ar:'مثال'}};
test('central localization preserves data and supports named interpolation, exact decimal strings and fallback visibility',()=>{
 const i=createI18n(catalog);assert.equal(i.t('Hello'),'Hello');i.setLocale('ar');assert.equal(i.t('Hello'),'مرحباً');assert.equal(i.t('Paid {p0} for {p1}',{p0:'999999999999.001',p1:'Example'}),'دُفع 999999999999.001 مقابل Example');assert.equal(i.t('Unknown'),'Unknown');assert.ok(i.missing().includes('Unknown'));assert.equal(i.t('Hello',{},'en'),'Hello');
});
test('dynamic message translation retains original template identity across locale changes',()=>{
 const i=createI18n(catalog);i.setLocale('ar');assert.equal(i.t('Paid 12.001 for Example'),'دُفع 12.001 مقابل Example');i.setLocale('en');assert.equal(i.t('Paid 12.001 for Example'),'Paid 12.001 for Example');
});
test('nested UI messages resolve on each switch while raw stored values remain opaque',()=>{
 const i=createI18n({...catalog,'Status {p0} / {p1}':{en:'Status {p0} / {p1}',ar:'الحالة {p0} / {p1}'}});
 const message=i.msg`Status ${i.message('Hello')} / ${'Hello'}`;
 assert.equal(i.t(message),'Status Hello / Hello');i.setLocale('ar');assert.equal(i.t(message),'الحالة مرحباً / Hello');
 const markup=i.markup(i.msg`Paid ${'12.001'} for ${'<img src=x onerror=alert(1)> "Hello"'}`);
 assert.match(markup,/data-l10n-params=/);assert.doesNotMatch(markup,/<img/);assert.match(markup,/&lt;img/);
});

test('unknown templates retain their exact data while recording the translation gap',()=>{
 const i=createI18n(catalog);i.setLocale('ar');assert.equal(i.t(i.msg`Unknown template ${'Save 000.001'}`),'Unknown template Save 000.001');assert.ok(i.missing().includes('Unknown template {p0}'));
});
test('data-only catalog templates cannot masquerade as translated unknown API errors',()=>{
 const i=createI18n({...catalog,'{p0} {p1}':{en:'{p0} {p1}',ar:'{p0} {p1}'}});
 assert.equal(i.has('Synthetic diagnostic 000.001'),false);
});
