-- CreateTable
CREATE TABLE "InventoryAccountingSettings" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "method" TEXT NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "inventoryAccountId" TEXT NOT NULL,
    "cogsAccountId" TEXT NOT NULL,
    "writeoffAccountId" TEXT NOT NULL,
    "adjustmentAccountId" TEXT NOT NULL,
    "varianceAccountId" TEXT NOT NULL,
    "openingAccountId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "approvedById" TEXT NOT NULL,
    "approvedByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryAccountingSettings_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "InventoryAccountingWorkflow" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "postingDate" DATE NOT NULL,
    "payload" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT NOT NULL,
    "updatedByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedById" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalReason" TEXT,
    "voidedById" TEXT,
    "voidedByName" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,
    "journalEntryId" TEXT,

    CONSTRAINT "InventoryAccountingWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "value" DECIMAL(14,3) NOT NULL,
    "physicalQuantity" INTEGER NOT NULL,
    "productSnapshot" JSONB NOT NULL,
    "sourceLineId" TEXT NOT NULL,
    "returnedMovementId" TEXT,
    "originalMovementId" TEXT,
    "journalEntryId" TEXT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryAccountingEvent" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryAccountingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryStockEvent" (
    "id" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "beforeStock" INTEGER NOT NULL,
    "afterStock" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "context" JSONB NOT NULL,
    "transactionId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryStockEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventorySourceEvent" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "context" JSONB NOT NULL,
    "transactionId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventorySourceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_inventoryAccountId_key" ON "InventoryAccountingSettings"("inventoryAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_cogsAccountId_key" ON "InventoryAccountingSettings"("cogsAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_writeoffAccountId_key" ON "InventoryAccountingSettings"("writeoffAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_adjustmentAccountId_key" ON "InventoryAccountingSettings"("adjustmentAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_varianceAccountId_key" ON "InventoryAccountingSettings"("varianceAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingSettings_openingAccountId_key" ON "InventoryAccountingSettings"("openingAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAccountingWorkflow_journalEntryId_key" ON "InventoryAccountingWorkflow"("journalEntryId");

-- CreateIndex
CREATE INDEX "InventoryAccountingWorkflow_sourceType_sourceId_idx" ON "InventoryAccountingWorkflow"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryMovement_originalMovementId_key" ON "InventoryMovement"("originalMovementId");

-- CreateIndex
CREATE INDEX "InventoryMovement_medicineId_date_idx" ON "InventoryMovement"("medicineId", "date");

-- CreateIndex
CREATE INDEX "InventoryMovement_workflowId_idx" ON "InventoryMovement"("workflowId");

-- CreateIndex
CREATE INDEX "InventoryAccountingEvent_workflowId_at_idx" ON "InventoryAccountingEvent"("workflowId", "at");

-- CreateIndex
CREATE INDEX "InventoryStockEvent_medicineId_at_idx" ON "InventoryStockEvent"("medicineId", "at");

-- CreateIndex
CREATE INDEX "InventoryStockEvent_transactionId_idx" ON "InventoryStockEvent"("transactionId");

-- CreateIndex
CREATE INDEX "InventorySourceEvent_medicineId_at_idx" ON "InventorySourceEvent"("medicineId", "at");

-- CreateIndex
CREATE INDEX "InventorySourceEvent_entityType_parentId_idx" ON "InventorySourceEvent"("entityType", "parentId");

-- CreateIndex
CREATE INDEX "InventorySourceEvent_transactionId_idx" ON "InventorySourceEvent"("transactionId");

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_inventoryAccountId_fkey" FOREIGN KEY ("inventoryAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_cogsAccountId_fkey" FOREIGN KEY ("cogsAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_writeoffAccountId_fkey" FOREIGN KEY ("writeoffAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_adjustmentAccountId_fkey" FOREIGN KEY ("adjustmentAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_varianceAccountId_fkey" FOREIGN KEY ("varianceAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingSettings" ADD CONSTRAINT "InventoryAccountingSettings_openingAccountId_fkey" FOREIGN KEY ("openingAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingWorkflow" ADD CONSTRAINT "InventoryAccountingWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "InventoryAccountingWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_returnedMovementId_fkey" FOREIGN KEY ("returnedMovementId") REFERENCES "InventoryMovement"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_originalMovementId_fkey" FOREIGN KEY ("originalMovementId") REFERENCES "InventoryMovement"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InventoryAccountingEvent" ADD CONSTRAINT "InventoryAccountingEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "InventoryAccountingWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;


-- The only implemented policy is the project's explicit recorded-cost behavior.
ALTER TABLE "InventoryAccountingSettings" ADD CHECK (method='recorded-transaction-cost' AND reason ~ '[^[:space:]]' AND revision>=0);
ALTER TABLE "InventoryAccountingWorkflow" ADD CHECK (kind IN ('opening','receipt','issue','sales-return','purchase-return','adjustment-in','adjustment-out','write-off','value-in','value-out')),
 ADD CHECK (status IN ('draft','approved','posted','voided')),
 ADD CHECK (status='posted' OR "journalEntryId" IS NULL), ADD CHECK (revision>0),
 ADD CHECK (status IN ('draft','voided') OR ("approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND coalesce("approvalReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status<>'voided' OR ("voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND coalesce("voidReason",'') ~ '[^[:space:]]')),
 ADD CHECK (jsonb_typeof(payload)='object' AND jsonb_typeof(snapshot)='object');
ALTER TABLE "InventoryMovement" ADD CHECK (value<>'NaN'::numeric AND "lineNumber">0 AND reason ~ '[^[:space:]]');
ALTER TABLE "InventoryStockEvent" ADD CHECK (quantity="afterStock"-"beforeStock" AND "afterStock">=0 AND jsonb_typeof(context)='object');
CREATE UNIQUE INDEX "InventoryWorkflow_live_source" ON "InventoryAccountingWorkflow"("sourceType","sourceId") WHERE status<>'voided';
CREATE UNIQUE INDEX "InventoryMovement_original_line" ON "InventoryMovement"("workflowId","lineNumber") WHERE "originalMovementId" IS NULL;
CREATE FUNCTION inventory_settings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'revision' IS DISTINCT FROM to_jsonb(OLD)-'revision' OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Inventory constraint: Inventory policy and mappings are immutable' USING ERRCODE='23514'; END IF; RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
 PERFORM accounting_assert_posting_date(NEW."effectiveDate");
 IF (SELECT count(DISTINCT a) FROM unnest(ARRAY[NEW."inventoryAccountId",NEW."cogsAccountId",NEW."writeoffAccountId",NEW."adjustmentAccountId",NEW."varianceAccountId",NEW."openingAccountId"]) a)<>6 THEN RAISE EXCEPTION 'Inventory constraint: Inventory mappings must be distinct' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."inventoryAccountId" AND type='asset') OR NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."openingAccountId" AND type='equity') OR EXISTS (
  SELECT 1 FROM unnest(ARRAY[NEW."cogsAccountId",NEW."writeoffAccountId",NEW."adjustmentAccountId",NEW."varianceAccountId"]) a(id) WHERE NOT EXISTS (SELECT 1 FROM "LedgerAccount" l WHERE l.id=a.id AND type='expense')
 ) OR EXISTS (SELECT 1 FROM "CashBankMapping" WHERE "ledgerAccountId"=NEW."inventoryAccountId") OR EXISTS (SELECT 1 FROM "ReceivableControl" WHERE "accountId"=NEW."inventoryAccountId") OR EXISTS (SELECT 1 FROM "PurchaseAccountingSettings" WHERE NEW."inventoryAccountId" IN ("acquisitionAccountId","discountAccountId","returnsAccountId")) THEN RAISE EXCEPTION 'Inventory constraint: Invalid or conflicting inventory account classification' USING ERRCODE='23514'; END IF;
 FOREACH account_id IN ARRAY ARRAY[NEW."inventoryAccountId",NEW."cogsAccountId",NEW."writeoffAccountId",NEW."adjustmentAccountId",NEW."varianceAccountId",NEW."openingAccountId"] LOOP
  PERFORM accounting_assert_ledger_account(account_id);
  INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES(md5(random()::text||clock_timestamp()::text),account_id,'mapping','inventory-accounting',NEW."companyId",NEW."approvedById",NEW."approvedByName");
 END LOOP;
 NEW."approvedAt":=CURRENT_TIMESTAMP;NEW.revision:=0; RETURN NEW;
END $$;
CREATE TRIGGER inventory_settings_guard BEFORE INSERT OR UPDATE ON "InventoryAccountingSettings" FOR EACH ROW EXECUTE FUNCTION inventory_settings_guard();
CREATE FUNCTION inventory_medicine(medicine_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE result JSONB;
BEGIN
 SELECT jsonb_build_object('id',id,'name',name,'sku',sku,'batch',batch,'productionDate',"productionDate",'expiry',expiry,'supplierId',"supplierId") INTO result FROM "Medicine" WHERE id=medicine_id;
 IF result IS NULL THEN RAISE EXCEPTION 'Inventory constraint: Inventory batch not found' USING ERRCODE='23514'; END IF; RETURN result;
END $$;
CREATE FUNCTION inventory_opening(medicine_id TEXT) RETURNS JSONB LANGUAGE sql AS $$
 SELECT jsonb_build_object('date',w."postingDate",'snapshot',w.snapshot,'workflowId',w.id,'reversed',EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id))
 FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' WHERE m."medicineId"=medicine_id AND m.kind='opening' AND m."originalMovementId" IS NULL ORDER BY EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id), w."createdAt" DESC LIMIT 1
$$;
CREATE FUNCTION inventory_plan(action TEXT,input JSONB,posting_date DATE) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE config "InventoryAccountingSettings"; med JSONB; source JSONB; owner JSONB; header "JournalEntry"; owned_purchase "PurchaseAccountingWorkflow"; owned_sale "SalesAccountingWorkflow"; finance_note JSONB; note_journal TEXT;
 rows JSONB:='[]'; components JSONB:='[]'; result JSONB; entry JSONB; opening JSONB; qty INTEGER; value NUMERIC; gross NUMERIC; discount NUMERIC; contra TEXT; i INTEGER:=0; original "InventoryMovement"; used_qty BIGINT; used_value NUMERIC; target_kind TEXT; acquisition TEXT; total NUMERIC:=0; expiry DATE;
BEGIN
 SELECT * INTO config FROM "InventoryAccountingSettings" WHERE "companyId"='default'; IF NOT FOUND OR posting_date<config."effectiveDate" THEN RAISE EXCEPTION 'Inventory constraint: Approve inventory policy and effective date first' USING ERRCODE='23514'; END IF;
 IF coalesce(input->>'evidenceReason','') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Inventory constraint: Recorded costs and source provenance require explicit review evidence' USING ERRCODE='23514'; END IF;
 IF action='opening' THEN
  med:=inventory_medicine(input->>'medicineId');
  opening:=inventory_opening(med->>'id');IF opening IS NOT NULL AND NOT (opening->>'reversed')::boolean THEN RAISE EXCEPTION 'Inventory constraint: An active opening already exists for this batch' USING ERRCODE='23514';END IF;
  IF posting_date<>(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date THEN RAISE EXCEPTION 'Inventory constraint: Current physical stock opening must be reviewed at current UTC date, never fabricated into historical stock' USING ERRCODE='23514'; END IF;
  SELECT stock INTO qty FROM "Medicine" WHERE id=input->>'medicineId'; value:=(input->>'amount')::numeric(14,3);
  IF value IS NULL OR value<0 OR value='NaN'::numeric OR (qty=0 AND value<>0) THEN RAISE EXCEPTION 'Inventory constraint: Invalid reviewed opening value' USING ERRCODE='23514'; END IF;
  source:=jsonb_build_object('medicine',med,'stock',qty,'coveredPurchases',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM (SELECT id FROM "Purchase" WHERE "medicineId"=med->>'id' UNION SELECT "entityId" FROM "FinancialVoid" WHERE "entityType"='purchase' AND snapshot->>'medicineId'=med->>'id') a),
   'coveredSales',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM (SELECT "saleId" id FROM "SaleItem" WHERE "medicineId"=med->>'id' UNION SELECT "entityId" FROM "FinancialVoid" WHERE "entityType"='sale' AND (snapshot @> jsonb_build_object('items',jsonb_build_array(jsonb_build_object('medicineId',med->>'id'))) OR snapshot @> jsonb_build_object('bonusItems',jsonb_build_array(jsonb_build_object('medicineId',med->>'id'))))) a),
   'openingHistory',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'reversed',EXISTS(SELECT 1 FROM "InventoryMovement" r JOIN "InventoryMovement" m ON r."originalMovementId"=m.id WHERE m."workflowId"=w.id)) ORDER BY w.id),'[]'::jsonb) FROM "InventoryAccountingWorkflow" w WHERE w.kind='opening' AND w.status='posted' AND w.payload->>'medicineId'=med->>'id'),'eventFingerprint',(SELECT md5(coalesce(string_agg(id,',' ORDER BY id),'')) FROM (SELECT id FROM "InventoryStockEvent" WHERE "medicineId"=med->>'id' UNION ALL SELECT id FROM "InventorySourceEvent" WHERE "medicineId"=med->>'id') a));
  components:=jsonb_build_array(jsonb_build_object('accountId',config."inventoryAccountId",'signed',value::text),jsonb_build_object('accountId',config."openingAccountId",'signed',(-value)::text));
  IF input->>'journalId' IS NOT NULL THEN
   SELECT * INTO header FROM "JournalEntry" WHERE id=input->>'journalId';
   IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate">posting_date OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=header.id AND status='posted') OR (SELECT coalesce(sum(debit-credit),0) FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=config."inventoryAccountId")<>value OR value=0 OR EXISTS(SELECT 1 FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' WHERE m."journalEntryId"=header.id) THEN RAISE EXCEPTION 'Inventory constraint: Opening attribution must reuse an unclaimed posted inventory debit exactly once' USING ERRCODE='23514'; END IF;
   source:=source||jsonb_build_object('adoptJournal',to_jsonb(header));
  END IF;
  rows:=jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',qty,'value',value::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',med->>'id','returnedMovementId',null,'kind','opening'));
 ELSIF action='receipt' THEN
  owner:=accounting_purchase_original(input->>'purchaseId'); IF owner IS NULL OR owner->>'reversedOn' IS NOT NULL THEN RAISE EXCEPTION 'Inventory constraint: Receipt requires recognized active purchase; never credit AP twice' USING ERRCODE='23514'; END IF;
  source:=accounting_purchase_invoice_source(input->>'purchaseId',false); IF source IS NULL THEN RAISE EXCEPTION 'Inventory constraint: Purchase source missing' USING ERRCODE='23514'; END IF;
  SELECT * INTO header FROM "JournalEntry" WHERE id=owner->>'journalId';
  SELECT * INTO owned_purchase FROM "PurchaseAccountingWorkflow" WHERE "journalEntryId"=header.id AND status='posted';
  IF owned_purchase.id IS NOT NULL AND (owned_purchase.snapshot->'source')-'cashSource' IS DISTINCT FROM source THEN RAISE EXCEPTION 'Inventory constraint: Purchase differs from its immutable financial recognition' USING ERRCODE='23514'; END IF;
  IF (header."sourceSnapshot"->>'amount')::numeric<>(source->>'total')::numeric OR header."sourceSnapshot"->>'supplierId' IS DISTINCT FROM source->>'supplierId' THEN RAISE EXCEPTION 'Inventory constraint: Purchase financial identity mismatch' USING ERRCODE='23514'; END IF;
  source:=source||jsonb_build_object('financialJournalId',header.id,'financialSnapshot',header."sourceSnapshot",'discountJournalId',owned_purchase."discountJournalEntryId");
  med:=inventory_medicine(source->>'medicineId'); qty:=(source->>'quantity')::integer; value:=(owner->>'amount')::numeric; gross:=(owner->>'grossAmount')::numeric; discount:=(owner->>'discountAmount')::numeric;
  SELECT "accountId" INTO acquisition FROM "JournalLine" WHERE "journalEntryId"=header.id AND debit=gross AND credit=0;
  IF acquisition IS NULL OR acquisition=config."inventoryAccountId" THEN RAISE EXCEPTION 'Inventory constraint: Receipt needs a distinct recognized acquisition/clearing account; existing inventory openings must be attributed, not reposted' USING ERRCODE='23514'; END IF;
  components:=jsonb_build_array(jsonb_build_object('accountId',config."inventoryAccountId",'signed',value::text),jsonb_build_object('accountId',acquisition,'signed',(-gross)::text));
  IF discount>0 THEN SELECT "discountAccountId" INTO contra FROM "PurchaseAccountingSettings" WHERE "companyId"='default';components:=components||jsonb_build_array(jsonb_build_object('accountId',contra,'signed',discount::text));END IF;
  rows:=jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',qty,'value',value::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',input->>'purchaseId','returnedMovementId',null,'kind','receipt'));
 ELSIF action='issue' THEN
  owner:=accounting_sales_original(input->>'saleId');IF owner IS NULL OR owner->>'reversedOn' IS NOT NULL THEN RAISE EXCEPTION 'Inventory constraint: COGS requires recognized active sale; revenue is never posted again' USING ERRCODE='23514';END IF;
  source:=accounting_sales_invoice_source(input->>'saleId',false);IF source IS NULL OR jsonb_array_length(source->'items')=0 THEN RAISE EXCEPTION 'Inventory constraint: Recorded sale cost lines are unavailable' USING ERRCODE='23514';END IF;
  SELECT * INTO header FROM "JournalEntry" WHERE id=owner->>'journalId';SELECT * INTO owned_sale FROM "SalesAccountingWorkflow" WHERE "journalEntryId"=header.id AND status='posted';
  IF owned_sale.id IS NOT NULL AND (owned_sale.snapshot->'source')-'cashSource' IS DISTINCT FROM source THEN RAISE EXCEPTION 'Inventory constraint: Sale differs from immutable financial cost evidence' USING ERRCODE='23514';END IF;
  IF (header."sourceSnapshot"->>'amount')::numeric<>(source->>'total')::numeric OR header."sourceSnapshot"->>'customerId' IS DISTINCT FROM source->>'customerId' THEN RAISE EXCEPTION 'Inventory constraint: Sale financial identity mismatch' USING ERRCODE='23514';END IF;
  source:=source||jsonb_build_object('financialJournalId',header.id,'financialSnapshot',header."sourceSnapshot");
  FOR entry IN SELECT e.v FROM jsonb_array_elements(source->'items') e(v) LOOP
   med:=inventory_medicine(entry->>'medicineId'); qty:=(entry->>'quantity')::integer;value:=qty::numeric*(entry->>'unitCost')::numeric;i:=i+1;total:=total+value;
   rows:=rows||jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',-qty,'value',(-value)::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',entry->>'id','returnedMovementId',null,'kind','issue'));
  END LOOP;
  components:=jsonb_build_array(jsonb_build_object('accountId',config."cogsAccountId",'signed',total::text),jsonb_build_object('accountId',config."inventoryAccountId",'signed',(-total)::text));
 ELSIF action IN ('sales-return','purchase-return') THEN
  IF jsonb_typeof(input->'returns') IS DISTINCT FROM 'array' OR jsonb_array_length(input->'returns') NOT BETWEEN 1 AND 100 OR (SELECT count(DISTINCT e.v->>'movementId') FROM jsonb_array_elements(input->'returns') e(v))<>jsonb_array_length(input->'returns') THEN RAISE EXCEPTION 'Inventory constraint: Return requires distinct original movement allocations' USING ERRCODE='23514';END IF;
  IF action='sales-return' THEN
   SELECT to_jsonb(w),w."journalEntryId" INTO finance_note,note_journal FROM "SalesAccountingWorkflow" w WHERE id=input->>'noteWorkflowId' AND kind IN ('return','credit-note') AND status='posted';target_kind:='issue';
   IF input->>'disposition' NOT IN ('restock','write-off') OR input->>'disposition' IS NULL THEN RAISE EXCEPTION 'Inventory constraint: Choose restock or immediate write-off for customer returns' USING ERRCODE='23514';END IF;
  ELSE SELECT to_jsonb(w),w."journalEntryId" INTO finance_note,note_journal FROM "PurchaseAccountingWorkflow" w WHERE id=input->>'noteWorkflowId' AND kind IN ('return','debit-note') AND status='posted';target_kind:='receipt';END IF;
  IF action='purchase-return' AND input->>'noteWorkflowId' IS NULL THEN
   SELECT * INTO original FROM "InventoryMovement" WHERE id=input->'returns'->0->>'movementId' AND kind='receipt' AND "originalMovementId" IS NULL;
   SELECT accounting_purchase_original(w.payload->>'purchaseId') INTO owner FROM "InventoryAccountingWorkflow" w WHERE w.id=original."workflowId";
   IF owner IS NULL OR owner->>'reversedOn' IS NOT NULL OR (owner->>'amount')::numeric<>0 OR original.value<>0 OR coalesce(input->>'reference','') !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Inventory constraint: A supplier return without a financial note is only valid for a recognized zero-value acquisition and a unique reviewed reference' USING ERRCODE='23514';END IF;
   note_journal:=owner->>'journalId';finance_note:=jsonb_build_object('purchaseId',owner->>'purchaseId','recognitionDate',owner->>'date','amount','0.000','zeroValueQuantityReturn',true);
  END IF;
  IF finance_note IS NULL OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=note_journal AND status='posted') THEN RAISE EXCEPTION 'Inventory constraint: Return requires active posted financial note' USING ERRCODE='23514';END IF;
  source:=jsonb_build_object('note',finance_note,'financialJournalId',note_journal);total:=0;
  FOR entry IN SELECT e.v FROM jsonb_array_elements(input->'returns') e(v) LOOP
   SELECT * INTO original FROM "InventoryMovement" WHERE id=entry->>'movementId' AND kind=target_kind AND "originalMovementId" IS NULL;
   IF original.id IS NULL OR EXISTS(SELECT 1 FROM "InventoryMovement" WHERE "originalMovementId"=original.id) OR original.date>posting_date THEN RAISE EXCEPTION 'Inventory constraint: Return requires active original receipt or issue' USING ERRCODE='23514';END IF;
   SELECT payload INTO owner FROM "InventoryAccountingWorkflow" WHERE id=original."workflowId";
   IF (action='sales-return' AND owner->>'saleId' IS DISTINCT FROM finance_note->>'saleId') OR (action='purchase-return' AND owner->>'purchaseId' IS DISTINCT FROM finance_note->>'purchaseId') THEN RAISE EXCEPTION 'Inventory constraint: Financial note belongs to a different source' USING ERRCODE='23514';END IF;
   qty:=(entry->>'quantity')::integer;IF qty<=0 THEN RAISE EXCEPTION 'Inventory constraint: Invalid return quantity' USING ERRCODE='23514';END IF;
   SELECT coalesce(sum(abs(m.quantity)),0),coalesce(sum(abs(m.value)),0) INTO used_qty,used_value FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" used_workflow ON used_workflow.id=m."workflowId" AND used_workflow.status='posted' WHERE m."returnedMovementId"=original.id AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id);
   IF qty+used_qty>abs(original.quantity) THEN RAISE EXCEPTION 'Inventory constraint: Cumulative returned quantity exceeds original movement' USING ERRCODE='23514';END IF;
   value:=CASE WHEN qty+used_qty=abs(original.quantity) THEN abs(original.value)-used_value ELSE trunc(abs(original.value)*qty/abs(original.quantity),3) END;
   med:=original."productSnapshot";total:=total+value;source:=source||jsonb_build_object('original:'||original.id,to_jsonb(original)||jsonb_build_object('value',original.value::text),'used:'||original.id,jsonb_build_object('quantity',used_qty,'value',used_value::text));
   rows:=rows||jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',CASE WHEN action='sales-return' THEN qty ELSE -qty END,'value',(CASE WHEN action='sales-return' THEN value ELSE -value END)::numeric(14,3)::text,'physicalQuantity',CASE WHEN action='purchase-return' THEN -qty WHEN input->>'disposition'='restock' THEN qty ELSE 0 END,'productSnapshot',med,'sourceLineId',original."sourceLineId",'returnedMovementId',original.id,'kind',action));
   IF action='sales-return' AND input->>'disposition'='write-off' THEN rows:=rows||jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',-qty,'value',(-value)::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',original."sourceLineId",'returnedMovementId',null,'kind','write-off'));END IF;
  END LOOP;
  IF posting_date<(finance_note->>'recognitionDate')::date THEN RAISE EXCEPTION 'Inventory constraint: Inventory return cannot precede financial note' USING ERRCODE='23514';END IF;
  IF action='sales-return' THEN contra:=CASE WHEN input->>'disposition'='restock' THEN config."inventoryAccountId" ELSE config."writeoffAccountId" END;components:=jsonb_build_array(jsonb_build_object('accountId',contra,'signed',total::text),jsonb_build_object('accountId',config."cogsAccountId",'signed',(-total)::text));
  ELSE SELECT "returnsAccountId" INTO contra FROM "PurchaseAccountingSettings" WHERE "companyId"='default';gross:=(finance_note->>'amount')::numeric;components:=jsonb_build_array(jsonb_build_object('accountId',contra,'signed',gross::text),jsonb_build_object('accountId',config."inventoryAccountId",'signed',(-total)::text),jsonb_build_object('accountId',config."varianceAccountId",'signed',(total-gross)::text));END IF;
 ELSE
  med:=inventory_medicine(input->>'medicineId');source:=jsonb_build_object('medicine',med);
  IF action IN ('value-in','value-out') THEN qty:=0;value:=(input->>'amount')::numeric(14,3);contra:=config."varianceAccountId";
  ELSE qty:=(input->>'quantity')::integer;SELECT cost*qty INTO value FROM "Medicine" WHERE id=med->>'id';source:=source||jsonb_build_object('recordedUnitCost',(SELECT cost::text FROM "Medicine" WHERE id=med->>'id'));contra:=CASE WHEN action='write-off' THEN config."writeoffAccountId" ELSE config."adjustmentAccountId" END;IF qty<=0 THEN RAISE EXCEPTION 'Inventory constraint: Positive integer adjustment quantity required' USING ERRCODE='23514';END IF; END IF;
  IF value IS NULL OR value<0 OR value='NaN'::numeric OR (qty=0 AND value=0) THEN RAISE EXCEPTION 'Inventory constraint: Invalid inventory adjustment value' USING ERRCODE='23514';END IF;
  IF action IN ('adjustment-out','write-off','value-out') THEN qty:=-qty;value:=-value;END IF;
  rows:=jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',qty,'value',value::numeric(14,3)::text,'physicalQuantity',qty,'productSnapshot',med,'sourceLineId',input->>'reference','returnedMovementId',null,'kind',action));
  components:=jsonb_build_array(jsonb_build_object('accountId',config."inventoryAccountId",'signed',value::text),jsonb_build_object('accountId',contra,'signed',(-value)::text));
 END IF;
 FOR entry IN SELECT e.v FROM jsonb_array_elements(rows) e(v) LOOP
  IF action<>'opening' THEN
   opening:=inventory_opening(entry->>'medicineId');IF opening IS NULL OR (opening->>'reversed')::boolean OR posting_date<(opening->>'date')::date THEN RAISE EXCEPTION 'Inventory constraint: Review an active batch opening before inventory recognition' USING ERRCODE='23514';END IF;
   IF action IN ('receipt','issue') AND ((source->>'date')::date<(opening->>'date')::date OR EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.kind='opening' AND w.status='posted' AND (CASE WHEN action='receipt' THEN w.snapshot->'source'->'coveredPurchases' ? (input->>'purchaseId') ELSE w.snapshot->'source'->'coveredSales' ? (input->>'saleId') END))) THEN RAISE EXCEPTION 'Inventory constraint: Source is already covered by reviewed opening or predates it; never recognize twice' USING ERRCODE='23514';END IF;
  END IF;
  expiry:=(entry->'productSnapshot'->>'expiry')::date;
  IF expiry<posting_date AND ((action='sales-return' AND input->>'disposition'='restock') OR (action IN ('issue','adjustment-in') AND coalesce(input->>'expiryReviewReason','') !~ '[^[:space:]]')) THEN RAISE EXCEPTION 'Inventory constraint: Expired inventory requires explicit review; expired customer returns must be written off, not restocked' USING ERRCODE='23514';END IF;
 END LOOP;
 IF action IN ('receipt','issue') THEN source:=source||jsonb_build_object('sourceEventFingerprint',(SELECT md5(coalesce(string_agg(e.id,',' ORDER BY e.id),'')) FROM "InventorySourceEvent" e WHERE (action='receipt' AND e."entityType"='purchase' AND e."parentId"=input->>'purchaseId') OR (action='issue' AND e."entityType"='sale-item' AND e."parentId"=input->>'saleId')));END IF;
 IF action IN ('receipt','issue') AND posting_date<header."postingDate" THEN RAISE EXCEPTION 'Inventory constraint: Inventory accounting cannot precede source financial recognition' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('method',config.method,'source',source,'lines',rows,'components',components);
