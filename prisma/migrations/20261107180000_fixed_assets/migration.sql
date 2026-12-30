-- CreateTable
CREATE TABLE "FixedAssetCategory" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "costAccountId" TEXT NOT NULL,
    "accumulatedAccountId" TEXT NOT NULL,
    "expenseAccountId" TEXT NOT NULL,
    "gainAccountId" TEXT NOT NULL,
    "lossAccountId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FixedAssetCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAsset" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "purchaseWorkflowId" TEXT NOT NULL,
    "cost" DECIMAL(14,3) NOT NULL,
    "residualValue" DECIMAL(14,3) NOT NULL,
    "usefulLifeMonths" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "annualRateBps" INTEGER,
    "convention" TEXT NOT NULL,
    "inServiceDate" DATE NOT NULL,
    "location" TEXT NOT NULL,
    "custodianReference" TEXT NOT NULL,
    "sourceSnapshot" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FixedAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAssetSchedule" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "dueDate" DATE NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "closingValue" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "FixedAssetSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAssetWorkflow" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "postingDate" DATE NOT NULL,
    "payload" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "sequence" INTEGER,
    "journalEntryId" TEXT,
    "reversedAt" TIMESTAMP(3),
    "reversalDate" DATE,
    "reversalJournalId" TEXT,
    "reversalReason" TEXT,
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

    CONSTRAINT "FixedAssetWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAssetEvent" (
    "id" TEXT NOT NULL,
    "assetId" TEXT,
    "categoryId" TEXT,
    "workflowId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FixedAssetEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetCategory_code_key" ON "FixedAssetCategory"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAsset_code_key" ON "FixedAsset"("code");

-- CreateIndex
CREATE INDEX "FixedAsset_purchaseWorkflowId_idx" ON "FixedAsset"("purchaseWorkflowId");

-- CreateIndex
CREATE INDEX "FixedAssetSchedule_assetId_dueDate_idx" ON "FixedAssetSchedule"("assetId", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetSchedule_assetId_number_key" ON "FixedAssetSchedule"("assetId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetWorkflow_journalEntryId_key" ON "FixedAssetWorkflow"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetWorkflow_reversalJournalId_key" ON "FixedAssetWorkflow"("reversalJournalId");

-- CreateIndex
CREATE INDEX "FixedAssetWorkflow_assetId_postingDate_idx" ON "FixedAssetWorkflow"("assetId", "postingDate");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetWorkflow_assetId_sequence_key" ON "FixedAssetWorkflow"("assetId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAssetWorkflow_assetId_kind_reference_key" ON "FixedAssetWorkflow"("assetId", "kind", "reference");

-- CreateIndex
CREATE INDEX "FixedAssetEvent_assetId_at_idx" ON "FixedAssetEvent"("assetId", "at");

-- CreateIndex
CREATE INDEX "FixedAssetEvent_workflowId_at_idx" ON "FixedAssetEvent"("workflowId", "at");

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_costAccountId_fkey" FOREIGN KEY ("costAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_accumulatedAccountId_fkey" FOREIGN KEY ("accumulatedAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_expenseAccountId_fkey" FOREIGN KEY ("expenseAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_gainAccountId_fkey" FOREIGN KEY ("gainAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetCategory" ADD CONSTRAINT "FixedAssetCategory_lossAccountId_fkey" FOREIGN KEY ("lossAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FixedAssetCategory"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_purchaseWorkflowId_fkey" FOREIGN KEY ("purchaseWorkflowId") REFERENCES "PurchaseAccountingWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetSchedule" ADD CONSTRAINT "FixedAssetSchedule_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "FixedAsset"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetWorkflow" ADD CONSTRAINT "FixedAssetWorkflow_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "FixedAsset"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetWorkflow" ADD CONSTRAINT "FixedAssetWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetEvent" ADD CONSTRAINT "FixedAssetEvent_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "FixedAsset"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetEvent" ADD CONSTRAINT "FixedAssetEvent_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FixedAssetCategory"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FixedAssetEvent" ADD CONSTRAINT "FixedAssetEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "FixedAssetWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AC-11 enforcement. No backfill, operational UPDATE, or automatic policy/seed.
CREATE FUNCTION fixed_asset_category_assert(category_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c "FixedAssetCategory"; ids TEXT[]; item RECORD;
BEGIN
 SELECT * INTO c FROM "FixedAssetCategory" WHERE id=category_id;
 IF c.id IS NULL OR NOT c.active THEN RAISE EXCEPTION 'Fixed asset constraint: Active category required' USING ERRCODE='23514';END IF;
 ids:=ARRAY[c."costAccountId",c."accumulatedAccountId",c."expenseAccountId",c."gainAccountId",c."lossAccountId"];
 IF (SELECT count(DISTINCT x) FROM unnest(ids) x)<>5 THEN RAISE EXCEPTION 'Fixed asset constraint: Distinct category accounts required' USING ERRCODE='23514';END IF;
 FOR item IN SELECT * FROM unnest(ids,ARRAY['asset','asset','expense','income','expense']) a(id,type) LOOP
  IF NOT EXISTS(SELECT 1 FROM "LedgerAccount" l WHERE l.id=item.id AND l.type=item.type AND l.active AND l."isPosting" AND NOT EXISTS(SELECT 1 FROM "LedgerAccount" child WHERE child."parentId"=l.id)) THEN RAISE EXCEPTION 'Fixed asset constraint: Active posting account with correct type required' USING ERRCODE='23514';END IF;
 END LOOP;
END $$;
CREATE FUNCTION fixed_asset_category_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT; role_key TEXT;
BEGIN
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);
 NEW.code:=upper(btrim(NEW.code));
 IF NEW.code !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR length(btrim(NEW.name)) NOT BETWEEN 1 AND 200 OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 OR NEW."companyId"<>'default' THEN RAISE EXCEPTION 'Fixed asset constraint: Invalid category identity or approval' USING ERRCODE='23514';END IF;
 FOR role_key,account_id IN SELECT key,value FROM jsonb_each_text(to_jsonb(NEW)) WHERE key LIKE '%AccountId' LOOP
  IF EXISTS(SELECT 1 FROM "FixedAssetCategory" c,jsonb_each_text(to_jsonb(c)) v WHERE v.key LIKE '%AccountId' AND v.value=account_id AND v.key<>role_key) OR EXISTS(SELECT 1 FROM "LedgerAccountReference" WHERE "accountId"=account_id AND "sourceType"<>'fixed-asset-category') THEN RAISE EXCEPTION 'Fixed asset constraint: Category accounts cannot overlap other accounting roles' USING ERRCODE='23514';END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_category_guard BEFORE INSERT ON "FixedAssetCategory" FOR EACH ROW EXECUTE FUNCTION fixed_asset_category_guard();
CREATE FUNCTION fixed_asset_category_after() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 PERFORM fixed_asset_category_assert(NEW.id);
 FOR account_id IN SELECT value FROM jsonb_each_text(to_jsonb(NEW)) WHERE key LIKE '%AccountId' LOOP
  INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('fa-'||md5(random()::text||clock_timestamp()::text),account_id,'mapping','fixed-asset-category',NEW.id,NEW."createdById",NEW."createdByName");
 END LOOP;
 INSERT INTO "FixedAssetEvent"(id,"categoryId",action,"actorId","actorName",reason,snapshot) VALUES('fa-'||md5(random()::text||clock_timestamp()::text),NEW.id,'category',NEW."createdById",NEW."createdByName",NEW.reason,to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_category_after AFTER INSERT ON "FixedAssetCategory" FOR EACH ROW EXECUTE FUNCTION fixed_asset_category_after();
CREATE TRIGGER fixed_asset_category_immutable BEFORE UPDATE OR DELETE ON "FixedAssetCategory" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION fixed_asset_purchase(workflow_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE w "PurchaseAccountingWorkflow"; cfg "PurchaseAccountingSettings"; current_source JSONB;
BEGIN
 SELECT * INTO w FROM "PurchaseAccountingWorkflow" WHERE id=workflow_id AND kind='invoice' AND status='posted';
 SELECT * INTO cfg FROM "PurchaseAccountingSettings" WHERE "companyId"='default';
 IF w.id IS NULL OR w.amount<=0 OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE status='posted' AND "originalJournalId" IN (w."journalEntryId",w."discountJournalEntryId")) THEN RAISE EXCEPTION 'Fixed asset constraint: Positive approved unreversed purchase recognition required' USING ERRCODE='23514';END IF;
 current_source:=accounting_purchase_invoice_source(w."purchaseId",false);
 IF current_source IS NULL OR current_source-'supplierName' IS DISTINCT FROM (w.snapshot->'source')-ARRAY['supplierName','cashSource'] THEN RAISE EXCEPTION 'Fixed asset constraint: Purchase differs from approved immutable source' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" n WHERE n."purchaseId"=w."purchaseId" AND n.kind<>'invoice' AND n.status='posted' AND NOT EXISTS(SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=n."journalEntryId" AND r.status='posted')) OR EXISTS(SELECT 1 FROM accounting_purchase_external_credits(w."purchaseId") WHERE "reversedOn" IS NULL) THEN RAISE EXCEPTION 'Fixed asset constraint: Purchase concessions require explicit asset cost review before capitalization' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('purchaseWorkflowId',w.id,'purchaseId',w."purchaseId",'source',w.snapshot->'source','grossAmount',w."grossAmount"::text,'discountAmount',w."discountAmount"::text,'cost',w.amount::text,'journalId',w."journalEntryId",'discountJournalId',w."discountJournalEntryId",'date',w."recognitionDate",'acquisitionAccountId',cfg."acquisitionAccountId",'discountAccountId',cfg."discountAccountId");
END $$;
CREATE FUNCTION fixed_asset_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source JSONB;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'lockVersion' IS DISTINCT FROM to_jsonb(OLD)-'lockVersion' OR NEW."lockVersion"<>OLD."lockVersion"+1 THEN RAISE EXCEPTION 'Fixed asset constraint: Register and policy are immutable; use new reviewed registration before capitalization' USING ERRCODE='23514';END IF;RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName");PERFORM fixed_asset_category_assert(NEW."categoryId");source:=fixed_asset_purchase(NEW."purchaseWorkflowId");NEW.code:=upper(btrim(NEW.code));
 IF NEW.code !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR NEW."companyId"<>'default' OR length(btrim(NEW.name)) NOT BETWEEN 1 AND 200 OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 OR length(btrim(NEW.location)) NOT BETWEEN 1 AND 200 OR length(btrim(NEW."custodianReference")) NOT BETWEEN 1 AND 200 OR NEW.cost IS DISTINCT FROM (source->>'cost')::numeric OR NEW."sourceSnapshot" IS DISTINCT FROM source OR NEW."inServiceDate"<(source->>'date')::date THEN RAISE EXCEPTION 'Fixed asset constraint: Register requires exact approved acquisition source, identity and dates' USING ERRCODE='23514';END IF;
 IF NEW.cost<=0 OR NEW.cost='NaN'::numeric OR NEW."residualValue"<0 OR NEW."residualValue">NEW.cost OR NEW."residualValue"='NaN'::numeric OR NEW."usefulLifeMonths" NOT BETWEEN 1 AND 1200 OR NEW.method NOT IN ('straight-line','reducing-balance') OR NEW.convention<>'monthly-full-month' OR (NEW.method='straight-line' AND NEW."annualRateBps" IS NOT NULL) OR (NEW.method='reducing-balance' AND (NEW."annualRateBps" IS NULL OR NEW."annualRateBps" NOT BETWEEN 1 AND 10000)) OR extract(year FROM NEW."inServiceDate") NOT BETWEEN 100 AND 9899 THEN RAISE EXCEPTION 'Fixed asset constraint: Invalid explicit depreciation policy' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_guard BEFORE INSERT OR UPDATE ON "FixedAsset" FOR EACH ROW EXECUTE FUNCTION fixed_asset_guard();
CREATE TRIGGER fixed_asset_no_delete BEFORE DELETE ON "FixedAsset" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION fixed_asset_schedule_create() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n INTEGER; remaining NUMERIC; amount NUMERIC;
BEGIN
 remaining:=(NEW.cost-NEW."residualValue")*1000;
 FOR n IN 1..NEW."usefulLifeMonths" LOOP
  amount:=CASE WHEN n=NEW."usefulLifeMonths" THEN remaining WHEN NEW.method='straight-line' THEN trunc((NEW.cost-NEW."residualValue")*1000/NEW."usefulLifeMonths") ELSE least(remaining,trunc((remaining+NEW."residualValue"*1000)*NEW."annualRateBps"/120000)) END;remaining:=remaining-amount;
  INSERT INTO "FixedAssetSchedule"(id,"assetId",number,"dueDate",amount,"closingValue") VALUES('fas-'||md5(NEW.id||':'||n),NEW.id,n,(date_trunc('month',NEW."inServiceDate")+make_interval(months=>n)-interval '1 day')::date,amount/1000,remaining/1000+NEW."residualValue");
 END LOOP;
 INSERT INTO "FixedAssetEvent"(id,"assetId",action,"actorId","actorName",reason,snapshot) VALUES('fa-'||md5(random()::text||clock_timestamp()::text),NEW.id,'register',NEW."createdById",NEW."createdByName",NEW.reason,to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_schedule_create AFTER INSERT ON "FixedAsset" FOR EACH ROW EXECUTE FUNCTION fixed_asset_schedule_create();
CREATE FUNCTION fixed_asset_schedule_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Fixed asset constraint: Only registration generates depreciation schedules' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_schedule_guard BEFORE INSERT ON "FixedAssetSchedule" FOR EACH ROW EXECUTE FUNCTION fixed_asset_schedule_guard();
CREATE TRIGGER fixed_asset_schedule_immutable BEFORE UPDATE OR DELETE ON "FixedAssetSchedule" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION fixed_asset_state(asset_id TEXT, as_of DATE DEFAULT '9999-12-31') RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE a "FixedAsset"; cap TEXT; disposed BOOLEAN; dep NUMERIC; category_id TEXT; location TEXT; custodian TEXT; installment INTEGER; fingerprint TEXT;
BEGIN
 SELECT * INTO a FROM "FixedAsset" WHERE id=asset_id;IF a.id IS NULL THEN RAISE EXCEPTION 'Fixed asset constraint: Asset not found' USING ERRCODE='23514';END IF;
 SELECT id INTO cap FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND kind='capitalize' AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of) ORDER BY sequence DESC LIMIT 1;
 SELECT EXISTS(SELECT 1 FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND kind='disposal' AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of)) INTO disposed;
 SELECT coalesce(sum((snapshot->>'amount')::numeric),0),coalesce(max((payload->>'number')::integer),0) INTO dep,installment FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND kind='depreciation' AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of);
 SELECT payload->>'categoryId',payload->>'location',payload->>'custodianReference' INTO category_id,location,custodian FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND kind='transfer' AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of) ORDER BY sequence DESC LIMIT 1;
 SELECT md5(coalesce(string_agg(id||':'||coalesce("reversalDate"::text,''),',' ORDER BY sequence),'')) INTO fingerprint FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND status='posted';
 RETURN jsonb_build_object('capitalized',cap IS NOT NULL,'disposed',disposed,'categoryId',coalesce(category_id,a."categoryId"),'location',coalesce(location,a.location),'custodianReference',coalesce(custodian,a."custodianReference"),'cost',CASE WHEN cap IS NULL OR disposed THEN '0.000' ELSE a.cost::text END,'accumulatedDepreciation',CASE WHEN disposed THEN '0.000' ELSE dep::numeric(14,3)::text END,'carryingValue',CASE WHEN cap IS NULL OR disposed THEN '0.000' ELSE (a.cost-dep)::numeric(14,3)::text END,'nextNumber',installment+1,'fingerprint',fingerprint);
