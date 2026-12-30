"use strict";
const { assertRecordId, isPlainObject } = require("./security");

const invalidWarehouse = () => Object.assign(new Error("Warehouse allocations must match the recorded line quantity"), { statusCode: 400 });

function validateWarehouseLines(input, sale) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 200) throw invalidWarehouse();
  const seen = new Set();
  for (const line of input) {
    if (!isPlainObject(line) || Object.keys(line).some(key => !["kind", "lineNumber", "allocations"].includes(key))) throw invalidWarehouse();
    const items = line.kind === "NORMAL" ? sale.items : line.kind === "BONUS" ? sale.bonusItems : null;
    const quantity = Number.isSafeInteger(line.lineNumber) && line.lineNumber > 0 && items?.[line.lineNumber - 1]?.quantity;
    const key = `${line.kind}:${line.lineNumber}`;
    if (!quantity || seen.has(key) || !Array.isArray(line.allocations) || !line.allocations.length || line.allocations.length > 20) throw invalidWarehouse();
    seen.add(key);
    const ids = new Set();
    let total = 0;
    for (const allocation of line.allocations) {
      if (!isPlainObject(allocation) || Object.keys(allocation).some(key => !["warehouseId", "quantity"].includes(key))) throw invalidWarehouse();
      const id = assertRecordId(allocation.warehouseId, "Warehouse ID");
      if (id === "unknown" || ids.has(id) || !Number.isSafeInteger(allocation.quantity) ||
          allocation.quantity <= 0 || allocation.quantity > quantity - total) throw invalidWarehouse();
      ids.add(id);
      total += allocation.quantity;
    }
    if (total !== quantity) throw invalidWarehouse();
  }
  return input;
}

function readSaleAttributionSelection(body, { postgres, maySelectRep, reps, editing }) {
  if (!Object.hasOwn(body, "representativeId")) return undefined;
  if (editing) throw Object.assign(new Error("Representative attribution is recorded on new sales only"), { statusCode: 409 });
  if (!postgres) throw Object.assign(new Error("Sales attribution requires PostgreSQL"), { statusCode: 409 });
  if (body.representativeId === null) return { representativeId: null };
  if (!maySelectRep) throw Object.assign(new Error("Sales representative selection is not authorized"), { statusCode: 403 });
  const representativeId = assertRecordId(body.representativeId, "Sales representative id");
  if (!reps.some(rep => rep.id === representativeId)) {
    throw Object.assign(new Error("Select an existing sales representative"), { statusCode: 400 });
  }
  return { representativeId };
}

async function verifiedAllocations(tx, warehouseLines) {
  const ids = [...new Set(warehouseLines.flatMap(line => line.allocations.map(allocation => allocation.warehouseId)))];
  if (ids.length) {
    const warehouses = await tx.$queryRaw`SELECT id, name FROM "SalesAnalyticsWarehouse" WHERE active
      AND id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)) FOR SHARE`;
    if (warehouses.length !== ids.length) {
      throw Object.assign(new Error("Select an active warehouse from the approved directory"), { statusCode: 409 });
    }
    const names = new Map(warehouses.map(warehouse => [warehouse.id, warehouse.name]));
    return warehouseLines.map(line => ({ ...line, allocations: line.allocations.map(allocation => ({
      ...allocation, warehouseName: names.get(allocation.warehouseId),
    })) }));
  }
  return [];
}

function returnWarehouseLines(input, workflow) {
  if (workflow.kind !== "sales-return" || workflow.payload.disposition !== "restock") throw invalidWarehouse();
  const movements = workflow.snapshot.lines;
  const lines = validateWarehouseLines(input, {
    items: movements.map(line => ({ quantity: line.returnedMovementId && line.quantity === line.physicalQuantity ? line.physicalQuantity : 0 })),
    bonusItems: [],
  });
  return lines.map(line => {
    const movement = movements[line.lineNumber - 1];
    return { ...line, medicineId: movement.medicineId, returnedMovementId: movement.returnedMovementId };
  });
}

function automaticReturnWarehouseLines(input, plan) {
  const step = !plan.originalPlanId && plan.semantics.steps.find(step => step.key === "stock-return" && step.module === "inventory");
  if (!step) throw invalidWarehouse();
  const lines = returnWarehouseLines(input, { kind: step.input.kind, payload: step.input, snapshot: { lines: step.movementLines } });
  if (!lines.length || lines.length !== step.movementLines.length) throw invalidWarehouse();
  return lines;
}

async function prepareAutomaticReturnAttribution(tx, plan, actorId, { representativeId, warehouseLines }) {
  const observed = await verifiedAllocations(tx, automaticReturnWarehouseLines(warehouseLines, plan));
  if (representativeId != null) {
    assertRecordId(representativeId, "Sales representative id");
    if (!await tx.medicalRep.findUnique({ where: { id: representativeId }, select: { id: true } })) {
      throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
    }
  }
  await tx.$executeRaw`INSERT INTO "SalesAnalyticsReturnIntent" ("planId", fingerprint, "actorId", "representativeId", lines)
    VALUES (${plan.id}, ${plan.fingerprint}, ${actorId}, ${representativeId ?? null}, ${JSON.stringify(observed)}::jsonb)`;
}

