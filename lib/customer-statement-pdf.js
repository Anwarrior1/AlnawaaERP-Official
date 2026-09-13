"use strict";

const path = require("node:path");
const PDFDocument = require("pdfkit");
const { installStatementTextLayout } = require("./customer-statement-pdf-text");
const { drawCustomerStatementTemplate, FONT_REGULAR, FONT_BOLD } = require("./customer-statement-template");

const ARABIC_PATTERN = /[\u0600-\u06ff]/;
const PDF_MARGIN = 12 * 72 / 25.4;

function renderCustomerStatementPdf(statement, settings, options = {}) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, info: {
      Title: `كشف حساب العميل - ${statement.customer.name}`,
      Author: settings.companyName || "AlnawaaERP",
      CreationDate: new Date(statement.generatedAt),
    } });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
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

function drawDocument(doc, statement, settings, options) {
  const currency = settings.currency || "LYD";
  drawStatementHeader(doc, statement, settings, options);
  const openingY = doc.y + 4;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  doc.save().fillColor("#eff9f8").rect(doc.page.margins.left, openingY, contentWidth, 28).fill().restore();
  doc.font("StatementBold").fontSize(9).fillColor("#123b3a")
    .text(money(statement.openingBalance, currency), doc.page.margins.left + 8, openingY + 9, { width: 160, align: "left", lineBreak: false })
    .text("الرصيد الافتتاحي", doc.page.margins.left + contentWidth - 190, openingY + 8, { width: 182, align: "right", lineBreak: false });
  doc.y = openingY + 38;

  const columns = [
    { key: "runningBalance", label: "الرصيد", width: 94, align: "left", money: true },
    { key: "credit", label: "دائن", width: 70, align: "left", money: true },
    { key: "debit", label: "مدين", width: 78, align: "left", money: true },
    { key: "reference", label: "المرجع", width: 85, align: "center" },
    { key: "description", label: "البيان", width: 125, align: "right" },
    { key: "date", label: "التاريخ", width: 75, align: "center" },
  ];
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  columns.forEach((column) => { column.width *= contentWidth / totalWidth; });
  drawTableHeader(doc, columns);
  if (!statement.transactions.length) {
    const y = doc.y;
    doc.font("Statement").fontSize(9).fillColor("#5b6472")
      .text("لا توجد حركات مالية خلال هذه الفترة.", doc.page.margins.left + 6, y + 9, { width: contentWidth - 12, align: "center" });
    doc.y = y + 34;
    drawHorizontalLine(doc, doc.y);
  } else {
    for (const transaction of statement.transactions) drawTransactionRow(doc, transaction, columns, currency, statement, settings, options);
  }

  const summaryHeight = 142 + statementFooterLayout(doc, settings).height;
  if (doc.y + summaryHeight > pageBottom(doc)) {
    doc.addPage();
    drawStatementHeader(doc, statement, settings, options, true);
  }
  drawSummary(doc, statement, currency);
  drawStatementFooter(doc, settings);
  addPageNumbers(doc, settings.companyName || "AlnawaaERP");
}

function drawStatementHeader(doc, statement, settings, options, continuation = false) {
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const logo = options.logoPath || path.join(__dirname, "..", "public", "assets", "alnawaa-logo-horizontal.png");
  try { doc.image(logo, left + width - 145, doc.y, { fit: [145, 55], align: "right", valign: "top" }); } catch { /* business text remains authoritative */ }

  doc.font("StatementBold").fontSize(15).fillColor("#111827")
    .text(settings.companyName || "", left, doc.y, { width: width - 160, align: textAlign(settings.companyName) });
  const details = [settings.companySubtitle, settings.companyDetails, settings.companyAddress, settings.companyAddressArabic]
    .filter(Boolean).join(" • ");
  doc.font("Statement").fontSize(7.5).fillColor("#4b5563")
    .text(details, left, doc.y + 3, { width: width - 160, align: textAlign(details), lineGap: 1 });
  const contacts = [settings.companyPhone, settings.companyPhoneAlt, settings.companyEmail].filter(Boolean).join(" | ");
  if (contacts) doc.text(contacts, left, doc.y + 2, { width: width - 160, align: "left" });
  doc.y = Math.max(doc.y + 8, 105);
  drawHorizontalLine(doc, doc.y, "#0d9488", 1.4);
  doc.moveDown(0.55);

  doc.font("StatementBold").fontSize(15).fillColor("#111827")
    .text(continuation ? "كشف حساب العميل (تابع)" : "كشف حساب العميل", { align: "center" });
  doc.moveDown(0.45);
  const metaY = doc.y;
  const half = (width - 18) / 2;
  const periodLabel = statement.period.mode === "custom"
    ? `\u2066${statement.period.from}\u2069 إلى \u2066${statement.period.to}\u2069` : statement.period.label;
  const firstHeight = Math.max(
    drawMeta(doc, "فترة كشف الحساب", periodLabel, left, metaY, half, "right"),
    drawMeta(doc, "العميل", statement.customer.name || "—", left + half + 18, metaY, half, "right"),
  );
  const secondY = metaY + firstHeight + 6;
  const secondHeight = Math.max(
    drawMeta(doc, "تاريخ الإصدار", statement.generatedAt.slice(0, 10), left, secondY, half, "left"),
    drawMeta(doc, "الهاتف", statement.customer.phone || "—", left + half + 18, secondY, half, "left"),
  );
  doc.y = secondY + secondHeight + 8;
}