END $$;
CREATE FUNCTION inventory_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE computed JSONB; permitted TEXT[]; k TEXT; expected_source TEXT; expected_id TEXT; header "JournalEntry"; has_value BOOLEAN;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided'));
 UPDATE "InventoryAccountingSettings" SET revision=revision+1 WHERE "companyId"='default';IF NOT FOUND THEN RAISE EXCEPTION 'Inventory constraint: Explicit inventory policy approval required' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' THEN
  IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidedById','voidedByName','voidedAt','voidReason','journalEntryId']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidedById','voidedByName','voidedAt','voidReason','journalEntryId']) THEN RAISE EXCEPTION 'Inventory constraint: Inventory workflow payload is immutable' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById"=NEW."createdById" THEN RAISE EXCEPTION 'Inventory constraint: Independent inventory approval required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   IF NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Inventory constraint: Frozen approval required' USING ERRCODE='23514';END IF;
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Inventory constraint: Void must preserve inventory review' USING ERRCODE='23514';END IF;NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Inventory constraint: Invalid or immutable inventory transition; reverse posted movements' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 ELSE
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."voidedById" IS NOT NULL OR NEW."journalEntryId" IS NOT NULL THEN RAISE EXCEPTION 'Inventory constraint: Inventory starts as unapproved accounting draft' USING ERRCODE='23514';END IF;NEW.revision:=1;NEW."createdAt":=CURRENT_TIMESTAMP;
 END IF;
 IF NEW.status='voided' THEN NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;END IF;
 permitted:=ARRAY['evidenceReason','expiryReviewReason']||CASE WHEN NEW.kind='opening' THEN ARRAY['medicineId','amount','journalId','reference'] WHEN NEW.kind='receipt' THEN ARRAY['purchaseId'] WHEN NEW.kind='issue' THEN ARRAY['saleId'] WHEN NEW.kind='sales-return' THEN ARRAY['noteWorkflowId','returns','disposition'] WHEN NEW.kind='purchase-return' THEN ARRAY['noteWorkflowId','returns','reference'] WHEN NEW.kind IN ('value-in','value-out') THEN ARRAY['medicineId','reference','amount'] ELSE ARRAY['medicineId','reference','quantity'] END;
 FOR k IN SELECT jsonb_object_keys(NEW.payload) LOOP IF NOT k=ANY(permitted) THEN RAISE EXCEPTION 'Inventory constraint: Unsupported inventory payload field' USING ERRCODE='23514';END IF;END LOOP;
 IF NEW.payload ? 'reference' AND coalesce(NEW.payload->>'reference','') !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Inventory constraint: Normalize business references' USING ERRCODE='23514';END IF;
 IF NEW.payload ? 'amount' AND (NEW.payload->>'amount' IS NULL OR NEW.payload->>'amount' !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$') THEN RAISE EXCEPTION 'Inventory constraint: Use exact three-decimal money strings' USING ERRCODE='23514';END IF;
 IF NEW.payload ? 'returns' AND EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.payload->'returns') e(v) WHERE jsonb_typeof(e.v)<>'object' OR e.v-'movementId'-'quantity'<>'{}'::jsonb OR e.v->>'quantity' !~ '^[1-9][0-9]{0,9}$') THEN RAISE EXCEPTION 'Inventory constraint: Invalid return allocation fields' USING ERRCODE='23514';END IF;
 expected_source:='inventory-'||NEW.kind;expected_id:=CASE WHEN NEW.kind='opening' THEN (NEW.payload->>'medicineId')||CASE WHEN NEW.payload ? 'reference' THEN ':'||(NEW.payload->>'reference') ELSE '' END WHEN NEW.kind='receipt' THEN NEW.payload->>'purchaseId' WHEN NEW.kind='issue' THEN NEW.payload->>'saleId' WHEN NEW.kind IN ('sales-return','purchase-return') THEN coalesce(NEW.payload->>'noteWorkflowId',NEW.payload->>'reference') ELSE NEW.payload->>'reference' END;
 IF NEW."sourceType" IS DISTINCT FROM expected_source OR NEW."sourceId" IS DISTINCT FROM expected_id OR expected_id IS NULL OR length(expected_id)>160 OR (NEW.kind IN ('adjustment-in','adjustment-out','write-off','value-in','value-out') AND expected_id !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$') THEN RAISE EXCEPTION 'Inventory constraint: Inventory source identity mismatch' USING ERRCODE='23514';END IF;
 computed:=inventory_plan(NEW.kind,NEW.payload,NEW."postingDate");IF NEW.snapshot IS DISTINCT FROM computed THEN RAISE EXCEPTION 'Inventory constraint: Inventory source, opening evidence or approved return capacity changed; replace the unposted draft' USING ERRCODE='23514';END IF;
 IF NEW.status='posted' THEN
  PERFORM accounting_assert_posting_date(NEW."postingDate");
  SELECT EXISTS(SELECT 1 FROM jsonb_to_recordset(NEW.snapshot->'components') a("accountId" TEXT,signed TEXT) GROUP BY "accountId" HAVING sum(signed::numeric)<>0) INTO has_value;
  IF NEW.payload->>'journalId' IS NOT NULL THEN
   IF NEW.kind<>'opening' OR NEW."journalEntryId" IS DISTINCT FROM NEW.payload->>'journalId' THEN RAISE EXCEPTION 'Inventory constraint: Invalid opening attribution' USING ERRCODE='23514';END IF;
   SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
   IF header."createdById"=NEW."approvedById" OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>2 OR NOT EXISTS(SELECT 1 FROM "JournalLine" l JOIN "InventoryAccountingSettings" s ON l."accountId"=s."openingAccountId" WHERE l."journalEntryId"=header.id AND l.credit=(NEW.payload->>'amount')::numeric AND l.debit=0) THEN RAISE EXCEPTION 'Inventory constraint: Independent opening attribution requires exact inventory/equity journal' USING ERRCODE='23514';END IF;
  ELSIF has_value THEN
   SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
   IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate"<>NEW."postingDate" OR header."sourceType" IS DISTINCT FROM NEW."sourceType" OR header."sourceId" IS DISTINCT FROM NEW."sourceId" OR header."sourceSnapshot"->>'inventoryWorkflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'planHash' IS DISTINCT FROM encode(sha256(convert_to(NEW.snapshot::text,'UTF8')),'hex') OR header."sourceSnapshot"->>'payloadHash' IS DISTINCT FROM encode(sha256(convert_to(NEW.payload::text,'UTF8')),'hex') OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Inventory constraint: Inventory journal must equal approved immutable plan' USING ERRCODE='23514';END IF;
   IF EXISTS((SELECT a."accountId",sum(a.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') a("accountId" TEXT,signed TEXT) GROUP BY a."accountId" HAVING sum(a.signed::numeric)<>0 EXCEPT ALL SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId") UNION ALL (SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId" EXCEPT ALL SELECT a."accountId",sum(a.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') a("accountId" TEXT,signed TEXT) GROUP BY a."accountId" HAVING sum(a.signed::numeric)<>0)) THEN RAISE EXCEPTION 'Inventory constraint: Inventory journal account amounts differ from approved plan' USING ERRCODE='23514';END IF;
  ELSIF NEW."journalEntryId" IS NOT NULL THEN RAISE EXCEPTION 'Inventory constraint: Zero-valued inventory movements must not invent a zero journal' USING ERRCODE='23514';END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER inventory_workflow_guard BEFORE INSERT OR UPDATE ON "InventoryAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION inventory_workflow_guard();
CREATE FUNCTION inventory_movement_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w "InventoryAccountingWorkflow"; original "InventoryMovement";
BEGIN
 PERFORM accounting_cash_actor(NEW."actorId",NEW."actorName",NEW."originalMovementId" IS NOT NULL);
 SELECT * INTO w FROM "InventoryAccountingWorkflow" WHERE id=NEW."workflowId";
 IF NEW."originalMovementId" IS NULL THEN
  IF w.status<>'approved' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(w.snapshot->'lines') WITH ORDINALITY a(v,n) WHERE n=NEW."lineNumber" AND a.v->>'medicineId'=NEW."medicineId" AND (a.v->>'quantity')::integer=NEW.quantity AND (a.v->>'value')::numeric=NEW.value AND (a.v->>'physicalQuantity')::integer=NEW."physicalQuantity" AND a.v->'productSnapshot'=NEW."productSnapshot" AND a.v->>'sourceLineId'=NEW."sourceLineId" AND a.v->>'returnedMovementId' IS NOT DISTINCT FROM NEW."returnedMovementId" AND a.v->>'kind'=NEW.kind) OR NEW.date<>w."postingDate" THEN RAISE EXCEPTION 'Inventory constraint: Inventory movement must match approved source line exactly' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO original FROM "InventoryMovement" WHERE id=NEW."originalMovementId" FOR UPDATE;
  IF original.id IS NULL OR original."originalMovementId" IS NOT NULL OR w.status<>'posted' OR NEW."workflowId"<>original."workflowId" OR NEW."medicineId"<>original."medicineId" OR NEW."lineNumber"<>original."lineNumber" OR NEW.quantity<>-original.quantity OR NEW.value<>-original.value OR NEW."physicalQuantity"<>-original."physicalQuantity" OR NEW."productSnapshot" IS DISTINCT FROM original."productSnapshot" OR NEW.kind<>original.kind OR NEW."sourceLineId"<>original."sourceLineId" OR NEW."returnedMovementId" IS DISTINCT FROM original."returnedMovementId" OR NEW.date<original.date THEN RAISE EXCEPTION 'Inventory constraint: Inventory reversal must preserve and negate original evidence' USING ERRCODE='23514';END IF;
  IF original.kind='opening' AND EXISTS(SELECT 1 FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" other ON other.id=m."workflowId" AND other.status='posted' WHERE m."medicineId"=original."medicineId" AND m."workflowId"<>original."workflowId" AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id AND r.date<=NEW.date)) THEN RAISE EXCEPTION 'Inventory constraint: Reverse all active batch descendants before an opening' USING ERRCODE='23514';END IF;
  IF EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."returnedMovementId"=original.id AND r."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" rr WHERE rr."originalMovementId"=r.id)) THEN RAISE EXCEPTION 'Inventory constraint: Reverse active return descendants before original inventory movement' USING ERRCODE='23514';END IF;
 END IF;
 PERFORM accounting_assert_ledger_account((SELECT "inventoryAccountId" FROM "InventoryAccountingSettings" WHERE "companyId"='default'));
 PERFORM accounting_assert_posting_date(NEW.date);RETURN NEW;