END $$;
CREATE FUNCTION fixed_asset_plan(asset_id TEXT, action TEXT, input JSONB, posting_date DATE) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE a "FixedAsset"; c "FixedAssetCategory"; target "FixedAssetCategory"; s JSONB; source JSONB; components JSONB:='[]'; amount NUMERIC:=0; dep NUMERIC; proceeds NUMERIC; difference NUMERIC; row "FixedAssetSchedule"; prior_date DATE;
BEGIN
 SELECT * INTO a FROM "FixedAsset" WHERE id=asset_id;IF a.id IS NULL THEN RAISE EXCEPTION 'Fixed asset constraint: Asset not found' USING ERRCODE='23514';END IF;
 PERFORM accounting_assert_posting_date(posting_date);s:=fixed_asset_state(a.id);PERFORM fixed_asset_category_assert(s->>'categoryId');SELECT * INTO c FROM "FixedAssetCategory" WHERE id=s->>'categoryId';dep:=(s->>'accumulatedDepreciation')::numeric;
 SELECT max(greatest("postingDate",coalesce("reversalDate","postingDate"))) INTO prior_date FROM "FixedAssetWorkflow" WHERE "assetId"=a.id AND status='posted';
 IF posting_date<a."inServiceDate" OR posting_date<prior_date THEN RAISE EXCEPTION 'Fixed asset constraint: Posting cannot predate service or prior history/reversals' USING ERRCODE='23514';END IF;
 IF action='capitalize' THEN
  IF (s->>'capitalized')::boolean OR input<>'{}'::jsonb THEN RAISE EXCEPTION 'Fixed asset constraint: Capitalization already active or invalid payload' USING ERRCODE='23514';END IF;
  source:=fixed_asset_purchase(a."purchaseWorkflowId");IF source IS DISTINCT FROM a."sourceSnapshot" THEN RAISE EXCEPTION 'Fixed asset constraint: Acquisition evidence changed' USING ERRCODE='23514';END IF;
  IF EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" n WHERE n."purchaseId"=source->>'purchaseId' AND n.kind<>'invoice' AND n.status='posted' AND NOT EXISTS(SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=n."journalEntryId" AND r.status='posted' AND r."postingDate"<=posting_date)) OR EXISTS(SELECT 1 FROM accounting_purchase_external_credits(source->>'purchaseId') WHERE "reversedOn" IS NULL OR "reversedOn">posting_date) THEN RAISE EXCEPTION 'Fixed asset constraint: Capitalization cannot predate effective purchase concession reversals' USING ERRCODE='23514';END IF;
  IF EXISTS(SELECT 1 FROM "FixedAsset" other JOIN "FixedAssetWorkflow" w ON w."assetId"=other.id WHERE other."purchaseWorkflowId"=a."purchaseWorkflowId" AND w.kind='capitalize' AND w.status='posted' AND (w."reversalDate" IS NULL OR w."reversalDate">posting_date)) OR EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" w WHERE w.status='posted' AND ((w.kind='receipt' AND w.payload->>'purchaseId'=source->>'purchaseId' AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" r JOIN "InventoryMovement" m ON m.id=r."originalMovementId" WHERE m."workflowId"=w.id AND r.date<=posting_date)) OR (w.kind='opening' AND w.snapshot->'source'->'coveredPurchases' ? (source->>'purchaseId')))) THEN RAISE EXCEPTION 'Fixed asset constraint: Purchase already belongs to inventory or another capitalized asset' USING ERRCODE='23514';END IF;
  amount:=a.cost;components:=jsonb_build_array(jsonb_build_object('accountId',c."costAccountId",'signed',a.cost::text),jsonb_build_object('accountId',source->>'discountAccountId','signed',source->>'discountAmount'),jsonb_build_object('accountId',source->>'acquisitionAccountId','signed',(-(source->>'grossAmount')::numeric)::text));
 ELSE
  IF NOT (s->>'capitalized')::boolean OR (s->>'disposed')::boolean THEN RAISE EXCEPTION 'Fixed asset constraint: Active capitalized asset required' USING ERRCODE='23514';END IF;
  IF action='depreciation' THEN
   IF input-'number'<>'{}'::jsonb OR input->>'number' IS NULL OR input->>'number' !~ '^[1-9][0-9]{0,3}$' OR (input->>'number')::integer<>(s->>'nextNumber')::integer THEN RAISE EXCEPTION 'Fixed asset constraint: Post the next schedule installment exactly once' USING ERRCODE='23514';END IF;
   SELECT * INTO row FROM "FixedAssetSchedule" WHERE "assetId"=a.id AND number=(input->>'number')::integer;
   IF row.id IS NULL OR posting_date<row."dueDate" THEN RAISE EXCEPTION 'Fixed asset constraint: Installment is not due' USING ERRCODE='23514';END IF;
   amount:=row.amount;source:=jsonb_build_object('scheduleId',row.id,'number',row.number,'dueDate',row."dueDate",'amount',row.amount::text);components:=jsonb_build_array(jsonb_build_object('accountId',c."expenseAccountId",'signed',amount::text),jsonb_build_object('accountId',c."accumulatedAccountId",'signed',(-amount)::text));
  ELSIF action='transfer' THEN
   IF input-ARRAY['categoryId','location','custodianReference']<>'{}'::jsonb OR length(btrim(coalesce(input->>'location',''))) NOT BETWEEN 1 AND 200 OR length(btrim(coalesce(input->>'custodianReference',''))) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Fixed asset constraint: Transfer requires location and custodian reference' USING ERRCODE='23514';END IF;
   PERFORM fixed_asset_category_assert(input->>'categoryId');SELECT * INTO target FROM "FixedAssetCategory" WHERE id=input->>'categoryId';source:=to_jsonb(target);amount:=a.cost;
   components:=jsonb_build_array(jsonb_build_object('accountId',target."costAccountId",'signed',a.cost::text),jsonb_build_object('accountId',c."costAccountId",'signed',(-a.cost)::text),jsonb_build_object('accountId',c."accumulatedAccountId",'signed',dep::text),jsonb_build_object('accountId',target."accumulatedAccountId",'signed',(-dep)::text));
  ELSIF action='disposal' THEN
   IF input-ARRAY['proceeds','proceedsAccountId']<>'{}'::jsonb OR input->>'proceeds' IS NULL OR input->>'proceeds' !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'Fixed asset constraint: Explicit disposal proceeds required' USING ERRCODE='23514';END IF;
   IF EXISTS(SELECT 1 FROM "FixedAssetSchedule" sch WHERE sch."assetId"=a.id AND sch."dueDate"<date_trunc('month',posting_date)::date AND sch.number>=(s->>'nextNumber')::integer) THEN RAISE EXCEPTION 'Fixed asset constraint: Post due depreciation through prior month before disposal' USING ERRCODE='23514';END IF;
   IF EXISTS(SELECT 1 FROM "FixedAssetWorkflow" w WHERE w."assetId"=a.id AND w.kind='depreciation' AND w.status='posted' AND w."reversalDate" IS NULL AND (w.snapshot->'source'->>'dueDate')::date>=date_trunc('month',posting_date)::date) THEN RAISE EXCEPTION 'Fixed asset constraint: Reverse disposal-month depreciation before disposal' USING ERRCODE='23514';END IF;
   proceeds:=(input->>'proceeds')::numeric;difference:=proceeds-(a.cost-dep);
   IF proceeds>0 AND NOT EXISTS(SELECT 1 FROM "LedgerAccount" l WHERE l.id=input->>'proceedsAccountId' AND l.type='asset' AND l.active AND l."isPosting" AND NOT EXISTS(SELECT 1 FROM "LedgerAccountReference" r WHERE r."accountId"=l.id AND r."sourceType" NOT IN ('fixed-asset-proceeds','journal-entry')) AND NOT EXISTS(SELECT 1 FROM "LedgerAccount" child WHERE child."parentId"=l.id)) THEN RAISE EXCEPTION 'Fixed asset constraint: Separate active disposal receivable/clearing account required' USING ERRCODE='23514';END IF;
   IF proceeds=0 AND input ? 'proceedsAccountId' THEN RAISE EXCEPTION 'Fixed asset constraint: Zero disposal has no proceeds account' USING ERRCODE='23514';END IF;
   amount:=proceeds;components:=jsonb_build_array(jsonb_build_object('accountId',c."costAccountId",'signed',(-a.cost)::text),jsonb_build_object('accountId',c."accumulatedAccountId",'signed',dep::text),jsonb_build_object('accountId',CASE WHEN difference>=0 THEN c."gainAccountId" ELSE c."lossAccountId" END,'signed',(-difference)::text));IF proceeds>0 THEN components:=components||jsonb_build_array(jsonb_build_object('accountId',input->>'proceedsAccountId','signed',proceeds::text));END IF;
  ELSE RAISE EXCEPTION 'Fixed asset constraint: Invalid workflow kind' USING ERRCODE='23514';END IF;
 END IF;
 RETURN jsonb_build_object('assetId',a.id,'kind',action,'state',s,'amount',amount::numeric(14,3)::text,'source',source,'components',components);
