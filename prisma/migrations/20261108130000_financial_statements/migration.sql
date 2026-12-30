-- CreateTable
CREATE TABLE "FinancialStatementSettings" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "retainedEarningsAccountId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialStatementSettings_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "FinancialCashClassification" (
    "id" TEXT NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    "allocations" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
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
    "approvalReason" TEXT,
    "approvedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "FinancialCashClassification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialPeriodClose" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "acknowledgeIncomplete" BOOLEAN NOT NULL DEFAULT false,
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
    "approvalReason" TEXT,
    "approvedAt" TIMESTAMP(3),
    "sealedAt" TIMESTAMP(3),
    "sealReason" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "FinancialPeriodClose_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialStatementEvent" (
    "id" TEXT NOT NULL,
    "classificationId" TEXT,
    "closeId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialStatementEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinancialCashClassification_journalEntryId_idx" ON "FinancialCashClassification"("journalEntryId");

-- CreateIndex
CREATE INDEX "FinancialPeriodClose_periodId_idx" ON "FinancialPeriodClose"("periodId");

-- CreateIndex
CREATE INDEX "FinancialStatementEvent_classificationId_at_idx" ON "FinancialStatementEvent"("classificationId", "at");

-- CreateIndex
CREATE INDEX "FinancialStatementEvent_closeId_at_idx" ON "FinancialStatementEvent"("closeId", "at");

-- AddForeignKey
ALTER TABLE "FinancialStatementSettings" ADD CONSTRAINT "FinancialStatementSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FinancialStatementSettings" ADD CONSTRAINT "FinancialStatementSettings_retainedEarningsAccountId_fkey" FOREIGN KEY ("retainedEarningsAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FinancialCashClassification" ADD CONSTRAINT "FinancialCashClassification_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FinancialPeriodClose" ADD CONSTRAINT "FinancialPeriodClose_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FinancialStatementEvent" ADD CONSTRAINT "FinancialStatementEvent_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "FinancialCashClassification"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FinancialStatementEvent" ADD CONSTRAINT "FinancialStatementEvent_closeId_fkey" FOREIGN KEY ("closeId") REFERENCES "FinancialPeriodClose"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;


-- AC14 is additive. No operational backfill or automatic financial posting.
CREATE UNIQUE INDEX fs_cash_live ON "FinancialCashClassification"("journalEntryId") WHERE status IN ('draft','approved');
CREATE UNIQUE INDEX fs_close_live ON "FinancialPeriodClose"("periodId") WHERE status<>'voided';
CREATE FUNCTION fs_money(v NUMERIC) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT round(v,3)::text $$;
CREATE FUNCTION fs_report_period(selector TEXT) RETURNS TABLE(id TEXT,code TEXT,"fiscalYearId" TEXT,"startDate" DATE,"endDate" DATE,status TEXT) LANGUAGE sql STABLE AS $$
 SELECT p.id,p.code,p."fiscalYearId",p."startDate",p."endDate",p.status FROM "AccountingPeriod" p WHERE p.id=selector
 UNION ALL SELECT 'FY:'||f.id,f.code,f.id,f."startDate",f."endDate",CASE WHEN NOT EXISTS(SELECT 1 FROM "AccountingPeriod" p WHERE p."fiscalYearId"=f.id) THEN 'unconfigured' WHEN (SELECT coalesce(sum(p."endDate"-p."startDate"+1),0) FROM "AccountingPeriod" p WHERE p."fiscalYearId"=f.id)<f."endDate"-f."startDate"+1 THEN 'partially-configured' WHEN EXISTS(SELECT 1 FROM "AccountingPeriod" p WHERE p."fiscalYearId"=f.id AND p.status='open') THEN 'open' ELSE 'locked' END FROM "AccountingFiscalYear" f WHERE 'FY:'||f.id=selector
$$;
CREATE FUNCTION fs_balances(period_id TEXT) RETURNS TABLE(id TEXT,code TEXT,name TEXT,type TEXT,"parentId" TEXT,active BOOLEAN,"isPosting" BOOLEAN,opening TEXT,debit TEXT,credit TEXT,prior TEXT) LANGUAGE sql STABLE AS $$
 SELECT a.id,a.code,a.name,a.type,a."parentId",a.active,a."isPosting",
 fs_money(coalesce(sum(l.debit-l.credit) FILTER(WHERE j."postingDate"<p."startDate"),0)),
 fs_money(coalesce(sum(l.debit) FILTER(WHERE j."postingDate">=p."startDate"),0)),
 fs_money(coalesce(sum(l.credit) FILTER(WHERE j."postingDate">=p."startDate"),0)),
 fs_money(coalesce(sum(l.debit-l.credit) FILTER(WHERE j."postingDate"<fy."startDate"),0))
 FROM fs_report_period(period_id) p JOIN "AccountingFiscalYear" fy ON fy.id=p."fiscalYearId" CROSS JOIN "LedgerAccount" a
 LEFT JOIN ("JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" AND j.status='posted' AND j."postingDate"<=(SELECT "endDate" FROM fs_report_period(period_id))) ON l."accountId"=a.id
 WHERE p.id=period_id AND a."isPosting" GROUP BY a.id,p."startDate",fy."startDate" ORDER BY a.code,a.id
$$;
CREATE FUNCTION fs_cash_source(journal_id TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('journalId',j.id,'journalNumber',j."journalNumber",'date',j."postingDate",'originalJournalId',j."originalJournalId",'sourceType',j."sourceType",'sourceId',j."sourceId",'debit',fs_money(sum(l.debit) FILTER(WHERE m.id IS NOT NULL)),'credit',fs_money(sum(l.credit) FILTER(WHERE m.id IS NOT NULL)),'net',fs_money(sum(l.debit-l.credit) FILTER(WHERE m.id IS NOT NULL)),'internal',bool_and(m.id IS NOT NULL),'hash',encode(sha256(convert_to(jsonb_agg(jsonb_build_array(l.id,l."accountId",l.debit,l.credit,m.id) ORDER BY l.id)::text,'UTF8')),'hex'))
 FROM "JournalEntry" j JOIN "JournalLine" l ON l."journalEntryId"=j.id LEFT JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId"
 WHERE j.id=journal_id AND j.status='posted' GROUP BY j.id HAVING count(m.id)>0
$$;
CREATE FUNCTION fs_cash_rows(period_id TEXT) RETURNS TABLE(id TEXT,data JSONB) LANGUAGE sql STABLE AS $$
 WITH sources AS MATERIALIZED (
 SELECT j.id,fs_cash_source(j.id) AS s,j."originalJournalId" FROM "JournalEntry" j JOIN fs_report_period(period_id) p ON true WHERE j.status='posted' AND j."postingDate" BETWEEN p."startDate" AND p."endDate" AND EXISTS(SELECT 1 FROM "JournalLine" l JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId" WHERE l."journalEntryId"=j.id)
 ) SELECT s.id,s.s||jsonb_build_object('classification',CASE WHEN (s.s->>'internal')::boolean THEN 'internal' WHEN c.id IS NULL THEN 'unclassified' WHEN c.snapshot IS DISTINCT FROM fs_cash_source(coalesce(s."originalJournalId",s.id)) THEN 'stale' ELSE 'approved' END,'classificationId',c.id,'allocations',CASE WHEN c.id IS NULL THEN '[]'::jsonb ELSE (SELECT jsonb_agg(jsonb_build_object('category',e->>'category','amount',fs_money((e->>'amount')::numeric*CASE WHEN s."originalJournalId" IS NULL THEN 1 ELSE -1 END)) ORDER BY ord) FROM jsonb_array_elements(c.allocations) WITH ORDINALITY a(e,ord)) END) FROM sources s LEFT JOIN "FinancialCashClassification" c ON c."journalEntryId"=coalesce(s."originalJournalId",s.id) AND c.status='approved'
$$;
CREATE FUNCTION fs_cash_summary(period_id TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$
 WITH rows AS MATERIALIZED(SELECT data FROM fs_cash_rows(period_id)), amounts AS(SELECT e->>'category' AS category,(e->>'amount')::numeric AS amount FROM rows CROSS JOIN LATERAL jsonb_array_elements(data->'allocations') e WHERE data->>'classification'='approved')
 SELECT jsonb_build_object('operating',fs_money(coalesce((SELECT sum(amount) FROM amounts WHERE category='operating'),0)),'investing',fs_money(coalesce((SELECT sum(amount) FROM amounts WHERE category='investing'),0)),'financing',fs_money(coalesce((SELECT sum(amount) FROM amounts WHERE category='financing'),0)),'fx',fs_money(coalesce((SELECT sum(amount) FROM amounts WHERE category='fx'),0)),'internal',fs_money(coalesce((SELECT sum(amount) FROM amounts WHERE category='internal'),0)),'unclassified',fs_money(coalesce(sum((data->>'net')::numeric) FILTER(WHERE data->>'classification' NOT IN ('approved','internal')),0)),'gross',jsonb_build_object('debit',fs_money(coalesce(sum((data->>'debit')::numeric),0)),'credit',fs_money(coalesce(sum((data->>'credit')::numeric),0)),'unclassifiedDebit',fs_money(coalesce(sum((data->>'debit')::numeric) FILTER(WHERE data->>'classification' NOT IN ('approved','internal')),0)),'unclassifiedCredit',fs_money(coalesce(sum((data->>'credit')::numeric) FILTER(WHERE data->>'classification' NOT IN ('approved','internal')),0))),'incompleteJournalCount',count(*) FILTER(WHERE data->>'classification' NOT IN ('approved','internal')),'classificationComplete',count(*) FILTER(WHERE data->>'classification' NOT IN ('approved','internal'))=0) FROM rows
$$;
CREATE FUNCTION fs_cash_balances(period_id TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('opening',fs_money(coalesce(sum(l.debit-l.credit) FILTER(WHERE j."postingDate"<p."startDate"),0)),'debit',fs_money(coalesce(sum(l.debit) FILTER(WHERE j."postingDate">=p."startDate"),0)),'credit',fs_money(coalesce(sum(l.credit) FILTER(WHERE j."postingDate">=p."startDate"),0)),'closing',fs_money(coalesce(sum(l.debit-l.credit),0))) FROM fs_report_period(period_id) p LEFT JOIN("JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" AND j.status='posted' JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId") ON j."postingDate"<=p."endDate" WHERE p.id=period_id GROUP BY p.id
$$;
CREATE FUNCTION fs_earnings_candidates(period_id TEXT) RETURNS TABLE(id TEXT,date TEXT,"netPnL" TEXT) LANGUAGE sql STABLE AS $$
 SELECT j.id,j."postingDate"::text,fs_money(sum(l.credit-l.debit) FILTER(WHERE a.type IN ('income','expense'))) FROM fs_report_period(period_id) p JOIN "AccountingFiscalYear" fy ON fy.id=p."fiscalYearId" CROSS JOIN "FinancialStatementSettings" s JOIN "JournalEntry" j ON j.status='posted' AND j."postingDate" BETWEEN fy."startDate" AND p."endDate" JOIN "JournalLine" l ON l."journalEntryId"=j.id JOIN "LedgerAccount" a ON a.id=l."accountId" WHERE p.id=period_id GROUP BY j.id,s."retainedEarningsAccountId" HAVING bool_or(a.id=s."retainedEarningsAccountId") AND bool_or(a.type IN ('income','expense'))
$$;
CREATE FUNCTION fs_gaps(period_id TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object( 'unconfiguredAccountingDays',greatest((p."endDate"-p."startDate"+1)-(SELECT coalesce(sum(least(a."endDate",p."endDate")-greatest(a."startDate",p."startDate")+1),0) FROM "AccountingPeriod" a WHERE a."fiscalYearId"=p."fiscalYearId" AND a."startDate"<=p."endDate" AND a."endDate">=p."startDate"),0),
 'unverifiedBankOpeningSummaries',(SELECT count(*) FROM "BankAccount" b WHERE b."openingBalance"<>0 AND NOT EXISTS(SELECT 1 FROM "CashBankMapping" m JOIN "BankReconciliation" r ON r."mappingId"=m.id AND r.status='completed' AND r."endDate"<=p."endDate" WHERE m."bankAccountId"=b.id)),
 'unreviewedInventoryBatches',(SELECT count(*) FROM "Medicine" m WHERE NOT EXISTS(SELECT 1 FROM "InventoryMovement" x JOIN "InventoryAccountingWorkflow" w ON w.id=x."workflowId" AND w.status='posted' WHERE x."medicineId"=m.id AND x.date<=p."endDate")),
 'pendingDepreciationInstallments',(SELECT count(*) FROM "FixedAssetSchedule" sch CROSS JOIN LATERAL(SELECT fixed_asset_state(sch."assetId",p."endDate") AS state) st WHERE sch."dueDate"<=p."endDate" AND sch.amount>0 AND (state->>'capitalized')::boolean AND NOT(state->>'disposed')::boolean AND sch.number>=(state->>'nextNumber')::integer),
 'pendingScheduledAllocations',(SELECT count(*) FROM "ExpenseRevenueSchedule" sch JOIN "ExpenseRevenueDocument" d ON d.id=sch."documentId" CROSS JOIN LATERAL(SELECT er_state(d.id,p."endDate") AS state) st WHERE sch."dueDate"<=p."endDate" AND d.mode IN ('prepaid','deferred','recurring') AND sch.number>=(state->>'nextNumber')::integer),
 'earningsReviewCount',(SELECT count(*) FROM fs_earnings_candidates(p.id)),'periodEarningsReviewCount',(SELECT count(*) FROM fs_earnings_candidates(p.id) e WHERE e.date::date>=p."startDate"),'accountingCutover',(SELECT "cutoverDate"::text FROM "AccountingSettings" WHERE "companyId"='default'),'unmappedBankAccounts',(SELECT count(*) FROM "BankAccount" b WHERE NOT EXISTS(SELECT 1 FROM "CashBankMapping" m WHERE m."bankAccountId"=b.id)),'operationalReferencesWithoutJournals',(SELECT count(*) FROM (
 SELECT 'sale'::text AS type,id FROM "Sale" WHERE date<=p."endDate" UNION ALL SELECT 'purchase',id FROM "Purchase" WHERE date<=p."endDate" UNION ALL SELECT 'expense',id FROM "Expense" WHERE date<=p."endDate" UNION ALL SELECT 'salary-payment',id FROM "SalaryPayment" WHERE date<=p."endDate" UNION ALL SELECT 'customer-payment',id FROM "CustomerPayment" WHERE date<=p."endDate" UNION ALL SELECT 'supplier-payment',id FROM "SupplierPayment" WHERE date<=p."endDate"
 ) s WHERE NOT EXISTS(SELECT 1 FROM "JournalSourceClaim" c JOIN "JournalEntry" j ON j.id=c."journalEntryId" WHERE c."sourceType"=s.type AND c."sourceId"=s.id AND j.status='posted' AND j."postingDate"<=p."endDate")),'missingSettings',NOT EXISTS(SELECT 1 FROM "FinancialStatementSettings"),'basis','source-reference-counts-not-estimated-balances') FROM fs_report_period(period_id) p WHERE p.id=period_id
$$;
CREATE FUNCTION fs_book(period_id TEXT) RETURNS JSONB LANGUAGE plpgsql STABLE AS $$
DECLARE p "AccountingPeriod";book JSONB;gaps JSONB;cash JSONB;
BEGIN
 SELECT * INTO p FROM "AccountingPeriod" WHERE id=period_id;IF p.id IS NULL THEN RAISE EXCEPTION 'Financial statement constraint: Period not found' USING ERRCODE='23514';END IF;
 cash:=fs_cash_summary(p.id);
 gaps:=fs_gaps(p.id);
 SELECT jsonb_build_object('period',(SELECT to_jsonb(p)-ARRAY['status','lockedById','lockedByName','lockedAt','lockReason']),'fiscalYear',(SELECT to_jsonb(fy) FROM "AccountingFiscalYear" fy WHERE fy.id=p."fiscalYearId"),'settings',(SELECT to_jsonb(s) FROM "FinancialStatementSettings" s),'balances',(SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.code,b.id),'[]'::jsonb) FROM fs_balances(period_id) b),'cash',cash,'cashBalances',fs_cash_balances(p.id),'cashScope',(SELECT coalesce(jsonb_agg(jsonb_build_array(m.id,m."bankAccountId",m."ledgerAccountId") ORDER BY m.id),'[]'::jsonb) FROM "CashBankMapping" m),'cashFingerprint',(SELECT encode(sha256(convert_to(coalesce(jsonb_agg(data ORDER BY id),'[]'::jsonb)::text,'UTF8')),'hex') FROM fs_cash_rows(p.id)),'journalFingerprint',(SELECT encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(j.id,j."postingDate",l.id,l."accountId",l.debit,l.credit) ORDER BY j.id,l.id),'[]'::jsonb)::text,'UTF8')),'hex') FROM "JournalEntry" j JOIN "JournalLine" l ON l."journalEntryId"=j.id WHERE j.status='posted' AND j."postingDate"<=p."endDate"),'gaps',gaps,'incomplete',NOT(cash->>'classificationComplete')::boolean OR (gaps->>'unmappedBankAccounts')::bigint>0 OR (gaps->>'operationalReferencesWithoutJournals')::bigint>0 OR (gaps->>'missingSettings')::boolean OR (gaps->>'earningsReviewCount')::bigint>0 OR (gaps->>'unreviewedInventoryBatches')::bigint>0 OR (gaps->>'pendingDepreciationInstallments')::bigint>0 OR (gaps->>'pendingScheduledAllocations')::bigint>0 OR (gaps->>'unverifiedBankOpeningSummaries')::bigint>0 OR (gaps->>'unconfiguredAccountingDays')::bigint>0) INTO book;
 RETURN book;
END $$;
CREATE FUNCTION fs_assert_unsealed(posting_date DATE) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
 PERFORM er_lock();PERFORM 1 FROM "AccountingSettings" WHERE "companyId"='default' FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "FinancialPeriodClose" c JOIN "AccountingPeriod" p ON p.id=c."periodId" WHERE c.status='sealed' AND posting_date<=p."endDate") THEN RAISE EXCEPTION 'Financial statement constraint: Date is at or before sealed accounting horizon' USING ERRCODE='23514';END IF;