END $$;
CREATE TRIGGER inventory_movement_guard BEFORE INSERT ON "InventoryMovement" FOR EACH ROW EXECUTE FUNCTION inventory_movement_guard();
CREATE FUNCTION inventory_check_balances(medicine_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE balance_row RECORD; q NUMERIC:=0; v NUMERIC:=0;
BEGIN
 FOR balance_row IN SELECT m.date,sum(m.quantity) qty,sum(m.value) val FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' WHERE m."medicineId"=medicine_id GROUP BY m.date ORDER BY m.date LOOP
  q:=q+balance_row.qty;v:=v+balance_row.val;IF q<0 OR q>2147483647 OR v<0 OR (q=0 AND v<>0) THEN RAISE EXCEPTION 'Inventory constraint: Inventory quantity/value conservation failed; review explicit valuation adjustment, never silently reprice stock' USING ERRCODE='23514';END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM "InventoryMovement" o CROSS JOIN LATERAL(SELECT date FROM "InventoryMovement" WHERE "returnedMovementId"=o.id OR "originalMovementId"=o.id) cuts WHERE o."medicineId"=medicine_id AND o."originalMovementId" IS NULL AND o.kind IN ('receipt','issue') AND (
  (SELECT coalesce(sum(CASE WHEN o.kind='issue' THEN quantity ELSE -quantity END),0) FROM "InventoryMovement" WHERE "returnedMovementId"=o.id AND date<=cuts.date)>abs(o.quantity)
  OR ((SELECT coalesce(sum(abs(r.quantity)),0) FROM "InventoryMovement" r WHERE r."returnedMovementId"=o.id AND r."originalMovementId" IS NULL AND r.date<=cuts.date AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" rr WHERE rr."originalMovementId"=r.id AND rr.date<=cuts.date))>0 AND EXISTS(SELECT 1 FROM "InventoryMovement" rev WHERE rev."originalMovementId"=o.id AND rev.date<=cuts.date))
 )) THEN RAISE EXCEPTION 'Inventory constraint: Return capacity or original reversal date constraint failed' USING ERRCODE='23514';END IF;
END $$;
CREATE FUNCTION inventory_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w "InventoryAccountingWorkflow"; expected JSONB; r RECORD; posting BOOLEAN;
BEGIN
 SELECT * INTO w FROM "InventoryAccountingWorkflow" WHERE id=NEW."workflowId";
 IF w.status<>'posted' THEN RAISE EXCEPTION 'Inventory constraint: Inventory movement requires atomic posted workflow' USING ERRCODE='23514';END IF;
 posting:=NEW."originalMovementId" IS NULL;
 IF (SELECT count(*) FROM "InventoryMovement" WHERE "workflowId"=w.id AND "originalMovementId" IS NULL)<>jsonb_array_length(w.snapshot->'lines') THEN RAISE EXCEPTION 'Inventory constraint: All approved inventory lines must commit atomically' USING ERRCODE='23514';END IF;
 IF posting AND NEW."journalEntryId" IS DISTINCT FROM w."journalEntryId" THEN RAISE EXCEPTION 'Inventory constraint: Inventory journal linkage mismatch' USING ERRCODE='23514';END IF;
 IF NOT posting THEN
  IF EXISTS(SELECT 1 FROM "InventoryMovement" m WHERE m."workflowId"=w.id AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" rr WHERE rr."originalMovementId"=m.id AND rr.date=NEW.date AND rr."journalEntryId" IS NOT DISTINCT FROM NEW."journalEntryId")) THEN RAISE EXCEPTION 'Inventory constraint: Reverse complete inventory movement bundle atomically' USING ERRCODE='23514';END IF;
  IF w."journalEntryId" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE id=NEW."journalEntryId" AND "originalJournalId"=w."journalEntryId" AND status='posted' AND "postingDate"=NEW.date) THEN RAISE EXCEPTION 'Inventory constraint: Inventory reversal requires its journal reversal' USING ERRCODE='23514';END IF;
  IF w."journalEntryId" IS NULL AND NEW."journalEntryId" IS NOT NULL THEN RAISE EXCEPTION 'Inventory constraint: Zero movement reversal has no journal' USING ERRCODE='23514';END IF;
 END IF;
 PERFORM inventory_check_balances(NEW."medicineId");
 FOR r IN SELECT m."medicineId",sum(m."physicalQuantity") qty FROM "InventoryMovement" m WHERE m."workflowId"=w.id AND (m."originalMovementId" IS NULL)=posting GROUP BY m."medicineId" LOOP
  IF r.qty<>(SELECT coalesce(sum(s.quantity),0) FROM "InventoryStockEvent" s WHERE s."transactionId"=txid_current()::text AND s."medicineId"=r."medicineId" AND s.context->>'workflowId'=w.id AND s.context->>'action'=CASE WHEN posting THEN 'post' ELSE 'reverse' END) THEN RAISE EXCEPTION 'Inventory constraint: Physical inventory delta must equal exact approved movement plan in this transaction' USING ERRCODE='23514';END IF;
 END LOOP;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER inventory_commit_check AFTER INSERT ON "InventoryMovement" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_commit_check();
CREATE FUNCTION inventory_posted_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' AND (SELECT count(*) FROM "InventoryMovement" WHERE "workflowId"=NEW.id AND "originalMovementId" IS NULL)<>jsonb_array_length(NEW.snapshot->'lines') THEN RAISE EXCEPTION 'Inventory constraint: Posted inventory workflow cannot omit movement lines' USING ERRCODE='23514';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER inventory_posted_check AFTER INSERT OR UPDATE ON "InventoryAccountingWorkflow" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_posted_check();
CREATE FUNCTION inventory_journal_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id TEXT;
BEGIN
 IF NEW.status<>'posted' THEN RETURN NULL;END IF;
 IF NEW."sourceType" LIKE 'inventory-%' OR NEW."sourceSnapshot" ? 'inventoryWorkflowId' THEN
  IF NOT EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.id=NEW."sourceSnapshot"->>'inventoryWorkflowId' AND w.status='posted' AND w."journalEntryId"=NEW.id) THEN RAISE EXCEPTION 'Inventory constraint: Managed inventory journal requires atomic movement linkage' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW."originalJournalId" IS NULL AND EXISTS(SELECT 1 FROM "JournalLine" l JOIN "InventoryAccountingSettings" cfg ON l."accountId"=cfg."inventoryAccountId" WHERE l."journalEntryId"=NEW.id) AND NOT EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.status='posted' AND w."journalEntryId"=NEW.id) THEN RAISE EXCEPTION 'Inventory constraint: Inventory asset posting requires approved inventory movement, not an untracked manual journal' USING ERRCODE='23514';END IF;
 IF NEW."originalJournalId" IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM "InventoryMovement" m WHERE m."journalEntryId"=NEW."originalJournalId" AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id AND r."journalEntryId"=NEW.id AND r.date=NEW."postingDate")) THEN RAISE EXCEPTION 'Inventory constraint: Journal reversal must reverse inventory movements atomically' USING ERRCODE='23514';END IF;
  IF EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.status='posted' AND (w.snapshot->'source'->>'financialJournalId'=NEW."originalJournalId" OR w.snapshot->'source'->>'discountJournalId'=NEW."originalJournalId") AND EXISTS(SELECT 1 FROM "InventoryMovement" m WHERE m."workflowId"=w.id AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id AND r.date<=NEW."postingDate"))) THEN RAISE EXCEPTION 'Inventory constraint: Reverse inventory descendants before financial source journal' USING ERRCODE='23514';END IF;
 END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER inventory_journal_guard AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_journal_guard();
