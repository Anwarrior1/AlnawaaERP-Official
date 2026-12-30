"use strict";

// Pure presentation geometry shared by browser preview/print and PDF.
// The caller measures the loaded Cairo fonts. No network or accounting work.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CustomerStatementLayout = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
const IMAGE = { width: 4419, height: 6250 };
const A4 = { width: 210, height: 297 };
const ROW_TOP = 1800;
const ROW_HEIGHT = 140;
const ROW_CAPACITY = 20;
const COLUMNS = [
  { key: "runningBalance", x: 180, width: 745, align: "center", direction: "ltr", money: true, bold: true },
  { key: "credit", x: 925, width: 700, align: "center", direction: "ltr", money: true },
  { key: "debit", x: 1625, width: 755, align: "center", direction: "ltr", money: true },
  { key: "reference", x: 2380, width: 650, align: "center", direction: "ltr" },
  { key: "description", x: 3030, width: 600, align: "right", direction: "rtl" },
  { key: "date", x: 3630, width: 660, align: "center", direction: "ltr" },
];

function templateBounds(pageWidth = A4.width, pageHeight = A4.height) {
  const scale = Math.min(pageWidth / IMAGE.width, pageHeight / IMAGE.height);
  return { x: (pageWidth - IMAGE.width * scale) / 2, y: (pageHeight - IMAGE.height * scale) / 2,
    width: IMAGE.width * scale, height: IMAGE.height * scale, scale };
}

function normalizeStatementTextScale(value = 1) {
  const scale = Number(value);
  return Number.isFinite(scale) ? Math.min(1.4, Math.max(0.8, scale)) : 1;
}

/** @param {unknown} value */
function formatStatementAmount(value) {
  const match = /^(-?\d+)(?:\.(\d{1,3}))?$/.exec(String(value ?? 0));
  if (!match) throw new Error("Invalid statement amount");
  const whole = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${whole}.${(match[2] ?? "").padEnd(3, "0")}`;
}

function buildCustomerStatementTemplateLayout(statement, settings = {}, measure, options = {}) {
  const amount = formatStatementAmount;
  const currency = settings.currency || "LYD";
  const textScale = normalizeStatementTextScale(options.textScale);
  const rowHeight = Math.ceil(ROW_HEIGHT * Math.max(1, textScale));
  const rowCapacity = Math.floor(ROW_HEIGHT * ROW_CAPACITY / rowHeight);
  const overlays = [];
  const add = (text, box, size = 60, extra = {}) => {
    const fontSize = size * textScale;
    const lines = wrap(text, box.width - 12, fontSize, extra.bold);
    const shown = lines.slice(0, 2);
    if (lines.length > 2) {
      let last = shown[1];
      while (last && measure(last + "…", fontSize, extra.bold) > box.width - 12) last = last.slice(0, -1);
      shown[1] = last + "…";
    }
    shown.forEach((line, index) => overlays.push({ text: line, fullText: String(text), ...box,
      y: box.y + index * fontSize * 1.2, fontSize, align: "right", direction: "rtl", fill: "#22272a", ...extra }));
  };

  const wrap = (text, width, size, bold = false) => {
    const result = [];
    for (const paragraph of String(text).split(/\r?\n/u)) {
      let line = "";
      for (const word of paragraph.split(/\s+/u).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (measure(candidate, size, bold) <= width) { line = candidate; continue; }
        if (line) { result.push(line); line = ""; }
        for (const character of word) {
          if (line && measure(line + character, size, bold) > width) { result.push(line); line = ""; }
          line += character;
        }
      }
      result.push(line);
    }
    return result;
  };
  const pages = [{ overlays: [], rows: [] }];
  // Pixel coordinates calibrated against the original, never a resized copy.
  add(statement.customer.name || "—", { x: 2000, y: 467, width: 1930 }, 66);
  const period = statement.period.mode === "custom"
    ? `\u2066${statement.period.from}\u2069 إلى \u2066${statement.period.to}\u2069` : statement.period.label;
  add(period, { x: 2000, y: 762, width: 1400 }, 60);
  add(statement.generatedAt.slice(0, 10), { x: 2400, y: 1050, width: 1300 }, 60, { direction: "ltr", align: "right" });
  const currentPage = () => pages[pages.length - 1];
  for (const transaction of statement.transactions) {
    const cells = COLUMNS.map((column) => {
      const size = 50 * textScale;
      let text = String(transaction[column.key] || "");
      let lines;
      if (column.money) {
        text = transaction[column.key] === "0.000" && column.key !== "runningBalance" ? "—" : `${amount(transaction[column.key])} ${currency}`;
        if (measure(text, size, column.bold) <= column.width - 60) lines = [text];
        else {
          const number = text === "—" ? text : amount(transaction[column.key]);
          lines = text === "—" ? [text] : [...wrap(number, column.width - 60, size, column.bold), currency];
        }
      } else lines = wrap(text, column.width - 60, size);
      return { column, size, lines };
    });
    const fragments = Math.max(1, ...cells.map((cell) => Math.ceil(cell.lines.length / 2)));
    for (let fragment = 0; fragment < fragments; fragment += 1) {
      if (currentPage().rows.length === rowCapacity) pages.push({ overlays: [], rows: [] });
      const page = currentPage();
      const slot = page.rows.length;
      page.rows.push({ slot, sourceId: transaction.sourceId, sourceType: transaction.sourceType, fragment });
      for (const { column, size, lines } of cells) {
        const selected = lines.slice(fragment * 2, fragment * 2 + 2);
        selected.forEach((text, lineIndex) => {
          page.overlays.push({ text, x: column.x + 24, width: column.width - 48,
            y: ROW_TOP + slot * rowHeight + (selected.length === 1 ? 85 : 55) * Math.max(1, textScale) + lineIndex * 60 * textScale,
            fontSize: size, bold: Boolean(column.bold), align: column.align, direction: column.direction,
            fill: "#22272a", sourceId: transaction.sourceId, sourceType: transaction.sourceType, fragment, column: column.key });
        });
      }
    }
  }
  // Only the approved fields are filled. Complete-period totals appear on the
  // final page; pagination never recomputes balances or duplicates amounts.
  const totals = [statement.totals.debit, statement.totals.credit, statement.totals.closingBalance];
  const metadata = overlays.splice(0);
  totals.forEach((value, index) => add(`${amount(value)} ${currency}`,
    { x: 2400, y: [4935, 5235, 5535][index], width: 1050 }, 60,
    { direction: "ltr", align: "right", bold: true }));
  currentPage().overlays.push(...overlays);
  pages.forEach((page) => page.overlays.unshift(...metadata));
  return { version: "approved-1-v1", image: IMAGE, page: A4, bounds: templateBounds(), templateUrl: "/assets/customer-statement-1.png", textScale, rowCapacity, pages };
}

return { formatStatementAmount, buildCustomerStatementTemplateLayout, templateBounds, normalizeStatementTextScale, IMAGE };
});
