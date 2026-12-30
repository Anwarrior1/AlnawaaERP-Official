"use strict";
const { crc32 } = require("node:zlib");
const PDFDocument = require("pdfkit");
const { FONT_REGULAR } = require("./customer-statement-template");
const { installStatementTextLayout } = require("./customer-statement-pdf-text");
const catalog = require("../public/localization-catalog");
const { formatQuantity } = require("../public/sales-analytics");

function salesAnalyticsExportRows(report, locale) {
  const label = key => catalog[key]?.[locale] ?? key;
  const value = amount => amount ?? label("Unavailable");
  const row = item => [value(item.gross), value(item.discount), value(item.returns), value(item.adjustments), formatQuantity(item, label), value(item.net)];
  const scope = [
    [label("Sales Analytics"), label(report.filters.view === "client" ? "By Client" : "By Product"), report.currency],
    [label(report.filters.detail === "returns" ? "Movement date" : "Posting date"), report.filters.from, report.filters.to],
    ...["clientId", "productId", "category", "representativeId", "warehouseId", "clientSearch", "productSearch"].filter(key => Object.hasOwn(report.filters, key)).map(key => [
      label({ clientId: "Client", productId: "Product", category: "Category", representativeId: "Sales representative", warehouseId: "Warehouse",
        clientSearch: "Customer search", productSearch: "Medicine search" }[key]),
      report.filters[key] === "unknown" ? label("Unknown") : report.filters[key],
    ]),
  ];
  if (report.distribution) return [
    ...scope,
    [label("This page"), String(Math.min((report.pagination?.offset ?? 0) + 1, report.pagination?.total ?? report.rows.length)),
      String(Math.min((report.pagination?.offset ?? 0) + report.rows.length, report.pagination?.total ?? report.rows.length)),
      String(report.pagination?.total ?? report.rows.length)],
    [label("Sales value is gross invoiced value; document concessions are not allocated to medicines.")],
    [label("Quantities use recorded stock units per medicine. Returns use their posting dates.")],
    [label(report.filters.level === "invoices" ? "Invoice" : report.filters.view === "product" ? "Medicine" : "Customer"),
      label("Product code"), label("Gross sold quantity"), label("Returned quantity"), label("Net sold quantity"),
      label("Purchasing customers"), label("Sales value"), label("Related invoices"), label("Invoice count")],
    ...report.rows.map(item => [item.label ?? label("Unknown"), value(item.productCode), value(item.grossQuantity),
      value(item.returnedQuantity), value(item.netQuantity), report.filters.view === "product" ? value(item.customerCount) : label("Not applicable"),
      value(item.gross), (item.invoices ?? (item.invoice ? [item.invoice] : [])).map(invoice => invoice.label).join("; "), String(item.invoiceCount)]),
  ];
  if (report.filters.detail === "returns") return [
    ...scope, [label("Posted physical return movements")],
    [label("Movement date"), label("Client"), label("Product"), label("Warehouse"), label("Sales representative"), label("Quantity")],
    ...report.rows.map(item => [item.movementDate, item.clientName ?? label("Unknown"), item.productName ?? label("Unknown"),
      item.warehouseName ?? label("Unknown warehouse"), item.representativeName ?? label("Unknown"), formatQuantity(item, label)]),
  ];
  return [
    ...scope, [label("Posted sales, AR and tax/FX movements")],
    report.net == null ? [label("Net sales unavailable until reconciled")] : [label("Reconciled period net sales"), report.net, report.currency],
    ...(report.frozenRates ?? []).map(({ currencyCode, rate }) => [label("Frozen exchange rate"), currencyCode, rate]),
    [label("Record"), label("Gross invoiced sales"), label("Discounts"), label("Returns"), label("Unallocated adjustments"), label("Quantity"), label("Net sales")],
    ...report.rows.map(item => [item.label ?? label("Unknown"), ...row(item)]),
    ...(report.filters.view === "product" && report.documentAdjustments
      ? [[label("Document-level adjustments"), ...row(report.documentAdjustments)]] : []),
  ];
}

function xmlText(value) {
  return String(value).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "\uFFFD")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Small, stored ZIP with a central directory. Package paths are constants.
function workbookZip(files) {
  const data = [], directory = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = Buffer.from(path), bytes = Buffer.from(xml);
    const crc = crc32(bytes);
    const header = Buffer.alloc(30), entry = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(bytes.length, 18);
    header.writeUInt32LE(bytes.length, 22);
    header.writeUInt16LE(name.length, 26);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    header.copy(entry, 6, 4, 28);
    entry.writeUInt32LE(offset, 42);
    data.push(header, name, bytes);
    directory.push(entry, name);
    offset += header.length + name.length + bytes.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(directory.reduce((sum, chunk) => sum + chunk.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...data, ...directory, end]);
}

function xlsx(rows, locale) {
  const sheet = rows.map(row => `<row>${row.map(value => `<c t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`).join("")}</row>`).join("");
  return workbookZip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Sales Analytics" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="${locale === "ar" ? 1 : 0}"/></sheetViews><sheetData>${sheet}</sheetData></worksheet>`,
  });
}

function pdf(rows, locale) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
    const chunks = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.registerFont("Analytics", FONT_REGULAR);
    installStatementTextLayout(doc, "Analytics");
    doc.font("Analytics").fontSize(11);
    for (const row of rows) doc.text(row.join("  |  "), { align: locale === "ar" ? "right" : "left" }).moveDown(0.3);
    doc.end();
  });
}

async function exportSalesAnalytics(report, locale, format) {
  if (!["xlsx", "pdf"].includes(format) || !["ar", "en"].includes(locale)) {
    throw Object.assign(new Error("Unsupported sales analytics export"), { statusCode: 400 });
  }
  if (!Array.isArray(report.rows) || report.rows.length > 200) {
    throw Object.assign(new Error("Narrow the sales analytics range before exporting"), { statusCode: 409 });
  }
  const rows = salesAnalyticsExportRows(report, locale);
  return format === "xlsx" ? xlsx(rows, locale) : pdf(rows, locale);
}

module.exports = { exportSalesAnalytics, salesAnalyticsExportRows };