-- Physical/source facts are generated by row triggers, never by API payloads.
CREATE FUNCTION inventory_fact_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Inventory constraint: Inventory source/stock facts can only be generated by database triggers' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER inventory_fact_guard BEFORE INSERT ON "InventoryStockEvent" FOR EACH ROW EXECUTE FUNCTION inventory_fact_insert_guard();
CREATE TRIGGER inventory_fact_guard BEFORE INSERT ON "InventorySourceEvent" FOR EACH ROW EXECUTE FUNCTION inventory_fact_insert_guard();
CREATE FUNCTION inventory_stock_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE before_row JSONB; after_row JSONB; stock_before INTEGER:=0; stock_after INTEGER:=0; med_id TEXT; ctx JSONB;
BEGIN
 IF TG_OP<>'INSERT' THEN before_row:=to_jsonb(OLD);stock_before:=OLD.stock;med_id:=OLD.id;END IF;
 IF TG_OP<>'DELETE' THEN after_row:=to_jsonb(NEW);stock_after:=NEW.stock;med_id:=NEW.id;END IF;
 IF stock_after<0 THEN RAISE EXCEPTION 'Inventory constraint: Stock quantity cannot be negative' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' AND stock_before=stock_after AND OLD.cost=NEW.cost THEN RETURN NEW;END IF;
 ctx:=coalesce(nullif(current_setting('alnawaa.inventory_context',true),'')::jsonb,'{}');ctx:=ctx||jsonb_build_object('databaseActor',current_user);
 INSERT INTO "InventoryStockEvent" (id,"medicineId","beforeStock","afterStock",quantity,before,after,context,"transactionId") VALUES(md5(random()::text||clock_timestamp()::text),med_id,stock_before,stock_after,stock_after-stock_before,before_row,after_row,ctx,txid_current()::text);
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE TRIGGER inventory_stock_audit AFTER INSERT OR DELETE OR UPDATE OF stock,cost ON "Medicine" FOR EACH ROW EXECUTE FUNCTION inventory_stock_audit();
CREATE FUNCTION inventory_source_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE before_row JSONB; after_row JSONB; parent_id TEXT; entity_id TEXT; source_kind TEXT; sign INTEGER; ctx JSONB; active BOOLEAN; known BOOLEAN; covered BOOLEAN; batch_id TEXT; baseline JSONB; source_date DATE;
BEGIN
 IF TG_OP<>'INSERT' THEN before_row:=to_jsonb(OLD);END IF;IF TG_OP<>'DELETE' THEN after_row:=to_jsonb(NEW);END IF;
 source_kind:=CASE WHEN TG_TABLE_NAME='Purchase' THEN 'purchase' ELSE 'sale-item' END;sign:=CASE WHEN TG_TABLE_NAME='Purchase' THEN 1 ELSE -1 END;
 parent_id:=CASE WHEN TG_TABLE_NAME='Purchase' THEN coalesce(after_row->>'id',before_row->>'id') ELSE coalesce(after_row->>'saleId',before_row->>'saleId') END;entity_id:=coalesce(after_row->>'id',before_row->>'id');
 IF TG_OP='UPDATE' AND EXISTS(SELECT 1 FROM "InventoryAccountingSettings") AND (before_row->>'id' IS DISTINCT FROM after_row->>'id' OR (source_kind='sale-item' AND before_row->>'saleId' IS DISTINCT FROM after_row->>'saleId')) THEN RAISE EXCEPTION 'Inventory constraint: Stock source identity and parent are immutable; create a correcting document' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' AND (after_row-ARRAY['sortOrder','paidAmount','remainingBalance','paymentStatus','createdById']) IS NOT DISTINCT FROM (before_row-ARRAY['sortOrder','paidAmount','remainingBalance','paymentStatus','createdById']) THEN RETURN NEW;END IF;
 SELECT EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.status='posted' AND ((source_kind='purchase' AND w.kind='receipt' AND w.payload->>'purchaseId'=parent_id) OR (source_kind='sale-item' AND w.kind='issue' AND w.payload->>'saleId'=parent_id))) INTO known;
 SELECT EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w JOIN "InventoryMovement" m ON m."workflowId"=w.id AND m."originalMovementId" IS NULL WHERE w.status='posted' AND ((source_kind='purchase' AND w.kind='receipt' AND w.payload->>'purchaseId'=parent_id) OR (source_kind='sale-item' AND w.kind='issue' AND w.payload->>'saleId'=parent_id)) AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r WHERE r."originalMovementId"=m.id)) INTO active;
 SELECT EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.kind='opening' AND w.status='posted' AND CASE WHEN source_kind='purchase' THEN w.snapshot->'source'->'coveredPurchases' ? parent_id ELSE w.snapshot->'source'->'coveredSales' ? parent_id END) INTO covered;
 IF covered OR (known AND TG_OP='INSERT') THEN RAISE EXCEPTION 'Inventory constraint: Opening-covered and recognized source identities cannot gain or replace operational stock lines' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM "InventoryAccountingSettings") THEN
  FOR batch_id IN SELECT DISTINCT v FROM unnest(ARRAY[before_row->>'medicineId',after_row->>'medicineId']) a(v) WHERE v IS NOT NULL LOOP
   baseline:=inventory_opening(batch_id);IF baseline IS NULL OR (baseline->>'reversed')::boolean THEN RAISE EXCEPTION 'Inventory constraint: Review an active opening for every batch before new operational trades' USING ERRCODE='23514';END IF;
   IF TG_OP<>'DELETE' THEN
    IF source_kind='purchase' THEN source_date:=(after_row->>'date')::date;ELSE SELECT date INTO source_date FROM "Sale" WHERE id=parent_id;END IF;
    IF source_date IS NULL OR source_date<(baseline->>'date')::date THEN RAISE EXCEPTION 'Inventory constraint: New operational stock sources cannot predate reviewed batch cutover' USING ERRCODE='23514';END IF;
   END IF;
  END LOOP;
 END IF;
 IF TG_OP<>'INSERT' AND (active OR (known AND TG_OP='UPDATE')) THEN RAISE EXCEPTION 'Inventory constraint: Recognized inventory source is immutable; reverse descendants and void, then create a new document' USING ERRCODE='23514';END IF;
 ctx:=coalesce(nullif(current_setting('alnawaa.inventory_context',true),'')::jsonb,'{}');
 IF before_row IS NOT NULL THEN INSERT INTO "InventorySourceEvent" (id,"entityType","entityId","parentId","medicineId",quantity,before,after,context,"transactionId") VALUES(md5(random()::text||clock_timestamp()::text),source_kind,entity_id,parent_id,before_row->>'medicineId',-sign*(before_row->>'quantity')::integer,before_row,after_row,ctx,txid_current()::text);END IF;
 IF after_row IS NOT NULL THEN INSERT INTO "InventorySourceEvent" (id,"entityType","entityId","parentId","medicineId",quantity,before,after,context,"transactionId") VALUES(md5(random()::text||clock_timestamp()::text),source_kind,entity_id,parent_id,after_row->>'medicineId',sign*(after_row->>'quantity')::integer,before_row,after_row,ctx,txid_current()::text);END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE TRIGGER inventory_purchase_source AFTER INSERT OR UPDATE OR DELETE ON "Purchase" FOR EACH ROW EXECUTE FUNCTION inventory_source_audit();