END $$;
CREATE FUNCTION fs_setting_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Financial statement constraint: Policy is immutable' USING ERRCODE='23514';END IF;
 PERFORM er_lock();PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);PERFORM accounting_assert_ledger_account(NEW."retainedEarningsAccountId");
 IF NEW."companyId"<>'default' OR NOT EXISTS(SELECT 1 FROM "LedgerAccount" WHERE id=NEW."retainedEarningsAccountId" AND type='equity') OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Financial statement constraint: Explicit retained equity policy and reason required' USING ERRCODE='23514';END IF;
 INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('fsr-'||md5(random()::text||clock_timestamp()::text),NEW."retainedEarningsAccountId",'mapping','financial-statements',NEW."companyId",NEW."createdById",NEW."createdByName");
 INSERT INTO "FinancialStatementEvent"(id,action,"actorId","actorName",reason,snapshot) VALUES('fse-'||md5(random()::text||clock_timestamp()::text),'configure',NEW."createdById",NEW."createdByName",NEW.reason,to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER fs_setting_guard BEFORE INSERT OR UPDATE OR DELETE ON "FinancialStatementSettings" FOR EACH ROW EXECUTE FUNCTION fs_setting_guard();
CREATE FUNCTION fs_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original JSONB;changed JSONB;src JSONB;amount NUMERIC;positive NUMERIC:=0;negative NUMERIC:=0;internal NUMERIC:=0;e JSONB;p "AccountingPeriod";posted_date DATE;creator TEXT;book JSONB;
BEGIN
 PERFORM er_lock();PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",NEW.status IN ('approved','voided','sealed'));PERFORM 1 FROM "AccountingSettings" WHERE "companyId"='default' FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM "FinancialStatementSettings") THEN RAISE EXCEPTION 'Financial statement constraint: Configure statement policy first' USING ERRCODE='23514';END IF;
 IF TG_TABLE_NAME='FinancialCashClassification' THEN
  SELECT "postingDate" INTO posted_date FROM "JournalEntry" WHERE id=NEW."journalEntryId" AND status='posted' AND "originalJournalId" IS NULL;
  src:=fs_cash_source(NEW."journalEntryId");IF TG_OP='UPDATE' AND NEW.status='voided' THEN src:=OLD.snapshot;END IF;IF posted_date IS NULL OR src IS NULL OR (src->>'internal')::boolean OR NEW.snapshot IS DISTINCT FROM src THEN RAISE EXCEPTION 'Financial statement constraint: Exact posted original mixed cash journal snapshot required' USING ERRCODE='23514';END IF;
  IF NOT (TG_OP='UPDATE' AND NEW.status='voided' AND OLD.status='draft') THEN PERFORM accounting_assert_posting_date(posted_date);PERFORM fs_assert_unsealed(posted_date);END IF;
  IF NEW.status='approved' OR (TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='voided') THEN
   PERFORM 1 FROM "AccountingPeriod" locked_period WHERE EXISTS(SELECT 1 FROM "JournalEntry" j WHERE j.status='posted' AND (j.id=NEW."journalEntryId" OR j."originalJournalId"=NEW."journalEntryId") AND j."postingDate" BETWEEN locked_period."startDate" AND locked_period."endDate") FOR UPDATE;
   IF EXISTS(SELECT 1 FROM "JournalEntry" j JOIN "AccountingPeriod" locked_period ON j."postingDate" BETWEEN locked_period."startDate" AND locked_period."endDate" WHERE j.status='posted' AND (j.id=NEW."journalEntryId" OR j."originalJournalId"=NEW."journalEntryId") AND locked_period.status='locked') THEN RAISE EXCEPTION 'Financial statement constraint: Original and inherited locked reversal classifications are immutable' USING ERRCODE='23514';END IF;
  END IF;
  IF jsonb_typeof(NEW.allocations) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.allocations) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Financial statement constraint: Explicit cash classifications required' USING ERRCODE='23514';END IF;
  FOR e IN SELECT * FROM jsonb_array_elements(NEW.allocations) LOOP
   IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR e-ARRAY['category','amount']<>'{}'::jsonb OR e->>'category' IS NULL OR e->>'category' NOT IN ('operating','investing','financing','fx','internal') OR jsonb_typeof(e->'amount') IS DISTINCT FROM 'string' OR e->>'amount' !~ '^-?[0-9]{1,12}(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'Financial statement constraint: Valid signed category and exact money required' USING ERRCODE='23514';END IF;
   amount:=(e->>'amount')::numeric;IF amount=0 THEN RAISE EXCEPTION 'Financial statement constraint: Nonzero classification required' USING ERRCODE='23514';END IF;positive:=positive+greatest(amount,0);negative:=negative+greatest(-amount,0);IF e->>'category'='internal' THEN internal:=internal+amount;END IF;
  END LOOP;
  IF positive<>(src->>'debit')::numeric OR negative<>(src->>'credit')::numeric OR internal<>0 THEN RAISE EXCEPTION 'Financial statement constraint: Full gross cash conservation and balanced internal exclusions required' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO p FROM "AccountingPeriod" WHERE id=NEW."periodId" FOR UPDATE;
  IF p.id IS NULL OR (p.status<>'open' AND NEW.status<>'voided') THEN RAISE EXCEPTION 'Financial statement constraint: Close an open accounting period only' USING ERRCODE='23514';END IF;
  IF NEW.status<>'voided' THEN PERFORM fs_assert_unsealed(p."endDate");END IF;
 END IF;
 IF length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Financial statement constraint: Evidence reason required' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."voidReason" IS NOT NULL OR (TG_TABLE_NAME='FinancialPeriodClose' AND (to_jsonb(NEW)->>'sealedAt' IS NOT NULL OR to_jsonb(NEW)->>'sealReason' IS NOT NULL)) THEN RAISE EXCEPTION 'Financial statement constraint: New unapproved draft required' USING ERRCODE='23514';END IF;NEW.revision:=1;
 ELSE
  original:=to_jsonb(OLD);changed:=to_jsonb(NEW);
  IF changed-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','sealedAt','sealReason','voidReason'] IS DISTINCT FROM original-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','sealedAt','sealReason','voidReason'] THEN RAISE EXCEPTION 'Financial statement constraint: Frozen evidence cannot be edited' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById"=NEW."createdById" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Financial statement constraint: Independent Admin approval and reason required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSE
   IF changed->'approvedById' IS DISTINCT FROM original->'approvedById' OR changed->'approvedByName' IS DISTINCT FROM original->'approvedByName' OR changed->'approvedAt' IS DISTINCT FROM original->'approvedAt' OR changed->'approvalReason' IS DISTINCT FROM original->'approvalReason' THEN RAISE EXCEPTION 'Financial statement constraint: Approval is immutable' USING ERRCODE='23514';END IF;
   IF NEW.status='voided' AND (OLD.status='draft' OR OLD.status='approved') THEN
    IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Financial statement constraint: Void reason required' USING ERRCODE='23514';END IF;
   ELSIF TG_TABLE_NAME='FinancialPeriodClose' AND OLD.status='approved' AND NEW.status='sealed' THEN
    PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
    IF EXISTS(SELECT 1 FROM "AccountingPeriod" WHERE "startDate"<p."startDate" AND status<>'locked') THEN RAISE EXCEPTION 'Financial statement constraint: Lock preceding periods before sealing later statements' USING ERRCODE='23514';END IF;
   ELSE RAISE EXCEPTION 'Financial statement constraint: Invalid or immutable transition' USING ERRCODE='23514';END IF;
  END IF;NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW.status<>'voided' AND NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Financial statement constraint: Unexpected void metadata' USING ERRCODE='23514';END IF;
 IF TG_TABLE_NAME='FinancialPeriodClose' THEN
  IF NEW.status<>'voided' THEN book:=fs_book(NEW."periodId");IF NEW.snapshot IS DISTINCT FROM book OR ((book->>'incomplete')::boolean AND NOT NEW."acknowledgeIncomplete") THEN RAISE EXCEPTION 'Financial statement constraint: Refresh stale snapshot and explicitly acknowledge incomplete source evidence' USING ERRCODE='23514';END IF;END IF;
  IF NEW.status='sealed' THEN
   IF length(btrim(coalesce(NEW."sealReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Financial statement constraint: Seal acknowledgement reason required' USING ERRCODE='23514';END IF;NEW."sealedAt":=CURRENT_TIMESTAMP;
   UPDATE "AccountingPeriod" SET status='locked',"lockedById"=NEW."updatedById","lockedByName"=NEW."updatedByName","lockedAt"=CURRENT_TIMESTAMP,"lockReason"='Financial statement close: '||NEW.reason WHERE id=NEW."periodId";
  ELSIF to_jsonb(NEW)->>'sealedAt' IS NOT NULL OR to_jsonb(NEW)->>'sealReason' IS NOT NULL THEN RAISE EXCEPTION 'Financial statement constraint: Unexpected seal metadata' USING ERRCODE='23514';END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER fs_cash_guard BEFORE INSERT OR UPDATE ON "FinancialCashClassification" FOR EACH ROW EXECUTE FUNCTION fs_workflow_guard();
CREATE TRIGGER fs_close_guard BEFORE INSERT OR UPDATE ON "FinancialPeriodClose" FOR EACH ROW EXECUTE FUNCTION fs_workflow_guard();
CREATE FUNCTION fs_workflow_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "FinancialStatementEvent"(id,"classificationId","closeId",action,"actorId","actorName",reason,snapshot) VALUES('fse-'||md5(random()::text||clock_timestamp()::text),CASE WHEN TG_TABLE_NAME='FinancialCashClassification' THEN NEW.id ELSE NULL END,CASE WHEN TG_TABLE_NAME='FinancialPeriodClose' THEN NEW.id ELSE NULL END,NEW.status,NEW."updatedById",NEW."updatedByName",coalesce(to_jsonb(NEW)->>'sealReason',NEW."voidReason",NEW."approvalReason",NEW.reason),to_jsonb(NEW));RETURN NEW;
END $$;
CREATE TRIGGER fs_cash_audit AFTER INSERT OR UPDATE ON "FinancialCashClassification" FOR EACH ROW EXECUTE FUNCTION fs_workflow_audit();
CREATE TRIGGER fs_close_audit AFTER INSERT OR UPDATE ON "FinancialPeriodClose" FOR EACH ROW EXECUTE FUNCTION fs_workflow_audit();
CREATE FUNCTION fs_nested_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Financial statement constraint: Database-generated audit only' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
CREATE TRIGGER fs_nested_event BEFORE INSERT ON "FinancialStatementEvent" FOR EACH ROW EXECUTE FUNCTION fs_nested_event();
CREATE TRIGGER fs_event_immutable BEFORE UPDATE OR DELETE ON "FinancialStatementEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fs_cash_no_delete BEFORE DELETE ON "FinancialCashClassification" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER fs_close_no_delete BEFORE DELETE ON "FinancialPeriodClose" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION fs_sealed_posting_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW.status='posted' AND EXISTS(SELECT 1 FROM "FinancialStatementSettings") THEN PERFORM fs_assert_unsealed(NEW."postingDate");END IF;RETURN NEW;END $$;
CREATE TRIGGER a_fs_sealed_posting BEFORE INSERT OR UPDATE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION fs_sealed_posting_guard();
CREATE FUNCTION fs_cash_scope_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM er_lock();PERFORM 1 FROM "AccountingSettings" WHERE "companyId"='default' FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "FinancialCashClassification" f JOIN "JournalEntry" j ON (j.id=f."journalEntryId" OR j."originalJournalId"=f."journalEntryId") JOIN "JournalLine" l ON l."journalEntryId"=j.id JOIN "AccountingPeriod" p ON j."postingDate" BETWEEN p."startDate" AND p."endDate" WHERE f.status='approved' AND p.status='locked' AND l."accountId"=NEW."ledgerAccountId") THEN RAISE EXCEPTION 'Financial statement constraint: Cash role change would invalidate a locked classification' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" AND j.status='posted' JOIN "AccountingPeriod" p ON j."postingDate"<=p."endDate" JOIN "FinancialPeriodClose" c ON c."periodId"=p.id AND c.status='sealed' WHERE l."accountId"=NEW."ledgerAccountId") THEN RAISE EXCEPTION 'Financial statement constraint: New cash mapping cannot reinterpret sealed historical journals' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER a_fs_cash_scope BEFORE INSERT ON "CashBankMapping" FOR EACH ROW EXECUTE FUNCTION fs_cash_scope_guard();
DO $$ DECLARE table_name TEXT;BEGIN FOREACH table_name IN ARRAY ARRAY['FinancialStatementSettings','FinancialCashClassification','FinancialPeriodClose','FinancialStatementEvent'] LOOP EXECUTE format('CREATE TRIGGER fs_no_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',table_name);END LOOP;END $$;