function drawMeta(doc, label, value, x, y, width, valueAlign = "right") {
  doc.font("StatementBold").fontSize(7.5).fillColor("#6b7280").text(label, x, y, { width, align: "right", lineBreak: false });
  doc.font("Statement").fontSize(9).fillColor("#111827").text(String(value), x, y + 12, {
    width, align: valueAlign,
  });
  return Math.max(25, doc.y - y);
}

function drawTableHeader(doc, columns) {
  const left = doc.page.margins.left;
  const y = doc.y;
  doc.save().fillColor("#e6f4f3").rect(left, y, columns.reduce((sum, col) => sum + col.width, 0), 25).fill().restore();
  let x = left;
  doc.font("StatementBold").fontSize(7.5).fillColor("#123b3a");
  for (const column of columns) {
    doc.text(column.label, x + 4, y + 7, { width: column.width - 8, align: "center", lineBreak: false });
    x += column.width;
  }
  doc.y = y + 25;
}

function drawTransactionRow(doc, transaction, columns, currency, statement, settings, options) {
  const display = {
    ...transaction,
    debit: transaction.debit === "0.000" ? "—" : money(transaction.debit, currency),
    credit: transaction.credit === "0.000" ? "—" : money(transaction.credit, currency),
    runningBalance: money(transaction.runningBalance, currency),
  };
  doc.font("Statement").fontSize(7.5);
  const sizes = columns.map((column) => {
    let size = 7.5;
    if (column.money) {
      while (size > 4 && doc.fontSize(size).widthOfString(String(display[column.key])) > column.width - 8) size -= 0.25;
    }
    return size;
  });
  const lines = columns.map((column, index) => {
    doc.fontSize(sizes[index]);
    return wrapCellText(doc, String(display[column.key] || ""), column.width - 8);
  });
  const lineHeight = 11;
  const lineCount = Math.max(1, ...lines.map((cell) => cell.length));
  const nextPage = () => {
    doc.addPage();
    drawStatementHeader(doc, statement, settings, options, true);
    drawTableHeader(doc, columns);
    doc.font("Statement");
  };
  // Keep normal rows together. An exceptionally long note is continued rather
  // than clipped, with amounts appearing only once across its fragments.
  const normalHeight = Math.max(26, lineCount * lineHeight + 14);
  if (doc.y + Math.min(normalHeight, 540) > pageBottom(doc) - 24) nextPage();
  for (let offset = 0; offset < lineCount;) {
    const capacity = Math.floor((pageBottom(doc) - 24 - doc.y - 14) / lineHeight);
    if (capacity < 1) { nextPage(); continue; }
    const count = Math.min(capacity, lineCount - offset);
    const y = doc.y;
    const rowHeight = Math.max(26, count * lineHeight + 14);
    let x = doc.page.margins.left;
    for (const [index, column] of columns.entries()) {
      doc.fontSize(sizes[index]).fillColor("#1f2937");
      lines[index].slice(offset, offset + count).forEach((line, lineIndex) => {
        doc.text(line, x + 4, y + 7 + lineIndex * lineHeight, {
          width: column.width - 8, align: column.align, lineBreak: false,
        });
      });
      x += column.width;
    }
    doc.y = y + rowHeight;
    drawHorizontalLine(doc, doc.y, "#d1d5db", 0.45);
    offset += count;
    if (offset < lineCount) nextPage();
  }
}

