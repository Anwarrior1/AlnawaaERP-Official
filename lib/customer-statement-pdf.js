/// <reference path="./statement-dependencies.d.ts" />
"use strict";

const PDFDocument = require("pdfkit");
const { installStatementTextLayout } = require("./customer-statement-pdf-text");
const { drawCustomerStatementTemplate, FONT_REGULAR, FONT_BOLD } = require("./customer-statement-template");


function renderCustomerStatementPdf(statement, settings, options = {}) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, info: {
      Title: `كشف حساب العميل - ${statement.customer.name}`,
      Author: settings.companyName || "AlnawaaERP",
      CreationDate: new Date(statement.generatedAt),
    } });
    /** @type {Buffer[]} */
    const chunks = [];
    document.on("data", (/** @type {Buffer} */ chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    document.registerFont("Statement", FONT_REGULAR);
    document.registerFont("StatementBold", FONT_BOLD);
    installStatementTextLayout(document, "Statement");
    installStatementTextLayout(document, "StatementBold");
    document.font("Statement");
    drawCustomerStatementTemplate(document, statement, settings, options);
    document.end();
  });
}

function statementFilename(statement) {
  const safeName = String(statement.customer.name || "customer")
    .normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "customer";
  const period = statement.period.mode === "custom"
    ? `${statement.period.from}-${statement.period.to}`
    : "all-time";
  return `customer-statement-${safeName}-${period}.pdf`;
}

module.exports = { renderCustomerStatementPdf, statementFilename };
