"use strict";
const { dateOnly } = require("./accounting-settings");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { assertRecordId } = require("./security");
const { invoiceLines, readDistribution } = require("./sales-analytics-distribution");

const MAX_EVENTS = 1000;
const MAX_ROWS = 200;
const UNKNOWN = "unknown";
const keys = ["from", "to", "view", "clientId", "productId", "category", "representativeId", "warehouseId", "detail",
  "productSearch", "clientSearch", "offset", "limit", "level"];
const STOCK_UNIT = "Recorded stock units";
const reject = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function filtersFor(input) {
  if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
      Reflect.ownKeys(input).some(key => !keys.includes(key))) throw reject("Unsupported sales analytics filter");
  const from = dateOnly(input.from), to = dateOnly(input.to);
  if (from > to || Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) >= 366 * 86400000) {
    throw reject("Supply an ordered posting date range of at most 366 days");
  }
  if (!["client", "product"].includes(input.view)) throw reject("Unsupported sales analytics filter");
  const result = { from, to, view: input.view };
  if (Object.hasOwn(input, "detail")) {
    if (!["returns", "distribution"].includes(input.detail)) throw reject("Unsupported sales analytics filter");
    result.detail = input.detail;
  }
  for (const key of ["productSearch", "clientSearch", "offset", "limit", "level"]) {
    if (!Object.hasOwn(input, key)) continue;
    if (input.detail !== "distribution") throw reject("Unsupported sales analytics filter");
    const value = input[key];
    if (key === "offset" || key === "limit") {
      if (typeof value !== "string" || !/^(0|[1-9]\d{0,2})$/.test(value) ||
          Number(value) > (key === "offset" ? MAX_ROWS : 50) || (key === "limit" && Number(value) < 1)) {
        throw reject("Unsupported sales analytics pagination");
      }
    } else if (key === "level") {
      if (value !== "invoices" || !input.productId || !input.clientId) throw reject("Select a product and customer before opening invoices");
    } else if (typeof value !== "string" || !value.trim() || value.length > 120 || /[\p{Cc}\p{Cf}]/u.test(value)) {
      throw reject("Unsupported sales analytics search");
    }
    result[key] = value;
  }
  for (const key of ["clientId", "productId", "representativeId"]) {
    if (Object.hasOwn(input, key)) result[key] = assertRecordId(input[key], key);
  }
  if (Object.hasOwn(input, "category")) {
    if (typeof input.category !== "string" || !input.category.trim() || input.category.length > 120 || /[\p{Cc}\p{Cf}]/u.test(input.category)) {
      throw reject("Unsupported sales analytics filter");
    }
    result.category = input.category;
  }
  if (Object.hasOwn(input, "warehouseId")) {
    if (typeof input.warehouseId !== "string" || (input.warehouseId !== UNKNOWN && !/^wh-[A-Za-z0-9_-]{1,124}$/.test(input.warehouseId))) {
      throw reject("Unsupported sales analytics filter");
    }
    result.warehouseId = input.warehouseId;
  }
  return Object.freeze(result);
}