CREATE TRIGGER inventory_sale_item_source AFTER INSERT OR UPDATE OR DELETE ON "SaleItem" FOR EACH ROW EXECUTE FUNCTION inventory_source_audit();
CREATE FUNCTION inventory_sale_header_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.date IS DISTINCT FROM OLD.date AND EXISTS(SELECT 1 FROM "InventoryAccountingSettings") AND EXISTS(SELECT 1 FROM "SaleItem" l WHERE l."saleId"=OLD.id AND NEW.date<(inventory_opening(l."medicineId")->>'date')::date) THEN RAISE EXCEPTION 'Inventory constraint: Sale date cannot predate reviewed batch cutover' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' AND ROW(NEW.date,NEW."customerId",NEW.total) IS DISTINCT FROM ROW(OLD.date,OLD."customerId",OLD.total) AND EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" WHERE status='posted' AND ((kind='issue' AND payload->>'saleId'=OLD.id) OR (kind='opening' AND snapshot->'source'->'coveredSales' ? OLD.id))) THEN RAISE EXCEPTION 'Inventory constraint: Recognized inventory sale header is immutable' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER inventory_sale_header_guard BEFORE UPDATE ON "Sale" FOR EACH ROW EXECUTE FUNCTION inventory_sale_header_guard();
CREATE FUNCTION inventory_physical_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE opening JSONB; expected NUMERIC; actual NUMERIC; ctx JSONB; workflow "InventoryAccountingWorkflow"; action TEXT;
BEGIN
 opening:=inventory_opening(NEW."medicineId");IF opening IS NULL THEN RETURN NULL;END IF;
 ctx:=NEW.context;action:=ctx->>'action';
 SELECT coalesce(sum(quantity),0) INTO actual FROM "InventoryStockEvent" WHERE "medicineId"=NEW."medicineId" AND "transactionId"=NEW."transactionId";
 IF ctx->>'workflowId' IS NOT NULL THEN
  SELECT * INTO workflow FROM "InventoryAccountingWorkflow" WHERE id=ctx->>'workflowId' AND status='posted';
  IF workflow.id IS NULL OR action NOT IN ('post','reverse') THEN RAISE EXCEPTION 'Inventory constraint: Physical inventory requires a posted approved workflow' USING ERRCODE='23514';END IF;
  SELECT coalesce(sum("physicalQuantity"),0) INTO expected FROM "InventoryMovement" WHERE "workflowId"=workflow.id AND "medicineId"=NEW."medicineId" AND ("originalMovementId" IS NULL)=(action='post');
 ELSE SELECT coalesce(sum(quantity),0) INTO expected FROM "InventorySourceEvent" WHERE "medicineId"=NEW."medicineId" AND "transactionId"=NEW."transactionId";END IF;
 IF actual<>expected THEN RAISE EXCEPTION 'Inventory constraint: Unexplained stock edit: use approved inventory adjustment; source quantities and physical delta must match' USING ERRCODE='23514';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER inventory_stock_commit AFTER INSERT ON "InventoryStockEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_physical_commit();
