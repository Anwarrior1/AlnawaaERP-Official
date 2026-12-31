'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const catalog = require('../public/localization-catalog');
const root = path.resolve(__dirname, '..');
const params = value => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

test('catalog rejects duplicate keys before evaluation and retains bilingual parameter parity', () => {
  const source = fs.readFileSync(path.join(root, 'public/localization-catalog.js'), 'utf8');
  const pairs = [...source.matchAll(/^ {2}("(?:[^"\\]|\\.)*"):\s*\{/gm)].map(match => JSON.parse(match[1]));
  assert.equal(new Set(pairs).size, pairs.length, 'duplicate source keys must not be overwritten');
  assert.equal(pairs.length, Object.keys(catalog).length);
  for (const [key, entry] of Object.entries(catalog)) {
    assert.deepEqual(Object.keys(entry).sort(), ['ar', 'en'], key);
    for (const lang of ['en', 'ar']) assert.ok(typeof entry[lang] === 'string' && entry[lang].trim(), `${key}: ${lang}`);
    assert.deepEqual(params(entry.en), params(entry.ar), key);
    if (!key.startsWith('validation.')) assert.deepEqual(params(key), params(entry.en), key);
  }
});

test('reviewed backend failures and confirmation stages retain specific Arabic explanations', () => {
  for (const key of ['Too many requests. Please retry shortly.', 'Invalid request token',
    '{p0} expired batch is blocked from sale.', '{p0} expired batches are blocked from sale.',
    '{p0} product is approaching expiry.', '{p0} products are approaching expiry.',
    'Request body too large', 'The data changed on another ERP instance. Reload and retry the operation.',
    'Accounting permission denied by the current role or control policy',
    'Allocation exceeds invoice remaining balance',
    'Journal requires at least two non-zero balanced debit and credit lines',
    'Void expense {p0}? This reverses the bank/cashbox transaction.',
    'Void expense {p0}? This reverses the bank/cashbox transaction. The linked salary payment will also be removed.']) {
    assert.ok(catalog[key]?.ar, `missing reviewed message: ${key}`);
    assert.match(catalog[key].ar, /[\u0600-\u06ff]/);
    assert.notEqual(catalog[key].ar, key);
  }
});

test('source inventory rejects unreviewed presentation candidates and unmapped literal API failures', () => {
  const audit = JSON.parse(execFileSync(process.execPath, ['scripts/localization-inventory.js', '--check'], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
  assert.deepEqual(audit.unresolvedCandidates, [], 'review each new literal by file/surface; never exclude entire files');
  assert.deepEqual(audit.unmappedBackendErrors, [], 'retain the specific API rejection reason in both languages');
  assert.ok(audit.summary.sourceOccurrences > 4000);
  assert.ok(audit.summary.backendErrorOccurrences > 700);
  const aliases = JSON.parse(fs.readFileSync(path.join(root, 'docs/localization/source-aliases.json'), 'utf8'));
  for (const [source, key] of Object.entries(aliases)) assert.ok(catalog[key], `unknown legacy Arabic key: ${source}`);
  const exclusions = JSON.parse(fs.readFileSync(path.join(root, 'docs/localization/source-exclusions.json'), 'utf8'));
  for (const entry of exclusions) {
    assert.equal(entry.reviewStatus, 'reviewed');
    for (const field of ['file', 'surface', 'value', 'category', 'reason']) assert.ok(entry[field]?.trim(), field);
    assert.ok(entry.file.endsWith('.js') || entry.file.endsWith('.html'));
  }
});