function readEvents(tx, { from, to, clientId, representativeId, clientSearch, productSearch }) {
  // The journal posting-date index bounds the period scan. Limit event rows before reading line snapshots.
  return tx.$queryRaw`
    WITH events AS MATERIALIZED (
      SELECT j.id, root.id AS root_id, j."postingDate" AS posting_date,
             coalesce(w.snapshot->'source'->>'invoiceNumber', root."sourceSnapshot"->>'invoiceNumber') AS invoice_number,
             CASE WHEN j."originalJournalId" IS NULL THEN 1 ELSE -1 END AS sign,
             w.kind AS sales_kind, w.mode, w.snapshot->'source'->'items' AS posted_lines,
             w."saleId" AS sales_id, coalesce(w."customerId", ar."customerId", adopted."customerId") AS client_id,
             coalesce(w."customerName", ar."customerName", adopted."customerName") AS client_name,
             w."discountJournalEntryId" = root.id AS is_discount,
             w."grossAmount" AS sales_gross, w."discountAmount" AS sales_discount, w.amount AS sales_amount,
             ar.kind AS ar_kind, ar."sourceType" AS ar_type, ar."sourceId" AS ar_id, ar.amount AS ar_amount,
             c."sourceId" AS claim_sale, cap."representativeId", cap."representativeName", p.revision AS capture_revision,
             (w.id IS NULL AND ar.kind IN ('credit-note', 'credit-adjustment', 'debit-adjustment')) AS external_adjustment,
             tax.kind AS tax_kind, tax.mode AS tax_mode, tax."resultAccountId" AS tax_result,
             tax.calculation->>'baseNet' AS tax_base_net, tax.calculation->>'baseTax' AS tax_base_tax,
             tax."currencyCode", tax.calculation->>'rate' AS rate,
             settings."revenueAccountId", settings."discountAccountId", settings."returnsAccountId"
      FROM "JournalEntry" j
      JOIN "JournalEntry" root ON root.id = coalesce(j."originalJournalId", j.id) AND root.status = 'posted' AND root."companyId" = j."companyId"
      LEFT JOIN "SalesAccountingWorkflow" w ON w.status = 'posted' AND (w."journalEntryId" = root.id OR w."discountJournalEntryId" = root.id)
      LEFT JOIN "ReceivableDocument" ar ON ar."journalEntryId" = root.id
      LEFT JOIN "JournalSourceClaim" event_claim ON event_claim."journalEntryId" = root.id
      LEFT JOIN "TaxCurrencyWorkflow" tax_workflow ON tax_workflow."journalEntryId" = root.id AND tax_workflow.status = 'posted'
        AND tax_workflow.kind = 'recognize' AND event_claim."sourceType" = 'tc-recognize' AND event_claim."sourceId" = tax_workflow.id
      LEFT JOIN "TaxCurrencyDocument" tax ON tax.id = tax_workflow."documentId" AND tax.kind IN ('sale', 'sale-return')
      LEFT JOIN "SalesAccountingWorkflow" adopted ON tax.mode = 'adopt' AND adopted.id = tax."sourceId"
        AND adopted."journalEntryId" = tax."sourceJournalId" AND adopted.status = 'posted'
      LEFT JOIN "JournalSourceClaim" c ON c."journalEntryId" =
        CASE WHEN adopted.id IS NOT NULL THEN coalesce(adopted."originalJournalId", adopted."journalEntryId")
             WHEN w.id IS NULL THEN root.id WHEN w.kind = 'invoice' THEN w."journalEntryId" ELSE w."originalJournalId" END
        AND c."sourceType" = 'sale'
      LEFT JOIN "SalesAnalyticsPosting" p ON p."journalEntryId" = c."journalEntryId" AND p."saleId" = c."sourceId"
      LEFT JOIN "SalesAnalyticsCapture" cap ON cap."saleId" = p."saleId" AND cap.revision = p.revision
      LEFT JOIN "SalesAccountingSettings" settings ON settings."companyId" = j."companyId"
      WHERE j."companyId" = 'default' AND j.status = 'posted' AND j."postingDate" BETWEEN ${from}::date AND ${to}::date
        AND ((tax.id IS NOT NULL AND (tax.mode = 'external' OR adopted.id IS NOT NULL))
          OR (c."sourceId" IS NOT NULL AND
             (w.kind IN ('invoice', 'return', 'credit-note') OR (w.id IS NULL AND ar.kind = 'invoice' AND ar."sourceType" = 'sale')))
          OR (w.id IS NULL AND ar.kind IN ('credit-note', 'credit-adjustment', 'debit-adjustment')
             AND event_claim."sourceType" = ar."sourceType" AND event_claim."sourceId" = ar."sourceId"
             AND EXISTS (SELECT 1 FROM "JournalLine" l WHERE l."journalEntryId" = root.id
               AND l."accountId" IN (settings."revenueAccountId", settings."discountAccountId", settings."returnsAccountId"))))
        AND (${clientId ?? null}::text IS NULL OR
             coalesce(w."customerId", ar."customerId", adopted."customerId", 'unknown') = ${clientId ?? null})
        AND (${representativeId ?? null}::text IS NULL OR
             (${representativeId ?? null}::text = 'unknown' AND cap."representativeId" IS NULL) OR
             cap."representativeId" = ${representativeId ?? null})
        AND (${clientSearch ?? null}::text IS NULL OR position(lower(${clientSearch ?? ""}) in
             lower(coalesce(w."customerName", ar."customerName", adopted."customerName", '')))>0)
        AND (${productSearch ?? null}::text IS NULL OR coalesce(w.kind, ar.kind) <> 'invoice' OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(cap.lines, w.snapshot->'source'->'items', '[]'::jsonb)) line
          LEFT JOIN "Medicine" medicine ON medicine.id=coalesce(line->>'productId', line->>'medicineId')
          WHERE position(lower(${productSearch ?? ""}) in lower(coalesce(line->>'productName', line->>'name', '')||' '||coalesce(medicine.sku,'')))>0))
      ORDER BY j."postingDate", j.id LIMIT ${MAX_EVENTS + 1}
    )
    SELECT e.id, e.root_id AS "rootId", e.sign, e.posting_date::text AS "postingDate", e.invoice_number AS "invoiceNumber",
           e.claim_sale AS "saleId", e.client_id AS "clientId", e.client_name AS "clientName",
           e."representativeId", e."representativeName", e."currencyCode", e.rate,
           CASE WHEN e.tax_mode = 'adopt' THEN 'adjustment' WHEN e.tax_kind = 'sale-return' THEN 'return'
                WHEN e.is_discount THEN 'discount' WHEN e.sales_kind = 'credit-note' OR e.external_adjustment THEN 'adjustment'
                ELSE coalesce(e.sales_kind, 'invoice') END AS kind,
           CASE WHEN e.tax_mode = 'external' AND e.tax_kind = 'sale' THEN
                  CASE WHEN e.tax_base_net::numeric = booked.tax_amount THEN (e.sign * e.tax_base_net::numeric)::text END
                WHEN e.tax_kind IS NOT NULL OR e.is_discount OR e.external_adjustment OR coalesce(e.sales_kind, 'invoice') <> 'invoice' THEN '0'
                WHEN e.sales_kind = 'invoice' AND e.sales_id = e.claim_sale AND e.sales_gross = booked.revenue THEN (e.sign * e.sales_gross)::text
                WHEN e.sales_kind IS NULL AND e.ar_id = e.claim_sale AND e.ar_amount = booked.income THEN (e.sign * e.ar_amount)::text END AS gross,
           CASE WHEN NOT (coalesce(e.is_discount, false) OR (e.sales_kind = 'invoice' AND e.mode = 'cash')) OR e.sales_kind IS NULL THEN '0'
                WHEN e.sales_discount = booked.discount THEN (e.sign * e.sales_discount)::text END AS discount,
           CASE WHEN e.tax_mode = 'external' AND e.tax_kind = 'sale-return' THEN
                  CASE WHEN e.tax_base_net::numeric = -booked.tax_amount THEN (e.sign * e.tax_base_net::numeric)::text END
                WHEN coalesce(e.sales_kind, 'invoice') <> 'return' THEN '0'
                WHEN e.sales_amount = booked.concession THEN (e.sign * e.sales_amount)::text END AS returns,
           CASE WHEN e.tax_mode = 'adopt' THEN
                  CASE WHEN e.tax_base_tax::numeric = abs(booked.tax_amount) THEN (-e.sign * booked.tax_amount)::text END
                WHEN e.external_adjustment THEN (e.sign * (booked.discount + booked.concession - booked.revenue))::text
                WHEN coalesce(e.sales_kind, 'invoice') <> 'credit-note' THEN '0'
                WHEN e.sales_amount = booked.concession THEN (e.sign * e.sales_amount)::text END AS adjustments,
           CASE WHEN coalesce(e.sales_kind, 'invoice') = 'invoice' AND NOT coalesce(e.is_discount, false) THEN coalesce(cap.lines,
             CASE WHEN jsonb_typeof(e.posted_lines) = 'array' AND jsonb_array_length(e.posted_lines) BETWEEN 1 AND 200 THEN
               (SELECT jsonb_agg(jsonb_build_object('kind', line->'kind', 'productId', line->'medicineId',
                 'productName', line->'name', 'lineNumber', line->'lineNumber', 'amount', line->'lineTotal', 'quantity', line->'quantity'))
                FROM jsonb_array_elements(e.posted_lines) AS line)
             END) END AS lines
    FROM events e
    LEFT JOIN "SalesAnalyticsCapture" cap ON cap."saleId" = e.claim_sale AND cap.revision = e.capture_revision
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(l.credit - l.debit) FILTER (WHERE l."accountId" = e."revenueAccountId"), 0) AS revenue,
             coalesce(sum(l.credit - l.debit) FILTER (WHERE a.type = 'income'), 0) AS income,
             coalesce(sum(l.debit - l.credit) FILTER (WHERE l."accountId" = e."discountAccountId"), 0) AS discount,
             coalesce(sum(l.debit - l.credit) FILTER (WHERE l."accountId" = e."returnsAccountId"), 0) AS concession,
             coalesce(sum(l.credit - l.debit) FILTER (WHERE l."accountId" = e.tax_result), 0) AS tax_amount
      FROM "JournalLine" l JOIN "LedgerAccount" a ON a.id = l."accountId" WHERE l."journalEntryId" = e.root_id
    ) booked ORDER BY e.id`;
}