CREATE CONSTRAINT TRIGGER inventory_source_commit AFTER INSERT ON "InventorySourceEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_physical_commit();
CREATE FUNCTION inventory_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "InventoryAccountingEvent" (id,"workflowId",action,"actorId","actorName",reason,snapshot) VALUES(md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.payload->>'evidenceReason'),to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER inventory_event AFTER INSERT OR UPDATE ON "InventoryAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION inventory_event();
CREATE FUNCTION inventory_mapping_role() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT;
BEGIN
 IF TG_TABLE_NAME='CashBankMapping' THEN target:=NEW."ledgerAccountId";ELSIF TG_TABLE_NAME='ReceivableControl' THEN target:=NEW."accountId";ELSE
  IF EXISTS(SELECT 1 FROM "InventoryAccountingSettings" WHERE "inventoryAccountId" IN (NEW."acquisitionAccountId",NEW."discountAccountId",NEW."returnsAccountId")) THEN RAISE EXCEPTION 'Inventory constraint: Inventory asset cannot be acquisition clearing/contra' USING ERRCODE='23514';END IF;RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM "InventoryAccountingSettings" WHERE "inventoryAccountId"=target) THEN RAISE EXCEPTION 'Inventory constraint: Inventory asset cannot be cash or AR control' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER inventory_cash_role BEFORE INSERT ON "CashBankMapping" FOR EACH ROW EXECUTE FUNCTION inventory_mapping_role();