async function postAutomaticReturnAttribution(tx, plan, workflow, intent) {
  const warehouseLines = intent.lines.map(({ kind, lineNumber, allocations }) => ({
    kind, lineNumber, allocations: allocations.map(({ warehouseId, quantity }) => ({ warehouseId, quantity })),
  }));
  const approved = automaticReturnWarehouseLines(warehouseLines, plan);
  const bindings = approved.map((line, i) => {
    const actual = workflow.movements.find(movement => movement.lineNumber === line.lineNumber && !movement.originalMovementId);
    const seen = intent.lines[i];
    if (seen.returnedMovementId !== line.returnedMovementId || seen.medicineId !== line.medicineId ||
        !actual?.id || actual.kind !== "sales-return" || actual.returnedMovementId !== line.returnedMovementId ||
        actual.medicineId !== line.medicineId || actual.physicalQuantity !== line.allocations.reduce((sum, item) => sum + item.quantity, 0)) {
      throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
    }
    return { postedMovementId: actual.id, allocations: seen.allocations };
  });
  if (intent.fingerprint !== plan.fingerprint || workflow.status !== "posted") {
    throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
  }
  await persistReturnAttribution(tx, workflow, intent.actorId, { representativeId: intent.representativeId, warehouseLines }, { id: plan.id, bindings });
}

async function persistReturnAttribution(tx, workflow, actorId, { representativeId, warehouseLines }, approvedPlan) {
  const lines = await verifiedAllocations(tx, returnWarehouseLines(warehouseLines, workflow));
  if (approvedPlan) {
    for (const [i, line] of lines.entries()) {
      const binding = approvedPlan.bindings[i];
      if (line.allocations.some((allocation, j) => allocation.warehouseName !== binding.allocations[j].warehouseName)) {
        throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
      }
      line.postedMovementId = binding.postedMovementId;
    }
  }
  const representative = representativeId ? await tx.medicalRep.findUnique({ where: { id: representativeId }, select: { name: true } }) : null;
  if (representativeId && !representative) throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
  await tx.$executeRaw`INSERT INTO "SalesAnalyticsReturnCapture"
    ("workflowId", "actorId", "representativeId", "representativeName", lines, "automaticPlanId")
    VALUES (${workflow.id}, ${actorId}, ${representativeId}, ${representative?.name ?? null}, ${JSON.stringify(lines)}::jsonb, ${approvedPlan?.id ?? null})`;
}

async function persistSaleAttribution(tx, { saleId, representativeId, actorId, warehouseLines = [] }, revision) {
  const observed = await verifiedAllocations(tx, warehouseLines);
  const writes = await tx.$executeRaw`
    INSERT INTO "SalesAnalyticsCapture" ("saleId", revision, "representativeId", "representativeName", "actorId", lines)
    SELECT s.id, ${revision}::int, rep.id, rep.name, ${actorId},
           (SELECT jsonb_agg(jsonb_build_object('kind', i.kind, 'lineNumber', i."lineNo", 'productId', i."medicineId",
                    'productName', i.name, 'category', nullif(m.category, ''),
                    'quantity', i.quantity, 'amount', i."lineTotal"::text,
                    'warehouseAllocations', (SELECT observed_line->'allocations'
                      FROM jsonb_array_elements(${JSON.stringify(observed)}::jsonb) observed_line
                      WHERE observed_line->>'kind' = i.kind::text AND (observed_line->>'lineNumber')::int = i."lineNo"))
                    ORDER BY i.kind, i."lineNo")
            FROM "SaleItem" i JOIN "Medicine" m ON m.id = i."medicineId" WHERE i."saleId" = s.id)
    FROM "Sale" s LEFT JOIN "MedicalRep" rep ON rep.id = ${representativeId}::text
    WHERE s.id = ${saleId} AND (${representativeId}::text IS NULL OR rep.id IS NOT NULL)`;
  if (writes !== 1) throw Object.assign(new Error("Sales attribution source changed; reload"), { statusCode: 409 });
  await tx.$executeRaw`
    INSERT INTO "SalesAnalyticsCaptureHead" ("saleId", revision) VALUES (${saleId}, ${revision}::int)
    ON CONFLICT ("saleId") DO UPDATE SET revision = EXCLUDED.revision`;
}

module.exports = { readSaleAttributionSelection, persistSaleAttribution, validateWarehouseLines, returnWarehouseLines,
  persistReturnAttribution, automaticReturnWarehouseLines, prepareAutomaticReturnAttribution, postAutomaticReturnAttribution };
