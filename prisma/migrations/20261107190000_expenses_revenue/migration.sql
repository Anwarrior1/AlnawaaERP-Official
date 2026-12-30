-- CreateTable
CREATE TABLE "ExpenseRevenueClass" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recognitionAccountId" TEXT NOT NULL,
    "accruedAccountId" TEXT NOT NULL,
    "deferralAccountId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ExpenseRevenueClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseRevenueDocument" (
    "id" TEXT NOT NULL,
    "classificationId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT NOT NULL,
    "sourceDate" DATE NOT NULL,
    "partyReference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "sourceSnapshot" JSONB NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "policy" JSONB NOT NULL,
    "adoptedJournalId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ExpenseRevenueDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseRevenueSchedule" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "periodId" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "ExpenseRevenueSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseRevenueWorkflow" (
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

    CONSTRAINT "ExpenseRevenueWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseRevenueSettlementClaim" (
    "reference" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseRevenueSettlementClaim_pkey" PRIMARY KEY ("reference")
);

-- CreateTable
CREATE TABLE "ExpenseRevenueEvent" (
    "id" TEXT NOT NULL,
    "classificationId" TEXT,
    "documentId" TEXT,
    "workflowId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseRevenueEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueClass_code_key" ON "ExpenseRevenueClass"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueClass_recognitionAccountId_key" ON "ExpenseRevenueClass"("recognitionAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueClass_accruedAccountId_key" ON "ExpenseRevenueClass"("accruedAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueClass_deferralAccountId_key" ON "ExpenseRevenueClass"("deferralAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueDocument_sourceReference_key" ON "ExpenseRevenueDocument"("sourceReference");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueDocument_adoptedJournalId_key" ON "ExpenseRevenueDocument"("adoptedJournalId");

-- CreateIndex
CREATE INDEX "ExpenseRevenueDocument_classificationId_sourceDate_idx" ON "ExpenseRevenueDocument"("classificationId", "sourceDate");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueSchedule_documentId_number_key" ON "ExpenseRevenueSchedule"("documentId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueSchedule_documentId_periodId_key" ON "ExpenseRevenueSchedule"("documentId", "periodId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueWorkflow_reversalJournalId_key" ON "ExpenseRevenueWorkflow"("reversalJournalId");

-- CreateIndex
CREATE INDEX "ExpenseRevenueWorkflow_documentId_postingDate_idx" ON "ExpenseRevenueWorkflow"("documentId", "postingDate");

-- CreateIndex
CREATE INDEX "ExpenseRevenueWorkflow_journalEntryId_idx" ON "ExpenseRevenueWorkflow"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueWorkflow_documentId_reference_key" ON "ExpenseRevenueWorkflow"("documentId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueWorkflow_documentId_sequence_key" ON "ExpenseRevenueWorkflow"("documentId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseRevenueSettlementClaim_workflowId_key" ON "ExpenseRevenueSettlementClaim"("workflowId");

-- CreateIndex
CREATE INDEX "ExpenseRevenueEvent_documentId_at_idx" ON "ExpenseRevenueEvent"("documentId", "at");

-- CreateIndex
CREATE INDEX "ExpenseRevenueEvent_workflowId_at_idx" ON "ExpenseRevenueEvent"("workflowId", "at");

-- AddForeignKey
ALTER TABLE "ExpenseRevenueClass" ADD CONSTRAINT "ExpenseRevenueClass_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueClass" ADD CONSTRAINT "ExpenseRevenueClass_recognitionAccountId_fkey" FOREIGN KEY ("recognitionAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueClass" ADD CONSTRAINT "ExpenseRevenueClass_accruedAccountId_fkey" FOREIGN KEY ("accruedAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueClass" ADD CONSTRAINT "ExpenseRevenueClass_deferralAccountId_fkey" FOREIGN KEY ("deferralAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueDocument" ADD CONSTRAINT "ExpenseRevenueDocument_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "ExpenseRevenueClass"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueDocument" ADD CONSTRAINT "ExpenseRevenueDocument_adoptedJournalId_fkey" FOREIGN KEY ("adoptedJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueSchedule" ADD CONSTRAINT "ExpenseRevenueSchedule_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ExpenseRevenueDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueSchedule" ADD CONSTRAINT "ExpenseRevenueSchedule_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueWorkflow" ADD CONSTRAINT "ExpenseRevenueWorkflow_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ExpenseRevenueDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueWorkflow" ADD CONSTRAINT "ExpenseRevenueWorkflow_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueWorkflow" ADD CONSTRAINT "ExpenseRevenueWorkflow_reversalJournalId_fkey" FOREIGN KEY ("reversalJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueSettlementClaim" ADD CONSTRAINT "ExpenseRevenueSettlementClaim_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "ExpenseRevenueWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueEvent" ADD CONSTRAINT "ExpenseRevenueEvent_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "ExpenseRevenueClass"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueEvent" ADD CONSTRAINT "ExpenseRevenueEvent_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ExpenseRevenueDocument"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ExpenseRevenueEvent" ADD CONSTRAINT "ExpenseRevenueEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "ExpenseRevenueWorkflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AC-12: additive enforcement only; no historical updates, seeds or automatic posting.
CREATE FUNCTION er_lock() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext(current_schema()),92012) THEN RAISE EXCEPTION 'Expense/revenue constraint: Accounting source is busy; retry transaction safely' USING ERRCODE='23514';END IF;
END $$;
CREATE FUNCTION er_assert_class(class_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c "ExpenseRevenueClass"; row RECORD; ids TEXT[];
BEGIN
 SELECT * INTO c FROM "ExpenseRevenueClass" WHERE id=class_id;
 IF c.id IS NULL OR c.kind NOT IN ('expense','revenue') THEN RAISE EXCEPTION 'Expense/revenue constraint: Valid classification required' USING ERRCODE='23514';END IF;
 ids:=ARRAY[c."recognitionAccountId",c."accruedAccountId",c."deferralAccountId"];
 IF (SELECT count(DISTINCT x) FROM unnest(ids) x)<>3 THEN RAISE EXCEPTION 'Expense/revenue constraint: Distinct account roles required' USING ERRCODE='23514';END IF;
 FOR row IN SELECT * FROM unnest(ids,CASE WHEN c.kind='expense' THEN ARRAY['expense','liability','asset'] ELSE ARRAY['income','asset','liability'] END) x(id,type) LOOP
  PERFORM accounting_assert_ledger_account(row.id);
  IF NOT EXISTS(SELECT 1 FROM "LedgerAccount" WHERE id=row.id AND type=row.type) THEN RAISE EXCEPTION 'Expense/revenue constraint: Invalid account type' USING ERRCODE='23514';END IF;
 END LOOP;
END $$;
CREATE FUNCTION er_class_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'lockVersion' IS DISTINCT FROM to_jsonb(OLD)-'lockVersion' OR NEW."lockVersion"<>OLD."lockVersion"+1 THEN RAISE EXCEPTION 'Expense/revenue constraint: Classification mappings are immutable' USING ERRCODE='23514';END IF;RETURN NEW;
 END IF;
 PERFORM er_lock();PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);PERFORM accounting_lock_chart();NEW.code:=upper(btrim(NEW.code));
 IF NEW.code !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR NEW."companyId"<>'default' OR length(btrim(NEW.name)) NOT BETWEEN 1 AND 200 OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Expense/revenue constraint: Classification identity and reason required' USING ERRCODE='23514';END IF;
 FOREACH account_id IN ARRAY ARRAY[NEW."recognitionAccountId",NEW."accruedAccountId",NEW."deferralAccountId"] LOOP
  IF EXISTS(SELECT 1 FROM "LedgerAccountReference" WHERE "accountId"=account_id AND kind<>'journal') OR EXISTS(SELECT 1 FROM "ExpenseRevenueClass" WHERE account_id IN ("recognitionAccountId","accruedAccountId","deferralAccountId")) THEN RAISE EXCEPTION 'Expense/revenue constraint: Account role already belongs to another module/classification' USING ERRCODE='23514';END IF;
 END LOOP;RETURN NEW;
END $$;
CREATE TRIGGER er_class_guard BEFORE INSERT OR UPDATE ON "ExpenseRevenueClass" FOR EACH ROW EXECUTE FUNCTION er_class_guard();
CREATE FUNCTION er_class_after() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_id TEXT;
BEGIN
 PERFORM er_assert_class(NEW.id);
 FOREACH account_id IN ARRAY ARRAY[NEW."recognitionAccountId",NEW."accruedAccountId",NEW."deferralAccountId"] LOOP
  INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('err-'||md5(random()::text||clock_timestamp()::text),account_id,'mapping','expense-revenue-class',NEW.id,NEW."createdById",NEW."createdByName");
 END LOOP;
 INSERT INTO "ExpenseRevenueEvent"(id,"classificationId",action,"actorId","actorName",reason,snapshot) VALUES('ere-'||md5(random()::text||clock_timestamp()::text),NEW.id,'classification',NEW."createdById",NEW."createdByName",NEW.reason,to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER er_class_after AFTER INSERT ON "ExpenseRevenueClass" FOR EACH ROW EXECUTE FUNCTION er_class_after();
CREATE TRIGGER er_class_no_delete BEFORE DELETE ON "ExpenseRevenueClass" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION er_known_reference(ref TEXT) RETURNS BOOLEAN LANGUAGE sql AS $$
 SELECT EXISTS(SELECT 1 FROM "Expense" WHERE ref IN (upper(id),upper("expenseNumber")))
 OR EXISTS(SELECT 1 FROM "SalaryPayment" WHERE ref IN (upper(id),upper("expenseId")))
 OR EXISTS(SELECT 1 FROM "Sale" WHERE ref IN (upper(id),upper("invoiceNumber")))
 OR EXISTS(SELECT 1 FROM "Purchase" WHERE ref IN (upper(id),upper("invoiceNumber")))
 OR EXISTS(SELECT 1 FROM "CustomerPayment" WHERE ref IN (upper(id),upper("receiptNumber")))
 OR EXISTS(SELECT 1 FROM "SupplierPayment" WHERE ref IN (upper(id),upper("voucherNumber")))
 OR EXISTS(SELECT 1 FROM "InternalTransfer" WHERE ref IN (upper(id),upper("transferNumber")))
 OR EXISTS(SELECT 1 FROM "Withdrawal" WHERE upper(id)=ref)
 OR EXISTS(SELECT 1 FROM "AccountTransaction" WHERE ref IN (upper(id),upper("sourceId")))
 OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE ref IN (upper(id),upper("journalNumber"),upper("sourceSnapshot"->>'reference')))
 OR EXISTS(SELECT 1 FROM "CashMovement" WHERE upper("sourceId")=ref)
 OR EXISTS(SELECT 1 FROM "ReceivableWorkflow" WHERE upper("sourceId")=ref)
 OR EXISTS(SELECT 1 FROM "PayableWorkflow" WHERE upper("sourceId")=ref)
 OR EXISTS(SELECT 1 FROM "JournalSourceClaim" WHERE upper("sourceId")=ref)
 OR EXISTS(SELECT 1 FROM "ExpenseRevenueSettlementClaim" WHERE reference=ref)
 OR EXISTS(SELECT 1 FROM "FinancialVoid" WHERE ref IN (upper("entityId"),upper("documentNumber"),upper(snapshot->>'expenseNumber'),upper(snapshot->>'invoiceNumber'),upper(snapshot->>'receiptNumber'),upper(snapshot->>'voucherNumber'),upper(snapshot->>'transferNumber')))
$$;
CREATE FUNCTION er_paid_expense(expense_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE e "Expense"; header "JournalEntry"; movement "CashMovement"; mapped TEXT;
BEGIN
 SELECT * INTO e FROM "Expense" WHERE id=expense_id;
 IF e.id IS NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Existing paid expense required' USING ERRCODE='23514';END IF;
 IF lower(btrim(e.source)) IN ('salary','payroll') OR lower(btrim(e."categoryName")) IN ('salaries','salary','payroll') OR EXISTS(SELECT 1 FROM "SalaryPayment" s WHERE s."expenseId"=e.id OR (s.date=e.date AND s."netPaidAmount"=e.amount AND s."paidFromAccountId"=e."paidFromAccountId" AND nullif(btrim(s."employeeName"),'') IS NOT NULL AND nullif(btrim(s.month),'') IS NOT NULL AND lower(regexp_replace(btrim('Salary payment for '||s."employeeName"||' '||s.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(e.description),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g'))))) THEN RAISE EXCEPTION 'Expense/revenue constraint: Payroll and its expense representations remain owned by payroll, including missing legacy links' USING ERRCODE='23514';END IF;
 SELECT j.* INTO header FROM "JournalSourceClaim" c JOIN "JournalEntry" j ON j.id=c."journalEntryId" WHERE c."sourceType"='expense' AND c."sourceId"=e.id AND j.status='posted' AND j."originalJournalId" IS NULL;
 SELECT * INTO movement FROM "CashMovement" WHERE "journalEntryId"=header.id AND kind='expense-payment' AND status='posted' AND "sourceType"='expense' AND "sourceId"=e.id;
 SELECT "ledgerAccountId" INTO mapped FROM "CashBankMapping" WHERE id=movement."mappingId" AND "bankAccountId"=e."paidFromAccountId";
 IF movement.id IS NULL OR header.id IS NULL OR mapped IS NULL OR movement.amount<>e.amount OR e.amount<=0 OR header."postingDate"<e.date OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=header.id AND status='posted') OR EXISTS(SELECT 1 FROM "FinancialVoid" WHERE "entityType"='expense' AND "entityId"=e.id) OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>2 OR NOT EXISTS(SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=movement."counterAccountId" AND debit=e.amount AND credit=0) OR NOT EXISTS(SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=mapped AND credit=e.amount AND debit=0) THEN RAISE EXCEPTION 'Expense/revenue constraint: Attribute only exact approved unreversed paid expense journals; never pay or recognize again' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('expenseId',e.id,'reference',upper(e.id),'expenseNumber',e."expenseNumber",'date',e.date,'amount',e.amount::text,'categoryName',e."categoryName",'description',e.description,'notes',e.notes,'source',e.source,'partyReference',coalesce(e."vendorId",'OPERATIONAL-VENDOR'),'journalId',header.id,'journalDate',header."postingDate",'movementId',movement.id,'recognitionAccountId',movement."counterAccountId",'cashAccountId',mapped,'bankAccountId',e."paidFromAccountId");
END $$;
CREATE FUNCTION er_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c "ExpenseRevenueClass"; source JSONB; row JSONB; period "AccountingPeriod"; last_date DATE; total NUMERIC:=0; n INTEGER:=0;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'lockVersion' IS DISTINCT FROM to_jsonb(OLD)-'lockVersion' OR NEW."lockVersion"<>OLD."lockVersion"+1 THEN RAISE EXCEPTION 'Expense/revenue constraint: Document and allocation policy are immutable' USING ERRCODE='23514';END IF;RETURN NEW;
 END IF;
 PERFORM er_lock();PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName");PERFORM er_assert_class(NEW."classificationId");SELECT * INTO c FROM "ExpenseRevenueClass" WHERE id=NEW."classificationId";
 PERFORM er_lock();UPDATE "ExpenseRevenueClass" SET "lockVersion"="lockVersion"+1;
 IF NEW.mode NOT IN ('accrual','prepaid','deferred','recurring','paid-expense') OR (NEW.mode IN ('prepaid','recurring','paid-expense') AND c.kind<>'expense') OR (NEW.mode='deferred' AND c.kind<>'revenue') OR NEW.amount<=0 OR NEW.amount='NaN'::numeric OR NEW."sourceReference" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR length(btrim(NEW."partyReference")) NOT BETWEEN 1 AND 200 OR length(btrim(NEW.description)) NOT BETWEEN 1 AND 2000 OR length(btrim(NEW.evidence)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Expense/revenue constraint: Invalid explicit document policy or source identity' USING ERRCODE='23514';END IF;
 IF NEW.mode='paid-expense' THEN
  source:=er_paid_expense(NEW."sourceSnapshot"->>'expenseId');
  IF NEW."sourceType"<>'expense' OR NEW."sourceReference" IS DISTINCT FROM source->>'reference' OR NEW."sourceDate" IS DISTINCT FROM (source->>'date')::date OR NEW.amount IS DISTINCT FROM (source->>'amount')::numeric OR NEW."adoptedJournalId" IS DISTINCT FROM source->>'journalId' OR NEW."sourceSnapshot" IS DISTINCT FROM source OR c."recognitionAccountId" IS DISTINCT FROM source->>'recognitionAccountId' OR NEW.description IS DISTINCT FROM source->>'description' OR NEW."partyReference" IS DISTINCT FROM source->>'partyReference' THEN RAISE EXCEPTION 'Expense/revenue constraint: Exact paid source/classification attribution required' USING ERRCODE='23514';END IF;
 ELSE
  IF NEW."sourceType"<>'external-'||c.kind OR NEW."adoptedJournalId" IS NOT NULL OR er_known_reference(NEW."sourceReference") OR NEW."sourceSnapshot" IS DISTINCT FROM jsonb_build_object('type',NEW."sourceType",'reference',NEW."sourceReference",'date',NEW."sourceDate",'partyReference',NEW."partyReference",'description',NEW.description,'evidence',NEW.evidence) THEN RAISE EXCEPTION 'Expense/revenue constraint: External source must not duplicate operational, payroll, cash or AR/AP identity' USING ERRCODE='23514';END IF;
  IF NOT EXISTS(SELECT 1 FROM "AccountingSettings" WHERE "companyId"='default' AND NEW."sourceDate">="cutoverDate") THEN RAISE EXCEPTION 'Expense/revenue constraint: External source predates cutover; use explicit legacy source review' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.policy-'amount'-'rows'<>'{}'::jsonb OR NEW.policy->>'amount' IS DISTINCT FROM NEW.amount::text OR jsonb_typeof(NEW.policy->'rows') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Expense/revenue constraint: Canonical exact allocation policy required' USING ERRCODE='23514';END IF;
 FOR row IN SELECT value FROM jsonb_array_elements(NEW.policy->'rows') LOOP
  n:=n+1;SELECT * INTO period FROM "AccountingPeriod" WHERE id=row->>'periodId';
  IF row-'periodId'-'amount'<>'{}'::jsonb OR row->>'amount' IS NULL OR row->>'amount' !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$' OR (row->>'amount')::numeric<=0 OR period.id IS NULL OR period."endDate"<NEW."sourceDate" OR period."startDate"<=last_date THEN RAISE EXCEPTION 'Expense/revenue constraint: Explicit unique ordered periods and positive allocation amounts required' USING ERRCODE='23514';END IF;
  IF NEW.mode='recurring' AND row->>'amount' IS DISTINCT FROM NEW.policy->'rows'->0->>'amount' THEN RAISE EXCEPTION 'Expense/revenue constraint: Recurring amount must remain fixed per period' USING ERRCODE='23514';END IF;
  last_date:=period."endDate";total:=total+(row->>'amount')::numeric;
 END LOOP;
 IF (NEW.mode IN ('accrual','paid-expense') AND n<>0) OR (NEW.mode IN ('prepaid','deferred','recurring') AND (n NOT BETWEEN 1 AND 1200 OR total<>NEW.amount)) THEN RAISE EXCEPTION 'Expense/revenue constraint: Period allocations must equal document exactly' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER er_document_guard BEFORE INSERT OR UPDATE ON "ExpenseRevenueDocument" FOR EACH ROW EXECUTE FUNCTION er_document_guard();
CREATE TRIGGER er_document_no_delete BEFORE DELETE ON "ExpenseRevenueDocument" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION er_document_after() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE row JSONB; n INTEGER:=0;
BEGIN
 FOR row IN SELECT value FROM jsonb_array_elements(NEW.policy->'rows') LOOP
  n:=n+1;INSERT INTO "ExpenseRevenueSchedule"(id,"documentId",number,"periodId","dueDate",amount) SELECT 'ers-'||md5(NEW.id||':'||n),NEW.id,n,id,"endDate",(row->>'amount')::numeric FROM "AccountingPeriod" WHERE id=row->>'periodId';
 END LOOP;
 INSERT INTO "ExpenseRevenueEvent"(id,"documentId",action,"actorId","actorName",reason,snapshot) VALUES('ere-'||md5(random()::text||clock_timestamp()::text),NEW.id,'document',NEW."createdById",NEW."createdByName",NEW.evidence,to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER er_document_after AFTER INSERT ON "ExpenseRevenueDocument" FOR EACH ROW EXECUTE FUNCTION er_document_after();
CREATE FUNCTION er_nested_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Expense/revenue constraint: Database-generated immutable evidence only' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
CREATE TRIGGER er_schedule_insert_guard BEFORE INSERT ON "ExpenseRevenueSchedule" FOR EACH ROW EXECUTE FUNCTION er_nested_guard();
CREATE TRIGGER er_schedule_immutable BEFORE UPDATE OR DELETE ON "ExpenseRevenueSchedule" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION er_state(document_id TEXT, as_of DATE DEFAULT '9999-12-31') RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE d "ExpenseRevenueDocument"; recognized NUMERIC:=0; funded NUMERIC:=0; settled NUMERIC:=0; next_number INTEGER; fingerprint TEXT;
BEGIN
 SELECT * INTO d FROM "ExpenseRevenueDocument" WHERE id=document_id;
 IF d.id IS NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Document not found' USING ERRCODE='23514';END IF;
 SELECT coalesce(sum((snapshot->>'amount')::numeric) FILTER(WHERE kind IN ('recognize','allocate','adopt')),0),coalesce(sum((snapshot->>'amount')::numeric) FILTER(WHERE kind='fund'),0),coalesce(sum((snapshot->>'amount')::numeric) FILTER(WHERE kind IN ('settle','adopt')),0),coalesce(max((payload->>'number')::integer) FILTER(WHERE kind IN ('allocate','recognize')),0)+1 INTO recognized,funded,settled,next_number FROM "ExpenseRevenueWorkflow" WHERE "documentId"=d.id AND status='posted' AND "postingDate"<=as_of AND ("reversalDate" IS NULL OR "reversalDate">as_of);
 SELECT md5(coalesce(string_agg(id||':'||coalesce("reversalDate"::text,''),',' ORDER BY sequence),'')) INTO fingerprint FROM "ExpenseRevenueWorkflow" WHERE "documentId"=d.id AND status='posted';
 RETURN jsonb_build_object('recognized',recognized::numeric(14,3)::text,'funded',funded::numeric(14,3)::text,'settled',settled::numeric(14,3)::text,'accruedBalance',(recognized-settled-CASE WHEN d.mode IN ('prepaid','deferred') THEN recognized ELSE 0 END)::numeric(14,3)::text,'deferralBalance',(funded-CASE WHEN d.mode IN ('prepaid','deferred') THEN recognized ELSE 0 END)::numeric(14,3)::text,'unrecognized',(d.amount-recognized)::numeric(14,3)::text,'nextNumber',next_number,'fingerprint',fingerprint);
END $$;
CREATE FUNCTION er_plan(document_id TEXT, action TEXT, input JSONB, posting_date DATE) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE d "ExpenseRevenueDocument"; c "ExpenseRevenueClass"; s JSONB; source JSONB; allocation "ExpenseRevenueSchedule"; mapping "CashBankMapping"; value NUMERIC; side INTEGER; prior_date DATE; components JSONB;
BEGIN
 SELECT * INTO d FROM "ExpenseRevenueDocument" WHERE id=document_id;
 IF d.id IS NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Document not found' USING ERRCODE='23514';END IF;
 PERFORM er_assert_class(d."classificationId");SELECT * INTO c FROM "ExpenseRevenueClass" WHERE id=d."classificationId";side:=CASE WHEN c.kind='expense' THEN 1 ELSE -1 END;
 PERFORM accounting_assert_posting_date(posting_date);s:=er_state(d.id);
 SELECT max(greatest("postingDate",coalesce("reversalDate","postingDate"))) INTO prior_date FROM "ExpenseRevenueWorkflow" WHERE "documentId"=d.id AND status='posted';
 IF posting_date<d."sourceDate" OR posting_date<prior_date THEN RAISE EXCEPTION 'Expense/revenue constraint: Posting must not predate source or committed/reversal history' USING ERRCODE='23514';END IF;
 source:=d."sourceSnapshot";
 IF action='adopt' THEN
  IF d.mode<>'paid-expense' OR input<>'{}'::jsonb OR (s->>'recognized')::numeric<>0 THEN RAISE EXCEPTION 'Expense/revenue constraint: Paid expense attribution already active or invalid' USING ERRCODE='23514';END IF;
  source:=er_paid_expense(d."sourceSnapshot"->>'expenseId');IF source IS DISTINCT FROM d."sourceSnapshot" OR posting_date<(source->>'journalDate')::date THEN RAISE EXCEPTION 'Expense/revenue constraint: Existing source changed or attribution predates its journal' USING ERRCODE='23514';END IF;
  value:=d.amount;components:=jsonb_build_array(jsonb_build_object('accountId',c."recognitionAccountId",'signed',value::text),jsonb_build_object('accountId',source->>'cashAccountId','signed',(-value)::text));
 ELSIF action='recognize' OR action='allocate' THEN
  IF action='recognize' AND d.mode='accrual' THEN
   IF input<>'{}'::jsonb OR (s->>'recognized')::numeric<>0 THEN RAISE EXCEPTION 'Expense/revenue constraint: Recognition already active or invalid' USING ERRCODE='23514';END IF;value:=d.amount;
  ELSE
   IF (action='recognize' AND d.mode<>'recurring') OR (action='allocate' AND d.mode NOT IN ('prepaid','deferred')) OR input-'number'<>'{}'::jsonb OR input->>'number' IS NULL OR input->>'number' !~ '^[1-9][0-9]{0,3}$' OR (input->>'number')::integer<>(s->>'nextNumber')::integer THEN RAISE EXCEPTION 'Expense/revenue constraint: Next scheduled recognition/period allocation required' USING ERRCODE='23514';END IF;
   SELECT * INTO allocation FROM "ExpenseRevenueSchedule" WHERE "documentId"=d.id AND number=(input->>'number')::integer;
   IF allocation.id IS NULL OR posting_date<allocation."dueDate" THEN RAISE EXCEPTION 'Expense/revenue constraint: Allocation is not due' USING ERRCODE='23514';END IF;
   value:=allocation.amount;source:=source||jsonb_build_object('scheduleId',allocation.id,'periodId',allocation."periodId",'dueDate',allocation."dueDate");
   IF action='allocate' AND value>(s->>'deferralBalance')::numeric THEN RAISE EXCEPTION 'Expense/revenue constraint: Cannot release unfunded prepaid/deferred balance' USING ERRCODE='23514';END IF;
  END IF;
  components:=jsonb_build_array(jsonb_build_object('accountId',c."recognitionAccountId",'signed',(side*value)::text),jsonb_build_object('accountId',CASE WHEN action='allocate' THEN c."deferralAccountId" ELSE c."accruedAccountId" END,'signed',(-side*value)::text));
 ELSIF action IN ('fund','settle') THEN
  IF input-ARRAY['amount','mappingId','paymentReference']<>'{}'::jsonb OR input->>'amount' IS NULL OR input->>'amount' !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$' OR (input->>'amount')::numeric<=0 OR input->>'paymentReference' IS NULL OR input->>'paymentReference' !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Expense/revenue constraint: Positive settlement amount, mapping and canonical payment reference required' USING ERRCODE='23514';END IF;
  IF er_known_reference(input->>'paymentReference') OR EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE "sourceReference"=input->>'paymentReference') THEN RAISE EXCEPTION 'Expense/revenue constraint: Payment reference already belongs to an operational/accounting event; never pay twice' USING ERRCODE='23514';END IF;
  value:=(input->>'amount')::numeric;
  IF (action='fund' AND (d.mode NOT IN ('prepaid','deferred') OR value>d.amount-(s->>'funded')::numeric)) OR (action='settle' AND (d.mode NOT IN ('accrual','recurring') OR value>(s->>'accruedBalance')::numeric)) THEN RAISE EXCEPTION 'Expense/revenue constraint: Funding or settlement exceeds available recognized balance' USING ERRCODE='23514';END IF;
  SELECT m.* INTO mapping FROM "CashBankMapping" m JOIN "BankAccount" b ON b.id=m."bankAccountId" AND b.active WHERE m.id=input->>'mappingId';
  IF mapping.id IS NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Active mapped cash/bank account required' USING ERRCODE='23514';END IF;PERFORM accounting_assert_ledger_account(mapping."ledgerAccountId");
  source:=source||jsonb_build_object('mappingId',mapping.id,'bankAccountId',mapping."bankAccountId",'cashAccountId',mapping."ledgerAccountId",'paymentReference',input->>'paymentReference');
  components:=jsonb_build_array(jsonb_build_object('accountId',CASE WHEN action='fund' THEN c."deferralAccountId" ELSE c."accruedAccountId" END,'signed',(side*value)::text),jsonb_build_object('accountId',mapping."ledgerAccountId",'signed',(-side*value)::text));
 ELSE RAISE EXCEPTION 'Expense/revenue constraint: Invalid workflow kind' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('documentId',d.id,'classificationId',c.id,'kind',action,'state',s,'amount',value::numeric(14,3)::text,'source',source,'components',components);
END $$;
CREATE FUNCTION er_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE computed JSONB; header "JournalEntry"; reversed "JournalEntry"; latest INTEGER; d "ExpenseRevenueDocument";
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided') OR (TG_OP='UPDATE' AND NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate"));
 PERFORM er_lock();UPDATE "ExpenseRevenueClass" SET "lockVersion"="lockVersion"+1;
 UPDATE "ExpenseRevenueDocument" SET "lockVersion"="lockVersion"+1 WHERE id=NEW."documentId";
 IF NEW.kind NOT IN ('recognize','adopt','allocate','fund','settle') OR NEW.reference !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Expense/revenue constraint: Invalid workflow kind/reference' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL OR NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Unapproved draft required' USING ERRCODE='23514';END IF;NEW.revision:=1;
 ELSE
  IF to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidReason'] THEN RAISE EXCEPTION 'Expense/revenue constraint: Workflow evidence is immutable' USING ERRCODE='23514';END IF;
  IF NOT (OLD.status='draft' AND NEW.status='approved') AND ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Expense/revenue constraint: Approval is immutable' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById"=NEW."createdById" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Expense/revenue constraint: Independent Admin approval and reason required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);SELECT coalesce(max(sequence),0)+1 INTO NEW.sequence FROM "ExpenseRevenueWorkflow" WHERE "documentId"=NEW."documentId";
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Expense/revenue constraint: Void reason required' USING ERRCODE='23514';END IF;
  ELSIF OLD.status='posted' AND NEW.status='posted' AND OLD."reversalDate" IS NULL AND NEW."reversalDate" IS NOT NULL THEN
   IF NEW."reversedById" IS DISTINCT FROM NEW."updatedById" OR NEW."reversedByName" IS DISTINCT FROM NEW."updatedByName" OR length(btrim(coalesce(NEW."reversalReason",''))) NOT BETWEEN 1 AND 2000 OR NEW."journalEntryId" IS DISTINCT FROM OLD."journalEntryId" OR NEW.sequence IS DISTINCT FROM OLD.sequence OR NEW."voidReason" IS DISTINCT FROM OLD."voidReason" THEN RAISE EXCEPTION 'Expense/revenue constraint: Controlled reversal preserves posted evidence' USING ERRCODE='23514';END IF;
   PERFORM accounting_assert_posting_date(NEW."reversalDate");SELECT max(sequence) INTO latest FROM "ExpenseRevenueWorkflow" WHERE "documentId"=NEW."documentId" AND status='posted' AND "reversalDate" IS NULL;
   IF latest<>OLD.sequence OR EXISTS(SELECT 1 FROM "ExpenseRevenueWorkflow" WHERE "documentId"=NEW."documentId" AND status='posted' AND greatest("postingDate",coalesce("reversalDate","postingDate"))>NEW."reversalDate") THEN RAISE EXCEPTION 'Expense/revenue constraint: Reverse latest active event first without backdating' USING ERRCODE='23514';END IF;
   IF OLD.kind<>'adopt' THEN
    SELECT * INTO reversed FROM "JournalEntry" WHERE id=NEW."reversalJournalId";
    IF reversed.status IS DISTINCT FROM 'posted' OR reversed."originalJournalId" IS DISTINCT FROM OLD."journalEntryId" OR reversed."postingDate" IS DISTINCT FROM NEW."reversalDate" OR reversed."postedById" IS DISTINCT FROM NEW."updatedById" OR reversed."reversalReason" IS DISTINCT FROM NEW."reversalReason" THEN RAISE EXCEPTION 'Expense/revenue constraint: Exact AC03 reversal required' USING ERRCODE='23514';END IF;
   ELSIF NEW."reversalJournalId" IS NOT NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Attribution reversal must not reverse existing payment' USING ERRCODE='23514';END IF;
   NEW."reversedAt":=CURRENT_TIMESTAMP;NEW.revision:=OLD.revision+1;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
  ELSE RAISE EXCEPTION 'Expense/revenue constraint: Invalid or immutable state transition' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW."reversalDate" IS NOT NULL OR NEW."reversalJournalId" IS NOT NULL OR NEW."reversedAt" IS NOT NULL OR NEW."reversalReason" IS NOT NULL OR NEW."reversedById" IS NOT NULL OR NEW."reversedByName" IS NOT NULL OR (NEW.status<>'posted' AND (NEW."journalEntryId" IS NOT NULL OR NEW.sequence IS NOT NULL)) OR (NEW.status<>'voided' AND NEW."voidReason" IS NOT NULL) THEN RAISE EXCEPTION 'Expense/revenue constraint: Unexpected posting/reversal/void metadata' USING ERRCODE='23514';END IF;
 IF NEW.status<>'voided' THEN computed:=er_plan(NEW."documentId",NEW.kind,NEW.payload,NEW."postingDate");IF NEW.snapshot IS DISTINCT FROM computed THEN RAISE EXCEPTION 'Expense/revenue constraint: Approved source or available balance changed; replace unposted draft' USING ERRCODE='23514';END IF;END IF;
 IF NEW.status='posted' THEN
  SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";SELECT * INTO d FROM "ExpenseRevenueDocument" WHERE id=NEW."documentId";
  IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL THEN RAISE EXCEPTION 'Expense/revenue constraint: Posted original journal required' USING ERRCODE='23514';END IF;
  IF NEW.kind='adopt' THEN
   IF header.id IS DISTINCT FROM d."adoptedJournalId" THEN RAISE EXCEPTION 'Expense/revenue constraint: Attribute only existing source journal' USING ERRCODE='23514';END IF;
  ELSIF header."postingDate" IS DISTINCT FROM NEW."postingDate" OR header."sourceType" IS DISTINCT FROM 'er-'||NEW.kind OR header."sourceId" IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'workflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'documentId' IS DISTINCT FROM NEW."documentId" OR header."sourceSnapshot"->>'planHash' IS DISTINCT FROM encode(sha256(convert_to(NEW.snapshot::text,'UTF8')),'hex') OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason" THEN RAISE EXCEPTION 'Expense/revenue constraint: Journal must bind approved immutable plan' USING ERRCODE='23514';END IF;
  IF EXISTS((SELECT p."accountId",sum(p.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') p("accountId" TEXT,signed TEXT) GROUP BY p."accountId" HAVING sum(p.signed::numeric)<>0 EXCEPT ALL SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId") UNION ALL (SELECT "accountId",sum(debit-credit) FROM "JournalLine" WHERE "journalEntryId"=header.id GROUP BY "accountId" EXCEPT ALL SELECT p."accountId",sum(p.signed::numeric) FROM jsonb_to_recordset(NEW.snapshot->'components') p("accountId" TEXT,signed TEXT) GROUP BY p."accountId" HAVING sum(p.signed::numeric)<>0)) THEN RAISE EXCEPTION 'Expense/revenue constraint: Journal account amounts differ from subledger plan' USING ERRCODE='23514';END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER er_workflow_guard BEFORE INSERT OR UPDATE ON "ExpenseRevenueWorkflow" FOR EACH ROW EXECUTE FUNCTION er_workflow_guard();
CREATE TRIGGER er_workflow_no_delete BEFORE DELETE ON "ExpenseRevenueWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION er_workflow_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='posted' AND NEW.kind IN ('fund','settle') THEN INSERT INTO "ExpenseRevenueSettlementClaim"(reference,"workflowId",amount) VALUES(NEW.payload->>'paymentReference',NEW.id,(NEW.snapshot->>'amount')::numeric);END IF;
 INSERT INTO "ExpenseRevenueEvent"(id,"documentId","workflowId",action,"actorId","actorName",reason,snapshot) VALUES('ere-'||md5(random()::text||clock_timestamp()::text),NEW."documentId",NEW.id,CASE WHEN TG_OP='INSERT' THEN 'draft' WHEN NEW."reversalDate" IS DISTINCT FROM OLD."reversalDate" THEN 'reverse' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."reversalReason",NEW."voidReason",NEW."approvalReason",NEW.reference),to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER er_workflow_after AFTER INSERT OR UPDATE ON "ExpenseRevenueWorkflow" FOR EACH ROW EXECUTE FUNCTION er_workflow_after();
CREATE TRIGGER er_claim_insert_guard BEFORE INSERT ON "ExpenseRevenueSettlementClaim" FOR EACH ROW EXECUTE FUNCTION er_nested_guard();
CREATE TRIGGER er_claim_immutable BEFORE UPDATE OR DELETE ON "ExpenseRevenueSettlementClaim" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_event_insert_guard BEFORE INSERT ON "ExpenseRevenueEvent" FOR EACH ROW EXECUTE FUNCTION er_nested_guard();
CREATE TRIGGER er_event_immutable BEFORE UPDATE OR DELETE ON "ExpenseRevenueEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION er_journal_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j "JournalEntry"; owned "ExpenseRevenueWorkflow"; refs TEXT[]; ref TEXT;
BEGIN
 SELECT * INTO j FROM "JournalEntry" WHERE id=NEW.id;IF j.status<>'posted' OR NOT EXISTS(SELECT 1 FROM "ExpenseRevenueClass") THEN RETURN NEW;END IF;
 PERFORM er_lock();UPDATE "ExpenseRevenueClass" SET "lockVersion"="lockVersion"+1;
 IF j."sourceType" LIKE 'er-%' THEN
  SELECT * INTO owned FROM "ExpenseRevenueWorkflow" WHERE id=j."sourceId";
  IF owned.status IS DISTINCT FROM 'posted' OR owned.kind='adopt' OR owned."journalEntryId" IS DISTINCT FROM j.id THEN RAISE EXCEPTION 'Expense/revenue constraint: Managed journal must commit with approved workflow' USING ERRCODE='23514';END IF;
 END IF;
 IF j."originalJournalId" IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM "ExpenseRevenueWorkflow" WHERE "journalEntryId"=j."originalJournalId" AND kind<>'adopt' AND ("reversalJournalId" IS DISTINCT FROM j.id OR "reversalDate" IS DISTINCT FROM j."postingDate")) OR EXISTS(SELECT 1 FROM "ExpenseRevenueWorkflow" WHERE "journalEntryId"=j."originalJournalId" AND kind='adopt' AND status='posted' AND ("reversalDate" IS NULL OR "reversalDate">j."postingDate")) THEN RAISE EXCEPTION 'Expense/revenue constraint: Detach attribution or reverse managed workflow before economic journal reversal' USING ERRCODE='23514';END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM "JournalLine" l JOIN "ExpenseRevenueClass" c ON l."accountId" IN (c."accruedAccountId",c."deferralAccountId") WHERE l."journalEntryId"=j.id) AND NOT EXISTS(SELECT 1 FROM "ExpenseRevenueWorkflow" WHERE status='posted' AND kind<>'adopt' AND ("journalEntryId"=j.id OR "reversalJournalId"=j.id)) THEN RAISE EXCEPTION 'Expense/revenue constraint: Accrued/deferral control postings require subledger evidence' USING ERRCODE='23514';END IF;
 IF coalesce(j."sourceType",'') NOT LIKE 'er-%' AND j."originalJournalId" IS NULL THEN
  refs:=ARRAY[upper(j."sourceId"),upper(j."sourceSnapshot"->>'reference')];
  IF j."sourceType"='expense' THEN refs:=refs||ARRAY[(SELECT upper("expenseNumber") FROM "Expense" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='salary-payment' THEN
   refs:=refs||coalesce((SELECT array_agg(upper(x.ref)) FROM "SalaryPayment" s JOIN "Expense" e ON e.id=s."expenseId" OR (s.date=e.date AND s."netPaidAmount"=e.amount AND s."paidFromAccountId"=e."paidFromAccountId" AND lower(regexp_replace(btrim('Salary payment for '||s."employeeName"||' '||s.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(e.description),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g')))) CROSS JOIN LATERAL unnest(ARRAY[e.id,e."expenseNumber"]) x(ref) WHERE s.id=j."sourceId"),ARRAY[]::text[]);
  ELSIF j."sourceType"='internal-transfer' THEN refs:=refs||ARRAY[(SELECT upper("transferNumber") FROM "InternalTransfer" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='customer-payment' THEN refs:=refs||ARRAY[(SELECT upper("receiptNumber") FROM "CustomerPayment" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='supplier-payment' THEN refs:=refs||ARRAY[(SELECT upper("voucherNumber") FROM "SupplierPayment" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='sale' THEN refs:=refs||ARRAY[(SELECT upper("invoiceNumber") FROM "Sale" WHERE id=j."sourceId")];
  ELSIF j."sourceType"='purchase' THEN refs:=refs||ARRAY[(SELECT upper("invoiceNumber") FROM "Purchase" WHERE id=j."sourceId")];END IF;
  FOREACH ref IN ARRAY refs LOOP
   IF EXISTS(SELECT 1 FROM "ExpenseRevenueSettlementClaim" WHERE reference=ref) OR EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE "sourceReference"=ref AND mode<>'paid-expense') THEN RAISE EXCEPTION 'Expense/revenue constraint: Source/payment already belongs to AC12; do not recognize or settle twice' USING ERRCODE='23514';END IF;
  END LOOP;
 END IF;RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER er_journal_commit AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION er_journal_commit();
CREATE FUNCTION er_reference_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind<>'journal' AND NEW."sourceType"<>'expense-revenue-class' THEN
  PERFORM accounting_lock_chart();IF EXISTS(SELECT 1 FROM "ExpenseRevenueClass" WHERE NEW."accountId" IN ("recognitionAccountId","accruedAccountId","deferralAccountId")) THEN RAISE EXCEPTION 'Expense/revenue constraint: Account already mapped to expense/revenue subledger' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER er_reference_role BEFORE INSERT ON "LedgerAccountReference" FOR EACH ROW EXECUTE FUNCTION er_reference_role();
CREATE FUNCTION er_expense_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM er_lock();
 IF EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" WHERE mode='paid-expense' AND "sourceSnapshot"->>'expenseId'=OLD.id) AND (TG_OP='DELETE' OR to_jsonb(NEW)-ARRAY['sortOrder','updatedAt','createdById','createdByName','createdAt','attachmentName','method','paidFromAccountName'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['sortOrder','updatedAt','createdById','createdByName','createdAt','attachmentName','method','paidFromAccountName']) THEN RAISE EXCEPTION 'Expense/revenue constraint: Attributed paid source is immutable; preserve accounting evidence' USING ERRCODE='23514';END IF;RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER er_expense_source_guard BEFORE UPDATE OR DELETE ON "Expense" FOR EACH ROW EXECUTE FUNCTION er_expense_source_guard();
CREATE TRIGGER er_class_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueClass" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_document_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueDocument" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_schedule_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueSchedule" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_workflow_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueWorkflow" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_claim_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueSettlementClaim" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER er_event_no_truncate BEFORE TRUNCATE ON "ExpenseRevenueEvent" EXECUTE FUNCTION accounting_immutable();

-- Acquire a non-blocking shared boundary before older journal triggers take period/chart locks.
-- An existing service may already hold its original journal row for reversal. Failing
-- contention here releases it instead of creating a class-row / journal-row deadlock.
CREATE FUNCTION er_journal_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF EXISTS(SELECT 1 FROM "ExpenseRevenueClass") THEN PERFORM er_lock();END IF;RETURN NEW;END $$;
CREATE TRIGGER a_er_journal_lock BEFORE INSERT OR UPDATE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION er_journal_lock();
-- Salary representations may arrive after an expense attribution. Preserve the
-- same stable relationship in that direction too; never infer from amount alone.
CREATE FUNCTION er_salary_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM er_lock();
 IF EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" d JOIN "Expense" e ON e.id=d."sourceSnapshot"->>'expenseId' WHERE d.mode='paid-expense' AND (NEW."expenseId"=e.id OR (NEW.date=e.date AND NEW."netPaidAmount"=e.amount AND NEW."paidFromAccountId"=e."paidFromAccountId" AND nullif(btrim(NEW."employeeName"),'') IS NOT NULL AND nullif(btrim(NEW.month),'') IS NOT NULL AND lower(regexp_replace(btrim('Salary payment for '||NEW."employeeName"||' '||NEW.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(e.description),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g')))))) THEN RAISE EXCEPTION 'Expense/revenue constraint: Payroll source overlaps an attributed paid expense; explicit ownership review required' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER er_salary_source_guard BEFORE INSERT OR UPDATE ON "SalaryPayment" FOR EACH ROW EXECUTE FUNCTION er_salary_source_guard();