CREATE TRIGGER inventory_ar_role BEFORE INSERT ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION inventory_mapping_role();
CREATE TRIGGER inventory_purchase_role BEFORE INSERT ON "PurchaseAccountingSettings" FOR EACH ROW EXECUTE FUNCTION inventory_mapping_role();
DO $$ DECLARE name TEXT; BEGIN
 FOREACH name IN ARRAY ARRAY['InventoryAccountingSettings','InventoryAccountingWorkflow','InventoryMovement','InventoryAccountingEvent','InventoryStockEvent','InventorySourceEvent'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);
  EXECUTE format('CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',name);
  IF name NOT IN ('InventoryAccountingSettings','InventoryAccountingWorkflow') THEN EXECUTE format('CREATE TRIGGER immutable_update BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);END IF;
 END LOOP;
END $$;

-- Historical batch identity cannot be relabeled underneath quantity/value returns.
CREATE FUNCTION inventory_batch_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.id,NEW.sku,NEW.batch,NEW."productionDate",NEW.expiry) IS DISTINCT FROM ROW(OLD.id,OLD.sku,OLD.batch,OLD."productionDate",OLD.expiry) AND EXISTS(SELECT 1 FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' WHERE m."medicineId"=OLD.id) THEN RAISE EXCEPTION 'Inventory constraint: Historical batch identity is immutable; use a new explicitly traced batch' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER inventory_batch_identity_guard BEFORE UPDATE OF id,sku,batch,"productionDate",expiry ON "Medicine" FOR EACH ROW EXECUTE FUNCTION inventory_batch_identity_guard();
