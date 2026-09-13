"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const PNG = require("png-js");

test("public login logo is byte-identical to the supplied Logo.jpg", () => {
  assert.deepEqual(fs.readFileSync(path.join(root,"public/assets/login-logo.jpg")), fs.readFileSync(path.join(root,"refs/Logo.jpg")));
});

test("login uses the new stacked logo and retains the existing ERP sidebar logo", () => {
  const html = fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const login = html.slice(html.indexOf('<section class="login-screen"'), html.indexOf('<div class="app-shell'));
  assert.doesNotMatch(login,/alnawaa-mark\.png|brand-mark|brand-row/);
  assert.ok(login.includes('/assets/login-logo-transparent.png'));
  assert.ok(!login.includes('/assets/login-logo.jpg'));
  assert.match(login,/class="login-brand"[\s\S]*class="login-logo"[\s\S]*<h1>AlnawaaERP<\/h1>[\s\S]*<p>alnawaa medical group<\/p>/);
  assert.ok(html.slice(html.indexOf('<div class="app-shell')).includes('assets/alnawaa-mark.png'));
});

test("login runtime PNG has real transparency and no opaque white canvas", async () => {
  const image = new PNG(fs.readFileSync(path.join(root,"public/assets/login-logo-transparent.png")));
  const pixels = await new Promise(resolve=>image.decode(resolve));
  let clear = 0; let opaqueWhite = 0;
  for(let i=0;i<pixels.length;i+=4) {
    if(pixels[i+3] === 0) clear++;
    if(pixels[i+3]>240 && pixels[i]>245 && pixels[i+1]>245 && pixels[i+2]>245) opaqueWhite++;
  }
  assert.ok(clear > image.width*image.height/2);
  assert.equal(opaqueWhite,0);
  assert.equal(pixels[3],0);
  assert.equal(pixels[image.width*4-1],0);
  assert.equal(pixels[pixels.length-1],0);
  assert.ok(Math.abs(image.width/image.height-1)<0.1,"Removed portrait canvas, retained logo proportions");
});

test("only the isolated TM overlay follows the existing dark theme", () => {
  const html = fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const css = fs.readFileSync(path.join(root,"public/styles.css"),"utf8");
  assert.match(html,/class="login-logo-tm"[^>]*alt="" aria-hidden="true"/);
  assert.match(css,/\.login-logo-tm\s*\{[^}]*display: none;[^}]*clip-path: inset\(11% 6% 81% 82%\);[^}]*filter: brightness\(0\) invert\(1\);/);
  assert.match(css,/body\.theme-dark \.login-logo-tm\s*\{\s*display: block;/);
  assert.match(css,/\.login-logo-frame\s*\{[^}]*width: 112px;/);
});
