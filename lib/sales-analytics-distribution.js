"use strict";
const { decimalUnits, formatUnits } = require("./accounting-reports");

const MAX_EVENTS = 1000, MAX_ROWS = 200;
const fail = message => Object.assign(new Error(message), { statusCode: 500 });
const matches = (value, search) => !search || String(value ?? "").toLocaleLowerCase().includes(search.toLocaleLowerCase());

// Shared with the existing report: incomplete money never becomes invented product allocation.
function invoiceLines(event) {
  const gross = decimalUnits(event.gross), absolute = gross < 0n ? -gross : gross;
  const lines = Array.isArray(event.lines) ? event.lines.filter(line => line.kind !== "BONUS") : [];
  return lines.every(line => line.productId && decimalUnits(line.amount) >= 0n) &&
    lines.reduce((sum, line) => sum + decimalUnits(line.amount), 0n) === absolute
    ? lines : [{ productId: null, productName: null, category: null, amount: formatUnits(absolute) }];
}

async function readReturnedQuantities(tx, filters) {
  const { from, to, clientId, productId, representativeId, category, warehouseId, clientSearch, productSearch } = filters;
  return tx.$queryRaw`
    /* sales-distribution-returns: one row per immutable movement, no allocation fan-out */
    SELECT m.id AS "movementId", m.date::text AS "postingDate", m.quantity,
           m."medicineId" AS "productId", m."productSnapshot"->>'name' AS "productName",
           medicine.sku AS "productCode", note."saleId", note."customerId" AS "clientId", note."customerName" AS "clientName",
           note."journalEntryId" AS "noteJournalId", m."originalMovementId", sold.v->>'kind' AS "lineKind",
           issue_workflow.snapshot->'source'->>'invoiceNumber' AS "invoiceNumber",
           cap."representativeId", captured.v->>'category' AS category,
           captured.v->'warehouseAllocations' AS "warehouseAllocations"
    FROM "InventoryMovement" m
    JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' AND w.kind='sales-return'
    JOIN "InventoryMovement" issue ON issue.id=m."returnedMovementId" AND issue.kind='issue'
    JOIN "InventoryAccountingWorkflow" issue_workflow ON issue_workflow.id=issue."workflowId" AND issue_workflow.status='posted'
    JOIN "SalesAccountingWorkflow" note ON note.id=w.payload->>'noteWorkflowId' AND note.status='posted'
      AND note."saleId"=issue_workflow.payload->>'saleId'
    JOIN "JournalSourceClaim" claim ON claim."sourceType"='sale' AND claim."sourceId"=note."saleId"
      AND claim."journalEntryId"=note."originalJournalId"
    LEFT JOIN "Medicine" medicine ON medicine.id=m."medicineId"
    LEFT JOIN "SalesAnalyticsPosting" posting ON posting."journalEntryId"=claim."journalEntryId" AND posting."saleId"=claim."sourceId"
    LEFT JOIN "SalesAnalyticsCapture" cap ON cap."saleId"=posting."saleId" AND cap.revision=posting.revision
    LEFT JOIN LATERAL (
      SELECT item.v FROM jsonb_array_elements(issue_workflow.snapshot->'source'->'items') item(v)
      WHERE item.v->>'id'=issue."sourceLineId" LIMIT 1
    ) sold ON true
    LEFT JOIN LATERAL (
      SELECT item.v FROM jsonb_array_elements(cap.lines) item(v)
      WHERE item.v->>'productId'=m."medicineId" AND item.v->>'kind'=sold.v->>'kind'
        AND item.v->>'lineNumber'=sold.v->>'lineNumber' LIMIT 1
    ) captured ON true
    WHERE m.kind='sales-return' AND m.quantity<>0 AND m.date BETWEEN ${from}::date AND ${to}::date
      AND (${clientId ?? null}::text IS NULL OR coalesce(note."customerId",'unknown')=${clientId ?? null})
      AND (${productId ?? null}::text IS NULL OR m."medicineId"=${productId ?? null})
      AND (${representativeId ?? null}::text IS NULL OR coalesce(cap."representativeId",'unknown')=${representativeId ?? null})
      AND (${category ?? null}::text IS NULL OR coalesce(captured.v->>'category','unknown')=${category ?? null})
      AND (${clientSearch ?? null}::text IS NULL OR position(lower(${clientSearch ?? ""}) in lower(coalesce(note."customerName",'')))>0)
      AND (${productSearch ?? null}::text IS NULL OR position(lower(${productSearch ?? ""}) in lower(coalesce(m."productSnapshot"->>'name','')||' '||coalesce(medicine.sku,'')))>0)
      AND (${warehouseId ?? null}::text IS NULL
        OR (${warehouseId ?? null}='unknown' AND coalesce(jsonb_array_length(captured.v->'warehouseAllocations'),0)=0)
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(captured.v->'warehouseAllocations') allocation(v)
          WHERE allocation.v->>'warehouseId'=${warehouseId ?? null}))
    ORDER BY m.date, m.id LIMIT ${MAX_ROWS + 1}`;
}

