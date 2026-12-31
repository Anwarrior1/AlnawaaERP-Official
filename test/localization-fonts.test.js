const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file));
function table(bytes, name) {
  for (let i = 0; i < bytes.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    if (bytes.toString('ascii', at, at + 4) === name) {
      return bytes.subarray(bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 8) + bytes.readUInt32BE(at + 12));
    }
  }
  assert.fail(`Missing TrueType ${name} table`);
}
function names(bytes) {
  const name = table(bytes, 'name');
  const values = [];
  for (let i = 0; i < name.readUInt16BE(2); i++) {
    const at = 6 + i * 12;
    if (name.readUInt16BE(at) !== 3) continue;
    const start = name.readUInt16BE(4) + name.readUInt16BE(at + 10);
    const text = Buffer.from(name.subarray(start, start + name.readUInt16BE(at + 8))).swap16().toString('utf16le');
    values.push([name.readUInt16BE(at + 6), text]);
  }
  return values;
}
test('bundled Cairo assets retain supplied bytes, real weights, copyright and OFL metadata', () => {
  const license = read('public/fonts/OFL-Cairo.txt').toString();
  for (const [variant, supplied, weight] of [
    ['regular', 'Regular-4', 400], ['semibold', 'SemiBold-3', 600],
  ]) {
    const font = read(`public/fonts/cairo-statement-${variant}.ttf`);
    assert.deepEqual(font, read(`fonts/ArbFONTS-Cairo-${supplied}.ttf`));
    assert.equal(table(font, 'OS/2').readUInt16BE(4), weight);
    assert.equal(table(font, 'OS/2').readUInt16BE(8), 0);
    for (const [id, text] of names(font)) {
      if (id === 0) assert.ok(license.includes(text), 'retain exact embedded copyright');
      if (id === 13) assert.match(text, /SIL Open Font License, Version 1\.1/);
    }
  }
  for (const section of ['PREAMBLE', 'DEFINITIONS', 'PERMISSION & CONDITIONS', 'TERMINATION', 'DISCLAIMER', 'OTHER DEALINGS IN THE FONT SOFTWARE.']) {
    assert.ok(license.includes(section), `complete license includes ${section}`);
  }
});
test('Arabic faces reuse the existing same-origin font URLs with truthful weights and swap', () => {
  const css = read('public/localization.css').toString();
  const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((match) => match[1]);
  assert.equal(faces.length, 2);
  for (const [index, weight] of [400, 600].entries()) {
    assert.match(faces[index], /font-family:\s*"Cairo"/);
    assert.match(faces[index], new RegExp(`font-weight:\\s*${weight}\\s*;`));
    assert.match(faces[index], /font-display:\s*swap/);
    assert.match(faces[index], new RegExp(`/fonts/cairo-statement-${index ? 'semibold' : 'regular'}\\.ttf`));
  }
  assert.doesNotMatch(css, /https?:|@import|CairoStatement(?:Regular|SemiBold)/);
  assert.match(css, /html\[lang="ar"\] body/);
  assert.match(css, /font-synthesis:\s*none/);
});
test('direction overrides retain natural RTL row order, isolate data, and limit mirroring', () => {
  const css = read('public/localization.css').toString();
  assert.match(css, /\.report-card[^}]*flex-direction:\s*row\s*;/s);
  assert.match(css, /\.l10n-data[^}]*direction:\s*ltr[^}]*unicode-bidi:\s*isolate/s);
  assert.match(css, /\.l10n-directional-icon[^}]*scaleX\(-1\)/s);
  assert.doesNotMatch(css, /(?:\.app-icon|\bimg|\bsvg)\s*\{[^}]*scaleX/s);
  assert.match(css, /:focus-visible/);
  assert.match(css, /inset-inline-end/);
  assert.match(css, /max-block-size/);
  assert.match(css, /overflow:\s*auto/);
});
