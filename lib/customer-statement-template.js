/// <reference path="./statement-dependencies.d.ts" />
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");
const { installStatementTextLayout } = require("./customer-statement-pdf-text");

const TEMPLATE_PATH = path.join(__dirname, "..", "public", "assets", "customer-statement-1.png");
const FONT_REGULAR = path.join(__dirname, "..", "public", "fonts", "cairo-statement-regular.ttf");
const FONT_BOLD = path.join(__dirname, "..", "public", "fonts", "cairo-statement-semibold.ttf");
const sharedLayout = require("../public/customer-statement-layout");
const { IMAGE, templateBounds, normalizeStatementTextScale } = sharedLayout;

function registerStatementFonts(doc) {
  doc.registerFont("Statement", FONT_REGULAR);
  doc.registerFont("StatementBold", FONT_BOLD);
  installStatementTextLayout(doc, "Statement");
  installStatementTextLayout(doc, "StatementBold");
  doc.font("Statement");
}

function validateTemplate() {
  const header = fs.readFileSync(TEMPLATE_PATH).subarray(0, 24);
  if (header.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
    || header.readUInt32BE(16) !== IMAGE.width || header.readUInt32BE(20) !== IMAGE.height) {
    throw new Error("Customer statement template must be the unchanged 4419 × 6250 refs/1.png");
  }
}

function buildCustomerStatementTemplateLayout(statement, settings = {}, suppliedDoc, options = {}) {
  validateTemplate();
  const doc = suppliedDoc || new PDFDocument({ size: "A4", margin: 0 });
  if (!suppliedDoc) { registerStatementFonts(doc); doc.resume(); }
  const measure = (text, size, bold = false) => doc.font(bold ? "StatementBold" : "Statement").fontSize(size).widthOfString(text);
  try { return sharedLayout.buildCustomerStatementTemplateLayout(statement, settings, measure, options); }
  finally { if (!suppliedDoc) doc.end(); }
}

function drawCustomerStatementTemplate(doc, statement, settings, options = {}) {
  const layout = buildCustomerStatementTemplateLayout(statement, settings, doc, options);
  const bounds = templateBounds(doc.page.width, doc.page.height);
  layout.pages.forEach((page, index) => {
    if (index) doc.addPage({ size: "A4", margin: 0 });
    doc.image(TEMPLATE_PATH, bounds.x, bounds.y, { width: bounds.width, height: bounds.height });
    for (const overlay of page.overlays) {
      const text = `${overlay.direction === "rtl" ? "\u2067" : "\u2066"}${overlay.text}\u2069`;
      doc.font(overlay.bold ? "StatementBold" : "Statement").fontSize(overlay.fontSize * bounds.scale).fillColor(overlay.fill);
      const remaining = overlay.width * bounds.scale - doc.widthOfString(text);
      const x = bounds.x + overlay.x * bounds.scale + (overlay.align === "right" ? remaining : overlay.align === "center" ? remaining / 2 : 0);
      // Every model entry is already one fitted line. Do not hand its box to
      // PDFKit's paragraph wrapper, which can wrap a final digit by rounding.
      doc.text(text, x, bounds.y + overlay.y * bounds.scale, { baseline: "alphabetic", lineBreak: false });
    }
  });
}

module.exports = { buildCustomerStatementTemplateLayout, drawCustomerStatementTemplate, templateBounds, registerStatementFonts,
  TEMPLATE_PATH, FONT_REGULAR, FONT_BOLD, normalizeStatementTextScale };
