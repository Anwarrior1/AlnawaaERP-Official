"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { calculateCustomerStatement } = require("../lib/customer-statement");
const root = path.resolve(__dirname, "..");

test("public approved template is an unchanged copy of refs/1.png", () => {
  assert.deepEqual(fs.readFileSync(path.join(root, "public/assets/customer-statement-1.png")), fs.readFileSync(path.join(root, "refs/1.png")));
});

test("statement Cairo runtime fonts preserve both provided source files", () => {
  for (const [source, runtime] of [["ArbFONTS-Cairo-Regular-4.ttf", "cairo-statement-regular.ttf"], ["ArbFONTS-Cairo-SemiBold-3.ttf", "cairo-statement-semibold.ttf"]]) {
    assert.deepEqual(fs.readFileSync(path.join(root, "refs", source)), fs.readFileSync(path.join(root, "public/fonts", runtime)));
  }
});

test("built runtime renders the template PDF without any refs directory", async () => {
  const deployment = fs.mkdtempSync("/private/tmp/alnawaa-statement-deployment-");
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