END $$;
CREATE FUNCTION fixed_asset_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE computed JSONB; header "JournalEntry"; reversed "JournalEntry"; has_value BOOLEAN; latest INTEGER;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided') OR (TG_OP='UPDATE' AND NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate"));
 UPDATE "PurchaseAccountingSettings" SET revision=revision+1 WHERE "companyId"='default';
 UPDATE "FixedAsset" SET "lockVersion"="lockVersion"+1 WHERE id=NEW."assetId";
 IF NEW.kind NOT IN ('capitalize','depreciation','transfer','disposal') OR NEW.reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Fixed asset constraint: Invalid kind or normalized reference' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL OR NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Fixed asset constraint: Workflow must start as unapproved draft' USING ERRCODE='23514';END IF;NEW.revision:=1;
 ELSE
  IF to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] THEN RAISE EXCEPTION 'Fixed asset constraint: Workflow evidence is immutable' USING ERRCODE='23514';END IF;
  IF NOT (OLD.status='draft' AND NEW.status='approved') AND ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Fixed asset constraint: Approval is immutable' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById"=NEW."createdById" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Fixed asset constraint: Independent Admin approval reason required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
   SELECT coalesce(max(sequence),0)+1 INTO NEW.sequence FROM "FixedAssetWorkflow" WHERE "assetId"=NEW."assetId";
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Fixed asset constraint: Void reason required' USING ERRCODE='23514';END IF;
  ELSIF OLD.status='posted' AND NEW.status='posted' AND OLD."reversalDate" IS NULL AND NEW."reversalDate" IS NOT NULL THEN
   IF NEW."reversedById" IS DISTINCT FROM NEW."updatedById" OR NEW."reversedByName" IS DISTINCT FROM NEW."updatedByName" OR length(btrim(coalesce(NEW."reversalReason",''))) NOT BETWEEN 1 AND 2000 OR NEW."journalEntryId" IS DISTINCT FROM OLD."journalEntryId" OR NEW.sequence IS DISTINCT FROM OLD.sequence OR NEW."voidReason" IS DISTINCT FROM OLD."voidReason" THEN RAISE EXCEPTION 'Fixed asset constraint: Controlled reversal must preserve posted evidence' USING ERRCODE='23514';END IF;
   PERFORM accounting_assert_posting_date(NEW."reversalDate");
   SELECT max(sequence) INTO latest FROM "FixedAssetWorkflow" WHERE "assetId"=NEW."assetId" AND status='posted' AND "reversalDate" IS NULL;
   IF latest<>OLD.sequence OR EXISTS(SELECT 1 FROM "FixedAssetWorkflow" WHERE "assetId"=NEW."assetId" AND status='posted' AND greatest("postingDate",coalesce("reversalDate","postingDate"))>NEW."reversalDate") THEN RAISE EXCEPTION 'Fixed asset constraint: Reverse latest active event first, without backdating history' USING ERRCODE='23514';END IF;
   IF OLD."journalEntryId" IS NOT NULL THEN
    SELECT * INTO reversed FROM "JournalEntry" WHERE id=NEW."reversalJournalId";
    IF reversed.status IS DISTINCT FROM 'posted' OR reversed."originalJournalId" IS DISTINCT FROM OLD."journalEntryId" OR reversed."postingDate" IS DISTINCT FROM NEW."reversalDate" OR reversed."postedById" IS DISTINCT FROM NEW."updatedById" OR reversed."reversalReason" IS DISTINCT FROM NEW."reversalReason" THEN RAISE EXCEPTION 'Fixed asset constraint: Exact AC03 journal reversal required' USING ERRCODE='23514';END IF;
   ELSIF NEW."reversalJournalId" IS NOT NULL THEN RAISE EXCEPTION 'Fixed asset constraint: Zero-value event cannot invent reversal journal' USING ERRCODE='23514';END IF;
   NEW."reversedAt":=CURRENT_TIMESTAMP;NEW.revision:=OLD.revision+1;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
  ELSE RAISE EXCEPTION 'Fixed asset constraint: Invalid or immutable workflow transition' USING ERRCODE='23514';END IF;
  NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR (NEW.status<>'posted' AND (NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL)) OR (NEW.status<>'voided' AND NEW."voidReason" IS NOT NULL) THEN RAISE EXCEPTION 'Fixed asset constraint: Unexpected posting, void or reversal metadata' USING ERRCODE='23514';END IF;
 IF NEW.status<>'voided' THEN
  computed:=fixed_asset_plan(NEW."assetId",NEW.kind,NEW.payload,NEW."postingDate");IF NEW.snapshot IS DISTINCT FROM computed THEN RAISE EXCEPTION 'Fixed asset constraint: Approved source or asset state changed; replace draft' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.status='posted' THEN
  SELECT EXISTS(SELECT 1 FROM jsonb_to_recordset(NEW.snapshot->'components') c("accountId" TEXT,signed TEXT) GROUP BY "accountId" HAVING sum(signed::numeric)<>0) INTO has_value;
  IF has_value THEN
   SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
   IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate" IS DISTINCT FROM NEW."postingDate" OR header."sourceType" IS DISTINCT FROM 'fixed-asset-'||NEW.kind OR header."sourceId" IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'workflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'assetId' IS DISTINCT FROM NEW."assetId" OR header."sourceSnapshot"->>'planHash' IS DISTINCT FROM encode(sha256(convert_to(NEW.snapshot::text,'UTF8')),'hex') OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Fixed asset constraint: Posted journal must bind approved asset plan' USING ERRCODE='23514';END IF;
   IF EXISTS((SELECT c."accountId",sum(c.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') c("accountId" TEXT,signed TEXT) GROUP BY c."accountId" HAVING sum(c.signed::numeric)<>0 EXCEPT ALL SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId") UNION ALL (SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId" EXCEPT ALL SELECT c."accountId",sum(c.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') c("accountId" TEXT,signed TEXT) GROUP BY c."accountId" HAVING sum(c.signed::numeric)<>0)) THEN RAISE EXCEPTION 'Fixed asset constraint: Journal account amounts differ from asset plan' USING ERRCODE='23514';END IF;
  ELSIF NEW."journalEntryId" IS NOT NULL THEN RAISE EXCEPTION 'Fixed asset constraint: Zero-value events do not post zero journals' USING ERRCODE='23514';END IF;
  IF NEW.kind='disposal' AND (NEW.payload->>'proceeds')::numeric>0 THEN INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('fa-'||md5(random()::text||clock_timestamp()::text),NEW.payload->>'proceedsAccountId','mapping','fixed-asset-proceeds',NEW.id,NEW."updatedById",NEW."updatedByName");END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_workflow_guard BEFORE INSERT OR UPDATE ON "FixedAssetWorkflow" FOR EACH ROW EXECUTE FUNCTION fixed_asset_workflow_guard();