function wrapCellText(doc, value, width) {
  const lines = [];
  for (const paragraph of value.split(/\r?\n/u)) {
    let line = "";
    for (const word of paragraph.split(/\s+/u).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (doc.widthOfString(candidate) <= width) { line = candidate; continue; }
      if (line) { lines.push(line); line = ""; }
      // Long unbroken references must wrap too; never drop their suffix.
      for (const character of word) {
        if (line && doc.widthOfString(line + character) > width) { lines.push(line); line = ""; }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawSummary(doc, statement, currency) {
  doc.moveDown(1);
  const width = 245;
  const x = doc.page.width - doc.page.margins.right - width;
  const rows = [
    ["الرصيد الافتتاحي", statement.openingBalance],
    ["إجمالي المدين", statement.totals.debit],
    ["إجمالي الدائن", statement.totals.credit],
    ["الرصيد الختامي", statement.totals.closingBalance],
  ];
  const top = doc.y;
  rows.forEach(([label, value], index) => {
    const y = top + index * 22;
    if (index === rows.length - 1) doc.save().fillColor("#e6f4f3").rect(x, y, width, 22).fill().restore();
    doc.font(index === rows.length - 1 ? "StatementBold" : "Statement").fontSize(9).fillColor("#111827")
      .text(money(value, currency), x + 7, y + 6, { width: 112, align: "left", lineBreak: false })
      .text(label, x + 124, y + 5, { width: width - 131, align: "right", lineBreak: false });
    drawHorizontalLine(doc, y + 22, "#cbd5e1", 0.45, x, width);
  });
  doc.y = top + rows.length * 22 + 8;
}

function drawStatementFooter(doc, settings) {
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const { height, firstLine, address, firstHeight } = statementFooterLayout(doc, settings);
  const y = doc.y + 10;
  doc.save().fillColor("#ef604a").rect(left, y, width, height).fill().restore();
  doc.font("StatementBold").fontSize(7.5).fillColor("#ffffff")
    .text(firstLine, left + 12, y + 10, { width: width - 24, align: "center" });
  if (address) {
    doc.font("Statement").fontSize(7.5).fillColor("#ffffff")
      .text(`العنوان: ${address}`, left + 12, y + 16 + firstHeight, { width: width - 24, align: "center" });
  }
  doc.y = y + height;
}

function statementFooterLayout(doc, settings) {
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right - 24;
  const phones = [settings.companyPhone, settings.companyPhoneAlt].filter(Boolean).join(" / ");
  const email = settings.companyEmail || "";
  const address = settings.companyAddressArabic || settings.companyAddress || settings.companyDetails || "";
  const firstLine = [phones ? `الهاتف: \u2066${phones}\u2069` : "", email ? `البريد الإلكتروني: \u2066${email}\u2069` : ""].filter(Boolean).join("     ");
  doc.font("StatementBold").fontSize(7.5);
  const firstHeight = doc.heightOfString(firstLine, { width });
  doc.font("Statement");
  const addressHeight = address ? doc.heightOfString(`العنوان: ${address}`, { width }) : 0;
  return { firstLine, address, firstHeight, height: Math.max(48, firstHeight + addressHeight + 26) };
}

function addPageNumbers(doc, companyName) {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    const y = pageBottom(doc) - 20;
    doc.font("Statement").fontSize(7).fillColor("#6b7280")
      .text(`${companyName}  •  صفحة ${index + 1} من ${range.count}`, doc.page.margins.left, y, {
        width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        align: "center",
        lineBreak: false,
      });
  }
}

function drawHorizontalLine(doc, y, color = "#cbd5e1", width = 0.6, x = doc.page.margins.left, length) {
  doc.save().strokeColor(color).lineWidth(width).moveTo(x, y)
    .lineTo(x + (length || doc.page.width - doc.page.margins.left - doc.page.margins.right), y).stroke().restore();
}

function pageBottom(doc) {
  return doc.page.height - doc.page.margins.bottom;
}

function textAlign(value) {
  return ARABIC_PATTERN.test(String(value || "")) ? "right" : "left";
}

function money(value, currency) {
  const number = Number(value || 0);
  return `${number.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${currency}`;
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
