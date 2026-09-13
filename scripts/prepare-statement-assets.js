"use strict";

const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const assets = path.join(root, "public", "assets");
fs.mkdirSync(assets, { recursive: true });
const fonts = path.join(root, "public", "fonts");
fs.mkdirSync(fonts, { recursive: true });

function copyUnchanged(source, filename, directory = assets) {
  const destination = path.join(directory, filename);
  if (!fs.existsSync(source)) {
    if (fs.existsSync(destination)) return; // Built deployment need not ship refs/.
    throw new Error(`Missing statement asset: ${filename}`);
  }
  if (fs.existsSync(destination)) {
    if (!fs.readFileSync(source).equals(fs.readFileSync(destination))) {
      throw new Error(`Statement asset differs from its source; refusing to overwrite ${filename}`);
    }
    return;
  }
  fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
}

copyUnchanged(path.join(root, "refs", "hh.png"), "customer-statement-template.png");
copyUnchanged(path.join(root, "refs", "1.png"), "customer-statement-1.png");
copyUnchanged(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf"), "statement-regular.ttf");
copyUnchanged(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf"), "statement-bold.ttf");
copyUnchanged(path.join(root, "refs", "ArbFONTS-Cairo-Regular-4.ttf"), "cairo-statement-regular.ttf", fonts);
copyUnchanged(path.join(root, "refs", "ArbFONTS-Cairo-SemiBold-3.ttf"), "cairo-statement-semibold.ttf", fonts);
const image = fs.readFileSync(path.join(assets, "customer-statement-1.png"));
if (image.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  || image.readUInt32BE(16) !== 4419 || image.readUInt32BE(20) !== 6250) {
  throw new Error("Statement template must retain its original 4419 × 6250 dimensions");
}
console.log("Statement public assets verified (unchanged image and Arabic fonts).");
