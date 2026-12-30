-- CreateTable
CREATE TABLE "PurchaseAccountingSettings" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "acquisitionAccountId" TEXT NOT NULL,
    "discountAccountId" TEXT NOT NULL,
    "returnsAccountId" TEXT NOT NULL,
    "payableAccountId" TEXT NOT NULL,
    "acquisitionTreatment" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseAccountingSettings_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "PurchaseAccountingWorkflow" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "recognitionDate" DATE NOT NULL,
    "dueDate" DATE,
    "supplierInvoiceCode" TEXT,
    "grossAmount" DECIMAL(14,3) NOT NULL,
    "discountAmount" DECIMAL(14,3) NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "mappingId" TEXT,
    "cashPaymentReference" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "originalJournalId" TEXT,
    "journalEntryId" TEXT,
    "discountJournalEntryId" TEXT,
    "apDocumentId" TEXT,
    "discountDocumentId" TEXT,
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

    CONSTRAINT "PurchaseAccountingWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseAccountingEvent" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseAccountingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingSettings_acquisitionAccountId_key" ON "PurchaseAccountingSettings"("acquisitionAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingSettings_discountAccountId_key" ON "PurchaseAccountingSettings"("discountAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingSettings_returnsAccountId_key" ON "PurchaseAccountingSettings"("returnsAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingSettings_payableAccountId_key" ON "PurchaseAccountingSettings"("payableAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_journalEntryId_key" ON "PurchaseAccountingWorkflow"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_discountJournalEntryId_key" ON "PurchaseAccountingWorkflow"("discountJournalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_apDocumentId_key" ON "PurchaseAccountingWorkflow"("apDocumentId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_discountDocumentId_key" ON "PurchaseAccountingWorkflow"("discountDocumentId");

-- CreateIndex
CREATE INDEX "PurchaseAccountingWorkflow_purchaseId_recognitionDate_idx" ON "PurchaseAccountingWorkflow"("purchaseId", "recognitionDate");

-- CreateIndex
CREATE INDEX "PurchaseAccountingWorkflow_sourceType_sourceId_idx" ON "PurchaseAccountingWorkflow"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "PurchaseAccountingEvent_workflowId_at_idx" ON "PurchaseAccountingEvent"("workflowId", "at");

-- AddForeignKey
ALTER TABLE "PurchaseAccountingSettings" ADD CONSTRAINT "PurchaseAccountingSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingSettings" ADD CONSTRAINT "PurchaseAccountingSettings_acquisitionAccountId_fkey" FOREIGN KEY ("acquisitionAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingSettings" ADD CONSTRAINT "PurchaseAccountingSettings_discountAccountId_fkey" FOREIGN KEY ("discountAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingSettings" ADD CONSTRAINT "PurchaseAccountingSettings_returnsAccountId_fkey" FOREIGN KEY ("returnsAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingSettings" ADD CONSTRAINT "PurchaseAccountingSettings_payableAccountId_fkey" FOREIGN KEY ("payableAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "CashBankMapping"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_originalJournalId_fkey" FOREIGN KEY ("originalJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_discountJournalEntryId_fkey" FOREIGN KEY ("discountJournalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_apDocumentId_fkey" FOREIGN KEY ("apDocumentId") REFERENCES "PayableDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingWorkflow" ADD CONSTRAINT "PurchaseAccountingWorkflow_discountDocumentId_fkey" FOREIGN KEY ("discountDocumentId") REFERENCES "PayableDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PurchaseAccountingEvent" ADD CONSTRAINT "PurchaseAccountingEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "PurchaseAccountingWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "PurchaseAccountingSettings" ADD CHECK (revision>=0 AND reason ~ '[^[:space:]]');
ALTER TABLE "PurchaseAccountingWorkflow" ADD CHECK (kind IN ('invoice','return','debit-note') AND mode IN ('credit','cash')),
 ADD CHECK ("grossAmount">0 AND "grossAmount"<>'NaN'::numeric AND "discountAmount">=0 AND "discountAmount"<="grossAmount" AND amount="grossAmount"-"discountAmount"),
 ADD CHECK (kind='invoice' OR ("discountAmount"=0 AND amount>0 AND mode='credit')), ADD CHECK (mode<>'cash' OR amount>0),
 ADD CHECK ((mode='cash')=("mappingId" IS NOT NULL)), ADD CHECK ((kind='invoice')=("originalJournalId" IS NULL)),
 ADD CHECK (status IN ('draft','approved','posted','voided')), ADD CHECK ((status='posted')=("journalEntryId" IS NOT NULL)),
 ADD CHECK (status IN ('draft','voided') OR ("approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND coalesce("approvalReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status<>'voided' OR ("voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND coalesce("voidReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status='voided' OR ("voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL)),
 ADD CHECK (jsonb_typeof(snapshot)='object' AND description ~ '[^[:space:]]');
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_supplier_invoice" ON "PurchaseAccountingWorkflow"("supplierId","supplierInvoiceCode") WHERE kind='invoice' AND status<>'voided';
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_live_invoice" ON "PurchaseAccountingWorkflow"("purchaseId") WHERE kind='invoice' AND status<>'voided';
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_live_note" ON "PurchaseAccountingWorkflow"("sourceId") WHERE kind<>'invoice' AND status<>'voided';
CREATE UNIQUE INDEX "PurchaseAccountingWorkflow_live_cash_reference" ON "PurchaseAccountingWorkflow"("cashPaymentReference") WHERE "cashPaymentReference" IS NOT NULL AND status<>'voided';
CREATE FUNCTION accounting_purchase_settings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'revision' IS DISTINCT FROM to_jsonb(OLD)-'revision' OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Purchase account mappings are immutable' USING ERRCODE='23514'; END IF; RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);
 IF (SELECT count(DISTINCT x) FROM unnest(ARRAY[NEW."acquisitionAccountId",NEW."discountAccountId",NEW."returnsAccountId",NEW."payableAccountId"]) x)<>4 THEN RAISE EXCEPTION 'Purchase mappings require distinct accounts' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS (SELECT 1 FROM "PayableControl" WHERE "companyId"=NEW."companyId" AND "accountId"=NEW."payableAccountId") THEN RAISE EXCEPTION 'Purchase must reuse the existing AP control mapping' USING ERRCODE='23514'; END IF;
 IF NEW."acquisitionTreatment" NOT IN ('expense','inventory-clearing') OR EXISTS (
  SELECT 1 FROM unnest(ARRAY[NEW."acquisitionAccountId",NEW."discountAccountId",NEW."returnsAccountId"]) AS configured(account_id)
  WHERE NOT EXISTS (SELECT 1 FROM "LedgerAccount" a WHERE a.id=configured.account_id AND a.type=CASE WHEN NEW."acquisitionTreatment"='expense' THEN 'expense' ELSE 'asset' END)
   OR EXISTS (SELECT 1 FROM "CashBankMapping" m WHERE m."ledgerAccountId"=configured.account_id)
   OR EXISTS (SELECT 1 FROM "ReceivableControl" c WHERE c."accountId"=configured.account_id)
 ) THEN RAISE EXCEPTION 'Acquisition, discount and returns must follow expense or inventory-clearing classification and cannot be cash/control accounts' USING ERRCODE='23514'; END IF;
 FOREACH account_id IN ARRAY ARRAY[NEW."acquisitionAccountId",NEW."discountAccountId",NEW."returnsAccountId",NEW."payableAccountId"] LOOP
  PERFORM accounting_assert_ledger_account(account_id);
  INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES (md5(random()::text||clock_timestamp()::text),account_id,'mapping','purchase-accounting',NEW."companyId",NEW."createdById",NEW."createdByName");
 END LOOP;
 NEW.revision:=0; NEW."createdAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_settings_guard BEFORE INSERT OR UPDATE ON "PurchaseAccountingSettings" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_settings_guard();
CREATE FUNCTION accounting_purchase_invoice_source(purchase_id TEXT, include_cash BOOLEAN DEFAULT false) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE purchase "Purchase"; supplier_name TEXT; result JSONB;
BEGIN
 SELECT * INTO purchase FROM "Purchase" WHERE id=purchase_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM accounting_ap_assert_purchase_identity(purchase.id,purchase."supplierId",purchase."invoiceNumber");
 IF nullif(btrim(purchase."invoiceNumber"),'') IS NULL OR purchase.total<=0 OR purchase.total='NaN'::numeric OR purchase.quantity<=0 OR purchase."unitCost"<=0 OR purchase."unitCost"='NaN'::numeric OR purchase.total<>purchase.quantity::numeric*purchase."unitCost" THEN RAISE EXCEPTION 'Ambiguous purchase identity or inconsistent quantity/cost/total requires review' USING ERRCODE='23514'; END IF;
 SELECT name INTO supplier_name FROM "Supplier" WHERE id=purchase."supplierId";
 result:=jsonb_build_object('purchaseId',purchase.id,'invoiceNumber',purchase."invoiceNumber",'date',purchase.date,'supplierId',purchase."supplierId",'supplierName',supplier_name,'total',purchase.total::text,'medicineId',purchase."medicineId",'quantity',purchase.quantity,'unitCost',purchase."unitCost"::text);
 IF include_cash THEN result:=result||jsonb_build_object('cashSource',jsonb_build_object('cachedPaid',purchase."paidAmount"::text,'cachedRemaining',purchase."remainingBalance"::text,'payments',
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',"voucherNumber",'date',date,'amount',amount::text,'bankAccountId',"bankAccountId",'supplierId',"supplierId") ORDER BY id),'[]'::jsonb) FROM "SupplierPayment" WHERE "purchaseId"=purchase.id)));
 END IF;
 RETURN result;
END $$;
CREATE FUNCTION accounting_purchase_original(purchase_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry"; owned "PurchaseAccountingWorkflow"; doc "PayableDocument"; reversed_on DATE;
BEGIN
 SELECT j.* INTO header FROM "JournalSourceClaim" c JOIN "JournalEntry" j ON j.id=c."journalEntryId" WHERE c."sourceType"='purchase' AND c."sourceId"=purchase_id AND j.status='posted';
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO owned FROM "PurchaseAccountingWorkflow" WHERE kind='invoice' AND "purchaseId"=purchase_id AND "journalEntryId"=header.id AND status='posted';
 SELECT * INTO doc FROM "PayableDocument" WHERE "sourceType"='purchase' AND "sourceId"=purchase_id AND "journalEntryId"=header.id;
 IF owned.id IS NULL AND doc.id IS NULL THEN RETURN NULL; END IF;
 SELECT "postingDate" INTO reversed_on FROM "JournalEntry" WHERE "originalJournalId"=header.id AND status='posted';
 RETURN jsonb_build_object('purchaseId',purchase_id,'journalId',header.id,'date',header."postingDate",'mode',coalesce(owned.mode,'credit'),'grossAmount',coalesce(owned."grossAmount",doc.amount)::text,
  'discountAmount',coalesce(owned."discountAmount",0)::numeric(14,3)::text,'amount',coalesce(owned.amount,doc.amount)::text,'supplierId',coalesce(owned."supplierId",doc."supplierId"),'supplierName',coalesce(owned."supplierName",doc."supplierName"),
  'apDocumentId',doc.id,'reversedOn',reversed_on,'acquisitionTreatment',owned.snapshot->>'acquisitionTreatment');
END $$;
-- Existing one-to-many credit allocations are authoritative for legacy concessions.
CREATE FUNCTION accounting_purchase_external_credits(purchase_id TEXT) RETURNS TABLE(amount NUMERIC,date DATE,"reversedOn" DATE,"journalId" TEXT) LANGUAGE sql AS $$
 SELECT a.amount,a.date,r."postingDate",c."journalEntryId" FROM "PayableAllocationEvent" a JOIN "PayableDocument" d ON d.id=a."invoiceId" JOIN "PayableDocument" c ON c.id=a."paymentId"
 LEFT JOIN "JournalEntry" r ON r."originalJournalId"=c."journalEntryId" AND r.status='posted'
 WHERE d."sourceType"='purchase' AND d."sourceId"=purchase_id AND c.kind IN ('debit-note','debit-adjustment')
 AND NOT EXISTS (SELECT 1 FROM "PurchaseAccountingWorkflow" w WHERE w."journalEntryId"=c."journalEntryId" OR w."discountJournalEntryId"=c."journalEntryId")
$$;
CREATE FUNCTION accounting_purchase_check_capacity(purchase_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE original JSONB; cut DATE; used NUMERIC;
BEGIN
 original:=accounting_purchase_original(purchase_id); IF original IS NULL THEN RETURN; END IF;
 FOR cut IN SELECT (original->>'date')::date UNION SELECT (original->>'reversedOn')::date WHERE original->>'reversedOn' IS NOT NULL
  UNION SELECT w."recognitionDate" FROM "PurchaseAccountingWorkflow" w WHERE w."purchaseId"=purchase_id AND w.kind<>'invoice' AND w.status='posted'
  UNION SELECT j."postingDate" FROM "JournalEntry" j JOIN "PurchaseAccountingWorkflow" w ON j."originalJournalId"=w."journalEntryId" WHERE w."purchaseId"=purchase_id AND w.status='posted' AND j.status='posted'
  UNION SELECT date FROM accounting_purchase_external_credits(purchase_id) UNION SELECT "reversedOn" FROM accounting_purchase_external_credits(purchase_id) WHERE "reversedOn" IS NOT NULL
 LOOP
  SELECT coalesce(sum(w.amount),0) INTO used FROM "PurchaseAccountingWorkflow" w WHERE w."purchaseId"=purchase_id AND w.kind<>'invoice' AND w.status='posted' AND w."recognitionDate"<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=w."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  SELECT used+coalesce(sum(amount),0) INTO used FROM accounting_purchase_external_credits(purchase_id) WHERE date<=cut AND ("reversedOn" IS NULL OR "reversedOn">cut);
  IF used>(original->>'amount')::numeric OR (used>0 AND (cut<(original->>'date')::date OR (original->>'reversedOn' IS NOT NULL AND cut>=(original->>'reversedOn')::date))) THEN RAISE EXCEPTION 'Purchase concession capacity constraint: reverse related notes first; total returns cannot exceed net purchase' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;
-- Minimum headroom across current/future AP cutpoints avoids over-allocating a
-- discount when an existing legacy payment is already committed in a later month.
CREATE FUNCTION accounting_purchase_invoice_headroom(invoice_id TEXT, credit_date DATE) RETURNS NUMERIC LANGUAGE plpgsql AS $$
DECLARE doc "PayableDocument"; cut DATE; used NUMERIC; headroom NUMERIC;
BEGIN
 SELECT * INTO doc FROM "PayableDocument" WHERE id=invoice_id; headroom:=doc.amount;
 FOR cut IN SELECT credit_date UNION SELECT date FROM "PayableAllocationEvent" WHERE "invoiceId"=doc.id AND date>=credit_date
  UNION SELECT date FROM "PayableDocument" WHERE "sourceType"='supplier-payment' AND "invoiceSourceId"=doc."sourceId" AND date>=credit_date
 LOOP
  IF EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=doc."journalEntryId" AND status='posted' AND "postingDate"<=cut) THEN CONTINUE; END IF;
  SELECT coalesce(sum(a.amount),0) INTO used FROM "PayableAllocationEvent" a JOIN "PayableDocument" c ON c.id=a."paymentId" WHERE a."invoiceId"=doc.id AND a.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=c."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  SELECT used+coalesce(sum(p.amount),0) INTO used FROM "PayableDocument" p WHERE p."sourceType"='supplier-payment' AND p."invoiceSourceId"=doc."sourceId" AND p."supplierId"=doc."supplierId" AND p.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=p."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  headroom:=least(headroom,doc.amount-used);
 END LOOP;
 RETURN greatest(headroom,0);
END $$;
CREATE FUNCTION accounting_purchase_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE settings "PurchaseAccountingSettings"; source JSONB; original JSONB; bank "CashBankMapping"; header "JournalEntry"; discount_header "JournalEntry"; doc "PayableDocument"; discount_doc "PayableDocument"; debit_id TEXT; credit_id TEXT; expected_count INTEGER; paid NUMERIC; cutover DATE;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided'));
 UPDATE "PurchaseAccountingSettings" SET revision=revision+1 WHERE "companyId"='default' RETURNING * INTO settings;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configure purchase accounting mappings first' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL THEN RAISE EXCEPTION 'Purchase requests start as unapproved drafts' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"=NEW."sourceType" AND "sourceId"=NEW."sourceId") OR (NEW.kind='invoice' AND EXISTS (SELECT 1 FROM "PayableWorkflow" WHERE "sourceType"='purchase' AND "sourceId"=NEW."purchaseId" AND status<>'voided')) THEN RAISE EXCEPTION 'Invoice or concession already has an accounting source or pending AP recognition; reuse its existing reference' USING ERRCODE='23514'; END IF;
  IF NEW.kind<>'invoice' AND (NEW."sourceId" LIKE 'PURCHASE-DISCOUNT:%' OR NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR EXISTS (SELECT 1 FROM "PayableWorkflow" WHERE "sourceType"='ap-debit-note' AND "sourceId"=NEW."sourceId" AND status<>'voided') OR EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType" IN ('ap-debit-note','purchase-return','purchase-debit-note') AND "sourceId"=NEW."sourceId")) THEN RAISE EXCEPTION 'Concession reference is reserved or already used' USING ERRCODE='23514'; END IF;
  NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
  IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','discountJournalEntryId','apDocumentId','discountDocumentId','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','discountJournalEntryId','apDocumentId','discountDocumentId','voidedById','voidedByName','voidedAt','voidReason']) THEN RAISE EXCEPTION 'Purchase accounting payload is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."createdById"=NEW."approvedById" OR NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" THEN RAISE EXCEPTION 'Independent purchase approval required' USING ERRCODE='23514'; END IF;
   NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   IF NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Purchase approval is immutable' USING ERRCODE='23514'; END IF;
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" OR NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName" THEN RAISE EXCEPTION 'Void preserves the reviewed purchase request' USING ERRCODE='23514'; END IF;
   NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Invalid or immutable purchase transition; posted entries require reversal' USING ERRCODE='23514'; END IF;
  NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW.status='voided' THEN NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW; END IF;
 IF NEW.kind='invoice' THEN PERFORM accounting_assert_ledger_account(settings."acquisitionAccountId"); IF NEW."discountAmount">0 THEN PERFORM accounting_assert_ledger_account(settings."discountAccountId"); END IF;
 ELSE PERFORM accounting_assert_ledger_account(settings."returnsAccountId"); END IF;
 IF NEW.mode='credit' THEN PERFORM accounting_assert_ledger_account(settings."payableAccountId"); END IF;
 IF NEW.mode='cash' THEN SELECT * INTO bank FROM "CashBankMapping" WHERE id=NEW."mappingId"; PERFORM accounting_assert_ledger_account(bank."ledgerAccountId"); END IF;
 IF NEW.kind='invoice' THEN
  source:=accounting_purchase_invoice_source(NEW."purchaseId",NEW.mode='cash');
  IF source IS NULL OR source IS DISTINCT FROM NEW.snapshot->'source' OR (source->>'total')::numeric<>NEW."grossAmount" OR source->>'supplierId' IS DISTINCT FROM NEW."supplierId" OR source->>'supplierName' IS DISTINCT FROM NEW."supplierName" OR NEW."recognitionDate"<(source->>'date')::date OR NEW."sourceType"<>'purchase' OR NEW."sourceId"<>NEW."purchaseId" THEN RAISE EXCEPTION 'Purchase source changed or does not match recognition' USING ERRCODE='23514'; END IF;
  IF NEW."supplierInvoiceCode" IS DISTINCT FROM upper(btrim(source->>'invoiceNumber')) OR (NEW.mode='credit' AND (NEW."dueDate" IS NULL OR NEW."dueDate"<(source->>'date')::date)) OR (NEW.mode='cash' AND NEW."dueDate" IS NOT NULL) THEN RAISE EXCEPTION 'Purchase identity and reviewed credit due date must match source' USING ERRCODE='23514'; END IF;
  SELECT "cutoverDate" INTO cutover FROM "AccountingSettings" WHERE "companyId"='default';
  IF (source->>'date')::date<cutover AND coalesce(NEW.snapshot->>'legacyReviewReason','') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Pre-cutover invoices require explicit legacy opening-balance review' USING ERRCODE='23514'; END IF;
  IF NEW.mode='cash' THEN
   IF NEW."cashPaymentReference" IS NULL OR NEW."cashPaymentReference" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Cash purchase require a normalized payment identity' USING ERRCODE='23514'; END IF;
   SELECT coalesce(sum((p->>'amount')::numeric),0) INTO paid FROM jsonb_array_elements(source->'cashSource'->'payments') p;
   IF (source->'cashSource'->>'cachedPaid')::numeric<>paid OR (source->'cashSource'->>'cachedRemaining')::numeric<>NEW."grossAmount"-paid OR (paid>0 AND paid<>NEW.amount)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(source->'cashSource'->'payments') p WHERE p->>'supplierId' IS DISTINCT FROM NEW."supplierId" OR p->>'bankAccountId' IS DISTINCT FROM bank."bankAccountId" OR (p->>'amount')::numeric<=0 OR (p->>'amount')::numeric='NaN'::numeric OR (p->>'date')::date<(source->>'date')::date OR (p->>'date')::date>NEW."recognitionDate") THEN RAISE EXCEPTION 'Part-paid, inconsistent or differently banked legacy invoices require credit recognition and separate payments' USING ERRCODE='23514'; END IF;
   IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE ("sourceType"='ap-payment' AND upper("sourceId")=NEW."cashPaymentReference") OR ("sourceType"='supplier-payment' AND "sourceId" IN (SELECT p->>'id' FROM jsonb_array_elements(source->'cashSource'->'payments') p)))
    OR EXISTS (SELECT 1 FROM "PayableWorkflow" WHERE status<>'voided' AND (("sourceType"='ap-payment' AND upper("sourceId")=NEW."cashPaymentReference") OR ("sourceType"='supplier-payment' AND "sourceId" IN (SELECT p->>'id' FROM jsonb_array_elements(source->'cashSource'->'payments') p))))
    OR EXISTS (SELECT 1 FROM "SupplierPayment" WHERE (upper(id)=NEW."cashPaymentReference" OR upper("voucherNumber")=NEW."cashPaymentReference") AND "purchaseId"<>NEW."purchaseId") THEN RAISE EXCEPTION 'Cash payment already belongs to another posting or pending AP payment' USING ERRCODE='23514'; END IF;
  ELSIF NEW."cashPaymentReference" IS NOT NULL THEN RAISE EXCEPTION 'Credit invoices do not claim cash payment identities' USING ERRCODE='23514'; END IF;
 ELSE
  original:=accounting_purchase_original(NEW."purchaseId");
  IF original IS NULL OR original->>'reversedOn' IS NOT NULL OR original IS DISTINCT FROM NEW.snapshot->'original' OR original->>'journalId' IS DISTINCT FROM NEW."originalJournalId" OR original->>'supplierId' IS DISTINCT FROM NEW."supplierId" OR original->>'supplierName' IS DISTINCT FROM NEW."supplierName" OR NEW."recognitionDate"<(original->>'date')::date OR NEW.amount>(original->>'amount')::numeric OR NEW."cashPaymentReference" IS NOT NULL THEN RAISE EXCEPTION 'Concession requires an active recognized original invoice and valid net amount' USING ERRCODE='23514'; END IF;
  IF NEW.mode<>'credit' OR NEW."dueDate" IS NOT NULL OR NEW."supplierInvoiceCode" IS NOT NULL OR NEW."sourceType" IS DISTINCT FROM 'ap-debit-note' THEN RAISE EXCEPTION 'Invalid purchase concession source identity' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status='posted' THEN
  SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
  IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate"<>NEW."recognitionDate" OR header."sourceType"<>NEW."sourceType" OR header."sourceId"<>NEW."sourceId" OR header."sourceSnapshot"->>'purchaseWorkflowId' IS DISTINCT FROM NEW.id OR NOT (header."sourceSnapshot" @> NEW.snapshot)
   OR header."sourceSnapshot"->>'purchaseRole' IS DISTINCT FROM NEW.kind OR header."sourceSnapshot"->>'amount' IS DISTINCT FROM (CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount"::text ELSE NEW.amount::text END) OR header."sourceSnapshot"->>'netAmount' IS DISTINCT FROM NEW.amount::text
   OR header."sourceSnapshot"->>'supplierId' IS DISTINCT FROM NEW."supplierId" OR header."sourceSnapshot"->>'supplierName' IS DISTINCT FROM NEW."supplierName"
   OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Purchase journal must match approved immutable snapshot' USING ERRCODE='23514'; END IF;
  debit_id:=CASE WHEN NEW.kind='invoice' THEN settings."acquisitionAccountId" ELSE settings."payableAccountId" END;
  credit_id:=CASE WHEN NEW.kind<>'invoice' THEN settings."returnsAccountId" WHEN NEW.mode='cash' THEN bank."ledgerAccountId" ELSE settings."payableAccountId" END;
  expected_count:=CASE WHEN NEW.kind='invoice' AND NEW.mode='cash' AND NEW."discountAmount">0 THEN 3 ELSE 2 END;
  IF (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>expected_count
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=debit_id AND debit=CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount" ELSE NEW.amount END AND credit=0)
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=credit_id AND credit=CASE WHEN NEW.kind='invoice' AND NEW.mode='credit' THEN NEW."grossAmount" ELSE NEW.amount END AND debit=0)
   OR (expected_count=3 AND NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=settings."discountAccountId" AND credit=NEW."discountAmount" AND debit=0)) THEN RAISE EXCEPTION 'Purchase journal must equal its approved acquisition/return/discount plan' USING ERRCODE='23514'; END IF;
  IF NEW.mode='credit' THEN
   SELECT * INTO doc FROM "PayableDocument" WHERE id=NEW."apDocumentId";
   IF doc.id IS NULL OR doc."journalEntryId"<>header.id OR doc."supplierId"<>NEW."supplierId" OR doc."dueDate" IS DISTINCT FROM NEW."dueDate" OR doc.amount<>(CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount" ELSE NEW.amount END) THEN RAISE EXCEPTION 'Purchase credit journal requires atomic AP attribution' USING ERRCODE='23514'; END IF;
  ELSIF NEW."apDocumentId" IS NOT NULL THEN RAISE EXCEPTION 'Cash purchases have no separate AP debit or credit' USING ERRCODE='23514'; END IF;
  IF NEW.kind='invoice' AND NEW.mode='credit' AND NEW."discountAmount">0 THEN
   SELECT * INTO discount_header FROM "JournalEntry" WHERE id=NEW."discountJournalEntryId";
   SELECT * INTO discount_doc FROM "PayableDocument" WHERE id=NEW."discountDocumentId";
   IF discount_header.status IS DISTINCT FROM 'posted' OR discount_header."originalJournalId" IS NOT NULL OR discount_header."postingDate"<>NEW."recognitionDate" OR discount_header."sourceType"<>'ap-debit-note' OR discount_header."sourceId"<>'PURCHASE-DISCOUNT:'||upper(NEW.id) OR discount_header."sourceSnapshot"->>'purchaseWorkflowId' IS DISTINCT FROM NEW.id OR discount_header."sourceSnapshot"->>'purchaseRole' IS DISTINCT FROM 'discount' OR discount_header."sourceSnapshot"->>'originalPurchaseId' IS DISTINCT FROM NEW."purchaseId" OR discount_header."sourceSnapshot"->>'originalJournalId' IS DISTINCT FROM header.id
    OR discount_header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR discount_header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" OR discount_doc.id IS NULL OR discount_doc."journalEntryId"<>discount_header.id OR discount_doc.amount<>NEW."discountAmount" OR discount_doc."supplierId"<>NEW."supplierId"
    OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=discount_header.id)<>2
    OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=discount_header.id AND "accountId"=settings."discountAccountId" AND credit=NEW."discountAmount" AND debit=0)
    OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=discount_header.id AND "accountId"=settings."payableAccountId" AND debit=NEW."discountAmount" AND credit=0) THEN RAISE EXCEPTION 'Purchase discount requires its exact atomic AP debit-note journal' USING ERRCODE='23514'; END IF;
  ELSIF NEW."discountJournalEntryId" IS NOT NULL OR NEW."discountDocumentId" IS NOT NULL THEN RAISE EXCEPTION 'Unexpected purchase discount child journal' USING ERRCODE='23514'; END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_workflow_guard BEFORE INSERT OR UPDATE ON "PurchaseAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_workflow_guard();
CREATE FUNCTION accounting_purchase_capacity_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' THEN PERFORM accounting_purchase_check_capacity(NEW."purchaseId"); END IF; RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_capacity_trigger AFTER INSERT OR UPDATE ON "PurchaseAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_capacity_trigger();
CREATE FUNCTION accounting_purchase_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "PurchaseAccountingEvent" (id,"workflowId",action,"actorId","actorName",reason,snapshot) VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.description),to_jsonb(NEW)); RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_event AFTER INSERT OR UPDATE ON "PurchaseAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_event();
CREATE FUNCTION accounting_purchase_managed_journal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner "PurchaseAccountingWorkflow"; main_reverse "JournalEntry"; discount_reverse "JournalEntry"; original "JournalEntry"; purchase_id TEXT;
BEGIN
 IF NEW.status<>'posted' THEN RETURN NULL; END IF;
 IF NEW."sourceSnapshot" ? 'purchaseWorkflowId' THEN
  SELECT * INTO owner FROM "PurchaseAccountingWorkflow" WHERE id=NEW."sourceSnapshot"->>'purchaseWorkflowId' AND status='posted';
  IF owner.id IS NULL OR (NEW.id IS DISTINCT FROM owner."journalEntryId" AND NEW.id IS DISTINCT FROM owner."discountJournalEntryId") THEN RAISE EXCEPTION 'Purchase managed journal constraint requires atomic workflow linkage' USING ERRCODE='23514'; END IF;
 ELSIF NEW."sourceType" IN ('purchase-return','purchase-debit-note') OR (NEW."sourceType"='ap-debit-note' AND NEW."sourceId" LIKE 'PURCHASE-DISCOUNT:%') THEN RAISE EXCEPTION 'Reserved purchase source constraint requires approved workflow' USING ERRCODE='23514'; END IF;
 IF NEW."originalJournalId" IS NOT NULL THEN
  SELECT * INTO owner FROM "PurchaseAccountingWorkflow" WHERE "journalEntryId"=NEW."originalJournalId" OR "discountJournalEntryId"=NEW."originalJournalId";
  IF owner.id IS NOT NULL THEN
   IF owner.kind='invoice' AND owner.mode='credit' AND owner."discountAmount">0 THEN
    SELECT * INTO main_reverse FROM "JournalEntry" WHERE "originalJournalId"=owner."journalEntryId" AND status='posted';
    SELECT * INTO discount_reverse FROM "JournalEntry" WHERE "originalJournalId"=owner."discountJournalEntryId" AND status='posted';
    IF main_reverse.id IS NULL OR discount_reverse.id IS NULL OR main_reverse."postingDate"<>discount_reverse."postingDate" THEN RAISE EXCEPTION 'Purchase bundle reversal constraint requires invoice and discount reversed atomically on the same date' USING ERRCODE='23514'; END IF;
   END IF;
   PERFORM accounting_purchase_check_capacity(owner."purchaseId");
  ELSE
   SELECT * INTO original FROM "JournalEntry" WHERE id=NEW."originalJournalId";
   IF original."sourceType"='purchase' AND EXISTS (SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE "purchaseId"=original."sourceId" AND status='posted') THEN PERFORM accounting_purchase_check_capacity(original."sourceId"); END IF;

  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_purchase_managed_journal AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_purchase_managed_journal();
CREATE FUNCTION accounting_purchase_payment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE purchase_id TEXT;
BEGIN
 IF TG_TABLE_NAME='PayableWorkflow' THEN
  IF NEW.status='voided' THEN RETURN NEW; END IF;
  IF NEW.kind='invoice' AND EXISTS (SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE kind='invoice' AND "purchaseId"=NEW."sourceId" AND status<>'voided') THEN RAISE EXCEPTION 'Purchase source already has recognition; do not create another AP invoice' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.status<>'posted' THEN RETURN NEW; END IF;
 END IF;
 IF NEW."sourceType"='supplier-payment' THEN
  SELECT "purchaseId" INTO purchase_id FROM "SupplierPayment" WHERE id=NEW."sourceId";
  IF NOT FOUND THEN SELECT snapshot->>'purchaseId' INTO purchase_id FROM "FinancialVoid" WHERE "entityType"='supplier-payment' AND "entityId"=NEW."sourceId"; END IF;
  IF EXISTS (SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE kind='invoice' AND mode='cash' AND "purchaseId"=purchase_id AND status<>'voided') THEN RAISE EXCEPTION 'Cash purchase already includes its payment; do not collect it again through AP' USING ERRCODE='23514'; END IF;
 ELSIF NEW."sourceType"='ap-payment' AND EXISTS (SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE kind='invoice' AND mode='cash' AND "cashPaymentReference"=upper(NEW."sourceId") AND status<>'voided') THEN RAISE EXCEPTION 'Cash purchase payment identity cannot be posted a second time' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_payment_workflow_guard BEFORE INSERT OR UPDATE ON "PayableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_payment_guard();
CREATE TRIGGER accounting_purchase_payment_journal_guard BEFORE UPDATE OF status ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_payment_guard();
DO $$
DECLARE name TEXT;
BEGIN
 FOREACH name IN ARRAY ARRAY['PurchaseAccountingSettings','PurchaseAccountingWorkflow'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);
  EXECUTE format('CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',name);
 END LOOP;
END $$;
CREATE TRIGGER accounting_purchase_event_immutable BEFORE UPDATE OR DELETE ON "PurchaseAccountingEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_purchase_event_no_truncate BEFORE TRUNCATE ON "PurchaseAccountingEvent" EXECUTE FUNCTION accounting_immutable();

-- Later external AP allocations must respect the original net purchase cap.
CREATE FUNCTION accounting_purchase_allocation_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE purchase_id TEXT;
BEGIN
 SELECT "sourceId" INTO purchase_id FROM "PayableDocument" WHERE id=NEW."invoiceId" AND "sourceType"='purchase';
 IF purchase_id IS NOT NULL THEN PERFORM accounting_purchase_check_capacity(purchase_id); END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_purchase_allocation_capacity AFTER INSERT ON "PayableAllocationEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_purchase_allocation_capacity();
-- An acquisition-clearing asset must not later become a cash or AR control
-- account; that would reinterpret purchase movements as cash/receivables.
CREATE FUNCTION accounting_purchase_mapping_role() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT;
BEGIN
 IF TG_TABLE_NAME='CashBankMapping' THEN target:=NEW."ledgerAccountId"; ELSE target:=NEW."accountId"; END IF;
 IF EXISTS (SELECT 1 FROM "PurchaseAccountingSettings" WHERE target IN ("acquisitionAccountId","discountAccountId","returnsAccountId")) THEN RAISE EXCEPTION 'Purchase acquisition/contra accounts cannot be cash or receivable control mappings' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_purchase_cash_role BEFORE INSERT ON "CashBankMapping" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_mapping_role();
CREATE TRIGGER accounting_purchase_ar_role BEFORE INSERT ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION accounting_purchase_mapping_role();
