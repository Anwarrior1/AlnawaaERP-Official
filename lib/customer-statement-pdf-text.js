/// <reference path="./statement-dependencies.d.ts" />
"use strict";

const bidi = require("bidi-js")();

// Reorder directional runs, not Arabic characters: preserve joined glyphs and
// logical Unicode for text extraction while keeping Latin numbers intact.
/** @param {string} text */
function directionalRuns(text) {
  const embedding = bidi.getEmbeddingLevels(text);
  const { levels } = embedding;
  const mirrors = bidi.getMirroredCharactersMap(text, levels);
  const runs = [];
  for (let start = 0; start < text.length;) {
    const level = levels[start];
    let end = start + 1;
    while (end < text.length && levels[end] === level) end += 1;
    let value = "";
    for (let index = start; index < end; index += 1) value += mirrors.get(index) || text[index];
    value = value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
    if (value) runs.push({ text: value, level });
    start = end;
  }
  const highest = Math.max(0, ...runs.map((run) => run.level));
  for (let level = highest; level >= 1; level -= 1) {
    for (let start = 0; start < runs.length;) {
      if (runs[start].level < level) { start += 1; continue; }
      let end = start + 1;
      while (end < runs.length && runs[end].level >= level) end += 1;
      runs.splice(start, end - start, ...runs.slice(start, end).reverse());
      start = end;
    }
  }
  return runs;
}

function installStatementTextLayout(doc, fontName) {
  doc.font(fontName);
  const embedded = doc._font;
  // Document-local PDFKit adapter: its default layout concatenates separately
  // shaped words in LTR order. Shape whole bidi runs with explicit direction.
  embedded.layout = function layout(text, features, onlyWidth) {
    const glyphs = [];
    const positions = [];
    let advanceWidth = 0;
    for (const run of directionalRuns(text)) {
      const shaped = this.font.layout(run.text, features, undefined, undefined, run.level % 2 ? "rtl" : "ltr");
      shaped.positions.forEach((position, index) => {
        const scaled = {
          xAdvance: position.xAdvance * this.scale,
          yAdvance: position.yAdvance * this.scale,
          xOffset: position.xOffset * this.scale,
          yOffset: position.yOffset * this.scale,
          advanceWidth: shaped.glyphs[index].advanceWidth * this.scale,
        };
        advanceWidth += scaled.xAdvance;
        if (!onlyWidth) { glyphs.push(shaped.glyphs[index]); positions.push(scaled); }
      });
    }
    return { glyphs: onlyWidth ? null : glyphs, positions: onlyWidth ? null : positions, advanceWidth };
  };
}

module.exports = { directionalRuns, installStatementTextLayout };