async function readPhysicalReturns(tx, filters) {
  const { from, to, clientId, productId, category, representativeId, warehouseId } = filters;
  const rows = await tx.$queryRaw`
    SELECT m.id AS "movementId", m.date::text AS "movementDate", m."medicineId" AS "productId",
           m."productSnapshot"->>'name' AS "productName", note."customerId" AS "clientId", note."customerName" AS "clientName",
           capture."representativeId", capture."representativeName",
           allocation.v->>'warehouseId' AS "warehouseId", allocation.v->>'warehouseName' AS "warehouseName",
           CASE WHEN allocation.v IS NULL THEN m."physicalQuantity"
                ELSE sign(m."physicalQuantity")::int * (allocation.v->>'quantity')::int END AS quantity
    FROM "InventoryMovement" m
    JOIN "InventoryAccountingWorkflow" w ON w.id = m."workflowId" AND w.status = 'posted'
      AND w.kind = 'sales-return' AND w.payload->>'disposition' = 'restock'
    JOIN "SalesAccountingWorkflow" note ON note.id = w.payload->>'noteWorkflowId' AND note.status = 'posted'
    LEFT JOIN "SalesAnalyticsReturnCapture" capture ON capture."workflowId" = w.id
    LEFT JOIN "SalesAnalyticsPosting" sale_posting ON sale_posting."journalEntryId" = note."originalJournalId"
    LEFT JOIN "SalesAnalyticsCapture" sale_capture ON sale_capture."saleId" = sale_posting."saleId" AND sale_capture.revision = sale_posting.revision
    LEFT JOIN LATERAL (
      SELECT l.v->>'category' AS category FROM jsonb_array_elements(sale_capture.lines) AS l(v)
      WHERE l.v->>'productId' = m."medicineId" ORDER BY l.v->>'lineNumber' LIMIT 1
    ) sold ON true
    LEFT JOIN LATERAL (
      SELECT a.v FROM jsonb_array_elements(capture.lines) AS l(v)
      CROSS JOIN LATERAL jsonb_array_elements(l.v->'allocations') AS a(v)
      WHERE (l.v->>'lineNumber')::int = m."lineNumber" AND l.v->>'medicineId' = m."medicineId"
        AND l.v->>'returnedMovementId' = m."returnedMovementId"
        AND (l.v->>'postedMovementId' IS NULL OR l.v->>'postedMovementId' = coalesce(m."originalMovementId", m.id))
    ) allocation ON true
    WHERE m.kind = 'sales-return' AND m."physicalQuantity" <> 0 AND m."returnedMovementId" IS NOT NULL
      AND m.date BETWEEN ${from}::date AND ${to}::date
      AND (${clientId ?? null}::text IS NULL OR note."customerId" = ${clientId ?? null})
      AND (${productId ?? null}::text IS NULL OR m."medicineId" = ${productId ?? null})
      AND (${category ?? null}::text IS NULL OR coalesce(sold.category, 'unknown') = ${category ?? null})
      AND (${representativeId ?? null}::text IS NULL OR coalesce(capture."representativeId", 'unknown') = ${representativeId ?? null})
      AND (${warehouseId ?? null}::text IS NULL OR coalesce(allocation.v->>'warehouseId', 'unknown') = ${warehouseId ?? null})
    ORDER BY m.date, m.id, allocation.v->>'warehouseId' LIMIT ${MAX_ROWS + 1}`;
  const complete = rows.length <= MAX_ROWS;
  const choices = {};
  if (complete) {
    for (const [key, id, label] of [["Warehouses", "warehouseId", "warehouseName"], ["Clients", "clientId", "clientName"],
      ["Products", "productId", "productName"], ["Reps", "representativeId", "representativeName"]]) {
      choices[key] = [...new Map(rows.map(row => [row[id] ?? null, row[label] ?? null]))].map(([id, label]) => ({ id, label }));
    }
  }
  return {
    filters, currency: "LYD", dateBasis: "physical-movement-date", net: null, documentAdjustments: null,
    choices, coverage: complete ? "posted-physical-restocks" : "row-limit-exceeded",
    rows: !complete ? null : rows.map(row => ({
      ...row, id: filters.view === "client" ? row.clientId : row.productId,
      label: filters.view === "client" ? row.clientName : row.productName,
      quantity: String(row.quantity), quantityUnit: STOCK_UNIT, gross: null, returns: null, net: null,
    })),
  };
}