CREATE TRIGGER fixed_asset_workflow_no_delete BEFORE DELETE ON "FixedAssetWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION fixed_asset_workflow_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "FixedAssetEvent"(id,"assetId","workflowId",action,"actorId","actorName",reason,snapshot) VALUES('fa-'||md5(random()::text||clock_timestamp()::text),NEW."assetId",NEW.id,CASE WHEN TG_OP='INSERT' THEN 'draft' WHEN NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate" THEN 'reverse' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."reversalReason",NEW."voidReason",NEW."approvalReason",NEW.reference),to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_workflow_event AFTER INSERT OR UPDATE ON "FixedAssetWorkflow" FOR EACH ROW EXECUTE FUNCTION fixed_asset_workflow_event();
CREATE FUNCTION fixed_asset_event_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Fixed asset constraint: Audit events are database generated' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
CREATE TRIGGER fixed_asset_event_guard BEFORE INSERT ON "FixedAssetEvent" FOR EACH ROW EXECUTE FUNCTION fixed_asset_event_guard();
CREATE TRIGGER fixed_asset_event_immutable BEFORE UPDATE OR DELETE ON "FixedAssetEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION fixed_asset_journal_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j "JournalEntry"; owned "FixedAssetWorkflow";
BEGIN
 SELECT * INTO j FROM "JournalEntry" WHERE id=NEW.id;IF j.status<>'posted' THEN RETURN NEW;END IF;
 IF j."sourceType" LIKE 'fixed-asset-%' THEN
  SELECT * INTO owned FROM "FixedAssetWorkflow" WHERE id=j."sourceId";
  IF owned.status IS DISTINCT FROM 'posted' OR owned."journalEntryId" IS DISTINCT FROM j.id THEN RAISE EXCEPTION 'Fixed asset constraint: Journal must commit with approved asset workflow' USING ERRCODE='23514';END IF;
 END IF;
 IF j."originalJournalId" IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM "FixedAssetWorkflow" WHERE "journalEntryId"=j."originalJournalId" AND ("reversalJournalId" IS DISTINCT FROM j.id OR "reversalDate" IS DISTINCT FROM j."postingDate")) THEN RAISE EXCEPTION 'Fixed asset constraint: Reverse asset workflow through controlled service' USING ERRCODE='23514';END IF;
  IF EXISTS(SELECT 1 FROM "FixedAsset" a JOIN "FixedAssetWorkflow" w ON w."assetId"=a.id JOIN "PurchaseAccountingWorkflow" p ON p.id=a."purchaseWorkflowId" WHERE w.kind='capitalize' AND w.status='posted' AND (w."reversalDate" IS NULL OR w."reversalDate">j."postingDate") AND j."originalJournalId" IN (p."journalEntryId",p."discountJournalEntryId")) THEN RAISE EXCEPTION 'Fixed asset constraint: Reverse capitalized asset before purchase financial source' USING ERRCODE='23514';END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM "JournalLine" l JOIN "FixedAssetCategory" c ON l."accountId" IN (c."costAccountId",c."accumulatedAccountId") WHERE l."journalEntryId"=j.id) AND NOT EXISTS(SELECT 1 FROM "FixedAssetWorkflow" WHERE status='posted' AND ("journalEntryId"=j.id OR "reversalJournalId"=j.id)) THEN RAISE EXCEPTION 'Fixed asset constraint: Asset control journals require approved register evidence' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER fixed_asset_journal_commit AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fixed_asset_journal_commit();

