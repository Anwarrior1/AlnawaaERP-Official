-- Additive AC-08. No operational updates, inventory posting, seeds or backfill.

-- CreateTable
CREATE TABLE "SalesAccountingSettings" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "revenueAccountId" TEXT NOT NULL,
    "discountAccountId" TEXT NOT NULL,
    "returnsAccountId" TEXT NOT NULL,
    "receivableAccountId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesAccountingSettings_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "SalesAccountingWorkflow" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "recognitionDate" DATE NOT NULL,
    "grossAmount" DECIMAL(14,3) NOT NULL,
    "discountAmount" DECIMAL(14,3) NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "mappingId" TEXT,
    "cashReceiptReference" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "originalJournalId" TEXT,
    "journalEntryId" TEXT,
    "discountJournalEntryId" TEXT,
    "arDocumentId" TEXT,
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

    CONSTRAINT "SalesAccountingWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesAccountingEvent" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesAccountingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingSettings_revenueAccountId_key" ON "SalesAccountingSettings"("revenueAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingSettings_discountAccountId_key" ON "SalesAccountingSettings"("discountAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingSettings_returnsAccountId_key" ON "SalesAccountingSettings"("returnsAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingSettings_receivableAccountId_key" ON "SalesAccountingSettings"("receivableAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingWorkflow_journalEntryId_key" ON "SalesAccountingWorkflow"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingWorkflow_discountJournalEntryId_key" ON "SalesAccountingWorkflow"("discountJournalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingWorkflow_arDocumentId_key" ON "SalesAccountingWorkflow"("arDocumentId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAccountingWorkflow_discountDocumentId_key" ON "SalesAccountingWorkflow"("discountDocumentId");

-- CreateIndex
CREATE INDEX "SalesAccountingWorkflow_saleId_recognitionDate_idx" ON "SalesAccountingWorkflow"("saleId", "recognitionDate");

-- CreateIndex
CREATE INDEX "SalesAccountingWorkflow_sourceType_sourceId_idx" ON "SalesAccountingWorkflow"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "SalesAccountingEvent_workflowId_at_idx" ON "SalesAccountingEvent"("workflowId", "at");

-- AddForeignKey
ALTER TABLE "SalesAccountingSettings" ADD CONSTRAINT "SalesAccountingSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingSettings" ADD CONSTRAINT "SalesAccountingSettings_revenueAccountId_fkey" FOREIGN KEY ("revenueAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingSettings" ADD CONSTRAINT "SalesAccountingSettings_discountAccountId_fkey" FOREIGN KEY ("discountAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingSettings" ADD CONSTRAINT "SalesAccountingSettings_returnsAccountId_fkey" FOREIGN KEY ("returnsAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingSettings" ADD CONSTRAINT "SalesAccountingSettings_receivableAccountId_fkey" FOREIGN KEY ("receivableAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "CashBankMapping"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_originalJournalId_fkey" FOREIGN KEY ("originalJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_discountJournalEntryId_fkey" FOREIGN KEY ("discountJournalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_arDocumentId_fkey" FOREIGN KEY ("arDocumentId") REFERENCES "ReceivableDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingWorkflow" ADD CONSTRAINT "SalesAccountingWorkflow_discountDocumentId_fkey" FOREIGN KEY ("discountDocumentId") REFERENCES "ReceivableDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "SalesAccountingEvent" ADD CONSTRAINT "SalesAccountingEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "SalesAccountingWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "SalesAccountingSettings" ADD CHECK (revision>=0 AND reason ~ '[^[:space:]]');
ALTER TABLE "SalesAccountingWorkflow" ADD CHECK (kind IN ('invoice','return','credit-note') AND mode IN ('credit','cash')),
 ADD CHECK ("grossAmount">0 AND "grossAmount"<>'NaN'::numeric AND "discountAmount">=0 AND "discountAmount"<="grossAmount" AND amount="grossAmount"-"discountAmount"),
 ADD CHECK (kind='invoice' OR ("discountAmount"=0 AND amount>0)), ADD CHECK (mode<>'cash' OR amount>0),
 ADD CHECK ((mode='cash')=("mappingId" IS NOT NULL)), ADD CHECK ((kind='invoice')=("originalJournalId" IS NULL)),
 ADD CHECK (status IN ('draft','approved','posted','voided')), ADD CHECK ((status='posted')=("journalEntryId" IS NOT NULL)),
 ADD CHECK (status IN ('draft','voided') OR ("approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND coalesce("approvalReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status<>'voided' OR ("voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND coalesce("voidReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status='voided' OR ("voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL)),
 ADD CHECK (jsonb_typeof(snapshot)='object' AND description ~ '[^[:space:]]');
CREATE UNIQUE INDEX "SalesAccountingWorkflow_live_invoice" ON "SalesAccountingWorkflow"("saleId") WHERE kind='invoice' AND status<>'voided';
CREATE UNIQUE INDEX "SalesAccountingWorkflow_live_note" ON "SalesAccountingWorkflow"("sourceId") WHERE kind<>'invoice' AND status<>'voided';
CREATE UNIQUE INDEX "SalesAccountingWorkflow_live_cash_reference" ON "SalesAccountingWorkflow"("cashReceiptReference") WHERE "cashReceiptReference" IS NOT NULL AND status<>'voided';
CREATE FUNCTION accounting_sales_settings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'revision' IS DISTINCT FROM to_jsonb(OLD)-'revision' OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Sales account mappings are immutable' USING ERRCODE='23514'; END IF; RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);
 IF (SELECT count(DISTINCT x) FROM unnest(ARRAY[NEW."revenueAccountId",NEW."discountAccountId",NEW."returnsAccountId",NEW."receivableAccountId"]) x)<>4 THEN RAISE EXCEPTION 'Sales mappings require distinct accounts' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS (SELECT 1 FROM "ReceivableControl" WHERE "companyId"=NEW."companyId" AND "accountId"=NEW."receivableAccountId") THEN RAISE EXCEPTION 'Sales must reuse the existing AR control mapping' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."revenueAccountId" AND type='income') OR NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."discountAccountId" AND type='income')
  OR NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."returnsAccountId" AND type IN ('income','expense')) THEN RAISE EXCEPTION 'Invalid sales revenue, discount or returns classification' USING ERRCODE='23514'; END IF;
 FOREACH account_id IN ARRAY ARRAY[NEW."revenueAccountId",NEW."discountAccountId",NEW."returnsAccountId",NEW."receivableAccountId"] LOOP
  PERFORM accounting_assert_ledger_account(account_id);
  INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES (md5(random()::text||clock_timestamp()::text),account_id,'mapping','sales-accounting',NEW."companyId",NEW."createdById",NEW."createdByName");
 END LOOP;
 NEW.revision:=0; NEW."createdAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_sales_settings_guard BEFORE INSERT OR UPDATE ON "SalesAccountingSettings" FOR EACH ROW EXECUTE FUNCTION accounting_sales_settings_guard();
CREATE FUNCTION accounting_sales_invoice_source(sale_id TEXT, include_cash BOOLEAN DEFAULT false) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE sale "Sale"; customer_name TEXT; lines JSONB; result JSONB; line_total NUMERIC; line_count INTEGER;
BEGIN
 SELECT * INTO sale FROM "Sale" WHERE id=sale_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF sale.total<=0 OR sale.total='NaN'::numeric THEN RAISE EXCEPTION 'Invalid sales source face value' USING ERRCODE='23514'; END IF;
 SELECT name INTO customer_name FROM "Customer" WHERE id=sale."customerId";
 SELECT count(*),coalesce(sum(CASE WHEN kind='NORMAL' THEN "lineTotal" ELSE 0 END),0) INTO line_count,line_total FROM "SaleItem" WHERE "saleId"=sale.id;
 IF (line_count>0 AND line_total<>sale.total) OR EXISTS (SELECT 1 FROM "SaleItem" WHERE "saleId"=sale.id AND (quantity<=0 OR "unitCost"<0 OR "unitPrice"<0 OR "lineTotal"<0 OR "unitCost"='NaN'::numeric OR "unitPrice"='NaN'::numeric OR "lineTotal"='NaN'::numeric OR (kind='BONUS' AND "lineTotal"<>0))) THEN RAISE EXCEPTION 'Ambiguous historical sales lines require review; do not infer discounts or costs' USING ERRCODE='23514'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'lineNumber',"lineNo",'medicineId',"medicineId",'name',name,'quantity',quantity,'unitPrice',"unitPrice"::text,'unitCost',"unitCost"::text,'lineTotal',"lineTotal"::text) ORDER BY kind,"lineNo",id),'[]'::jsonb) INTO lines FROM "SaleItem" WHERE "saleId"=sale.id;
 result:=jsonb_build_object('saleId',sale.id,'invoiceNumber',sale."invoiceNumber",'date',sale.date,'dueDate',sale."dueDate",'customerId',sale."customerId",'customerName',customer_name,'total',sale.total::text,'items',lines);
 IF include_cash THEN
  result:=result||jsonb_build_object('cashSource',jsonb_build_object('cachedPaid',sale."totalPaid"::text,'cachedRemaining',sale."remainingBalance"::text,'payments',
   (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',"receiptNumber",'date',date,'amount',amount::text,'bankAccountId',"bankAccountId",'customerId',"customerId") ORDER BY id),'[]'::jsonb) FROM "CustomerPayment" WHERE "saleId"=sale.id)));
 END IF;
 RETURN result;
END $$;
CREATE FUNCTION accounting_sales_original(sale_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry"; owned "SalesAccountingWorkflow"; doc "ReceivableDocument"; reversed_on DATE;
BEGIN
 SELECT j.* INTO header FROM "JournalSourceClaim" c JOIN "JournalEntry" j ON j.id=c."journalEntryId" WHERE c."sourceType"='sale' AND c."sourceId"=sale_id AND j.status='posted';
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO owned FROM "SalesAccountingWorkflow" WHERE kind='invoice' AND "saleId"=sale_id AND "journalEntryId"=header.id AND status='posted';
 SELECT * INTO doc FROM "ReceivableDocument" WHERE "sourceType"='sale' AND "sourceId"=sale_id AND "journalEntryId"=header.id;
 IF owned.id IS NULL AND doc.id IS NULL THEN RETURN NULL; END IF;
 SELECT "postingDate" INTO reversed_on FROM "JournalEntry" WHERE "originalJournalId"=header.id AND status='posted';
 RETURN jsonb_build_object('saleId',sale_id,'journalId',header.id,'date',header."postingDate",'mode',coalesce(owned.mode,'credit'),'grossAmount',coalesce(owned."grossAmount",doc.amount)::text,
  'discountAmount',coalesce(owned."discountAmount",0)::numeric(14,3)::text,'amount',coalesce(owned.amount,doc.amount)::text,'customerId',coalesce(owned."customerId",doc."customerId"),'customerName',coalesce(owned."customerName",doc."customerName"),
  'arDocumentId',doc.id,'reversedOn',reversed_on,'costReference',owned.snapshot->'costReference');
END $$;
-- Existing one-to-many credit allocations are authoritative for legacy concessions.
CREATE FUNCTION accounting_sales_external_credits(sale_id TEXT) RETURNS TABLE(amount NUMERIC,date DATE,"reversedOn" DATE,"journalId" TEXT) LANGUAGE sql AS $$
 SELECT a.amount,a.date,r."postingDate",c."journalEntryId" FROM "ReceivableAllocationFact" a JOIN "ReceivableDocument" d ON d.id=a."debitId" JOIN "ReceivableDocument" c ON c.id=a."creditId"
 LEFT JOIN "JournalEntry" r ON r."originalJournalId"=c."journalEntryId" AND r.status='posted'
 WHERE d."sourceType"='sale' AND d."sourceId"=sale_id AND c.kind IN ('credit-note','credit-adjustment')
  AND NOT EXISTS (SELECT 1 FROM "SalesAccountingWorkflow" w WHERE w."journalEntryId"=c."journalEntryId" OR w."discountJournalEntryId"=c."journalEntryId")
$$;
CREATE FUNCTION accounting_sales_collections(sale_id TEXT) RETURNS TABLE(amount NUMERIC,date DATE,"reversedOn" DATE,"journalId" TEXT) LANGUAGE sql AS $$
 WITH invoice AS (SELECT id FROM "ReceivableDocument" WHERE "sourceType"='sale' AND "sourceId"=sale_id), allocation AS (
  SELECT a.amount,a.date,c.id AS credit_id FROM "ReceivableAllocationFact" a JOIN invoice i ON i.id=a."debitId" JOIN "ReceivableDocument" c ON c.id=a."creditId" WHERE c.kind='payment'
  UNION ALL SELECT c.amount,c.date,c.id FROM "ReceivableDocument" c WHERE c."sourceType"='customer-payment' AND c."invoiceSourceId"=sale_id
 ) SELECT a.amount,a.date,r."postingDate",c."journalEntryId" FROM allocation a JOIN "ReceivableDocument" c ON c.id=a.credit_id JOIN "JournalEntry" j ON j.id=c."journalEntryId" AND j.status='posted'
 LEFT JOIN "JournalEntry" r ON r."originalJournalId"=j.id AND r.status='posted'
 WHERE (SELECT coalesce(sum(l.debit-l.credit),0) FROM "JournalLine" l JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId" WHERE l."journalEntryId"=j.id)=c.amount
$$;
CREATE FUNCTION accounting_sales_check_capacity(sale_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE original JSONB; cut DATE; used NUMERIC; cash_returned NUMERIC; collected NUMERIC;
BEGIN
 original:=accounting_sales_original(sale_id);
 IF original IS NULL THEN RETURN; END IF;
 FOR cut IN
  SELECT (original->>'date')::date UNION SELECT (original->>'reversedOn')::date WHERE original->>'reversedOn' IS NOT NULL
  UNION SELECT w."recognitionDate" FROM "SalesAccountingWorkflow" w WHERE w."saleId"=sale_id AND w.kind<>'invoice' AND w.status='posted'
  UNION SELECT j."postingDate" FROM "JournalEntry" j JOIN "SalesAccountingWorkflow" w ON j."originalJournalId"=w."journalEntryId" WHERE w."saleId"=sale_id AND w.status='posted' AND j.status='posted'
  UNION SELECT date FROM accounting_sales_collections(sale_id) UNION SELECT "reversedOn" FROM accounting_sales_collections(sale_id) WHERE "reversedOn" IS NOT NULL
  UNION SELECT date FROM accounting_sales_external_credits(sale_id) UNION SELECT "reversedOn" FROM accounting_sales_external_credits(sale_id) WHERE "reversedOn" IS NOT NULL
 LOOP
  SELECT coalesce(sum(w.amount),0) INTO used FROM "SalesAccountingWorkflow" w WHERE w."saleId"=sale_id AND w.kind<>'invoice' AND w.status='posted' AND w."recognitionDate"<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=w."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  SELECT used+coalesce(sum(amount),0) INTO used FROM accounting_sales_external_credits(sale_id) WHERE date<=cut AND ("reversedOn" IS NULL OR "reversedOn">cut);
  SELECT coalesce(sum(w.amount),0) INTO cash_returned FROM "SalesAccountingWorkflow" w WHERE w."saleId"=sale_id AND w.kind<>'invoice' AND w.mode='cash' AND w.status='posted' AND w."recognitionDate"<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=w."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  IF original->>'mode'='cash' THEN collected:=(original->>'amount')::numeric;
  ELSE SELECT coalesce(sum(amount),0) INTO collected FROM accounting_sales_collections(sale_id) WHERE date<=cut AND ("reversedOn" IS NULL OR "reversedOn">cut); END IF;
  IF cash_returned>collected THEN RAISE EXCEPTION 'Sales cash refund capacity constraint: refund cannot exceed recognized collected cash' USING ERRCODE='23514'; END IF;
  IF used>(original->>'amount')::numeric OR (used>0 AND (cut<(original->>'date')::date OR (original->>'reversedOn' IS NOT NULL AND cut>=(original->>'reversedOn')::date))) THEN RAISE EXCEPTION 'Sales concession capacity constraint: reverse related credits before reversing the invoice; total returns cannot exceed net sales' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;
-- Minimum headroom across current/future AR cutpoints avoids over-allocating a
-- discount when an existing legacy receipt is already committed in a later month.
CREATE FUNCTION accounting_sales_invoice_headroom(invoice_id TEXT, credit_date DATE) RETURNS NUMERIC LANGUAGE plpgsql AS $$
DECLARE doc "ReceivableDocument"; cut DATE; used NUMERIC; headroom NUMERIC;
BEGIN
 SELECT * INTO doc FROM "ReceivableDocument" WHERE id=invoice_id; headroom:=doc.amount;
 FOR cut IN SELECT credit_date UNION SELECT date FROM "ReceivableAllocationFact" WHERE "debitId"=doc.id AND date>=credit_date
  UNION SELECT date FROM "ReceivableDocument" WHERE "sourceType"='customer-payment' AND "invoiceSourceId"=doc."sourceId" AND date>=credit_date
 LOOP
  IF EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=doc."journalEntryId" AND status='posted' AND "postingDate"<=cut) THEN CONTINUE; END IF;
  SELECT coalesce(sum(a.amount),0) INTO used FROM "ReceivableAllocationFact" a JOIN "ReceivableDocument" c ON c.id=a."creditId" WHERE a."debitId"=doc.id AND a.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=c."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  SELECT used+coalesce(sum(p.amount),0) INTO used FROM "ReceivableDocument" p WHERE p."sourceType"='customer-payment' AND p."invoiceSourceId"=doc."sourceId" AND p."customerId"=doc."customerId" AND p.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=p."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  headroom:=least(headroom,doc.amount-used);
 END LOOP;
 RETURN greatest(headroom,0);
END $$;
CREATE FUNCTION accounting_sales_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE settings "SalesAccountingSettings"; source JSONB; original JSONB; bank "CashBankMapping"; header "JournalEntry"; discount_header "JournalEntry"; doc "ReceivableDocument"; discount_doc "ReceivableDocument"; debit_id TEXT; credit_id TEXT; expected_count INTEGER; paid NUMERIC; cutover DATE;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided'));
 UPDATE "SalesAccountingSettings" SET revision=revision+1 WHERE "companyId"='default' RETURNING * INTO settings;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configure sales accounting mappings first' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL THEN RAISE EXCEPTION 'Sales requests start as unapproved drafts' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"=NEW."sourceType" AND "sourceId"=NEW."sourceId") OR (NEW.kind='invoice' AND EXISTS (SELECT 1 FROM "ReceivableWorkflow" WHERE "sourceType"='sale' AND "sourceId"=NEW."saleId" AND status<>'voided')) THEN RAISE EXCEPTION 'Invoice or concession already has an accounting source or pending AR recognition; reuse its existing reference' USING ERRCODE='23514'; END IF;
  IF NEW.kind<>'invoice' AND (NEW."sourceId" LIKE 'SALES-DISCOUNT:%' OR NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR EXISTS (SELECT 1 FROM "ReceivableWorkflow" WHERE "sourceType"='ar-credit-note' AND "sourceId"=NEW."sourceId" AND status<>'voided') OR EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType" IN ('ar-credit-note','sales-return','sales-credit-note') AND "sourceId"=NEW."sourceId")) THEN RAISE EXCEPTION 'Concession reference is reserved or already used' USING ERRCODE='23514'; END IF;
  NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
  IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','discountJournalEntryId','arDocumentId','discountDocumentId','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','discountJournalEntryId','arDocumentId','discountDocumentId','voidedById','voidedByName','voidedAt','voidReason']) THEN RAISE EXCEPTION 'Sales accounting payload is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."createdById"=NEW."approvedById" OR NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" THEN RAISE EXCEPTION 'Independent sales approval required' USING ERRCODE='23514'; END IF;
   NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   IF NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Sales approval is immutable' USING ERRCODE='23514'; END IF;
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" OR NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName" THEN RAISE EXCEPTION 'Void preserves the reviewed sales request' USING ERRCODE='23514'; END IF;
   NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Invalid or immutable sales transition; posted entries require reversal' USING ERRCODE='23514'; END IF;
  NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW.status='voided' THEN NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW; END IF;
 IF NEW.kind='invoice' THEN PERFORM accounting_assert_ledger_account(settings."revenueAccountId"); IF NEW."discountAmount">0 THEN PERFORM accounting_assert_ledger_account(settings."discountAccountId"); END IF;
 ELSE PERFORM accounting_assert_ledger_account(settings."returnsAccountId"); END IF;
 IF NEW.mode='credit' THEN PERFORM accounting_assert_ledger_account(settings."receivableAccountId"); END IF;
 IF NEW.mode='cash' THEN SELECT * INTO bank FROM "CashBankMapping" WHERE id=NEW."mappingId"; PERFORM accounting_assert_ledger_account(bank."ledgerAccountId"); END IF;
 IF NEW.kind='invoice' THEN
  source:=accounting_sales_invoice_source(NEW."saleId",NEW.mode='cash');
  IF source IS NULL OR source IS DISTINCT FROM NEW.snapshot->'source' OR (source->>'total')::numeric<>NEW."grossAmount" OR source->>'customerId' IS DISTINCT FROM NEW."customerId" OR source->>'customerName' IS DISTINCT FROM NEW."customerName" OR NEW."recognitionDate"<(source->>'date')::date OR NEW."sourceType"<>'sale' OR NEW."sourceId"<>NEW."saleId" THEN RAISE EXCEPTION 'Sales source changed or does not match recognition' USING ERRCODE='23514'; END IF;
  SELECT "cutoverDate" INTO cutover FROM "AccountingSettings" WHERE "companyId"='default';
  IF (source->>'date')::date<cutover AND coalesce(NEW.snapshot->>'legacyReviewReason','') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Pre-cutover invoices require explicit legacy opening-balance review' USING ERRCODE='23514'; END IF;
  IF NEW.mode='cash' THEN
   IF NEW."cashReceiptReference" IS NULL OR NEW."cashReceiptReference" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Cash sales require a normalized receipt identity' USING ERRCODE='23514'; END IF;
   SELECT coalesce(sum((p->>'amount')::numeric),0) INTO paid FROM jsonb_array_elements(source->'cashSource'->'payments') p;
   IF (source->'cashSource'->>'cachedPaid')::numeric<>paid OR (source->'cashSource'->>'cachedRemaining')::numeric<>NEW."grossAmount"-paid OR (paid>0 AND paid<>NEW.amount)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(source->'cashSource'->'payments') p WHERE p->>'customerId' IS DISTINCT FROM NEW."customerId" OR p->>'bankAccountId' IS DISTINCT FROM bank."bankAccountId" OR (p->>'amount')::numeric<=0 OR (p->>'amount')::numeric='NaN'::numeric OR (p->>'date')::date<(source->>'date')::date OR (p->>'date')::date>NEW."recognitionDate") THEN RAISE EXCEPTION 'Part-paid, inconsistent or differently banked legacy invoices require credit recognition and separate receipts' USING ERRCODE='23514'; END IF;
   IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE ("sourceType"='ar-receipt' AND upper("sourceId")=NEW."cashReceiptReference") OR ("sourceType"='customer-payment' AND "sourceId" IN (SELECT p->>'id' FROM jsonb_array_elements(source->'cashSource'->'payments') p)))
    OR EXISTS (SELECT 1 FROM "ReceivableWorkflow" WHERE status<>'voided' AND (("sourceType"='ar-receipt' AND upper("sourceId")=NEW."cashReceiptReference") OR ("sourceType"='customer-payment' AND "sourceId" IN (SELECT p->>'id' FROM jsonb_array_elements(source->'cashSource'->'payments') p))))
    OR EXISTS (SELECT 1 FROM "CustomerPayment" WHERE (upper(id)=NEW."cashReceiptReference" OR upper("receiptNumber")=NEW."cashReceiptReference") AND "saleId"<>NEW."saleId") THEN RAISE EXCEPTION 'Cash receipt already belongs to another posting or pending AR payment' USING ERRCODE='23514'; END IF;
  ELSIF NEW."cashReceiptReference" IS NOT NULL THEN RAISE EXCEPTION 'Credit invoices do not claim cash receipt identities' USING ERRCODE='23514'; END IF;
 ELSE
  original:=accounting_sales_original(NEW."saleId");
  IF original IS NULL OR original->>'reversedOn' IS NOT NULL OR original IS DISTINCT FROM NEW.snapshot->'original' OR original->>'journalId' IS DISTINCT FROM NEW."originalJournalId" OR original->>'customerId' IS DISTINCT FROM NEW."customerId" OR original->>'customerName' IS DISTINCT FROM NEW."customerName" OR NEW."recognitionDate"<(original->>'date')::date OR NEW.amount>(original->>'amount')::numeric OR NEW."cashReceiptReference" IS NOT NULL THEN RAISE EXCEPTION 'Concession requires an active recognized original invoice and valid net amount' USING ERRCODE='23514'; END IF;
  IF NEW."sourceType" IS DISTINCT FROM (CASE WHEN NEW.mode='credit' THEN 'ar-credit-note' WHEN NEW.kind='return' THEN 'sales-return' ELSE 'sales-credit-note' END) THEN RAISE EXCEPTION 'Invalid sales concession source identity' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status='posted' THEN
  SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
  IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate"<>NEW."recognitionDate" OR header."sourceType"<>NEW."sourceType" OR header."sourceId"<>NEW."sourceId" OR header."sourceSnapshot"->>'salesWorkflowId' IS DISTINCT FROM NEW.id OR NOT (header."sourceSnapshot" @> NEW.snapshot)
   OR header."sourceSnapshot"->>'salesRole' IS DISTINCT FROM NEW.kind OR header."sourceSnapshot"->>'amount' IS DISTINCT FROM (CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount"::text ELSE NEW.amount::text END) OR header."sourceSnapshot"->>'netAmount' IS DISTINCT FROM NEW.amount::text
   OR header."sourceSnapshot"->>'customerId' IS DISTINCT FROM NEW."customerId" OR header."sourceSnapshot"->>'customerName' IS DISTINCT FROM NEW."customerName"
   OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Sales journal must match approved immutable snapshot' USING ERRCODE='23514'; END IF;
  debit_id:=CASE WHEN NEW.kind<>'invoice' THEN settings."returnsAccountId" WHEN NEW.mode='cash' THEN bank."ledgerAccountId" ELSE settings."receivableAccountId" END;
  credit_id:=CASE WHEN NEW.kind='invoice' THEN settings."revenueAccountId" WHEN NEW.mode='cash' THEN bank."ledgerAccountId" ELSE settings."receivableAccountId" END;
  expected_count:=CASE WHEN NEW.kind='invoice' AND NEW.mode='cash' AND NEW."discountAmount">0 THEN 3 ELSE 2 END;
  IF (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>expected_count
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=debit_id AND debit=CASE WHEN NEW.kind='invoice' AND NEW.mode='credit' THEN NEW."grossAmount" ELSE NEW.amount END AND credit=0)
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=credit_id AND credit=CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount" ELSE NEW.amount END AND debit=0)
   OR (expected_count=3 AND NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=settings."discountAccountId" AND debit=NEW."discountAmount" AND credit=0)) THEN RAISE EXCEPTION 'Sales journal must equal its approved revenue/return/discount plan' USING ERRCODE='23514'; END IF;
  IF NEW.mode='credit' THEN
   SELECT * INTO doc FROM "ReceivableDocument" WHERE id=NEW."arDocumentId";
   IF doc.id IS NULL OR doc."journalEntryId"<>header.id OR doc."customerId"<>NEW."customerId" OR doc.amount<>(CASE WHEN NEW.kind='invoice' THEN NEW."grossAmount" ELSE NEW.amount END) THEN RAISE EXCEPTION 'Sales credit journal requires atomic AR attribution' USING ERRCODE='23514'; END IF;
  ELSIF NEW."arDocumentId" IS NOT NULL THEN RAISE EXCEPTION 'Cash sales/refunds have no separate AR debit or credit' USING ERRCODE='23514'; END IF;
  IF NEW.kind='invoice' AND NEW.mode='credit' AND NEW."discountAmount">0 THEN
   SELECT * INTO discount_header FROM "JournalEntry" WHERE id=NEW."discountJournalEntryId";
   SELECT * INTO discount_doc FROM "ReceivableDocument" WHERE id=NEW."discountDocumentId";
   IF discount_header.status IS DISTINCT FROM 'posted' OR discount_header."originalJournalId" IS NOT NULL OR discount_header."postingDate"<>NEW."recognitionDate" OR discount_header."sourceType"<>'ar-credit-note' OR discount_header."sourceId"<>'SALES-DISCOUNT:'||upper(NEW.id) OR discount_header."sourceSnapshot"->>'salesWorkflowId' IS DISTINCT FROM NEW.id OR discount_header."sourceSnapshot"->>'salesRole' IS DISTINCT FROM 'discount' OR discount_header."sourceSnapshot"->>'originalSaleId' IS DISTINCT FROM NEW."saleId" OR discount_header."sourceSnapshot"->>'originalJournalId' IS DISTINCT FROM header.id
    OR discount_header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR discount_header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" OR discount_doc.id IS NULL OR discount_doc."journalEntryId"<>discount_header.id OR discount_doc.amount<>NEW."discountAmount" OR discount_doc."customerId"<>NEW."customerId"
    OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=discount_header.id)<>2
    OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=discount_header.id AND "accountId"=settings."discountAccountId" AND debit=NEW."discountAmount" AND credit=0)
    OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=discount_header.id AND "accountId"=settings."receivableAccountId" AND credit=NEW."discountAmount" AND debit=0) THEN RAISE EXCEPTION 'Sales discount requires its exact atomic AR credit journal' USING ERRCODE='23514'; END IF;
  ELSIF NEW."discountJournalEntryId" IS NOT NULL OR NEW."discountDocumentId" IS NOT NULL THEN RAISE EXCEPTION 'Unexpected sales discount child journal' USING ERRCODE='23514'; END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_sales_workflow_guard BEFORE INSERT OR UPDATE ON "SalesAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_sales_workflow_guard();
CREATE FUNCTION accounting_sales_capacity_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' THEN PERFORM accounting_sales_check_capacity(NEW."saleId"); END IF; RETURN NEW;
END $$;
CREATE TRIGGER accounting_sales_capacity_trigger AFTER INSERT OR UPDATE ON "SalesAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_sales_capacity_trigger();
CREATE FUNCTION accounting_sales_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "SalesAccountingEvent" (id,"workflowId",action,"actorId","actorName",reason,snapshot) VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.description),to_jsonb(NEW)); RETURN NEW;
END $$;
CREATE TRIGGER accounting_sales_event AFTER INSERT OR UPDATE ON "SalesAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_sales_event();
CREATE FUNCTION accounting_sales_managed_journal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner "SalesAccountingWorkflow"; main_reverse "JournalEntry"; discount_reverse "JournalEntry"; original "JournalEntry"; sale_id TEXT;
BEGIN
 IF NEW.status<>'posted' THEN RETURN NULL; END IF;
 IF NEW."sourceSnapshot" ? 'salesWorkflowId' THEN
  SELECT * INTO owner FROM "SalesAccountingWorkflow" WHERE id=NEW."sourceSnapshot"->>'salesWorkflowId' AND status='posted';
  IF owner.id IS NULL OR (NEW.id IS DISTINCT FROM owner."journalEntryId" AND NEW.id IS DISTINCT FROM owner."discountJournalEntryId") THEN RAISE EXCEPTION 'Sales managed journal constraint requires atomic workflow linkage' USING ERRCODE='23514'; END IF;
 ELSIF NEW."sourceType" IN ('sales-return','sales-credit-note') OR (NEW."sourceType"='ar-credit-note' AND NEW."sourceId" LIKE 'SALES-DISCOUNT:%') THEN RAISE EXCEPTION 'Reserved sales source constraint requires approved workflow' USING ERRCODE='23514'; END IF;
 IF NEW."originalJournalId" IS NOT NULL THEN
  SELECT * INTO owner FROM "SalesAccountingWorkflow" WHERE "journalEntryId"=NEW."originalJournalId" OR "discountJournalEntryId"=NEW."originalJournalId";
  IF owner.id IS NOT NULL THEN
   IF owner.kind='invoice' AND owner.mode='credit' AND owner."discountAmount">0 THEN
    SELECT * INTO main_reverse FROM "JournalEntry" WHERE "originalJournalId"=owner."journalEntryId" AND status='posted';
    SELECT * INTO discount_reverse FROM "JournalEntry" WHERE "originalJournalId"=owner."discountJournalEntryId" AND status='posted';
    IF main_reverse.id IS NULL OR discount_reverse.id IS NULL OR main_reverse."postingDate"<>discount_reverse."postingDate" THEN RAISE EXCEPTION 'Sales bundle reversal constraint requires invoice and discount reversed atomically on the same date' USING ERRCODE='23514'; END IF;
   END IF;
   PERFORM accounting_sales_check_capacity(owner."saleId");
  ELSE
   SELECT * INTO original FROM "JournalEntry" WHERE id=NEW."originalJournalId";
   IF original."sourceType"='sale' AND EXISTS (SELECT 1 FROM "SalesAccountingWorkflow" WHERE "saleId"=original."sourceId" AND status='posted') THEN PERFORM accounting_sales_check_capacity(original."sourceId"); END IF;
   FOR sale_id IN SELECT DISTINCT w."saleId" FROM "SalesAccountingWorkflow" w JOIN accounting_sales_collections(w."saleId") c ON c."journalId"=NEW."originalJournalId" WHERE w.status='posted' LOOP
    PERFORM accounting_sales_check_capacity(sale_id);
   END LOOP;
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_sales_managed_journal AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_sales_managed_journal();
CREATE FUNCTION accounting_sales_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sale_id TEXT;
BEGIN
 IF TG_TABLE_NAME='ReceivableWorkflow' THEN
  IF NEW.status='voided' THEN RETURN NEW; END IF;
  IF NEW.kind='invoice' AND EXISTS (SELECT 1 FROM "SalesAccountingWorkflow" WHERE kind='invoice' AND "saleId"=NEW."sourceId" AND status<>'voided') THEN RAISE EXCEPTION 'Sales source already has recognition; do not create another AR invoice' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.status<>'posted' THEN RETURN NEW; END IF;
 END IF;
 IF NEW."sourceType"='customer-payment' THEN
  SELECT "saleId" INTO sale_id FROM "CustomerPayment" WHERE id=NEW."sourceId";
  IF NOT FOUND THEN SELECT snapshot->>'saleId' INTO sale_id FROM "FinancialVoid" WHERE "entityType"='customer-payment' AND "entityId"=NEW."sourceId"; END IF;
  IF EXISTS (SELECT 1 FROM "SalesAccountingWorkflow" WHERE kind='invoice' AND mode='cash' AND "saleId"=sale_id AND status<>'voided') THEN RAISE EXCEPTION 'Cash sale already includes its receipt; do not collect it again through AR' USING ERRCODE='23514'; END IF;
 ELSIF NEW."sourceType"='ar-receipt' AND EXISTS (SELECT 1 FROM "SalesAccountingWorkflow" WHERE kind='invoice' AND mode='cash' AND "cashReceiptReference"=upper(NEW."sourceId") AND status<>'voided') THEN RAISE EXCEPTION 'Cash sale receipt identity cannot be posted a second time' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_sales_receipt_workflow_guard BEFORE INSERT OR UPDATE ON "ReceivableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_sales_receipt_guard();
CREATE TRIGGER accounting_sales_receipt_journal_guard BEFORE UPDATE OF status ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION accounting_sales_receipt_guard();
DO $$
DECLARE name TEXT;
BEGIN
 FOREACH name IN ARRAY ARRAY['SalesAccountingSettings','SalesAccountingWorkflow'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);
  EXECUTE format('CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',name);
 END LOOP;
END $$;
CREATE TRIGGER accounting_sales_event_immutable BEFORE UPDATE OR DELETE ON "SalesAccountingEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_sales_event_no_truncate BEFORE TRUNCATE ON "SalesAccountingEvent" EXECUTE FUNCTION accounting_immutable();

-- Later allocations through the existing AR service must respect sales cash
-- refunds too: a cash refund leaves the invoice's AR face amount unchanged.
CREATE FUNCTION accounting_sales_allocation_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sale_id TEXT;
BEGIN
 SELECT "sourceId" INTO sale_id FROM "ReceivableDocument" WHERE id=NEW."debitId" AND "sourceType"='sale';
 IF sale_id IS NOT NULL THEN PERFORM accounting_sales_check_capacity(sale_id); END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_sales_allocation_capacity AFTER INSERT ON "ReceivableAllocationEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_sales_allocation_capacity();
CREATE CONSTRAINT TRIGGER accounting_sales_old_allocation_capacity AFTER INSERT ON "ReceivableAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_sales_allocation_capacity();
