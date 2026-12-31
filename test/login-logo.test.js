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

test("login and Sidebar retain the original assets and display the branded wordmark", () => {
  const html = fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const login = html.slice(html.indexOf('<section class="login-screen"'), html.indexOf('<div class="app-shell'));
  assert.doesNotMatch(login,/alnawaa-mark\.png|brand-mark|brand-row/);
  assert.ok(login.includes('/assets/alnawaa-identity.png'));
  assert.ok(!login.includes('/assets/login-logo.jpg'));
  assert.match(login,/class="login-brand"[\s\S]*class="login-logo"[\s\S]*<h1>Alnawaa ERP<\/h1>[\s\S]*<p>Alnawaa Medical Group<\/p>/);
  const sidebar = html.slice(html.indexOf('<aside class="sidebar"'), html.indexOf('<main class="workspace"'));
  assert.match(sidebar, /class="sidebar-brand-symbol" src="\/assets\/alnawaa-identity\.png"/);
  assert.doesNotMatch(sidebar, /brand-mark/);
});

test("login runtime PNG has real transparency and no opaque white canvas", async () => {
  const image = new PNG(fs.readFileSync(path.join(root,"public/assets/alnawaa-identity.png")));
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
  assert.equal(image.width,image.height,"The wheel pivots around a centered, square image.");
});

test("only the isolated TM overlay follows the existing dark theme", () => {
  const html = fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const css = fs.readFileSync(path.join(root,"public/styles.css"),"utf8");
  assert.match(html,/class="login-logo-tm"[^>]*alt="" aria-hidden="true"/);
  assert.match(css,/\.login-logo-tm\s*\{[^}]*display: none;[^}]*clip-path: inset\(7% 0 84% 85%\);[^}]*filter: brightness\(0\) invert\(1\);/);
  assert.match(css,/body\.theme-dark \.login-logo-tm\s*\{\s*display: block;/);
  assert.match(css,/\.login-logo-frame\s*\{[^}]*width: 112px;/);
});

test("the source mark retains all 24 spokes with a centered, padded silhouette", async () => {
  const image = new PNG(fs.readFileSync(path.join(root, "public/assets/alnawaa-identity.png")));
  const pixels = await new Promise(resolve => image.decode(resolve));
  const rings = [Array(12).fill(0), Array(12).fill(0)];
  const extent = [image.width, image.height, 0, 0];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 240) continue;
    const [red, green, blue] = pixels.subarray(i, i + 3);
    const outer = green > red + 40 && blue > red + 40;
    const inner = red > green + 45 && red > blue + 60;
    if (!outer && !inner) continue;
    const x = (i / 4) % image.width;
    const y = Math.floor(i / 4 / image.width);
    const angle = Math.atan2(y - image.height / 2, x - image.width / 2);
    rings[Number(inner)][(Math.round(angle * 6 / Math.PI) + 12) % 12]++;
    extent[0] = Math.min(extent[0], x);
    extent[1] = Math.min(extent[1], y);
    extent[2] = Math.max(extent[2], x);
    extent[3] = Math.max(extent[3], y);
  }
  for (const ring of rings) {
    assert.ok(ring.every(area => area > 4000));
    assert.ok(Math.max(...ring) / Math.min(...ring) < 1.10, "No spoke loses its outer tip.");
  }
  assert.ok(extent.every((edge, index) => index < 2 ? edge > 65 : edge < image.width - 65));
  assert.ok(Math.abs(extent[0] + extent[2] - image.width) < 5);
  assert.ok(Math.abs(extent[1] + extent[3] - image.height) < 5);
});