function distributionReport(events, movements, filters, legacy, codes = [], inventoryAllowed = true) {
  const base = { ...legacy, distribution: true, filters, rows: null, choices: {},
    documentAdjustments: filters.productSearch || filters.clientSearch ? null : legacy.documentAdjustments,
    quantityBasis: "recorded-stock-units-per-medicine", returnBasis: "posted-attributable-inventory-returns",
    returnsCoverage: inventoryAllowed ? "recorded" : "permission-denied" };
  if (!legacy.rows || events.length > MAX_EVENTS) return base;
  if (movements.length > MAX_ROWS) return { ...base, coverage: "return-limit-exceeded" };
  const codeMap = new Map(codes.map(row => [row.id, row.sku || null]));
  const rows = new Map(), seen = new Set(), claims = new Set(), returnedNotes = new Set();
  const choices = { Products: new Map(), Clients: new Map(), Categories: new Map(), Reps: new Map(), Warehouses: new Map() };
  const financialReturns = new Map();
  for (const event of events.filter(e => e.kind === "return")) {
    const notes = financialReturns.get(event.saleId) ?? new Set();
    notes.add(event.rootId ?? event.id);
    financialReturns.set(event.saleId, notes);
  }
  function choice(type, id, label, code) {
    if (choices[type].size < MAX_ROWS) choices[type].set(id ?? null, { id: id ?? null, label: label ?? null, ...(code ? { code } : {}) });
  }
  function selected(item) {
    return (!filters.clientId || filters.clientId === (item.clientId ?? "unknown")) &&
      (!filters.productId || filters.productId === (item.productId ?? "unknown")) &&
      (!filters.category || filters.category === (item.category ?? "unknown")) &&
      (!filters.representativeId || filters.representativeId === (item.representativeId ?? "unknown")) &&
      matches(item.clientName, filters.clientSearch) &&
      (!filters.productSearch || matches(item.productName, filters.productSearch) || matches(item.productCode, filters.productSearch));
  }
  function bucket(item) {
    const id = filters.level === "invoices" ? item.saleId : filters.view === "product" ? item.productId : item.clientId;
    const key = id ?? "unknown";
    if (!rows.has(key)) rows.set(key, { id: id ?? null,
      label: filters.level === "invoices" ? item.invoiceNumber ?? item.saleId : filters.view === "product" ? item.productName : item.clientName,
      productCode: filters.view === "product" || filters.level === "invoices" ? item.productCode ?? null : null,
      gross: 0n, moneyIncomplete: false, products: new Map(), customers: new Map(), countedEvents: new Set(), invoices: new Map() });
    const row = rows.get(key);
    if (!row.products.has(item.productId)) row.products.set(item.productId, { productId: item.productId, label: item.productName,
      productCode: item.productCode ?? null, sold: 0n, returned: 0n, incomplete: !item.productId, returnIncomplete: !inventoryAllowed || !item.productId });
    if (item.saleId) row.invoices.set(item.saleId, { id: item.saleId, label: item.invoiceNumber ?? item.saleId,
      href: `/api/sales-accounting/invoices/${encodeURIComponent(item.saleId)}` });
    return [row, row.products.get(item.productId)];
  }
  for (const event of events) {
    if (seen.has(event.id)) throw fail("Duplicate posted invoice source claim");
    seen.add(event.id);
    if (event.kind !== "invoice") continue;
    const amount = decimalUnits(event.gross), sign = event.sign ?? (amount < 0n ? -1 : 1);
    if (![1, -1].includes(sign)) throw fail("Invalid posted invoice direction");
    if (event.saleId) {
      const claim = `${event.saleId}:${sign}`;
      if (claims.has(claim)) throw fail("Duplicate posted invoice source claim");
      claims.add(claim);
    }
    const lineIds = new Set();
    for (const line of invoiceLines(event)) {
      if (line.lineNumber != null) {
        if (lineIds.has(line.lineNumber)) throw fail("Duplicate posted invoice line");
        lineIds.add(line.lineNumber);
      }
      const item = { ...event, ...line, productCode: codeMap.get(line.productId) ?? line.productCode ?? null };
      choice("Products", item.productId, item.productName, item.productCode);
      choice("Clients", item.clientId, item.clientName);
      choice("Categories", item.category, item.category);
      choice("Reps", item.representativeId, item.representativeName);
      const allocations = item.warehouseAllocations ?? [];
      for (const a of allocations) choice("Warehouses", a.warehouseId, a.warehouseName);
      if (!allocations.length) choice("Warehouses", null, null);
      if (!selected(item)) continue;
      const allocation = allocations.find(a => a.warehouseId === filters.warehouseId);
      if (filters.warehouseId && (filters.warehouseId === "unknown" ? allocations.length : !allocation)) continue;
      const [row, product] = bucket(item);
      row.gross += BigInt(sign) * decimalUnits(line.amount);
      if (allocation && allocations.length > 1) row.moneyIncomplete = true;
      const quantity = allocation ? allocation.quantity : line.quantity;
      if (!Number.isSafeInteger(quantity) || quantity < 1) product.incomplete = true;
      else product.sold += BigInt(sign) * BigInt(quantity);
      if (!row.countedEvents.has(event.id)) {
        row.countedEvents.add(event.id);
        if (item.clientId) {
          const purchases = row.customers.get(item.clientId) ?? new Map(), source = event.saleId ?? event.rootId ?? event.id;
          purchases.set(source, (purchases.get(source) ?? 0) + sign);
          row.customers.set(item.clientId, purchases);
        } else row.customerIncomplete = true;
      }
      if (financialReturns.has(item.saleId)) {
        product.returnNotes ??= new Set();
        for (const note of financialReturns.get(item.saleId)) product.returnNotes.add(note);
      }
    }
  }
  seen.clear();
  for (const movement of movements) {
    if (seen.has(movement.movementId)) throw fail("Duplicate returned movement");
    seen.add(movement.movementId);
    if (movement.lineKind === "BONUS") continue;
    const item = { ...movement, productCode: codeMap.get(movement.productId) ?? movement.productCode ?? null };
    if (!selected(item)) continue;
    const allocations = item.warehouseAllocations ?? [];
    if (filters.warehouseId && (filters.warehouseId === "unknown" ? allocations.length : !allocations.some(a => a.warehouseId === filters.warehouseId))) continue;
    const [, product] = bucket(item);
    // A return destination is not evidence of which original split warehouse supplied it.
    if (movement.lineKind !== "NORMAL" || !Number.isSafeInteger(movement.quantity) ||
        (filters.warehouseId && allocations.length > 1)) product.returnIncomplete = true;
    else product.returned += BigInt(movement.quantity);
    if (item.noteJournalId) returnedNotes.add(item.noteJournalId);
  }
  if (rows.size > MAX_ROWS) return { ...base, coverage: "row-limit-exceeded" };
  const all = [...rows.values()].sort((a, b) => String(a.id ?? "").localeCompare(String(b.id ?? ""))).map(row => {
    const products = [...row.products.values()];
    const quantities = products.map(p => {
      if (p.returnNotes && [...p.returnNotes].some(id => !returnedNotes.has(id))) p.returnIncomplete = true;
      return { productId: p.productId, label: p.label, productCode: p.productCode,
        grossQuantity: p.incomplete ? null : String(p.sold), returnedQuantity: p.returnIncomplete ? null : String(p.returned),
        netQuantity: p.incomplete || p.returnIncomplete ? null : String(p.sold - p.returned) };
    });
    const single = quantities.length === 1 ? quantities[0] : {};
    return { id: row.id, label: row.label, productCode: row.productCode,
      grossQuantity: single.grossQuantity ?? null, returnedQuantity: single.returnedQuantity ?? null, netQuantity: single.netQuantity ?? null,
      quantity: single.grossQuantity ?? null, quantityUnit: "Recorded stock units", quantities,
      customerCount: row.customerIncomplete ? null : [...row.customers.values()].filter(purchases => [...purchases.values()].some(count => count > 0)).length,
      invoiceCount: row.invoices.size,
      ...((filters.productId || filters.clientId) && filters.level !== "invoices"
        ? { invoices: [...row.invoices.values()].slice(0, 5) } : {}),
      ...(filters.level === "invoices" ? { invoice: row.invoices.get(row.id) ?? null } : {}),
      gross: row.moneyIncomplete ? null : formatUnits(row.gross), discount: null, returns: null, adjustments: null, net: null };
  });
  const offset = Number(filters.offset ?? 0), limit = Number(filters.limit ?? 25);
  return { ...base, rows: all.slice(offset, offset + limit), pagination: { offset, limit, total: all.length,
    nextOffset: offset + limit < all.length ? offset + limit : null },
    choices: Object.fromEntries(Object.entries(choices).map(([key, values]) => [key, [...values.values()]])) };
}

async function readDistribution(tx, events, filters, legacy, inventoryAllowed) {
  if (!legacy.rows) return { ...legacy, distribution: true };
  const movements = inventoryAllowed ? await readReturnedQuantities(tx, filters) : [];
  const ids = [...new Set(events.filter(e => e.kind === "invoice").flatMap(e => invoiceLines(e)
    .filter(l => !filters.productId || filters.productId === (l.productId ?? "unknown")).map(l => l.productId))
    .concat(movements.map(m => m.productId)).filter(Boolean))];
  if (ids.length > MAX_ROWS) return { ...legacy, distribution: true, rows: null, coverage: "row-limit-exceeded" };
  const codes = ids.length ? await tx.$queryRaw`/* sales-distribution-codes: current directory metadata only */
    SELECT id, sku FROM "Medicine" WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))
    ORDER BY id LIMIT ${MAX_ROWS + 1}` : [];
  return distributionReport(events, movements, filters, legacy, codes, inventoryAllowed);
}

module.exports = { invoiceLines, distributionReport, readDistribution };
