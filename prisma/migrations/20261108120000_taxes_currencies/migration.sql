-- CreateTable
CREATE TABLE "TaxCurrencySettings" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "baseCurrency" TEXT NOT NULL DEFAULT 'LYD',
    "precision" INTEGER NOT NULL DEFAULT 3,
    "receivableAccountId" TEXT NOT NULL,
    "payableAccountId" TEXT NOT NULL,
    "gainAccountId" TEXT NOT NULL,
    "lossAccountId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TaxCurrencySettings_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "CurrencyDefinition" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "precision" INTEGER NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CurrencyDefinition_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "rate" DECIMAL(24,12) NOT NULL,
    "reference" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "outputAccountId" TEXT NOT NULL,
    "inputAccountId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxRate" (
    "id" TEXT NOT NULL,
    "taxCodeId" TEXT NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "ratePpm" INTEGER NOT NULL,
    "treatment" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxCurrencyDocument" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceReference" TEXT NOT NULL,
    "sourceDate" DATE NOT NULL,
    "partyReference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "sourceSnapshot" JSONB NOT NULL,
    "originalId" TEXT,
    "currencyCode" TEXT NOT NULL,
    "exchangeRateId" TEXT,
    "taxRateId" TEXT NOT NULL,
    "taxMode" TEXT NOT NULL,
    "recoverablePpm" INTEGER NOT NULL,
    "foreignAmount" DECIMAL(18,6) NOT NULL,
    "calculation" JSONB NOT NULL,
    "resultAccountId" TEXT NOT NULL,
    "sourceJournalId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockVersion" INTEGER NOT NULL DEFAULT 0,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidedByName" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "TaxCurrencyDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxCurrencyWorkflow" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "postingDate" DATE NOT NULL,
    "payload" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "sequence" INTEGER,
    "journalEntryId" TEXT,
    "reversalDate" DATE,
    "reversalJournalId" TEXT,
    "reversalReason" TEXT,
    "reversedAt" TIMESTAMP(3),
    "reversedById" TEXT,
    "reversedByName" TEXT,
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
    "voidReason" TEXT,

    CONSTRAINT "TaxCurrencyWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxCurrencySettlementClaim" (
    "reference" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxCurrencySettlementClaim_pkey" PRIMARY KEY ("reference")
);

-- CreateTable
CREATE TABLE "TaxCurrencyEvent" (
    "id" TEXT NOT NULL,
    "documentId" TEXT,
    "workflowId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxCurrencyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencySettings_receivableAccountId_key" ON "TaxCurrencySettings"("receivableAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencySettings_payableAccountId_key" ON "TaxCurrencySettings"("payableAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencySettings_gainAccountId_key" ON "TaxCurrencySettings"("gainAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencySettings_lossAccountId_key" ON "TaxCurrencySettings"("lossAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "ExchangeRate_reference_key" ON "ExchangeRate"("reference");

-- CreateIndex
CREATE INDEX "ExchangeRate_currencyCode_date_idx" ON "ExchangeRate"("currencyCode", "date");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCode_code_key" ON "TaxCode"("code");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCode_outputAccountId_key" ON "TaxCode"("outputAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCode_inputAccountId_key" ON "TaxCode"("inputAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRate_reference_key" ON "TaxRate"("reference");

-- CreateIndex
CREATE INDEX "TaxRate_taxCodeId_effectiveDate_idx" ON "TaxRate"("taxCodeId", "effectiveDate");

-- CreateIndex
CREATE INDEX "TaxCurrencyDocument_sourceType_sourceId_idx" ON "TaxCurrencyDocument"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "TaxCurrencyDocument_sourceReference_idx" ON "TaxCurrencyDocument"("sourceReference");

-- CreateIndex
CREATE INDEX "TaxCurrencyDocument_originalId_idx" ON "TaxCurrencyDocument"("originalId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencyWorkflow_reversalJournalId_key" ON "TaxCurrencyWorkflow"("reversalJournalId");

-- CreateIndex
CREATE INDEX "TaxCurrencyWorkflow_documentId_postingDate_idx" ON "TaxCurrencyWorkflow"("documentId", "postingDate");

-- CreateIndex
CREATE INDEX "TaxCurrencyWorkflow_journalEntryId_idx" ON "TaxCurrencyWorkflow"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencyWorkflow_documentId_reference_key" ON "TaxCurrencyWorkflow"("documentId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencyWorkflow_documentId_sequence_key" ON "TaxCurrencyWorkflow"("documentId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "TaxCurrencySettlementClaim_workflowId_key" ON "TaxCurrencySettlementClaim"("workflowId");

-- CreateIndex
CREATE INDEX "TaxCurrencyEvent_documentId_at_idx" ON "TaxCurrencyEvent"("documentId", "at");

-- CreateIndex
CREATE INDEX "TaxCurrencyEvent_workflowId_at_idx" ON "TaxCurrencyEvent"("workflowId", "at");

-- AddForeignKey
ALTER TABLE "TaxCurrencySettings" ADD CONSTRAINT "TaxCurrencySettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencySettings" ADD CONSTRAINT "TaxCurrencySettings_receivableAccountId_fkey" FOREIGN KEY ("receivableAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencySettings" ADD CONSTRAINT "TaxCurrencySettings_payableAccountId_fkey" FOREIGN KEY ("payableAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencySettings" ADD CONSTRAINT "TaxCurrencySettings_gainAccountId_fkey" FOREIGN KEY ("gainAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencySettings" ADD CONSTRAINT "TaxCurrencySettings_lossAccountId_fkey" FOREIGN KEY ("lossAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "CurrencyDefinition"("code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCode" ADD CONSTRAINT "TaxCode_outputAccountId_fkey" FOREIGN KEY ("outputAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCode" ADD CONSTRAINT "TaxCode_inputAccountId_fkey" FOREIGN KEY ("inputAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxRate" ADD CONSTRAINT "TaxRate_taxCodeId_fkey" FOREIGN KEY ("taxCodeId") REFERENCES "TaxCode"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "TaxCurrencyDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "CurrencyDefinition"("code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_exchangeRateId_fkey" FOREIGN KEY ("exchangeRateId") REFERENCES "ExchangeRate"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_resultAccountId_fkey" FOREIGN KEY ("resultAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyDocument" ADD CONSTRAINT "TaxCurrencyDocument_sourceJournalId_fkey" FOREIGN KEY ("sourceJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyWorkflow" ADD CONSTRAINT "TaxCurrencyWorkflow_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "TaxCurrencyDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyWorkflow" ADD CONSTRAINT "TaxCurrencyWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyWorkflow" ADD CONSTRAINT "TaxCurrencyWorkflow_reversalJournalId_fkey" FOREIGN KEY ("reversalJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencySettlementClaim" ADD CONSTRAINT "TaxCurrencySettlementClaim_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "TaxCurrencyWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyEvent" ADD CONSTRAINT "TaxCurrencyEvent_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "TaxCurrencyDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TaxCurrencyEvent" ADD CONSTRAINT "TaxCurrencyEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "TaxCurrencyWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AC-13. No seed, production backfill, or operational financial rewrite.
CREATE UNIQUE INDEX tc_live_source ON "TaxCurrencyDocument"("sourceType","sourceId") WHERE "voidedAt" IS NULL;
CREATE UNIQUE INDEX tc_live_reference ON "TaxCurrencyDocument"("sourceReference") WHERE "voidedAt" IS NULL;
CREATE FUNCTION tc_round(n NUMERIC,d NUMERIC) RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$ SELECT div(n+div(d,2),d) $$;
CREATE FUNCTION tc_base(v NUMERIC,p INTEGER,r NUMERIC) RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$ SELECT tc_round(v*power(10::numeric,p)*r*1000000000000*1000,power(10::numeric,p)*1000000000000)/1000 $$;
CREATE FUNCTION tc_money(v NUMERIC) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT v::numeric(14,3)::text $$;
CREATE FUNCTION tc_foreign(v NUMERIC,p INTEGER) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT trunc(v,p)::text $$;
CREATE FUNCTION tc_quote(v NUMERIC,p INTEGER,r NUMERIC,ppm INTEGER,mode TEXT,recoverable INTEGER) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE net NUMERIC;tax NUMERIC;gross NUMERIC;bg NUMERIC;bt NUMERIC;rec NUMERIC;scale NUMERIC:=power(10::numeric,p);
BEGIN
 IF p NOT BETWEEN 0 AND 6 OR r<=0 OR r='NaN'::numeric OR r<>trunc(r,12) OR v<=0 OR v='NaN'::numeric OR v<>trunc(v,p) OR ppm NOT BETWEEN 0 AND 1000000 OR recoverable NOT BETWEEN 0 AND 1000000 OR mode NOT IN ('inclusive','exclusive') THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit valid precision, rate, amount and tax policy required' USING ERRCODE='23514';END IF;
 tax:=tc_round(v*scale*ppm,CASE WHEN mode='inclusive' THEN 1000000+ppm ELSE 1000000 END)/scale;net:=CASE WHEN mode='inclusive' THEN v-tax ELSE v END;gross:=net+tax;
 IF gross>=1000000000000 THEN RAISE EXCEPTION 'Tax/currency constraint: Foreign amount exceeds supported range' USING ERRCODE='23514';END IF;
 bg:=tc_base(gross,p,r);bt:=tc_base(tax,p,r);rec:=tc_round(bt*1000*recoverable,1000000)/1000;
 RETURN jsonb_build_object('precision',p,'rate',r::numeric(24,12)::text,'ratePpm',ppm,'recoverablePpm',recoverable,'foreignNet',tc_foreign(net,p),'foreignTax',tc_foreign(tax,p),'foreignGross',tc_foreign(gross,p),'baseNet',tc_money(bg-bt),'baseTax',tc_money(bt),'baseGross',tc_money(bg),'recoverableTax',tc_money(rec),'nonrecoverableTax',tc_money(bt-rec),'roundingResidual',tc_money(bg-bt-tc_base(net,p,r)));
END $$;
CREATE FUNCTION tc_accounts(ids TEXT[],types TEXT[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE row RECORD;
BEGIN
 IF (SELECT count(DISTINCT x) FROM unnest(ids) x)<>cardinality(ids) THEN RAISE EXCEPTION 'Tax/currency constraint: Distinct account roles required' USING ERRCODE='23514';END IF;
 FOR row IN SELECT * FROM unnest(ids,types) x(id,type) LOOP
  PERFORM accounting_assert_ledger_account(row.id);IF NOT EXISTS(SELECT 1 FROM "LedgerAccount" WHERE id=row.id AND type=row.type) THEN RAISE EXCEPTION 'Tax/currency constraint: Incorrect active posting account type' USING ERRCODE='23514';END IF;
 END LOOP;
END $$;
CREATE FUNCTION tc_config_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE row JSONB:=to_jsonb(NEW); account_id TEXT; ids TEXT[];
BEGIN
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME<>'TaxCurrencySettings' OR row-'lockVersion' IS DISTINCT FROM to_jsonb(OLD)-'lockVersion' OR (row->>'lockVersion')::integer<>(to_jsonb(OLD)->>'lockVersion')::integer+1 THEN RAISE EXCEPTION 'Tax/currency constraint: Configuration and historical rate versions are immutable' USING ERRCODE='23514';END IF;RETURN NEW;
 END IF;
 PERFORM er_lock();PERFORM accounting_cash_actor(row->>'createdById',row->>'createdByName',true);PERFORM accounting_lock_chart();
 IF length(btrim(coalesce(row->>'reason',row->>'evidence',''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Tax/currency constraint: Configuration evidence/reason required' USING ERRCODE='23514';END IF;
 IF TG_TABLE_NAME='TaxCurrencySettings' THEN
  IF NEW."companyId"<>'default' OR NEW."baseCurrency"<>'LYD' OR NEW.precision<>3 OR NOT EXISTS(SELECT 1 FROM "AccountingSettings" WHERE "companyId"='default' AND "baseCurrency"='LYD' AND precision=3) THEN RAISE EXCEPTION 'Tax/currency constraint: Preserve AC01 LYD/3 base currency' USING ERRCODE='23514';END IF;
  ids:=ARRAY[NEW."receivableAccountId",NEW."payableAccountId",NEW."gainAccountId",NEW."lossAccountId"];PERFORM tc_accounts(ids,ARRAY['asset','liability','income','expense']);
 ELSIF TG_TABLE_NAME='CurrencyDefinition' THEN
  IF NEW.code !~ '^[A-Z]{3}$' OR NEW.precision NOT BETWEEN 0 AND 6 OR (NEW.code='LYD' AND NEW.precision<>3) OR length(btrim(NEW.name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Tax/currency constraint: Valid currency code/name/precision required' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='ExchangeRate' THEN
  IF NEW."currencyCode"='LYD' OR NEW.rate<=0 OR NEW.rate='NaN'::numeric OR NEW.rate='Infinity'::numeric OR NEW.reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR NEW.date NOT BETWEEN '0001-01-01'::date AND '9999-12-31'::date THEN RAISE EXCEPTION 'Tax/currency constraint: Positive foreign LYD-per-unit quotation and reference required' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='TaxCode' THEN
  IF NEW.code !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR length(btrim(NEW.name)) NOT BETWEEN 1 AND 200 OR length(btrim(NEW.jurisdiction)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Tax/currency constraint: Tax identity/jurisdiction required' USING ERRCODE='23514';END IF;
  ids:=ARRAY[NEW."outputAccountId",NEW."inputAccountId"];PERFORM tc_accounts(ids,ARRAY['liability','asset']);
 ELSIF TG_TABLE_NAME='TaxRate' THEN
  IF NEW."ratePpm" NOT BETWEEN 0 AND 1000000 OR NEW.treatment NOT IN ('standard','zero','exempt','out-of-scope') OR (NEW.treatment='standard' AND NEW."ratePpm"=0) OR (NEW.treatment<>'standard' AND NEW."ratePpm"<>0) OR NEW.reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR NEW."effectiveDate" NOT BETWEEN '0001-01-01'::date AND '9999-12-31'::date THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit tax rate/treatment/version required' USING ERRCODE='23514';END IF;
 END IF;
 FOREACH account_id IN ARRAY coalesce(ids,ARRAY[]::text[]) LOOP
  IF EXISTS(SELECT 1 FROM "LedgerAccountReference" WHERE "accountId"=account_id AND kind<>'journal') OR EXISTS(SELECT 1 FROM "TaxCurrencyDocument" WHERE "resultAccountId"=account_id) OR EXISTS(SELECT 1 FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=account_id AND j.status='posted') THEN RAISE EXCEPTION 'Tax/currency constraint: Dedicated tax/foreign control roles cannot overlap other mappings' USING ERRCODE='23514';END IF;
  INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('tcr-'||md5(random()::text||clock_timestamp()::text),account_id,'mapping','tax-currency',coalesce(row->>'id',row->>'companyId'),row->>'createdById',row->>'createdByName');
 END LOOP;
 INSERT INTO "TaxCurrencyEvent"(id,action,"actorId","actorName",reason,snapshot) VALUES('tce-'||md5(random()::text||clock_timestamp()::text),TG_TABLE_NAME,row->>'createdById',row->>'createdByName',coalesce(row->>'reason',row->>'evidence'),row);RETURN NEW;
END $$;
CREATE TRIGGER tc_settings_guard BEFORE INSERT OR UPDATE ON "TaxCurrencySettings" FOR EACH ROW EXECUTE FUNCTION tc_config_guard();
CREATE TRIGGER tc_currency_guard BEFORE INSERT OR UPDATE ON "CurrencyDefinition" FOR EACH ROW EXECUTE FUNCTION tc_config_guard();
CREATE TRIGGER tc_exchange_guard BEFORE INSERT OR UPDATE ON "ExchangeRate" FOR EACH ROW EXECUTE FUNCTION tc_config_guard();
CREATE TRIGGER tc_tax_code_guard BEFORE INSERT OR UPDATE ON "TaxCode" FOR EACH ROW EXECUTE FUNCTION tc_config_guard();
CREATE TRIGGER tc_tax_rate_guard BEFORE INSERT OR UPDATE ON "TaxRate" FOR EACH ROW EXECUTE FUNCTION tc_config_guard();
CREATE FUNCTION tc_known_reference(ref TEXT) RETURNS BOOLEAN LANGUAGE sql AS $$
 SELECT er_known_reference(ref) OR EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE "sourceReference"=ref) OR EXISTS(SELECT 1 FROM "TaxCurrencyDocument" WHERE "sourceReference"=ref AND "voidedAt" IS NULL) OR EXISTS(SELECT 1 FROM "TaxCurrencySettlementClaim" WHERE reference=ref)
$$;
CREATE FUNCTION tc_source(source_type TEXT,source_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE sw "SalesAccountingWorkflow"; pw "PurchaseAccountingWorkflow"; header "JournalEntry"; src JSONB; actual JSONB; result_id TEXT; op_id TEXT; original_id TEXT; label TEXT; amount NUMERIC; source_date DATE; journal_date DATE; party TEXT; discount_id TEXT;
BEGIN
 IF source_type IN ('sale','sale-return') THEN
  SELECT * INTO sw FROM "SalesAccountingWorkflow" WHERE id=source_id AND status='posted' AND ((source_type='sale' AND kind='invoice') OR (source_type='sale-return' AND kind IN ('return','credit-note')));
  IF sw.id IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Approved sales source required' USING ERRCODE='23514';END IF;
  SELECT CASE WHEN source_type='sale' THEN "revenueAccountId" ELSE "returnsAccountId" END INTO result_id FROM "SalesAccountingSettings" WHERE "companyId"='default';
  SELECT * INTO header FROM "JournalEntry" WHERE id=sw."journalEntryId";amount:=sw.amount;op_id:=sw."saleId";original_id:=sw."originalJournalId";discount_id:=sw."discountJournalEntryId";party:=sw."customerId";journal_date:=sw."recognitionDate";
  IF source_type='sale' THEN
   actual:=accounting_sales_invoice_source(op_id,false);src:=(sw.snapshot->'source')-ARRAY['cashSource','customerName'];source_date:=(actual->>'date')::date;label:=actual->>'invoiceNumber';
   IF actual IS NULL OR actual-'customerName' IS DISTINCT FROM src OR EXISTS(SELECT 1 FROM accounting_sales_external_credits(op_id) WHERE "reversedOn" IS NULL) THEN RAISE EXCEPTION 'Tax/currency constraint: Changed or ambiguous sales source/concessions' USING ERRCODE='23514';END IF;
  ELSE source_date:=sw."recognitionDate";label:=sw."sourceId";src:=sw.snapshot;END IF;
 ELSIF source_type IN ('purchase','purchase-return') THEN
  SELECT * INTO pw FROM "PurchaseAccountingWorkflow" WHERE id=source_id AND status='posted' AND ((source_type='purchase' AND kind='invoice') OR (source_type='purchase-return' AND kind IN ('return','debit-note')));
  IF pw.id IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Approved purchase source required' USING ERRCODE='23514';END IF;
  SELECT CASE WHEN source_type='purchase' THEN "acquisitionAccountId" ELSE "returnsAccountId" END INTO result_id FROM "PurchaseAccountingSettings" WHERE "companyId"='default';
  SELECT * INTO header FROM "JournalEntry" WHERE id=pw."journalEntryId";amount:=pw.amount;op_id:=pw."purchaseId";original_id:=pw."originalJournalId";discount_id:=pw."discountJournalEntryId";party:=pw."supplierId";journal_date:=pw."recognitionDate";
  IF source_type='purchase' THEN
   actual:=accounting_purchase_invoice_source(op_id,false);src:=(pw.snapshot->'source')-ARRAY['cashSource','supplierName'];source_date:=(actual->>'date')::date;label:=actual->>'invoiceNumber';
   IF actual IS NULL OR actual-'supplierName' IS DISTINCT FROM src OR EXISTS(SELECT 1 FROM accounting_purchase_external_credits(op_id) WHERE "reversedOn" IS NULL) OR EXISTS(SELECT 1 FROM "FixedAsset" WHERE "purchaseWorkflowId"=pw.id) OR EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.status='posted' AND ((w.kind='receipt' AND w.payload->>'purchaseId'=op_id) OR (w.kind='opening' AND w.snapshot->'source'->'coveredPurchases' ? op_id))) THEN RAISE EXCEPTION 'Tax/currency constraint: Purchase changed or already belongs to inventory/assets/ambiguous concessions' USING ERRCODE='23514';END IF;
  ELSE source_date:=pw."recognitionDate";label:=pw."sourceId";src:=pw.snapshot;END IF;
 ELSIF source_type='expense' THEN
  src:=er_paid_expense(source_id);
  IF EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE mode='paid-expense' AND "sourceSnapshot"->>'expenseId'=source_id) OR EXISTS(SELECT 1 FROM "ExpenseRevenueClass" WHERE "recognitionAccountId"=src->>'recognitionAccountId') THEN RAISE EXCEPTION 'Tax/currency constraint: Expense belongs to AC12; do not classify tax twice' USING ERRCODE='23514';END IF;
  RETURN jsonb_build_object('type','expense','id',source_id,'operationId',source_id,'reference',src->>'expenseNumber','date',src->>'date','journalDate',src->>'journalDate','partyReference',src->>'partyReference','amount',src->>'amount','resultAccountId',src->>'recognitionAccountId','journalId',src->>'journalId','discountJournalId',null,'originalJournalId',null,'sourceHash',encode(sha256(convert_to(src::text,'UTF8')),'hex'));
 ELSE RAISE EXCEPTION 'Tax/currency constraint: Unsupported historical source' USING ERRCODE='23514';END IF;
 IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR amount<=0 OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE status='posted' AND "originalJournalId" IN (header.id,discount_id)) THEN RAISE EXCEPTION 'Tax/currency constraint: Unreversed positive source journal required' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('type',source_type,'id',source_id,'operationId',op_id,'reference',label,'date',source_date,'journalDate',journal_date,'partyReference',party,'amount',tc_money(amount),'resultAccountId',result_id,'journalId',header.id,'discountJournalId',discount_id,'originalJournalId',original_id,'sourceHash',encode(sha256(convert_to(src::text,'UTF8')),'hex'));
END $$;
CREATE FUNCTION tc_return_calc(original_id TEXT,amount NUMERIC) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE original "TaxCurrencyDocument"; q JSONB; used NUMERIC; used_tax NUMERIC;used_bg NUMERIC;used_bt NUMERIC;used_rec NUMERIC;total NUMERIC;scale NUMERIC;p INTEGER;ft NUMERIC;bg NUMERIC;bt NUMERIC;rec NUMERIC;og NUMERIC;ot NUMERIC;
BEGIN
 SELECT * INTO original FROM "TaxCurrencyDocument" WHERE id=original_id;q:=original.calculation;p:=(q->>'precision')::integer;scale:=power(10::numeric,p);total:=(q->>'foreignGross')::numeric*scale;og:=(q->>'baseGross')::numeric*1000;ot:=(q->>'baseTax')::numeric*1000;
 SELECT coalesce(sum((d.calculation->>'foreignGross')::numeric*scale),0),coalesce(sum((d.calculation->>'foreignTax')::numeric*scale),0),coalesce(sum((d.calculation->>'baseGross')::numeric*1000),0),coalesce(sum((d.calculation->>'baseTax')::numeric*1000),0),coalesce(sum((d.calculation->>'recoverableTax')::numeric*1000),0) INTO used,used_tax,used_bg,used_bt,used_rec FROM "TaxCurrencyDocument" d JOIN "TaxCurrencyWorkflow" w ON w."documentId"=d.id AND w.kind='recognize' AND w.status='posted' AND w."reversalDate" IS NULL WHERE d."originalId"=original.id;
 IF amount<=0 OR amount<>trunc(amount,p) OR amount*scale+used>total THEN RAISE EXCEPTION 'Tax/currency constraint: Return exceeds original foreign gross' USING ERRCODE='23514';END IF;
 ft:=div((q->>'foreignTax')::numeric*scale*(used+amount*scale),total)-used_tax;bg:=div(og*(used+amount*scale),total)-used_bg;bt:=CASE WHEN og=0 THEN 0 ELSE div(ot*(used_bg+bg),og) END-used_bt;rec:=CASE WHEN ot=0 THEN 0 ELSE div((q->>'recoverableTax')::numeric*1000*(used_bt+bt),ot) END-used_rec;
 IF ft<0 OR ft>amount*scale OR bg<0 OR bt<0 OR bt>bg OR rec<0 OR rec>bt THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse dependent return allocations first' USING ERRCODE='23514';END IF;
 q:=q||jsonb_build_object('foreignGross',tc_foreign(amount,p),'foreignTax',tc_foreign(ft/scale,p),'foreignNet',tc_foreign(amount-ft/scale,p),'baseGross',tc_money(bg/1000),'baseTax',tc_money(bt/1000),'baseNet',tc_money((bg-bt)/1000),'recoverableTax',tc_money(rec/1000),'nonrecoverableTax',tc_money((bt-rec)/1000));
 RETURN q||jsonb_build_object('roundingResidual',tc_money((q->>'baseNet')::numeric-tc_base((q->>'foreignNet')::numeric,p,(q->>'rate')::numeric)));
END $$;
CREATE FUNCTION tc_prepare(input JSONB) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE parent "TaxCurrencyDocument"; curr "CurrencyDefinition"; fx "ExchangeRate"; tax "TaxRate"; cfg "TaxCurrencySettings"; src JSONB; q JSONB; mode TEXT; doc_kind TEXT; reference TEXT; source_id TEXT; source_type TEXT; source_date DATE; rate NUMERIC:=1; amount NUMERIC; result_id TEXT; recoverable INTEGER; tax_mode TEXT; init TEXT;
BEGIN
 SELECT * INTO cfg FROM "TaxCurrencySettings" WHERE "companyId"='default';IF cfg."companyId" IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit settings required' USING ERRCODE='23514';END IF;
 IF input->>'originalId' IS NOT NULL THEN
  SELECT * INTO parent FROM "TaxCurrencyDocument" WHERE id=input->>'originalId' AND "voidedAt" IS NULL AND "originalId" IS NULL;
  SELECT id INTO init FROM "TaxCurrencyWorkflow" WHERE "documentId"=parent.id AND kind='recognize' AND status='posted' AND "reversalDate" IS NULL;
  IF parent.id IS NULL OR init IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Active original tax document required for returns' USING ERRCODE='23514';END IF;
  mode:=parent.mode;doc_kind:=parent.kind||'-return';source_type:=CASE WHEN mode='adopt' THEN doc_kind ELSE 'external-'||doc_kind END;
  SELECT * INTO curr FROM "CurrencyDefinition" WHERE code=parent."currencyCode";SELECT * INTO tax FROM "TaxRate" WHERE id=parent."taxRateId";IF parent."exchangeRateId" IS NOT NULL THEN SELECT * INTO fx FROM "ExchangeRate" WHERE id=parent."exchangeRateId";END IF;
  tax_mode:=parent."taxMode";recoverable:=parent."recoverablePpm";result_id:=coalesce(input->>'resultAccountId',parent."resultAccountId");
 ELSE
  mode:=input->>'mode';doc_kind:=input->>'kind';source_type:=input->'source'->>'type';SELECT * INTO curr FROM "CurrencyDefinition" WHERE code=input->>'currencyCode';SELECT * INTO tax FROM "TaxRate" WHERE id=input->>'taxRateId';
  IF input->>'exchangeRateId' IS NOT NULL THEN SELECT * INTO fx FROM "ExchangeRate" WHERE id=input->>'exchangeRateId';END IF;
  tax_mode:=input->>'taxMode';recoverable:=(input->>'recoverablePpm')::integer;result_id:=input->>'resultAccountId';
 END IF;
 IF mode='adopt' THEN
  src:=tc_source(source_type,input->'source'->>'id');source_id:=src->>'id';reference:=upper(source_type||':'||source_id);source_date:=(src->>'date')::date;amount:=(src->>'amount')::numeric;result_id:=src->>'resultAccountId';
  IF curr.code IS DISTINCT FROM 'LYD' OR fx.id IS NOT NULL OR tax_mode<>'inclusive' OR source_type IS DISTINCT FROM doc_kind OR (parent.id IS NOT NULL AND src->>'originalJournalId' IS DISTINCT FROM parent."sourceJournalId") THEN RAISE EXCEPTION 'Tax/currency constraint: Existing sources support reviewed LYD inclusive tax only, linked to their original' USING ERRCODE='23514';END IF;
 ELSE
  IF mode IS DISTINCT FROM 'external' OR doc_kind NOT IN ('sale','purchase','expense','sale-return','purchase-return','expense-return') OR source_type IS DISTINCT FROM 'external-'||doc_kind THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit external source type required' USING ERRCODE='23514';END IF;
  reference:=input->'source'->>'reference';source_id:=reference;source_date:=(input->'source'->>'date')::date;amount:=(input->>'foreignAmount')::numeric;
  IF tc_known_reference(reference) OR reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR length(btrim(coalesce(input->'source'->>'partyReference',''))) NOT BETWEEN 1 AND 200 OR length(btrim(coalesce(input->'source'->>'description',''))) NOT BETWEEN 1 AND 2000 OR NOT EXISTS(SELECT 1 FROM "AccountingSettings" WHERE "companyId"='default' AND source_date>="cutoverDate") THEN RAISE EXCEPTION 'Tax/currency constraint: Canonical new external source, party, date and description required' USING ERRCODE='23514';END IF;
  src:=input->'source';
  IF EXISTS(SELECT 1 FROM "LedgerAccountReference" WHERE "accountId"=result_id AND kind<>'journal') THEN RAISE EXCEPTION 'Tax/currency constraint: External result account belongs to another module' USING ERRCODE='23514';END IF;
 END IF;
 IF parent.id IS NULL AND doc_kind NOT IN ('sale','purchase','expense') THEN RAISE EXCEPTION 'Tax/currency constraint: Returns require original document' USING ERRCODE='23514';END IF;
 IF curr.code IS NULL OR tax.id IS NULL OR tax_mode NOT IN ('inclusive','exclusive') OR recoverable IS NULL OR recoverable NOT BETWEEN 0 AND 1000000 OR (doc_kind LIKE 'sale%' AND recoverable<>0) OR (parent.id IS NULL AND tax."effectiveDate">source_date) THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit valid effective tax/currency version required' USING ERRCODE='23514';END IF;
 IF curr.code='LYD' THEN
  IF fx.id IS NOT NULL OR curr.precision<>3 THEN RAISE EXCEPTION 'Tax/currency constraint: LYD rate is exactly one' USING ERRCODE='23514';END IF;
 ELSE
  IF fx.id IS NULL OR fx."currencyCode"<>curr.code OR (parent.id IS NULL AND fx.date>source_date) THEN RAISE EXCEPTION 'Tax/currency constraint: Select an effective historical quotation for this currency' USING ERRCODE='23514';END IF;rate:=fx.rate;
 END IF;
 PERFORM accounting_assert_ledger_account(result_id);
 IF NOT EXISTS(SELECT 1 FROM "LedgerAccount" WHERE id=result_id AND CASE WHEN doc_kind LIKE 'sale%' THEN type='income' WHEN doc_kind LIKE 'expense%' THEN type='expense' ELSE type IN ('asset','expense') END) THEN RAISE EXCEPTION 'Tax/currency constraint: Invalid result account classification' USING ERRCODE='23514';END IF;
 IF parent.id IS NOT NULL THEN
  IF source_date<parent."sourceDate" THEN RAISE EXCEPTION 'Tax/currency constraint: Return cannot precede original source' USING ERRCODE='23514';END IF;
  q:=tc_return_calc(parent.id,amount);src:=src||jsonb_build_object('originalDocumentId',parent.id,'originalWorkflowId',init,'returnOrder',(SELECT coalesce(max((w.snapshot->>'returnOrder')::integer),0)+1 FROM "TaxCurrencyDocument" d JOIN "TaxCurrencyWorkflow" w ON w."documentId"=d.id AND w.kind='recognize' AND w.status='posted' WHERE d."originalId"=parent.id),'returnFingerprint',(SELECT md5(coalesce(string_agg(w.id||':'||coalesce(w."reversalDate"::text,''),',' ORDER BY w.id),'')) FROM "TaxCurrencyDocument" d JOIN "TaxCurrencyWorkflow" w ON w."documentId"=d.id AND w.kind='recognize' AND w.status='posted' WHERE d."originalId"=parent.id));
 ELSE q:=tc_quote(amount,curr.precision,rate,tax."ratePpm",tax_mode,recoverable);END IF;
 RETURN jsonb_build_object('mode',mode,'kind',doc_kind,'sourceType',source_type,'sourceId',source_id,'sourceReference',reference,'sourceDate',source_date,'partyReference',src->>'partyReference','description',coalesce(src->>'description','Reviewed tax reclassification: '||(src->>'reference')),'sourceSnapshot',src,'originalId',parent.id,'currencyCode',curr.code,'exchangeRateId',fx.id,'taxRateId',tax.id,'taxMode',tax_mode,'recoverablePpm',recoverable,'foreignAmount',amount::numeric(18,6)::text,'calculation',q,'resultAccountId',result_id,'sourceJournalId',CASE WHEN mode='adopt' THEN src->>'journalId' ELSE null END);
END $$;
CREATE FUNCTION tc_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prepared JSONB; payload JSONB; allowed TEXT[]; original "TaxCurrencyDocument";
BEGIN
 PERFORM er_lock();
 IF TG_OP='UPDATE' THEN
  IF (to_jsonb(NEW)-ARRAY['lockVersion','voidedAt','voidedById','voidedByName','voidReason']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['lockVersion','voidedAt','voidedById','voidedByName','voidReason']) THEN RAISE EXCEPTION 'Tax/currency constraint: Document, source and historical calculation are immutable' USING ERRCODE='23514';END IF;
  IF OLD."voidedAt" IS NULL AND NEW."voidedAt" IS NOT NULL THEN
   PERFORM accounting_cash_actor(NEW."voidedById",NEW."voidedByName",true);
   IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 OR EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE "documentId"=OLD.id AND status='posted' AND "reversalDate" IS NULL) THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse all posted actions before canceling document' USING ERRCODE='23514';END IF;NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSIF ROW(NEW."voidedAt",NEW."voidedById",NEW."voidedByName",NEW."voidReason") IS DISTINCT FROM ROW(OLD."voidedAt",OLD."voidedById",OLD."voidedByName",OLD."voidReason") OR NEW."lockVersion"<>OLD."lockVersion"+1 THEN RAISE EXCEPTION 'Tax/currency constraint: Invalid document revision/cancellation' USING ERRCODE='23514';END IF;
  RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName");
 IF NEW."voidedAt" IS NOT NULL OR NEW."voidedById" IS NOT NULL OR NEW."voidedByName" IS NOT NULL OR NEW."voidReason" IS NOT NULL OR length(btrim(NEW.evidence)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Tax/currency constraint: New reviewed active document required' USING ERRCODE='23514';END IF;
 payload:=jsonb_build_object('mode',NEW.mode,'kind',NEW.kind,'source',CASE WHEN NEW.mode='adopt' THEN jsonb_build_object('type',NEW."sourceType",'id',NEW."sourceId") ELSE NEW."sourceSnapshot"-ARRAY['originalDocumentId','originalWorkflowId','returnFingerprint','returnOrder'] END,'originalId',NEW."originalId",'currencyCode',NEW."currencyCode",'exchangeRateId',NEW."exchangeRateId",'taxRateId',NEW."taxRateId",'taxMode',NEW."taxMode",'recoverablePpm',NEW."recoverablePpm",'foreignAmount',NEW."foreignAmount",'resultAccountId',NEW."resultAccountId");
 prepared:=tc_prepare(payload);
 IF (to_jsonb(NEW)-ARRAY['id','createdById','createdByName','createdAt','lockVersion','evidence','voidedAt','voidedById','voidedByName','voidReason']-'foreignAmount') IS DISTINCT FROM prepared-'foreignAmount' OR NEW."foreignAmount" IS DISTINCT FROM (prepared->>'foreignAmount')::numeric THEN RAISE EXCEPTION 'Tax/currency constraint: Document must equal independently computed historical source/tax/FX snapshot' USING ERRCODE='23514';END IF;
 IF NEW.mode='adopt' THEN
  IF NEW."sourceType" LIKE '%-return' THEN SELECT * INTO original FROM "TaxCurrencyDocument" WHERE id=NEW."originalId";IF NEW."sourceSnapshot"->>'originalJournalId' IS DISTINCT FROM original."sourceJournalId" THEN RAISE EXCEPTION 'Tax/currency constraint: Return note belongs to a different financial original' USING ERRCODE='23514';END IF;END IF;
 ELSE
  IF NEW."sourceSnapshot"-ARRAY['type','reference','date','partyReference','description','originalDocumentId','originalWorkflowId','returnFingerprint','returnOrder']<>'{}'::jsonb THEN RAISE EXCEPTION 'Tax/currency constraint: Unsupported external source fields' USING ERRCODE='23514';END IF;
 END IF;
 INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('tcr-'||md5(random()::text||clock_timestamp()::text),NEW."resultAccountId",'journal','tax-currency-source',NEW.id,NEW."createdById",NEW."createdByName");RETURN NEW;
END $$;
CREATE TRIGGER tc_document_guard BEFORE INSERT OR UPDATE ON "TaxCurrencyDocument" FOR EACH ROW EXECUTE FUNCTION tc_document_guard();
CREATE FUNCTION tc_state(document_id TEXT,as_of DATE DEFAULT '9999-12-31') RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE d "TaxCurrencyDocument"; init BOOLEAN; settled NUMERIC; consumed NUMERIC; delta NUMERIC; realized NUMERIC; unrealized NUMERIC; p INTEGER; fingerprint TEXT;
BEGIN
 SELECT * INTO d FROM "TaxCurrencyDocument" WHERE id=document_id;IF d.id IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Document not found' USING ERRCODE='23514';END IF;p:=(d.calculation->>'precision')::integer;
 SELECT EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE "documentId"=d.id AND kind='recognize' AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of)) INTO init;
 SELECT coalesce(sum((snapshot->>'foreignAmount')::numeric) FILTER(WHERE kind='settle'),0),coalesce(sum((snapshot->>'carrying')::numeric) FILTER(WHERE kind='settle'),0),coalesce(sum((snapshot->>'carryingDelta')::numeric) FILTER(WHERE kind='revalue'),0),coalesce(sum((snapshot->>'fxGain')::numeric) FILTER(WHERE kind='settle'),0),coalesce(sum((snapshot->>'fxGain')::numeric) FILTER(WHERE kind='revalue'),0) INTO settled,consumed,delta,realized,unrealized FROM "TaxCurrencyWorkflow" WHERE "documentId"=d.id AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of);
 SELECT md5(coalesce(string_agg(id||':'||coalesce("reversalDate"::text,''),',' ORDER BY sequence),'')) INTO fingerprint FROM "TaxCurrencyWorkflow" WHERE "documentId"=d.id AND status='posted';
 RETURN jsonb_build_object('recognized',init,'foreignOutstanding',tc_foreign(CASE WHEN init AND d.mode='external' THEN (d.calculation->>'foreignGross')::numeric-settled ELSE 0 END,p),'carryingValue',tc_money(CASE WHEN init AND d.mode='external' THEN (d.calculation->>'baseGross')::numeric-consumed+delta ELSE 0 END),'realizedFX',tc_money(realized),'unrealizedFX',tc_money(unrealized),'fingerprint',fingerprint);
END $$;
CREATE FUNCTION tc_plan(document_id TEXT,action TEXT,input JSONB,posting_date DATE) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE d "TaxCurrencyDocument"; s "TaxCurrencySettings"; code "TaxCode"; rate "ExchangeRate"; state JSONB; src JSONB; components JSONB:='[]'; p INTEGER; side INTEGER; tax_side INTEGER; prior DATE; amount NUMERIC:=0; carry NUMERIC:=0; cash NUMERIC:=0; gain NUMERIC:=0; delta NUMERIC:=0; remaining NUMERIC; rate_value NUMERIC; fx_id TEXT; init TEXT; mapping "CashBankMapping"; q JSONB; taxvalue NUMERIC;
BEGIN
 SELECT * INTO d FROM "TaxCurrencyDocument" WHERE id=document_id;SELECT * INTO s FROM "TaxCurrencySettings" WHERE "companyId"='default';
 IF d.id IS NULL OR d."voidedAt" IS NOT NULL OR s."companyId" IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Active document/settings required' USING ERRCODE='23514';END IF;
 PERFORM accounting_assert_posting_date(posting_date);PERFORM tc_accounts(ARRAY[s."receivableAccountId",s."payableAccountId",s."gainAccountId",s."lossAccountId"],ARRAY['asset','liability','income','expense']);
 SELECT c.* INTO code FROM "TaxCode" c JOIN "TaxRate" t ON t."taxCodeId"=c.id WHERE t.id=d."taxRateId";PERFORM tc_accounts(ARRAY[code."outputAccountId",code."inputAccountId"],ARRAY['liability','asset']);PERFORM accounting_assert_ledger_account(d."resultAccountId");
 state:=tc_state(d.id);p:=(d.calculation->>'precision')::integer;remaining:=(state->>'foreignOutstanding')::numeric;side:=CASE WHEN d.kind LIKE 'sale%' THEN 1 ELSE -1 END;IF d."originalId" IS NOT NULL THEN side:=-side;END IF;tax_side:=CASE WHEN d."originalId" IS NULL THEN 1 ELSE -1 END;
 SELECT max(greatest(w."postingDate",coalesce(w."reversalDate",w."postingDate"))) INTO prior FROM "TaxCurrencyWorkflow" w JOIN "TaxCurrencyDocument" other ON other.id=w."documentId" WHERE w.status='posted' AND (w."documentId"=d.id OR (action='recognize' AND other."sourceReference"=d."sourceReference") OR (action='recognize' AND d."originalId" IS NOT NULL AND (other.id=d."originalId" OR other."originalId"=d."originalId")));
 IF posting_date<d."sourceDate" OR posting_date<prior OR (d.mode='adopt' AND posting_date<(d."sourceSnapshot"->>'journalDate')::date) THEN RAISE EXCEPTION 'Tax/currency constraint: Tax/carrying events cannot predate source or prior effective history/reversals' USING ERRCODE='23514';END IF;
 IF action='recognize' THEN
  IF input<>'{}'::jsonb OR (state->>'recognized')::boolean THEN RAISE EXCEPTION 'Tax/currency constraint: Recognition already active or invalid payload' USING ERRCODE='23514';END IF;
  IF d."originalId" IS NOT NULL THEN
   SELECT id INTO init FROM "TaxCurrencyWorkflow" WHERE "documentId"=d."originalId" AND kind='recognize' AND status='posted' AND "reversalDate" IS NULL;
   IF (d."sourceSnapshot"->>'returnOrder')::integer IS DISTINCT FROM (SELECT coalesce(max((w.snapshot->>'returnOrder')::integer),0)+1 FROM "TaxCurrencyDocument" other JOIN "TaxCurrencyWorkflow" w ON w."documentId"=other.id AND w.kind='recognize' AND w.status='posted' WHERE other."originalId"=d."originalId") THEN RAISE EXCEPTION 'Tax/currency constraint: Return dependency order changed' USING ERRCODE='23514';END IF;
   IF init IS DISTINCT FROM d."sourceSnapshot"->>'originalWorkflowId' OR d.calculation IS DISTINCT FROM tc_return_calc(d."originalId",d."foreignAmount") OR d."sourceSnapshot"->>'returnFingerprint' IS DISTINCT FROM (SELECT md5(coalesce(string_agg(w.id||':'||coalesce(w."reversalDate"::text,''),',' ORDER BY w.id),'')) FROM "TaxCurrencyDocument" other JOIN "TaxCurrencyWorkflow" w ON w."documentId"=other.id AND w.kind='recognize' AND w.status='posted' WHERE other."originalId"=d."originalId") THEN RAISE EXCEPTION 'Tax/currency constraint: Original/return capacity changed; replace draft document' USING ERRCODE='23514';END IF;
  END IF;
  IF d.mode='adopt' THEN
   src:=tc_source(d."sourceType",d."sourceId");IF src IS DISTINCT FROM d."sourceSnapshot"-ARRAY['originalDocumentId','originalWorkflowId','returnFingerprint','returnOrder'] THEN RAISE EXCEPTION 'Tax/currency constraint: Historical source changed' USING ERRCODE='23514';END IF;
   taxvalue:=CASE WHEN d.kind LIKE 'sale%' THEN (d.calculation->>'baseTax')::numeric ELSE (d.calculation->>'recoverableTax')::numeric END;
   components:=jsonb_build_array(jsonb_build_object('accountId',d."resultAccountId",'signed',(CASE WHEN d.kind LIKE 'sale%' THEN 1 ELSE -1 END*tax_side*taxvalue)::text),jsonb_build_object('accountId',CASE WHEN d.kind LIKE 'sale%' THEN code."outputAccountId" ELSE code."inputAccountId" END,'signed',(CASE WHEN d.kind LIKE 'sale%' THEN -1 ELSE 1 END*tax_side*taxvalue)::text));
  ELSE
   amount:=(d.calculation->>'baseGross')::numeric;taxvalue:=CASE WHEN d.kind LIKE 'sale%' THEN (d.calculation->>'baseTax')::numeric ELSE (d.calculation->>'recoverableTax')::numeric END;
   components:=jsonb_build_array(jsonb_build_object('accountId',CASE WHEN d.kind LIKE 'sale%' THEN s."receivableAccountId" ELSE s."payableAccountId" END,'signed',(side*amount)::text),jsonb_build_object('accountId',d."resultAccountId",'signed',(-side*(amount-taxvalue))::text),jsonb_build_object('accountId',CASE WHEN d.kind LIKE 'sale%' THEN code."outputAccountId" ELSE code."inputAccountId" END,'signed',(-side*taxvalue)::text));
  END IF;
 ELSIF action IN ('settle','revalue') THEN
  IF d.mode<>'external' OR NOT (state->>'recognized')::boolean OR remaining<=0 THEN RAISE EXCEPTION 'Tax/currency constraint: Foreign open balance required; never settle an adopted paid source again' USING ERRCODE='23514';END IF;
  fx_id:=input->>'exchangeRateId';
  IF d."currencyCode"='LYD' THEN IF fx_id IS NOT NULL THEN RAISE EXCEPTION 'Tax/currency constraint: LYD rate is fixed at one' USING ERRCODE='23514';END IF;rate_value:=1;
  ELSE SELECT * INTO rate FROM "ExchangeRate" WHERE id=fx_id AND "currencyCode"=d."currencyCode" AND date<=posting_date;IF rate.id IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Valid explicit settlement/revaluation rate required' USING ERRCODE='23514';END IF;rate_value:=rate.rate;END IF;
  IF action='settle' THEN
   IF input-ARRAY['foreignAmount','exchangeRateId','mappingId','paymentReference']<>'{}'::jsonb OR input->>'foreignAmount' IS NULL OR input->>'foreignAmount' !~ '^[0-9]{1,12}(\.[0-9]{1,6})?$' OR (input->>'foreignAmount')::numeric<=0 OR (input->>'foreignAmount')::numeric<>trunc((input->>'foreignAmount')::numeric,p) OR (input->>'foreignAmount')::numeric>remaining OR input->>'paymentReference' IS NULL OR input->>'paymentReference' !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR tc_known_reference(input->>'paymentReference') THEN RAISE EXCEPTION 'Tax/currency constraint: Exact remaining amount and new canonical payment reference required' USING ERRCODE='23514';END IF;
   amount:=(input->>'foreignAmount')::numeric;carry:=CASE WHEN amount=remaining THEN (state->>'carryingValue')::numeric ELSE div((state->>'carryingValue')::numeric*1000*amount*power(10::numeric,p),remaining*power(10::numeric,p))/1000 END;cash:=tc_base(amount,p,rate_value);
   IF cash<=0 THEN RAISE EXCEPTION 'Tax/currency constraint: Settlement must represent at least one base minor unit' USING ERRCODE='23514';END IF;
   SELECT m.* INTO mapping FROM "CashBankMapping" m JOIN "BankAccount" b ON b.id=m."bankAccountId" AND b.active WHERE m.id=input->>'mappingId';IF mapping.id IS NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Active base-currency bank mapping required' USING ERRCODE='23514';END IF;
   gain:=side*(cash-carry);components:=jsonb_build_array(jsonb_build_object('accountId',mapping."ledgerAccountId",'signed',(side*cash)::text),jsonb_build_object('accountId',CASE WHEN d.kind LIKE 'sale%' THEN s."receivableAccountId" ELSE s."payableAccountId" END,'signed',(-side*carry)::text),jsonb_build_object('accountId',CASE WHEN gain>=0 THEN s."gainAccountId" ELSE s."lossAccountId" END,'signed',(-gain)::text));
  ELSE
   IF input-'exchangeRateId'<>'{}'::jsonb OR d."currencyCode"='LYD' THEN RAISE EXCEPTION 'Tax/currency constraint: Explicit foreign revaluation rate only' USING ERRCODE='23514';END IF;
   delta:=tc_base(remaining,p,rate_value)-(state->>'carryingValue')::numeric;gain:=side*delta;
   components:=jsonb_build_array(jsonb_build_object('accountId',CASE WHEN d.kind LIKE 'sale%' THEN s."receivableAccountId" ELSE s."payableAccountId" END,'signed',(side*delta)::text),jsonb_build_object('accountId',CASE WHEN gain>=0 THEN s."gainAccountId" ELSE s."lossAccountId" END,'signed',(-gain)::text));
  END IF;
 ELSE RAISE EXCEPTION 'Tax/currency constraint: Invalid action' USING ERRCODE='23514';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('accountId',e->>'accountId','signed',tc_money((e->>'signed')::numeric))),'[]'::jsonb) INTO components FROM jsonb_array_elements(components) e;
 RETURN jsonb_build_object('returnOrder',coalesce((d."sourceSnapshot"->>'returnOrder')::integer,0),'documentId',d.id,'kind',action,'state',state,'foreignAmount',tc_foreign(amount,p),'carrying',tc_money(carry),'carryingDelta',tc_money(delta),'cashBase',tc_money(cash),'fxGain',tc_money(gain),'rate',CASE WHEN rate_value IS NOT NULL THEN rate_value::numeric(24,12)::text ELSE d.calculation->>'rate' END,'exchangeRateId',coalesce(fx_id,d."exchangeRateId"),'components',components);
END $$;
CREATE FUNCTION tc_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE computed JSONB; header "JournalEntry"; reversed "JournalEntry"; latest INTEGER; d "TaxCurrencyDocument"; has_value BOOLEAN;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided') OR (TG_OP='UPDATE' AND NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate"));
 PERFORM er_lock();UPDATE "TaxCurrencySettings" SET "lockVersion"="lockVersion"+1 WHERE "companyId"='default';
 UPDATE "TaxCurrencyDocument" SET "lockVersion"="lockVersion"+1 WHERE id=NEW."documentId";
 IF NEW.kind NOT IN ('recognize','settle','revalue') OR NEW.reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Tax/currency constraint: Invalid workflow kind/reference' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL OR NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Unapproved draft required' USING ERRCODE='23514';END IF;NEW.revision:=1;
 ELSE
  IF to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] THEN RAISE EXCEPTION 'Tax/currency constraint: Workflow evidence is immutable' USING ERRCODE='23514';END IF;
  IF NOT (OLD.status='draft' AND NEW.status='approved') AND ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Tax/currency constraint: Approval is immutable' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById"=NEW."createdById" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Tax/currency constraint: Independent Admin approval and reason required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);SELECT coalesce(max(sequence),0)+1 INTO NEW.sequence FROM "TaxCurrencyWorkflow" WHERE "documentId"=NEW."documentId";
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Tax/currency constraint: Void reason required' USING ERRCODE='23514';END IF;
  ELSIF OLD.status='posted' AND NEW.status='posted' AND OLD."reversalDate" IS NULL AND NEW."reversalDate" IS NOT NULL THEN
   IF NEW."reversedById" IS DISTINCT FROM NEW."updatedById" OR NEW."reversedByName" IS DISTINCT FROM NEW."updatedByName" OR length(btrim(coalesce(NEW."reversalReason",''))) NOT BETWEEN 1 AND 2000 OR NEW."journalEntryId" IS DISTINCT FROM OLD."journalEntryId" OR NEW.sequence IS DISTINCT FROM OLD.sequence OR NEW."voidReason" IS DISTINCT FROM OLD."voidReason" THEN RAISE EXCEPTION 'Tax/currency constraint: Controlled reversal preserves posted evidence' USING ERRCODE='23514';END IF;
   PERFORM accounting_assert_posting_date(NEW."reversalDate");SELECT max(sequence) INTO latest FROM "TaxCurrencyWorkflow" WHERE "documentId"=NEW."documentId" AND status='posted' AND "reversalDate" IS NULL;
   IF latest<>OLD.sequence OR EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE "documentId"=NEW."documentId" AND status='posted' AND greatest("postingDate",coalesce("reversalDate","postingDate"))>NEW."reversalDate") THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse latest active event first without backdating' USING ERRCODE='23514';END IF;
   IF OLD.kind='recognize' AND EXISTS(SELECT 1 FROM "TaxCurrencyDocument" current_doc JOIN "TaxCurrencyDocument" sibling ON sibling."originalId"=current_doc."originalId" AND sibling.id<>current_doc.id JOIN "TaxCurrencyWorkflow" w ON w."documentId"=sibling.id AND w.kind='recognize' AND w.status='posted' WHERE current_doc.id=OLD."documentId" AND (w.snapshot->>'returnOrder')::integer>(OLD.snapshot->>'returnOrder')::integer AND (w."reversalDate" IS NULL OR w."reversalDate">NEW."reversalDate")) THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse dependent later returns first' USING ERRCODE='23514';END IF;
   IF OLD.kind='recognize' AND EXISTS(SELECT 1 FROM "TaxCurrencyDocument" child JOIN "TaxCurrencyWorkflow" w ON w."documentId"=child.id WHERE child."originalId"=OLD."documentId" AND w.status='posted' AND (w."reversalDate" IS NULL OR w."reversalDate">NEW."reversalDate")) THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse related return/credit accounting first' USING ERRCODE='23514';END IF;
   IF OLD."journalEntryId" IS NOT NULL THEN
    SELECT * INTO reversed FROM "JournalEntry" WHERE id=NEW."reversalJournalId";
    IF reversed.status IS DISTINCT FROM 'posted' OR reversed."originalJournalId" IS DISTINCT FROM OLD."journalEntryId" OR reversed."postingDate" IS DISTINCT FROM NEW."reversalDate" OR reversed."postedById" IS DISTINCT FROM NEW."updatedById" OR reversed."reversalReason" IS DISTINCT FROM NEW."reversalReason" THEN RAISE EXCEPTION 'Tax/currency constraint: Exact AC03 reversal required' USING ERRCODE='23514';END IF;
   ELSIF NEW."reversalJournalId" IS NOT NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Zero-value event cannot invent reversal journal' USING ERRCODE='23514';END IF;
   NEW."reversedAt":=CURRENT_TIMESTAMP;NEW.revision:=OLD.revision+1;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
  ELSE RAISE EXCEPTION 'Tax/currency constraint: Invalid or immutable state transition' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR (NEW.status<>'posted' AND (NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL)) OR (NEW.status<>'voided' AND NEW."voidReason" IS NOT NULL) THEN RAISE EXCEPTION 'Tax/currency constraint: Unexpected posting/reversal/void metadata' USING ERRCODE='23514';END IF;
 IF NEW.status<>'voided' THEN computed:=tc_plan(NEW."documentId",NEW.kind,NEW.payload,NEW."postingDate");IF NEW.snapshot IS DISTINCT FROM computed THEN RAISE EXCEPTION 'Tax/currency constraint: Approved source or available balance changed; replace unposted draft' USING ERRCODE='23514';END IF;END IF;
 IF NEW.status='posted' THEN
  SELECT EXISTS(SELECT 1 FROM jsonb_to_recordset(NEW.snapshot->'components') p("accountId" TEXT,signed TEXT) GROUP BY "accountId" HAVING sum(signed::numeric)<>0) INTO has_value;
  IF has_value THEN
   SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
   IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate" IS DISTINCT FROM NEW."postingDate" OR header."sourceType" IS DISTINCT FROM 'tc-'||NEW.kind OR header."sourceId" IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'workflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'documentId' IS DISTINCT FROM NEW."documentId" OR header."sourceSnapshot"->>'planHash' IS DISTINCT FROM encode(sha256(convert_to(NEW.snapshot::text,'UTF8')),'hex') OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Tax/currency constraint: Exact approved historical journal plan required' USING ERRCODE='23514';END IF;
   IF EXISTS((SELECT p."accountId",sum(p.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') p("accountId" TEXT,signed TEXT) GROUP BY p."accountId" HAVING sum(p.signed::numeric)<>0 EXCEPT ALL SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId") UNION ALL (SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId" EXCEPT ALL SELECT p."accountId",sum(p.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') p("accountId" TEXT,signed TEXT) GROUP BY p."accountId" HAVING sum(p.signed::numeric)<>0)) THEN RAISE EXCEPTION 'Tax/currency constraint: Journal amounts differ from frozen tax/FX plan' USING ERRCODE='23514';END IF;
  ELSIF NEW."journalEntryId" IS NOT NULL THEN RAISE EXCEPTION 'Tax/currency constraint: Zero plan must not invent journal' USING ERRCODE='23514';END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER tc_workflow_guard BEFORE INSERT OR UPDATE ON "TaxCurrencyWorkflow" FOR EACH ROW EXECUTE FUNCTION tc_workflow_guard();
CREATE TRIGGER er_workflow_no_delete BEFORE DELETE ON "TaxCurrencyWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION tc_nested() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Tax/currency constraint: Only database-generated audit/claim evidence allowed' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
CREATE FUNCTION tc_workflow_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='posted' AND NEW.kind='settle' THEN INSERT INTO "TaxCurrencySettlementClaim"(reference,"workflowId") VALUES(NEW.payload->>'paymentReference',NEW.id);END IF;
 INSERT INTO "TaxCurrencyEvent"(id,"documentId","workflowId",action,"actorId","actorName",reason,snapshot) VALUES('tce-'||md5(random()::text||clock_timestamp()::text),NEW."documentId",NEW.id,CASE WHEN TG_OP='INSERT' THEN 'draft' WHEN NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate" THEN 'reverse' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."reversalReason",NEW."voidReason",NEW."approvalReason",NEW.reference),to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER tc_workflow_after AFTER INSERT OR UPDATE ON "TaxCurrencyWorkflow" FOR EACH ROW EXECUTE FUNCTION tc_workflow_after();
CREATE FUNCTION tc_document_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW."voidedAt" IS DISTINCT FROM OLD."voidedAt" THEN INSERT INTO "TaxCurrencyEvent"(id,"documentId",action,"actorId","actorName",reason,snapshot) VALUES('tce-'||md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'document' ELSE 'cancel-document' END,coalesce(NEW."voidedById",NEW."createdById"),coalesce(NEW."voidedByName",NEW."createdByName"),coalesce(NEW."voidReason",NEW.evidence),to_jsonb(NEW));END IF;RETURN NEW;
END $$;
CREATE TRIGGER tc_document_after AFTER INSERT OR UPDATE ON "TaxCurrencyDocument" FOR EACH ROW EXECUTE FUNCTION tc_document_after();
CREATE TRIGGER tc_event_insert BEFORE INSERT ON "TaxCurrencyEvent" FOR EACH ROW EXECUTE FUNCTION tc_nested();
CREATE TRIGGER tc_event_immutable BEFORE UPDATE OR DELETE ON "TaxCurrencyEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_claim_insert BEFORE INSERT ON "TaxCurrencySettlementClaim" FOR EACH ROW EXECUTE FUNCTION tc_nested();
CREATE TRIGGER tc_claim_immutable BEFORE UPDATE OR DELETE ON "TaxCurrencySettlementClaim" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION tc_journal_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF EXISTS(SELECT 1 FROM "TaxCurrencySettings") THEN PERFORM er_lock();END IF;RETURN NEW;END $$;
CREATE TRIGGER a_tc_journal_lock BEFORE INSERT OR UPDATE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION tc_journal_lock();
CREATE FUNCTION tc_journal_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j "JournalEntry"; owned "TaxCurrencyWorkflow"; refs TEXT[]; ref TEXT; ids TEXT[];
BEGIN
 SELECT * INTO j FROM "JournalEntry" WHERE id=NEW.id;IF j.status<>'posted' OR NOT EXISTS(SELECT 1 FROM "TaxCurrencySettings") THEN RETURN NEW;END IF;PERFORM er_lock();
 IF j."sourceType" LIKE 'tc-%' THEN
  SELECT * INTO owned FROM "TaxCurrencyWorkflow" WHERE id=j."sourceId";IF owned.status IS DISTINCT FROM 'posted' OR owned."journalEntryId" IS DISTINCT FROM j.id THEN RAISE EXCEPTION 'Tax/currency constraint: Managed journal must commit with tax/FX workflow' USING ERRCODE='23514';END IF;
 END IF;
 IF j."originalJournalId" IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE "journalEntryId"=j."originalJournalId" AND ("reversalJournalId" IS DISTINCT FROM j.id OR "reversalDate" IS DISTINCT FROM j."postingDate")) OR EXISTS(SELECT 1 FROM "TaxCurrencyDocument" d JOIN "TaxCurrencyWorkflow" w ON w."documentId"=d.id AND w.kind='recognize' AND w.status='posted' WHERE d.mode='adopt' AND j."originalJournalId" IN (d."sourceJournalId",d."sourceSnapshot"->>'discountJournalId') AND (w."reversalDate" IS NULL OR w."reversalDate">j."postingDate")) THEN RAISE EXCEPTION 'Tax/currency constraint: Reverse dependent tax/FX accounting before source journal' USING ERRCODE='23514';END IF;
 END IF;
 SELECT ARRAY["receivableAccountId","payableAccountId","gainAccountId","lossAccountId"] INTO ids FROM "TaxCurrencySettings" WHERE "companyId"='default';SELECT ids||coalesce(array_agg(x.id),ARRAY[]::text[]) INTO ids FROM "TaxCode" c CROSS JOIN LATERAL unnest(ARRAY[c."outputAccountId",c."inputAccountId"]) x(id);
 IF EXISTS(SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=j.id AND "accountId"=ANY(ids)) AND NOT EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE status='posted' AND ("journalEntryId"=j.id OR "reversalJournalId"=j.id)) THEN RAISE EXCEPTION 'Tax/currency constraint: Tax/FX/control accounts require reviewed subledger evidence' USING ERRCODE='23514';END IF;
 IF coalesce(j."sourceType",'') NOT LIKE 'tc-%' AND j."originalJournalId" IS NULL THEN
  refs:=ARRAY[upper(j."sourceId"),upper(j."sourceSnapshot"->>'reference')];
  IF j."sourceType"='expense' THEN refs:=refs||ARRAY[(SELECT upper("expenseNumber") FROM "Expense" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='sale' THEN refs:=refs||ARRAY[(SELECT upper("invoiceNumber") FROM "Sale" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='purchase' THEN refs:=refs||ARRAY[(SELECT upper("invoiceNumber") FROM "Purchase" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='customer-payment' THEN refs:=refs||ARRAY[(SELECT upper("receiptNumber") FROM "CustomerPayment" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='supplier-payment' THEN refs:=refs||ARRAY[(SELECT upper("voucherNumber") FROM "SupplierPayment" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='internal-transfer' THEN refs:=refs||ARRAY[(SELECT upper("transferNumber") FROM "InternalTransfer" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='salary-payment' THEN refs:=refs||coalesce((SELECT array_agg(upper(x.ref)) FROM "SalaryPayment" s JOIN "Expense" e ON e.id=s."expenseId" OR (s.date=e.date AND s."netPaidAmount"=e.amount AND s."paidFromAccountId"=e."paidFromAccountId" AND lower(regexp_replace(btrim('Salary payment for '||s."employeeName"||' '||s.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(e.description),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g')))) CROSS JOIN LATERAL unnest(ARRAY[e.id,e."expenseNumber"]) x(ref) WHERE s.id=j."sourceId"),ARRAY[]::text[]);END IF;
  FOREACH ref IN ARRAY refs LOOP
   IF tc_reference_busy(ref,j."postingDate") THEN RAISE EXCEPTION 'Tax/currency constraint: Source/payment already claimed by tax/foreign-currency accounting' USING ERRCODE='23514';END IF;
  END LOOP;
 END IF;RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER tc_journal_commit AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION tc_journal_commit();
CREATE FUNCTION tc_reference_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind<>'journal' AND NEW."sourceType"<>'tax-currency' THEN
  PERFORM accounting_lock_chart();IF EXISTS(SELECT 1 FROM "TaxCurrencySettings" WHERE NEW."accountId" IN ("receivableAccountId","payableAccountId","gainAccountId","lossAccountId")) OR EXISTS(SELECT 1 FROM "TaxCode" WHERE NEW."accountId" IN ("outputAccountId","inputAccountId")) OR EXISTS(SELECT 1 FROM "TaxCurrencyDocument" WHERE mode='external' AND "resultAccountId"=NEW."accountId") THEN RAISE EXCEPTION 'Tax/currency constraint: Account role already belongs to tax/foreign currency accounting' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER tc_reference_role BEFORE INSERT ON "LedgerAccountReference" FOR EACH ROW EXECUTE FUNCTION tc_reference_role();
CREATE FUNCTION tc_source_owned(source_kind TEXT,operation_id TEXT,event_date DATE DEFAULT '9999-12-31') RETURNS BOOLEAN LANGUAGE sql AS $$
 SELECT EXISTS(SELECT 1 FROM "TaxCurrencyDocument" d WHERE d.mode='adopt' AND (d."sourceType"=source_kind OR d."sourceType"=source_kind||'-return') AND d."sourceSnapshot"->>'operationId'=operation_id AND (d."voidedAt" IS NULL OR EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" w WHERE w."documentId"=d.id AND w.status='posted' AND greatest(w."postingDate",coalesce(w."reversalDate",w."postingDate"))>event_date)))
$$;
CREATE FUNCTION tc_reference_busy(ref TEXT,event_date DATE) RETURNS BOOLEAN LANGUAGE sql AS $$
 SELECT EXISTS(SELECT 1 FROM "TaxCurrencySettlementClaim" WHERE reference=ref) OR EXISTS(SELECT 1 FROM "TaxCurrencyDocument" d WHERE d."sourceReference"=ref AND (d."voidedAt" IS NULL OR EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" w WHERE w."documentId"=d.id AND w.status='posted' AND greatest(w."postingDate",coalesce(w."reversalDate",w."postingDate"))>event_date)))
$$;
CREATE FUNCTION tc_other_owner_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE op TEXT; d "ExpenseRevenueDocument"; asset "FixedAsset";
BEGIN
 PERFORM er_lock();IF NOT EXISTS(SELECT 1 FROM "TaxCurrencyDocument") THEN RETURN NEW;END IF;
 -- Canceling an unposted proposal cannot claim a source or change carrying value.
 -- Existing module lifecycle guards still validate actor, revision and immutable data.
 IF TG_OP='UPDATE' AND to_jsonb(NEW)->>'status'='voided' AND to_jsonb(OLD)->>'status' IN ('draft','approved') THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='InventoryAccountingWorkflow' THEN
  IF NEW.kind='receipt' AND tc_source_owned('purchase',NEW.payload->>'purchaseId',NEW."postingDate") OR (NEW.kind='opening' AND EXISTS(SELECT 1 FROM "TaxCurrencyDocument" t WHERE t.mode='adopt' AND t."sourceType" LIKE 'purchase%' AND NEW.snapshot->'source'->'coveredPurchases' ? (t."sourceSnapshot"->>'operationId') AND tc_source_owned('purchase',t."sourceSnapshot"->>'operationId',NEW."postingDate"))) THEN RAISE EXCEPTION 'Tax/currency constraint: Inventory source has reviewed tax carrying value; do not capitalize gross again' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='FixedAsset' THEN
  SELECT "purchaseId" INTO op FROM "PurchaseAccountingWorkflow" WHERE id=NEW."purchaseWorkflowId";IF tc_source_owned('purchase',op,NEW."inServiceDate") THEN RAISE EXCEPTION 'Tax/currency constraint: Tax-reclassified acquisition requires explicit asset cost review' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='FixedAssetWorkflow' THEN
  SELECT * INTO asset FROM "FixedAsset" WHERE id=NEW."assetId";SELECT "purchaseId" INTO op FROM "PurchaseAccountingWorkflow" WHERE id=asset."purchaseWorkflowId";
  IF NEW.kind='capitalize' AND tc_source_owned('purchase',op,NEW."postingDate") THEN RAISE EXCEPTION 'Tax/currency constraint: Gross asset capitalization would duplicate recoverable tax' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='ExpenseRevenueDocument' THEN
  IF NEW.mode<>'paid-expense' AND tc_reference_busy(NEW."sourceReference",NEW."sourceDate") OR (NEW.mode='paid-expense' AND tc_source_owned('expense',NEW."sourceSnapshot"->>'expenseId',NEW."sourceDate")) THEN RAISE EXCEPTION 'Tax/currency constraint: Source belongs to tax/currency accounting' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO d FROM "ExpenseRevenueDocument" WHERE id=NEW."documentId";
  IF (d.mode='paid-expense' AND tc_source_owned('expense',d."sourceSnapshot"->>'expenseId',NEW."postingDate")) OR (d.mode<>'paid-expense' AND tc_reference_busy(d."sourceReference",NEW."postingDate")) OR (NEW.payload ? 'paymentReference' AND tc_reference_busy(NEW.payload->>'paymentReference',NEW."postingDate")) THEN RAISE EXCEPTION 'Tax/currency constraint: Source/payment ownership conflicts with tax history' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER tc_inventory_owner BEFORE INSERT OR UPDATE ON "InventoryAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION tc_other_owner_guard();
CREATE TRIGGER tc_asset_owner BEFORE INSERT ON "FixedAsset" FOR EACH ROW EXECUTE FUNCTION tc_other_owner_guard();
CREATE TRIGGER tc_asset_workflow_owner BEFORE INSERT OR UPDATE ON "FixedAssetWorkflow" FOR EACH ROW EXECUTE FUNCTION tc_other_owner_guard();
CREATE TRIGGER tc_er_document_owner BEFORE INSERT ON "ExpenseRevenueDocument" FOR EACH ROW EXECUTE FUNCTION tc_other_owner_guard();
CREATE TRIGGER tc_er_workflow_owner BEFORE INSERT OR UPDATE ON "ExpenseRevenueWorkflow" FOR EACH ROW EXECUTE FUNCTION tc_other_owner_guard();
CREATE FUNCTION tc_operational_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE oldrow JSONB;newrow JSONB; op TEXT; owned BOOLEAN;
BEGIN
 PERFORM er_lock();
 IF NOT EXISTS(SELECT 1 FROM "TaxCurrencyDocument" WHERE mode='adopt' AND "voidedAt" IS NULL) THEN RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;END IF;
 oldrow:=CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;newrow:=CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
 IF TG_TABLE_NAME='SaleItem' THEN
  op:=coalesce(oldrow->>'saleId',newrow->>'saleId');owned:=tc_source_owned('sale',op) OR tc_source_owned('sale',newrow->>'saleId');
  IF owned AND (TG_OP<>'UPDATE' OR oldrow-ARRAY['sortOrder','createdAt','updatedAt'] IS DISTINCT FROM newrow-ARRAY['sortOrder','createdAt','updatedAt']) THEN RAISE EXCEPTION 'Tax/currency constraint: Tax source invoice lines are immutable' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='Sale' THEN
  IF tc_source_owned('sale',oldrow->>'id') AND (TG_OP='DELETE' OR (SELECT jsonb_object_agg(k,oldrow->k) FROM unnest(ARRAY['id','invoiceNumber','date','dueDate','customerId','total']) k) IS DISTINCT FROM (SELECT jsonb_object_agg(k,newrow->k) FROM unnest(ARRAY['id','invoiceNumber','date','dueDate','customerId','total']) k)) THEN RAISE EXCEPTION 'Tax/currency constraint: Tax source sale identity/totals are immutable' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='Purchase' THEN
  IF tc_source_owned('purchase',oldrow->>'id') AND (TG_OP='DELETE' OR oldrow-ARRAY['sortOrder','updatedAt','paidAmount','remainingBalance','paymentStatus','bankAccountId'] IS DISTINCT FROM newrow-ARRAY['sortOrder','updatedAt','paidAmount','remainingBalance','paymentStatus','bankAccountId']) THEN RAISE EXCEPTION 'Tax/currency constraint: Tax acquisition evidence is immutable' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='Expense' THEN
  IF tc_source_owned('expense',oldrow->>'id') AND (TG_OP='DELETE' OR oldrow-ARRAY['sortOrder','updatedAt','createdById','createdByName','createdAt','attachmentName','method','paidFromAccountName'] IS DISTINCT FROM newrow-ARRAY['sortOrder','updatedAt','createdById','createdByName','createdAt','attachmentName','method','paidFromAccountName']) THEN RAISE EXCEPTION 'Tax/currency constraint: Paid tax source is immutable' USING ERRCODE='23514';END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM "Expense" e WHERE tc_source_owned('expense',e.id) AND (NEW."expenseId"=e.id OR (NEW.date=e.date AND NEW."netPaidAmount"=e.amount AND NEW."paidFromAccountId"=e."paidFromAccountId" AND lower(regexp_replace(btrim('Salary payment for '||NEW."employeeName"||' '||NEW.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(e.description),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g')))))) THEN RAISE EXCEPTION 'Tax/currency constraint: Payroll cannot claim an already tax-attributed expense' USING ERRCODE='23514';END IF;
 END IF;RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tc_sale_source BEFORE UPDATE OR DELETE ON "Sale" FOR EACH ROW EXECUTE FUNCTION tc_operational_guard();
CREATE TRIGGER tc_sale_item_source BEFORE INSERT OR UPDATE OR DELETE ON "SaleItem" FOR EACH ROW EXECUTE FUNCTION tc_operational_guard();
CREATE TRIGGER tc_purchase_source BEFORE UPDATE OR DELETE ON "Purchase" FOR EACH ROW EXECUTE FUNCTION tc_operational_guard();
CREATE TRIGGER tc_expense_source BEFORE UPDATE OR DELETE ON "Expense" FOR EACH ROW EXECUTE FUNCTION tc_operational_guard();
CREATE TRIGGER tc_salary_source BEFORE INSERT OR UPDATE ON "SalaryPayment" FOR EACH ROW EXECUTE FUNCTION tc_operational_guard();
CREATE FUNCTION tc_external_credit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE op TEXT;
BEGIN
 PERFORM er_lock();
 IF TG_TABLE_NAME='PayableAllocationEvent' THEN
  SELECT d."sourceId" INTO op FROM "PayableDocument" d JOIN "PayableDocument" c ON c.id=NEW."paymentId" AND c.kind IN ('debit-note','debit-adjustment') WHERE d.id=NEW."invoiceId" AND d."sourceType"='purchase' AND NOT EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" w WHERE c."journalEntryId" IN (w."journalEntryId",w."discountJournalEntryId") OR EXISTS(SELECT 1 FROM "JournalEntry" j WHERE j.id=c."journalEntryId" AND j."sourceSnapshot"->>'purchaseWorkflowId'=w.id AND j."sourceType"=w."sourceType" AND j."sourceId"=w."sourceId" AND w."purchaseId"=d."sourceId" AND w.kind IN ('return','debit-note') AND w.status IN ('approved','posted')));
  IF op IS NOT NULL AND tc_source_owned('purchase',op,NEW.date) THEN RAISE EXCEPTION 'Tax/currency constraint: Use a linked approved purchase return for tax source concessions' USING ERRCODE='23514';END IF;
 ELSE
  SELECT d."sourceId" INTO op FROM "ReceivableDocument" d JOIN "ReceivableDocument" c ON c.id=NEW."creditId" AND c.kind IN ('credit-note','credit-adjustment') WHERE d.id=NEW."debitId" AND d."sourceType"='sale' AND NOT EXISTS(SELECT 1 FROM "SalesAccountingWorkflow" w WHERE c."journalEntryId" IN (w."journalEntryId",w."discountJournalEntryId") OR EXISTS(SELECT 1 FROM "JournalEntry" j WHERE j.id=c."journalEntryId" AND j."sourceSnapshot"->>'salesWorkflowId'=w.id AND j."sourceType"=w."sourceType" AND j."sourceId"=w."sourceId" AND w."saleId"=d."sourceId" AND w.kind IN ('return','credit-note') AND w.status IN ('approved','posted')));
  IF op IS NOT NULL AND tc_source_owned('sale',op,NEW.date) THEN RAISE EXCEPTION 'Tax/currency constraint: Use a linked approved sales return for tax source concessions' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER tc_ap_credit BEFORE INSERT ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION tc_external_credit_guard();
CREATE TRIGGER tc_ar_credit BEFORE INSERT ON "ReceivableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION tc_external_credit_guard();
CREATE TRIGGER tc_taxcurrencysettings_no_delete BEFORE DELETE ON "TaxCurrencySettings" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_currencydefinition_no_delete BEFORE DELETE ON "CurrencyDefinition" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_exchangerate_no_delete BEFORE DELETE ON "ExchangeRate" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcode_no_delete BEFORE DELETE ON "TaxCode" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxrate_no_delete BEFORE DELETE ON "TaxRate" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencydocument_no_delete BEFORE DELETE ON "TaxCurrencyDocument" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencyworkflow_no_delete BEFORE DELETE ON "TaxCurrencyWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencysettings_no_truncate BEFORE TRUNCATE ON "TaxCurrencySettings" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_currencydefinition_no_truncate BEFORE TRUNCATE ON "CurrencyDefinition" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_exchangerate_no_truncate BEFORE TRUNCATE ON "ExchangeRate" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcode_no_truncate BEFORE TRUNCATE ON "TaxCode" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxrate_no_truncate BEFORE TRUNCATE ON "TaxRate" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencydocument_no_truncate BEFORE TRUNCATE ON "TaxCurrencyDocument" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencyworkflow_no_truncate BEFORE TRUNCATE ON "TaxCurrencyWorkflow" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencysettlementclaim_no_truncate BEFORE TRUNCATE ON "TaxCurrencySettlementClaim" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_taxcurrencyevent_no_truncate BEFORE TRUNCATE ON "TaxCurrencyEvent" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER tc_legacy_ar_credit BEFORE INSERT ON "ReceivableAllocation" FOR EACH ROW EXECUTE FUNCTION tc_external_credit_guard();