-- Reciprocal ownership/concession guards without replacing accepted module functions.
CREATE FUNCTION fixed_asset_source_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE purchase_id TEXT; credit_kind TEXT; concession_date DATE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM "FixedAsset") THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='InventoryAccountingWorkflow' THEN
  IF NEW.status<>'posted' OR NEW.kind NOT IN ('receipt','opening') THEN RETURN NEW;END IF;
  UPDATE "PurchaseAccountingSettings" SET revision=revision+1 WHERE "companyId"='default';
  IF EXISTS(SELECT 1 FROM "FixedAsset" a JOIN "PurchaseAccountingWorkflow" p ON p.id=a."purchaseWorkflowId" JOIN "FixedAssetWorkflow" w ON w."assetId"=a.id WHERE w.kind='capitalize' AND w.status='posted' AND (w."reversalDate" IS NULL OR w."reversalDate">NEW."postingDate") AND ((NEW.kind='receipt' AND NEW.payload->>'purchaseId'=p."purchaseId") OR (NEW.kind='opening' AND NEW.snapshot->'source'->'coveredPurchases' ? p."purchaseId"))) THEN RAISE EXCEPTION 'Fixed asset constraint: Capitalized purchase cannot also belong to inventory' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='PurchaseAccountingWorkflow' THEN
  IF NEW.status<>'posted' OR NEW.kind='invoice' THEN RETURN NEW;END IF;purchase_id:=NEW."purchaseId";concession_date:=NEW."recognitionDate";
 ELSE
  SELECT "sourceId" INTO purchase_id FROM "PayableDocument" WHERE id=NEW."invoiceId" AND "sourceType"='purchase';concession_date:=NEW.date;SELECT kind INTO credit_kind FROM "PayableDocument" WHERE id=NEW."paymentId";IF credit_kind NOT IN ('debit-note','debit-adjustment') THEN RETURN NEW;END IF;
 END IF;
 IF purchase_id IS NOT NULL THEN
  UPDATE "PurchaseAccountingSettings" SET revision=revision+1 WHERE "companyId"='default';
  IF EXISTS(SELECT 1 FROM "FixedAsset" a JOIN "PurchaseAccountingWorkflow" p ON p.id=a."purchaseWorkflowId" JOIN "FixedAssetWorkflow" w ON w."assetId"=a.id WHERE p."purchaseId"=purchase_id AND w.kind='capitalize' AND w.status='posted' AND (w."reversalDate" IS NULL OR w."reversalDate">concession_date)) THEN RAISE EXCEPTION 'Fixed asset constraint: Purchase concession cannot silently alter a capitalized asset; reverse and review asset first' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_inventory_owner AFTER INSERT OR UPDATE ON "InventoryAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION fixed_asset_source_owner();
