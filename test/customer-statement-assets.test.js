"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const PNG = require("png-js");
const { calculateCustomerStatement } = require("../lib/customer-statement");
const root = path.resolve(__dirname, "..");

test("public approved template is an unchanged copy of refs/1.png", () => {
  assert.deepEqual(fs.readFileSync(path.join(root, "public/assets/customer-statement-1.png")), fs.readFileSync(path.join(root, "refs/1.png")));
});

test("customer statement keeps white paper and uninterrupted header artwork without changing protected pixels", async () => {
  const image = fs.readFileSync(path.join(root, "refs/1.png"));
  const png = new PNG(image);
  const pixels = await new Promise((resolve) => png.decode(resolve));
  assert.equal(png.width, 4419);
  assert.equal(png.height, 6250);

  const pixelsOutsideHeaderPatches = crypto.createHash("sha256");
  const headerForegroundPixels = crypto.createHash("sha256");
  let headerPatchPixels = 0;
  let oldBackgroundPixels = 0;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const pixelIndex = offset / 4;
    const x = pixelIndex % png.width;
    const y = Math.floor(pixelIndex / png.width);
    const [red, green, blue, alpha] = pixels.subarray(offset, offset + 4);
    const white = red === 255 && green === 255 && blue === 255 && alpha === 255;
    const headerPatchRegion = (x < 1900 && y < 1000) || (x > 2500 && y < 1300);
    const lightPatch = headerPatchRegion && !white && red >= 235 && green >= 230 && blue >= 215;
    if (red === 245 && green === 240 && blue === 229 && alpha === 255) {
      oldBackgroundPixels += 1;
    }
    const entry = Buffer.allocUnsafe(8);
    entry.writeUInt32BE(pixelIndex, 0);
    entry[4] = red; entry[5] = green; entry[6] = blue; entry[7] = alpha;
    if (!headerPatchRegion) pixelsOutsideHeaderPatches.update(entry);
    else if (lightPatch) headerPatchPixels += 1;
    else if (!white) headerForegroundPixels.update(entry);
  }

  assert.equal(oldBackgroundPixels, 0);
  assert.equal(headerPatchPixels, 0);
  assert.equal(pixelsOutsideHeaderPatches.digest("hex"), "c1a1d4b9482983a255de9a954121ca077c871f4d76e89d063dea3e7a89f9f854");
  assert.equal(headerForegroundPixels.digest("hex"), "369a42f9f870e2ba8730182b692e7d2042429dfa9f341f9273c5d4547c97a4af");
});

test("statement Cairo runtime fonts preserve both provided source files", () => {
  for (const [source, runtime] of [["ArbFONTS-Cairo-Regular-4.ttf", "cairo-statement-regular.ttf"], ["ArbFONTS-Cairo-SemiBold-3.ttf", "cairo-statement-semibold.ttf"]]) {
    assert.deepEqual(fs.readFileSync(path.join(root, "refs", source)), fs.readFileSync(path.join(root, "public/fonts", runtime)));
  }
});

test("built runtime renders the template PDF without any refs directory", async () => {
  const deployment = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), "alnawaa-statement-deployment-"));
  try {
    for (const directory of ["lib", "scripts", "public/assets", "public/fonts"]) fs.mkdirSync(path.join(deployment, directory), { recursive: true });
    for (const file of ["customer-statement-template.js", "customer-statement-pdf.js", "customer-statement-pdf-text.js"]) {
      fs.copyFileSync(path.join(root, "lib", file), path.join(deployment, "lib", file));
    }
    fs.copyFileSync(path.join(root, "scripts/prepare-statement-assets.js"), path.join(deployment, "scripts/prepare-statement-assets.js"));
    fs.copyFileSync(path.join(root, "public/customer-statement-layout.js"), path.join(deployment, "public/customer-statement-layout.js"));
    for (const asset of ["customer-statement-1.png", "customer-statement-template.png", "statement-regular.ttf", "statement-bold.ttf"]) {
      fs.copyFileSync(path.join(root, "public/assets", asset), path.join(deployment, "public/assets", asset));
    }
    fs.symlinkSync(path.join(root, "node_modules"), path.join(deployment, "node_modules"), "dir");
    for (const font of ["cairo-statement-regular.ttf", "cairo-statement-semibold.ttf"]) {
      fs.copyFileSync(path.join(root, "public/fonts", font), path.join(deployment, "public/fonts", font));
    }
    execFileSync(process.execPath, ["scripts/prepare-statement-assets.js"], { cwd: deployment });
    assert.equal(fs.existsSync(path.join(deployment, "refs")), false);
    const statement = calculateCustomerStatement({ customer: { id: "c1", name: "صيدلية النور" }, sales: [], payments: [] });
    const { renderCustomerStatementPdf } = require(path.join(deployment, "lib/customer-statement-pdf.js"));
    const pdf = await renderCustomerStatementPdf(statement, { currency: "LYD" });
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 1_000_000);
    assert.match(pdf.toString("latin1"), /Cairo-Regular/);
    assert.match(pdf.toString("latin1"), /Cairo-SemiBold/);
  } finally {
    fs.rmSync(deployment, { recursive: true, force: true });
  }
});