async function reconciledNet(tx, events, { from, to }) {
  const eventIds = JSON.stringify(events.map(event => event.id));
  const [audit] = await tx.$queryRaw`
    WITH mapped AS MATERIALIZED (
      SELECT j.id, l.debit, l.credit
      FROM "JournalEntry" j
      JOIN "JournalLine" l ON l."journalEntryId" = j.id
      LEFT JOIN "SalesAccountingSettings" s ON s."companyId" = j."companyId"
      LEFT JOIN "TaxCurrencyWorkflow" tw ON tw."journalEntryId" = coalesce(j."originalJournalId", j.id)
        AND tw.kind = 'recognize' AND tw.status = 'posted'
      LEFT JOIN "TaxCurrencyDocument" d ON d.id = tw."documentId" AND d.kind IN ('sale', 'sale-return')
      WHERE j.status = 'posted' AND j."companyId" = 'default' AND j."postingDate" BETWEEN ${from}::date AND ${to}::date
        AND (l."accountId" IN (s."revenueAccountId", s."discountAccountId", s."returnsAccountId")
             OR l."accountId" = d."resultAccountId")
      LIMIT 20001
    ), recognized_tax AS MATERIALIZED (
      SELECT d."sourceType", d."sourceId", d."sourceSnapshot"->>'operationId' AS sale_id
      FROM "TaxCurrencyDocument" d JOIN "TaxCurrencyWorkflow" t ON t."documentId" = d.id
      WHERE d.mode = 'adopt' AND d.kind IN ('sale', 'sale-return')
        AND t.kind = 'recognize' AND t.status = 'posted' AND t."postingDate" <= ${to}::date
        AND (t."reversalDate" IS NULL OR t."reversalDate" > ${to}::date)
    )
    SELECT EXISTS (SELECT 1 FROM "SalesAccountingSettings" WHERE "companyId" = 'default') AS configured,
           count(*) <= 20000 AND coalesce(bool_and(${eventIds}::jsonb ? mapped.id), true) AS complete,
           coalesce(sum(debit), 0)::text AS debit, coalesce(sum(credit), 0)::text AS credit,
           NOT EXISTS (
             SELECT 1 FROM "SalesAccountingWorkflow" w
             JOIN recognized_tax t ON t."sourceType" = 'sale' AND t.sale_id = w."saleId"
             WHERE w.kind IN ('return', 'credit-note') AND w.status = 'posted' AND w."recognitionDate" <= ${to}::date
               AND NOT EXISTS (SELECT 1 FROM "JournalEntry" j WHERE j."originalJournalId" = w."journalEntryId"
                 AND j.status = 'posted' AND j."postingDate" <= ${to}::date)
               AND NOT EXISTS (SELECT 1 FROM recognized_tax r WHERE r."sourceType" = 'sale-return' AND r."sourceId" = w.id)
           ) AND NOT EXISTS (
             SELECT 1 FROM "TaxCurrencyDocument" d JOIN "JournalEntry" source ON source.id = d."sourceJournalId"
             WHERE d.mode = 'adopt' AND d.kind IN ('sale', 'sale-return') AND d."voidedAt" IS NULL AND source."postingDate" <= ${to}::date
               AND NOT EXISTS (SELECT 1 FROM recognized_tax t WHERE t."sourceType" = d."sourceType" AND t."sourceId" = d."sourceId")
           ) AS "taxReady"
    FROM mapped`;
  if (!audit?.configured || !audit.complete || !audit.taxReady) return null;
  let debit = 0n, credit = 0n;
  for (const event of events) {
    const revenue = decimalUnits(event.gross);
    for (const creditSigned of [revenue, -decimalUnits(event.discount), -decimalUnits(event.returns), -decimalUnits(event.adjustments ?? "0")]) {
      if (creditSigned < 0n) debit -= creditSigned;
      else credit += creditSigned;
    }
  }
  return debit === decimalUnits(audit.debit) && credit === decimalUnits(audit.credit) ? formatUnits(credit - debit) : null;
}

