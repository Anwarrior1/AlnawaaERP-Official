// Keep existing runtime-role checks and place the fixtures' five fixed screenshot files in scratch.
"use strict";

require("./runtime-role.cjs");
require("./browser-diagnostics.cjs");

const fs = require("node:fs");
const path = require("node:path");
const filenames = new Set([
  "alnawaa-ui01a-desktop-en.png",
  "alnawaa-ui01a-mobile-ar.png",
  "alnawaa-ui01b-ledger-en.png",
  "alnawaa-ui01b-mobile-ar.png",
  "alnawaa-ui01b-overview-en.png",
]);

const writeFileSync = fs.writeFileSync;
fs.writeFileSync = function (filename, ...args) {
  if (typeof filename === "string" && path.dirname(filename) === "/private/tmp" &&
      filenames.has(path.basename(filename))) {
    filename = path.join(process.env.TMPDIR, "artifacts", path.basename(filename));
  }
  return writeFileSync.call(this, filename, ...args);
};