CREATE TRIGGER fixed_asset_purchase_concession AFTER INSERT OR UPDATE ON "PurchaseAccountingWorkflow" FOR EACH ROW EXECUTE FUNCTION fixed_asset_source_owner();
CREATE TRIGGER fixed_asset_ap_concession AFTER INSERT ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION fixed_asset_source_owner();
CREATE FUNCTION fixed_asset_purchase_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM "FixedAsset" a JOIN "PurchaseAccountingWorkflow" p ON p.id=a."purchaseWorkflowId" WHERE p."purchaseId"=OLD.id) AND (TG_OP='DELETE' OR (to_jsonb(NEW)-ARRAY['paidAmount','remainingBalance','paymentStatus','bankAccountId','updatedAt']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['paidAmount','remainingBalance','paymentStatus','bankAccountId','updatedAt'])) THEN RAISE EXCEPTION 'Fixed asset constraint: Registered acquisition identity and cost are immutable' USING ERRCODE='23514';END IF;RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER fixed_asset_purchase_guard BEFORE UPDATE OR DELETE ON "Purchase" FOR EACH ROW EXECUTE FUNCTION fixed_asset_purchase_guard();
CREATE FUNCTION fixed_asset_mapping_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 FOR account_id IN SELECT value FROM jsonb_each_text(to_jsonb(NEW)) WHERE key LIKE '%AccountId' OR key IN ('ledgerAccountId','accountId') LOOP
  IF EXISTS(SELECT 1 FROM "FixedAssetCategory" c WHERE account_id IN (c."costAccountId",c."accumulatedAccountId",c."expenseAccountId",c."gainAccountId",c."lossAccountId")) OR EXISTS(SELECT 1 FROM "LedgerAccountReference" WHERE "accountId"=account_id AND "sourceType"='fixed-asset-proceeds') THEN RAISE EXCEPTION 'Fixed asset constraint: Mapping conflicts with fixed asset roles' USING ERRCODE='23514';END IF;
 END LOOP;RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_cash_role BEFORE INSERT ON "CashBankMapping" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_ar_role BEFORE INSERT ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_ap_role BEFORE INSERT ON "PayableControl" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_inventory_role BEFORE INSERT ON "InventoryAccountingSettings" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_purchase_role BEFORE INSERT ON "PurchaseAccountingSettings" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_sales_role BEFORE INSERT ON "SalesAccountingSettings" FOR EACH ROW EXECUTE FUNCTION fixed_asset_mapping_guard();
CREATE TRIGGER fixed_asset_category_no_truncate BEFORE TRUNCATE ON "FixedAssetCategory" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fixed_asset_no_truncate BEFORE TRUNCATE ON "FixedAsset" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fixed_asset_schedule_no_truncate BEFORE TRUNCATE ON "FixedAssetSchedule" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fixed_asset_workflow_no_truncate BEFORE TRUNCATE ON "FixedAssetWorkflow" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fixed_asset_event_no_truncate BEFORE TRUNCATE ON "FixedAssetEvent" EXECUTE FUNCTION accounting_immutable();