function groupReport(events, filters) {
  const base = { filters, currency: "LYD", dateBasis: "posting-date", net: null,
    coverage: "posted-invoice-and-ac08-movements", unreconciled: ["unmapped-ledger-movements", "pending-tax-adjustments", "line-allocations", "warehouse", "units"] };
  if (events.length > MAX_EVENTS) return { ...base, coverage: "event-limit-exceeded", rows: null, documentAdjustments: null };
  const rows = new Map(), eventIds = new Set();
  const choices = { Products: new Map(), Clients: new Map(), Categories: new Map(), Reps: new Map(), Warehouses: new Map() };
  const rates = new Map();
  const totals = { discount: 0n, returns: 0n, adjustments: 0n };
  function choice(key, id, label) {
    const values = choices[key];
    if (values.size < MAX_ROWS) values.set(id ?? null, label ?? null);
  }
  function parties(event) {
    choice("Clients", event.clientId, event.clientName);
    choice("Reps", event.representativeId, event.representativeName);
    if (event.currencyCode && event.rate) rates.set(`${event.currencyCode}:${event.rate}`, { currencyCode: event.currencyCode, rate: event.rate });
  }
  function add(id, label, amounts, grossUnavailable = false) {
    const row = rows.get(id) ?? { id, label, gross: 0n, discount: 0n, returns: 0n, adjustments: 0n, quantities: new Map() };
    for (const key of Object.keys(amounts)) row[key] += amounts[key];
    if (grossUnavailable) row.grossUnavailable = true;
    rows.set(id, row);
    return row;
  }
  for (const event of events) {
    if (eventIds.has(event.id)) throw reject("Duplicate posted invoice source claim", 500);
    eventIds.add(event.id);
    const gross = decimalUnits(event.gross), discount = decimalUnits(event.discount), returns = decimalUnits(event.returns);
    const adjustments = decimalUnits(event.adjustments === undefined ? "0" : event.adjustments);
    totals.discount += discount;
    totals.returns += returns;
    totals.adjustments += adjustments;
    const byClient = filters.view === "client" && !filters.productId && !filters.category && !filters.warehouseId;
    if (byClient) {
      add(event.clientId, event.clientName, { gross, discount, returns, adjustments });
      parties(event);
    }
    if (event.kind !== "invoice") continue;
    const lines = invoiceLines(event);
    if (!lines.length && byClient) rows.get(event.clientId).quantityIncomplete = true;
    for (const line of lines) {
      if (filters.productId && filters.productId !== (line.productId ?? UNKNOWN)) continue;
      if (filters.category && filters.category !== (line.category ?? UNKNOWN)) continue;
      const allocations = line.warehouseAllocations ?? [];
      const matchedWarehouse = allocations.find(allocation => allocation.warehouseId === filters.warehouseId);
      if (filters.warehouseId && (filters.warehouseId === UNKNOWN ? allocations.length > 0 : !matchedWarehouse)) continue;
      for (const allocation of allocations) choice("Warehouses", allocation.warehouseId, allocation.warehouseName);
      if (!allocations.length) choice("Warehouses", null, null);
      parties(event);
      choice("Products", line.productId, line.productName);
      choice("Categories", line.category, line.category);
      const row = byClient ? rows.get(event.clientId) : add(filters.view === "client" ? event.clientId : line.productId,
        filters.view === "client" ? event.clientName : line.productName, { gross: (gross < 0n ? -1n : 1n) * decimalUnits(line.amount) },
        matchedWarehouse && allocations.length > 1);
      const count = matchedWarehouse ? matchedWarehouse.quantity : line.quantity;
      if (!line.productId || !Number.isSafeInteger(count) || count < 1) row.quantityIncomplete = true;
      else {
        const bucket = row.quantities.get(line.productId) ?? { productId: line.productId, label: line.productName, quantity: 0n };
        bucket.quantity += BigInt(count) * BigInt(event.sign ?? (gross < 0n ? -1 : 1));
        row.quantities.set(line.productId, bucket);
      }
    }
    if (!filters.productId && !filters.category && !filters.warehouseId) parties(event);
  }
  if (rows.size > MAX_ROWS) return { ...base, coverage: "row-limit-exceeded", rows: null, documentAdjustments: null };
  const allocated = filters.view === "client" && !filters.productId && !filters.category && !filters.warehouseId;
  const presentAdjustments = amounts => Object.fromEntries(Object.keys(totals).map(key => [key, formatUnits(amounts[key])]));
  return { ...base,
    rows: [...rows.values()].sort((a, b) => String(a.id ?? "").localeCompare(String(b.id ?? ""))).map(row => {
      const quantities = [...row.quantities.values()].map(bucket => ({ ...bucket, quantity: String(bucket.quantity), unit: STOCK_UNIT }));
      const quantity = !row.quantityIncomplete && quantities.length === 1 ? quantities[0].quantity : null;
      return {
        id: row.id, label: row.label, gross: row.grossUnavailable ? null : formatUnits(row.gross), quantity, net: null,
        ...(quantities.length ? { quantities, quantityUnit: STOCK_UNIT, quantityIncomplete: Boolean(row.quantityIncomplete) } : {}),
        ...(allocated ? presentAdjustments(row) : { discount: null, returns: null, adjustments: null }),
      };
    }),
    documentAdjustments: filters.productId || filters.category || filters.warehouseId ? null : presentAdjustments(totals),
    choices: Object.fromEntries(Object.entries(choices).map(([key, values]) => [key, [...values].map(([id, label]) => ({ id, label }))])),
    frozenRates: [...rates].sort(([a], [b]) => a.localeCompare(b)).map(([, rate]) => rate),
  };
}

async function readSalesAnalytics(prisma, input, authorize) {
  const filters = filtersFor(input);
  if (typeof authorize !== "function") throw reject("Sales analytics access denied", 403);
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (await authorize(tx, filters) !== true) throw reject("Sales analytics access denied", 403);
    if (filters.detail === "returns") return readPhysicalReturns(tx, filters);
    const events = await readEvents(tx, filters);
    const report = groupReport(events, filters);
    if (report.rows && !["clientId", "category", "productId", "representativeId", "warehouseId", "productSearch", "clientSearch"].some(key => Object.hasOwn(filters, key))) {
      report.net = await reconciledNet(tx, events, filters);
      if (report.net !== null) report.unreconciled = report.unreconciled.filter(key => !["unmapped-ledger-movements", "pending-tax-adjustments"].includes(key));
    }
    if (filters.detail === "distribution") {
      const inventoryAllowed = await authorize(tx, { ...filters, detail: "returns" }) === true;
      return readDistribution(tx, events, filters, report, inventoryAllowed);
    }
    return report;
  }, { isolationLevel: "RepeatableRead", timeout: 5000 });
}

module.exports = { readSalesAnalytics };
