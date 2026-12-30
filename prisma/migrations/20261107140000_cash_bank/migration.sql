-- Additive AC-07. No operational updates, seeds, or production backfill.

-- CreateTable
CREATE TABLE "CashBankMapping" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "bankAccountId" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "accountType" TEXT NOT NULL,
    "ledgerAccountId" TEXT NOT NULL,
    "allowNegative" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashBankMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashMovement" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mappingId" TEXT NOT NULL,
    "destinationMappingId" TEXT,
    "counterAccountId" TEXT,
    "postingDate" DATE NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "description" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "journalEntryId" TEXT,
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

    CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashMovementEvent" (
    "id" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashMovementEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankReconciliation" (
    "id" TEXT NOT NULL,
    "mappingId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "statementReference" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "openingBalance" DECIMAL(14,3) NOT NULL,
    "closingBalance" DECIMAL(14,3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT NOT NULL,
    "updatedByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "completedById" TEXT,
    "completedByName" TEXT,
    "completedAt" TIMESTAMP(3),
    "completionReason" TEXT,
    "duplicateReviewReason" TEXT,
    "voidedById" TEXT,
    "voidedByName" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "BankReconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankStatementLine" (
    "id" TEXT NOT NULL,
    "reconciliationId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "reference" TEXT NOT NULL,

    CONSTRAINT "BankStatementLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankReconciliationMatch" (
    "id" TEXT NOT NULL,
    "reconciliationId" TEXT NOT NULL,
    "statementLineId" TEXT NOT NULL,
    "journalLineId" TEXT NOT NULL,
    "matchedById" TEXT NOT NULL,
    "matchedByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankReconciliationMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankReconciliationEvent" (
    "id" TEXT NOT NULL,
    "reconciliationId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankReconciliationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashBankMapping_bankAccountId_key" ON "CashBankMapping"("bankAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "CashBankMapping_ledgerAccountId_key" ON "CashBankMapping"("ledgerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_journalEntryId_key" ON "CashMovement"("journalEntryId");

-- CreateIndex
CREATE INDEX "CashMovement_sourceType_sourceId_idx" ON "CashMovement"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "CashMovement_mappingId_postingDate_idx" ON "CashMovement"("mappingId", "postingDate");

-- CreateIndex
CREATE INDEX "CashMovementEvent_movementId_at_idx" ON "CashMovementEvent"("movementId", "at");

-- CreateIndex
CREATE INDEX "BankReconciliation_mappingId_startDate_idx" ON "BankReconciliation"("mappingId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "BankStatementLine_reconciliationId_lineNumber_key" ON "BankStatementLine"("reconciliationId", "lineNumber");

-- CreateIndex
CREATE UNIQUE INDEX "BankStatementLine_reconciliationId_externalId_key" ON "BankStatementLine"("reconciliationId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "BankReconciliationMatch_statementLineId_key" ON "BankReconciliationMatch"("statementLineId");

-- CreateIndex
CREATE INDEX "BankReconciliationMatch_journalLineId_idx" ON "BankReconciliationMatch"("journalLineId");

-- CreateIndex
CREATE UNIQUE INDEX "BankReconciliationMatch_reconciliationId_journalLineId_key" ON "BankReconciliationMatch"("reconciliationId", "journalLineId");

-- CreateIndex
CREATE INDEX "BankReconciliationEvent_reconciliationId_at_idx" ON "BankReconciliationEvent"("reconciliationId", "at");

-- AddForeignKey
ALTER TABLE "CashBankMapping" ADD CONSTRAINT "CashBankMapping_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashBankMapping" ADD CONSTRAINT "CashBankMapping_ledgerAccountId_fkey" FOREIGN KEY ("ledgerAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "CashBankMapping"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_destinationMappingId_fkey" FOREIGN KEY ("destinationMappingId") REFERENCES "CashBankMapping"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_counterAccountId_fkey" FOREIGN KEY ("counterAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CashMovementEvent" ADD CONSTRAINT "CashMovementEvent_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "CashMovement"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankReconciliation" ADD CONSTRAINT "BankReconciliation_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "CashBankMapping"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankStatementLine" ADD CONSTRAINT "BankStatementLine_reconciliationId_fkey" FOREIGN KEY ("reconciliationId") REFERENCES "BankReconciliation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankReconciliationMatch" ADD CONSTRAINT "BankReconciliationMatch_reconciliationId_fkey" FOREIGN KEY ("reconciliationId") REFERENCES "BankReconciliation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankReconciliationMatch" ADD CONSTRAINT "BankReconciliationMatch_statementLineId_fkey" FOREIGN KEY ("statementLineId") REFERENCES "BankStatementLine"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankReconciliationMatch" ADD CONSTRAINT "BankReconciliationMatch_journalLineId_fkey" FOREIGN KEY ("journalLineId") REFERENCES "JournalLine"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "BankReconciliationEvent" ADD CONSTRAINT "BankReconciliationEvent_reconciliationId_fkey" FOREIGN KEY ("reconciliationId") REFERENCES "BankReconciliation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "CashBankMapping" ADD CHECK ("accountType" IN ('Cashbox','Bank') AND ("accountType"='Bank' OR NOT "allowNegative")), ADD CHECK (revision>=0 AND reason ~ '[^[:space:]]');
ALTER TABLE "CashMovement" ADD CHECK (kind IN ('expense-payment','payroll-payment','transfer','owner-withdrawal','employee-advance','deposit','withdrawal')),
 ADD CHECK (amount>0 AND amount<>'NaN'::numeric), ADD CHECK (description ~ '[^[:space:]]'), ADD CHECK (jsonb_typeof(snapshot)='object'),
 ADD CHECK (status IN ('draft','approved','posted','voided')),
 ADD CHECK ((status='posted')=("journalEntryId" IS NOT NULL)),
 ADD CHECK (status NOT IN ('approved','posted') OR ("approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND coalesce("approvalReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status<>'voided' OR ("voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND coalesce("voidReason",'') ~ '[^[:space:]]'));
CREATE UNIQUE INDEX "CashMovement_live_source_key" ON "CashMovement"("sourceType","sourceId") WHERE status<>'voided';
ALTER TABLE "BankReconciliation" ADD CHECK ("startDate"<="endDate"), ADD CHECK (status IN ('draft','completed','voided')), ADD CHECK ("openingBalance"<>'NaN'::numeric AND "closingBalance"<>'NaN'::numeric),
 ADD CHECK (reason ~ '[^[:space:]]' AND "statementReference" ~ '[^[:space:]]'),
 ADD CHECK (status<>'completed' OR ("completedById" IS NOT NULL AND "completedByName" IS NOT NULL AND "completedAt" IS NOT NULL AND coalesce("completionReason",'') ~ '[^[:space:]]')),
 ADD CHECK (status<>'voided' OR ("voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND coalesce("voidReason",'') ~ '[^[:space:]]'));
CREATE UNIQUE INDEX "BankReconciliation_live_code" ON "BankReconciliation"("mappingId",code) WHERE status<>'voided';
CREATE UNIQUE INDEX "BankReconciliation_one_draft" ON "BankReconciliation"("mappingId") WHERE status='draft';
ALTER TABLE "BankStatementLine" ADD CHECK (amount<>0 AND amount<>'NaN'::numeric), ADD CHECK ("externalId" ~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$'), ADD CHECK (reference ~ '[^[:space:]]');
ALTER TABLE "BankReconciliationMatch" ADD CHECK (reason ~ '[^[:space:]]');

CREATE FUNCTION accounting_cash_actor(actor_id TEXT, actor_name TEXT, admin_only BOOLEAN DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM "User" WHERE id=actor_id AND name=actor_name AND status='Active' AND (role='Admin' OR (NOT admin_only AND role='Accountant'))) THEN
  RAISE EXCEPTION 'Cash/bank accounting authority required' USING ERRCODE='23514';
 END IF;
END $$;
CREATE FUNCTION accounting_cash_balance_check(ledger_id TEXT, allow_negative BOOLEAN) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF NOT allow_negative AND EXISTS (
  SELECT 1 FROM (SELECT sum(delta) OVER (ORDER BY day) AS balance FROM (
   SELECT j."postingDate" AS day,sum(l.debit-l.credit) AS delta FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId"
   WHERE l."accountId"=ledger_id AND j.status='posted' GROUP BY j."postingDate"
  ) daily) running WHERE balance<0
 ) THEN RAISE EXCEPTION 'Cash/bank negative balance policy rejects this posting or historical mapping' USING ERRCODE='23514'; END IF;
END $$;
CREATE FUNCTION accounting_cash_mapping_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank "BankAccount";
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'revision' IS DISTINCT FROM to_jsonb(OLD)-'revision' OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Cash/bank mapping and policy are immutable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 PERFORM accounting_cash_actor(NEW."createdById",NEW."createdByName",true);
 SELECT * INTO bank FROM "BankAccount" WHERE id=NEW."bankAccountId" AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'An active operational cash/bank account is required' USING ERRCODE='23514'; END IF;
 NEW."accountName":=bank.name; NEW."accountType":=bank.type::text;
 IF bank.type='Cashbox' AND NEW."allowNegative" THEN RAISE EXCEPTION 'Cashboxes cannot allow overdrafts' USING ERRCODE='23514'; END IF;
 PERFORM accounting_assert_ledger_account(NEW."ledgerAccountId");
 IF NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id=NEW."ledgerAccountId" AND type='asset') THEN RAISE EXCEPTION 'Cash/bank mapping requires an asset posting leaf' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM "ReceivableControl" WHERE "accountId"=NEW."ledgerAccountId") THEN RAISE EXCEPTION 'Cash cannot use the receivable control account' USING ERRCODE='23514'; END IF;
 PERFORM accounting_cash_balance_check(NEW."ledgerAccountId",NEW."allowNegative");
 INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES
  (md5(random()::text||clock_timestamp()::text),NEW."ledgerAccountId",'mapping','cash-bank',NEW.id,NEW."createdById",NEW."createdByName");
 NEW.revision:=0; NEW."createdAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_cash_mapping_guard BEFORE INSERT OR UPDATE ON "CashBankMapping" FOR EACH ROW EXECUTE FUNCTION accounting_cash_mapping_guard();
CREATE FUNCTION accounting_cash_post_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mapping "CashBankMapping"; sealed DATE; legacy JSONB; source_ledger TEXT; destination_ledger TEXT;
BEGIN
 IF NEW.status<>'posted' OR OLD.status='posted' THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM "CashBankMapping" m JOIN "JournalLine" l ON l."accountId"=m."ledgerAccountId" WHERE l."journalEntryId"=NEW.id) THEN RETURN NEW; END IF;
 IF NEW."sourceType" IN ('expense','salary-payment','internal-transfer','withdrawal') THEN
  legacy:=accounting_cash_source(NEW."sourceType",NEW."sourceId");
 ELSIF NEW."sourceType"='customer-payment' THEN
  SELECT jsonb_build_object('bankAccountId',"bankAccountId") INTO legacy FROM "CustomerPayment" WHERE id=NEW."sourceId";
 ELSIF NEW."sourceType"='supplier-payment' THEN
  SELECT jsonb_build_object('bankAccountId',"bankAccountId") INTO legacy FROM "SupplierPayment" WHERE id=NEW."sourceId";
 END IF;
 IF NEW."sourceType"='internal-transfer' AND legacy IS NOT NULL THEN
  SELECT "ledgerAccountId" INTO source_ledger FROM "CashBankMapping" WHERE "bankAccountId"=legacy->>'bankAccountId';
  SELECT "ledgerAccountId" INTO destination_ledger FROM "CashBankMapping" WHERE "bankAccountId"=legacy->>'destinationBankAccountId';
  IF source_ledger IS NULL OR destination_ledger IS NULL OR source_ledger=destination_ledger OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=NEW.id)<>2
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=NEW.id AND "accountId"=source_ledger AND credit=(legacy->>'amount')::numeric AND debit=0)
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=NEW.id AND "accountId"=destination_ledger AND debit=(legacy->>'amount')::numeric AND credit=0) THEN RAISE EXCEPTION 'Internal transfers must move only between mapped cash/bank accounts' USING ERRCODE='23514'; END IF;
 END IF;
 FOR mapping IN SELECT DISTINCT m.* FROM "CashBankMapping" m JOIN "JournalLine" l ON l."accountId"=m."ledgerAccountId" WHERE l."journalEntryId"=NEW.id ORDER BY m.id LOOP
  UPDATE "CashBankMapping" SET revision=revision+1 WHERE id=mapping.id;
  IF legacy IS NOT NULL AND mapping."bankAccountId" IS DISTINCT FROM legacy->>'bankAccountId' AND (NEW."sourceType"<>'internal-transfer' OR mapping."bankAccountId" IS DISTINCT FROM legacy->>'destinationBankAccountId') THEN RAISE EXCEPTION 'Cash journal must use its operational source account mapping' USING ERRCODE='23514'; END IF;
  SELECT max("endDate") INTO sealed FROM "BankReconciliation" WHERE "mappingId"=mapping.id AND status='completed';
  IF NEW."postingDate"<=sealed THEN RAISE EXCEPTION 'Completed bank reconciliation blocks backdated postings; use a later reversal' USING ERRCODE='23514'; END IF;
  PERFORM accounting_cash_balance_check(mapping."ledgerAccountId",mapping."allowNegative");
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_cash_post_guard AFTER UPDATE OF status ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION accounting_cash_post_guard();

CREATE FUNCTION accounting_cash_source(source_type TEXT, source_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE data JSONB; salary "SalaryPayment";
BEGIN
 IF source_type='expense' THEN
  SELECT to_jsonb(e) INTO data FROM "Expense" e WHERE id=source_id;
  IF lower(coalesce(data->>'source',''))='salary' OR lower(coalesce(data->>'categoryName',''))='salaries' OR EXISTS (SELECT 1 FROM "SalaryPayment" WHERE "expenseId"=source_id) THEN
   RAISE EXCEPTION 'Payroll-backed expenses must use their salary-payment identity' USING ERRCODE='23514';
  END IF;
  RETURN CASE WHEN data IS NULL THEN NULL ELSE jsonb_build_object('date',data->>'date','amount',data->>'amount','bankAccountId',data->>'paidFromAccountId','reference',data->>'expenseNumber') END;
 ELSIF source_type='salary-payment' THEN
  SELECT * INTO salary FROM "SalaryPayment" WHERE id=source_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM "JournalSourceClaim" c JOIN "Expense" e ON c."sourceType"='expense' AND c."sourceId"=e.id
    WHERE e.id=salary."expenseId" OR ((lower(e.source)='salary' OR lower(e."categoryName")='salaries')
      AND e.date=salary.date AND e.amount=salary."netPaidAmount" AND e."paidFromAccountId"=salary."paidFromAccountId"
      AND (lower(regexp_replace(btrim(e.description),'\s+',' ','g'))=lower(regexp_replace(btrim('Salary payment for '||salary."employeeName"||' '||salary.month),'\s+',' ','g'))
       OR lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g'))=lower(regexp_replace(btrim('Salary payment for '||salary."employeeName"||' '||salary.month),'\s+',' ','g'))))) THEN
   RAISE EXCEPTION 'The payroll expense representation already has a journal; do not post payroll twice' USING ERRCODE='23514';
  END IF;
  RETURN jsonb_build_object('date',salary.date,'amount',salary."netPaidAmount"::text,'bankAccountId',salary."paidFromAccountId",'employeeName',salary."employeeName",'month',salary.month,'expenseId',salary."expenseId");
 ELSIF source_type='internal-transfer' THEN
  SELECT to_jsonb(t) INTO data FROM "InternalTransfer" t WHERE id=source_id;
  RETURN CASE WHEN data IS NULL THEN NULL ELSE jsonb_build_object('date',data->>'date','amount',data->>'amount','bankAccountId',data->>'fromAccountId','destinationBankAccountId',data->>'toAccountId','reference',data->>'transferNumber') END;
 ELSIF source_type='withdrawal' THEN
  SELECT to_jsonb(w) INTO data FROM "Withdrawal" w WHERE id=source_id;
  RETURN CASE WHEN data IS NULL THEN NULL ELSE jsonb_build_object('date',data->>'date','amount',data->>'amount','bankAccountId',data->>'accountId','withdrawnBy',data->>'withdrawnBy','type',data->>'type') END;
 END IF;
 RAISE EXCEPTION 'Unsupported operational cash source' USING ERRCODE='23514';
END $$;
CREATE FUNCTION accounting_cash_movement_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mapping "CashBankMapping"; destination "CashBankMapping"; counter "LedgerAccount"; header "JournalEntry"; source JSONB; debit_id TEXT; credit_id TEXT; admin_action BOOLEAN;
BEGIN
 admin_action:=NEW.status IN ('approved','voided');
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",admin_action);
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL THEN
   RAISE EXCEPTION 'Cash movements start as unapproved drafts' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"=NEW."sourceType" AND "sourceId"=NEW."sourceId") THEN RAISE EXCEPTION 'Cash source already posted; do not create another movement' USING ERRCODE='23514'; END IF;
  NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
  IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','journalEntryId','voidedById','voidedByName','voidedAt','voidReason']) THEN RAISE EXCEPTION 'Cash movement payload is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   IF NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."createdById"=NEW."approvedById" THEN RAISE EXCEPTION 'Independent cash approval required' USING ERRCODE='23514'; END IF;
   NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   IF (to_jsonb(NEW)->'approvedById') IS DISTINCT FROM (to_jsonb(OLD)->'approvedById') OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Cash approval is immutable' USING ERRCODE='23514'; END IF;
   PERFORM accounting_cash_actor(NEW."approvedById",NEW."approvedByName",true);
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   IF NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName" OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN RAISE EXCEPTION 'Void requires the unchanged cash request and actor' USING ERRCODE='23514'; END IF;
   NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Invalid or immutable cash movement transition' USING ERRCODE='23514'; END IF;
  NEW.revision:=OLD.revision+1;
 END IF;
 IF NEW.status='voided' THEN NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW; END IF;
 SELECT * INTO mapping FROM "CashBankMapping" WHERE id=NEW."mappingId";
 PERFORM accounting_assert_ledger_account(mapping."ledgerAccountId");
 IF NEW.kind='transfer' THEN
  SELECT * INTO destination FROM "CashBankMapping" WHERE id=NEW."destinationMappingId";
  IF destination.id IS NULL OR destination.id=mapping.id OR NEW."counterAccountId" IS NOT NULL THEN RAISE EXCEPTION 'Transfers require two distinct mapped cash accounts' USING ERRCODE='23514'; END IF;
  PERFORM accounting_assert_ledger_account(destination."ledgerAccountId");
  debit_id:=destination."ledgerAccountId"; credit_id:=mapping."ledgerAccountId";
 ELSE
  IF NEW."destinationMappingId" IS NOT NULL THEN RAISE EXCEPTION 'Only transfers have a destination mapping' USING ERRCODE='23514'; END IF;
  PERFORM accounting_assert_ledger_account(NEW."counterAccountId"); SELECT * INTO counter FROM "LedgerAccount" WHERE id=NEW."counterAccountId";
  IF EXISTS (SELECT 1 FROM "CashBankMapping" WHERE "ledgerAccountId"=counter.id) OR EXISTS (SELECT 1 FROM "ReceivableControl" WHERE "accountId"=counter.id) OR EXISTS (SELECT 1 FROM "PayableControl" WHERE "accountId"=counter.id) THEN RAISE EXCEPTION 'Use a transfer or existing AR/AP settlement service for control accounts' USING ERRCODE='23514'; END IF;
  IF (NEW.kind='expense-payment' AND counter.type<>'expense') OR (NEW.kind='payroll-payment' AND counter.type NOT IN ('expense','liability')) OR
     (NEW.kind='owner-withdrawal' AND counter.type<>'equity') OR (NEW.kind='employee-advance' AND counter.type<>'asset') OR
     (NEW.kind IN ('deposit','withdrawal') AND counter.type NOT IN ('asset','liability','equity')) THEN RAISE EXCEPTION 'Invalid cash counter-account classification' USING ERRCODE='23514'; END IF;
  debit_id:=CASE WHEN NEW.kind='deposit' THEN mapping."ledgerAccountId" ELSE counter.id END;
  credit_id:=CASE WHEN NEW.kind='deposit' THEN counter.id ELSE mapping."ledgerAccountId" END;
 END IF;
 IF NEW.kind='employee-advance' AND (coalesce(NEW.snapshot->>'employeeReference','') !~ '[^[:space:]]' OR coalesce(NEW.snapshot->>'employeeName','') !~ '[^[:space:]]') THEN RAISE EXCEPTION 'Employee advances require stable employee reference and name' USING ERRCODE='23514'; END IF;
 IF NEW."sourceType" IN ('expense','salary-payment','internal-transfer','withdrawal') THEN
  source:=accounting_cash_source(NEW."sourceType",NEW."sourceId");
  IF source IS NULL OR NEW.snapshot->'operational' IS DISTINCT FROM source OR (source->>'amount')::numeric<>NEW.amount OR source->>'bankAccountId' IS DISTINCT FROM mapping."bankAccountId" OR NEW."postingDate"<(source->>'date')::date
   OR (NEW."sourceType"='expense' AND NEW.kind<>'expense-payment') OR (NEW."sourceType"='salary-payment' AND NEW.kind<>'payroll-payment')
   OR (NEW."sourceType"='internal-transfer' AND (NEW.kind<>'transfer' OR source->>'destinationBankAccountId' IS DISTINCT FROM destination."bankAccountId"))
   OR (NEW."sourceType"='withdrawal' AND NEW.kind NOT IN ('owner-withdrawal','employee-advance','withdrawal')) THEN RAISE EXCEPTION 'Operational source is changed or does not match the reviewed cash payment' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.kind='payroll-payment' OR NEW."sourceType"<>'cash-'||NEW.kind OR NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN RAISE EXCEPTION 'Invalid canonical cash source reference' USING ERRCODE='23514'; END IF;
  IF NEW.kind='expense-payment' AND EXISTS (SELECT 1 FROM "Expense" WHERE upper(id)=NEW."sourceId" OR upper("expenseNumber")=NEW."sourceId") THEN RAISE EXCEPTION 'Use the existing expense source instead of another payment reference' USING ERRCODE='23514'; END IF;
  IF NEW.kind IN ('owner-withdrawal','employee-advance','withdrawal') AND EXISTS (SELECT 1 FROM "Withdrawal" WHERE upper(id)=NEW."sourceId") THEN RAISE EXCEPTION 'Use the existing withdrawal source instead of another payment reference' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM "FinancialVoid" WHERE ("entityType"='expense' AND NEW.kind='expense-payment' AND (upper("entityId")=NEW."sourceId" OR upper(snapshot->>'expenseNumber')=NEW."sourceId")) OR ("entityType"='internal-transfer' AND NEW.kind='transfer' AND (upper("entityId")=NEW."sourceId" OR upper(snapshot->>'transferNumber')=NEW."sourceId")) OR ("entityType"='withdrawal' AND NEW.kind IN ('owner-withdrawal','employee-advance','withdrawal') AND upper("entityId")=NEW."sourceId")) THEN RAISE EXCEPTION 'Use reviewed canonical accounting history for archived cash sources' USING ERRCODE='23514'; END IF;
  IF NEW.kind='transfer' AND EXISTS (SELECT 1 FROM "InternalTransfer" WHERE upper(id)=NEW."sourceId" OR upper("transferNumber")=NEW."sourceId") THEN RAISE EXCEPTION 'Use the existing transfer source instead of another payment reference' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status='posted' THEN
  SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalEntryId";
  IF header.status IS DISTINCT FROM 'posted' OR header."originalJournalId" IS NOT NULL OR header."postingDate"<>NEW."postingDate" OR header."sourceType"<>NEW."sourceType" OR header."sourceId"<>NEW."sourceId" OR header."sourceSnapshot"->>'cashMovementId' IS DISTINCT FROM NEW.id
   OR NOT (header."sourceSnapshot" @> NEW.snapshot) OR header."sourceSnapshot"->>'kind' IS DISTINCT FROM NEW.kind OR header."sourceSnapshot"->>'amount' IS DISTINCT FROM NEW.amount::text
   OR header."sourceSnapshot"->>'mappingId' IS DISTINCT FROM NEW."mappingId" OR header."sourceSnapshot"->>'destinationMappingId' IS DISTINCT FROM NEW."destinationMappingId" OR header."sourceSnapshot"->>'counterAccountId' IS DISTINCT FROM NEW."counterAccountId"
   OR header."sourceSnapshot"->'approval'->>'id' IS DISTINCT FROM NEW."approvedById" OR header."sourceSnapshot"->'approval'->>'name' IS DISTINCT FROM NEW."approvedByName" OR header."sourceSnapshot"->'approval'->>'reason' IS DISTINCT FROM NEW."approvalReason"
   OR (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>2
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=debit_id AND debit=NEW.amount AND credit=0)
   OR NOT EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId"=credit_id AND credit=NEW.amount AND debit=0) THEN RAISE EXCEPTION 'Cash journal must equal its approved two-line plan' USING ERRCODE='23514'; END IF;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_cash_movement_guard BEFORE INSERT OR UPDATE ON "CashMovement" FOR EACH ROW EXECUTE FUNCTION accounting_cash_movement_guard();
CREATE FUNCTION accounting_cash_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "CashMovementEvent" (id,"movementId",action,"actorId","actorName",reason,snapshot) VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.description),to_jsonb(NEW)); RETURN NEW;
END $$;
CREATE TRIGGER accounting_cash_event AFTER INSERT OR UPDATE ON "CashMovement" FOR EACH ROW EXECUTE FUNCTION accounting_cash_event();
CREATE FUNCTION accounting_cash_managed_journal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' AND NEW."sourceType" IN ('cash-expense-payment','cash-transfer','cash-owner-withdrawal','cash-employee-advance','cash-deposit','cash-withdrawal') AND NEW."sourceSnapshot"->>'cashMovementId' IS NULL THEN RAISE EXCEPTION 'Cash source namespaces require the approved cash workflow' USING ERRCODE='23514'; END IF;
 IF NEW.status='posted' AND NEW."sourceSnapshot" ? 'cashMovementId' AND NOT EXISTS (SELECT 1 FROM "CashMovement" WHERE id=NEW."sourceSnapshot"->>'cashMovementId' AND status='posted' AND "journalEntryId"=NEW.id) THEN RAISE EXCEPTION 'Cash journal and workflow must post atomically' USING ERRCODE='23514'; END IF; RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_cash_managed_journal AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_cash_managed_journal();
ALTER TABLE "BankReconciliation" ADD COLUMN "statementLineCount" INTEGER NOT NULL CHECK ("statementLineCount" BETWEEN 0 AND 500);
CREATE UNIQUE INDEX "BankReconciliation_live_statement" ON "BankReconciliation"("mappingId",lower(btrim("statementReference"))) WHERE status<>'voided';
CREATE FUNCTION accounting_bank_outstanding(reconciliation_id TEXT) RETURNS TABLE("lineId" TEXT,amount NUMERIC) LANGUAGE plpgsql AS $$
DECLARE rec "BankReconciliation"; ledger_id TEXT; first_date DATE;
BEGIN
 SELECT * INTO rec FROM "BankReconciliation" WHERE id=reconciliation_id;
 SELECT "ledgerAccountId" INTO ledger_id FROM "CashBankMapping" WHERE id=rec."mappingId";
 SELECT min("startDate") INTO first_date FROM "BankReconciliation" WHERE "mappingId"=rec."mappingId" AND (status='completed' OR id=rec.id);
 RETURN QUERY SELECT l.id,l.debit-l.credit FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId"
  WHERE l."accountId"=ledger_id AND j.status='posted' AND j."postingDate" BETWEEN first_date AND rec."endDate"
   AND NOT EXISTS (SELECT 1 FROM "BankReconciliationMatch" m JOIN "BankReconciliation" r ON r.id=m."reconciliationId"
    WHERE m."journalLineId"=l.id AND r.status<>'voided' AND r."endDate"<=rec."endDate");
END $$;
CREATE FUNCTION accounting_bank_state(reconciliation_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE rec "BankReconciliation"; book NUMERIC; outstanding NUMERIC; statement_total NUMERIC; unmatched INTEGER; duplicates INTEGER;
BEGIN
 SELECT * INTO rec FROM "BankReconciliation" WHERE id=reconciliation_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Bank reconciliation not found' USING ERRCODE='23514'; END IF;
 SELECT coalesce(sum(l.debit-l.credit),0) INTO book FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId"
  WHERE m.id=rec."mappingId" AND j.status='posted' AND j."postingDate"<=rec."endDate";
 SELECT coalesce(sum(amount),0) INTO outstanding FROM accounting_bank_outstanding(rec.id);
 SELECT coalesce(sum(amount),0) INTO statement_total FROM "BankStatementLine" WHERE "reconciliationId"=rec.id;
 SELECT count(*) INTO unmatched FROM "BankStatementLine" s WHERE s."reconciliationId"=rec.id AND NOT EXISTS (SELECT 1 FROM "BankReconciliationMatch" m WHERE m."statementLineId"=s.id);
 SELECT count(*) INTO duplicates FROM (SELECT date,amount,lower(btrim(reference)) FROM "BankStatementLine" WHERE "reconciliationId"=rec.id GROUP BY date,amount,lower(btrim(reference)) HAVING count(*)>1) d;
 RETURN jsonb_build_object('bookClosing',book::text,'outstandingTotal',outstanding::text,'adjustedStatementClosing',(rec."closingBalance"+outstanding)::text,
  'statementDifference',(rec."openingBalance"+statement_total-rec."closingBalance")::text,'bookDifference',(book-rec."closingBalance"-outstanding)::text,'unmatchedStatementCount',unmatched,'duplicateGroupCount',duplicates);
END $$;
CREATE FUNCTION accounting_bank_reconciliation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous "BankReconciliation"; ledger_id TEXT; book_opening NUMERIC; state JSONB;
BEGIN
 PERFORM accounting_cash_actor(NEW."updatedById",NEW."updatedByName",TG_OP='UPDATE');
 UPDATE "CashBankMapping" SET revision=revision+1 WHERE id=NEW."mappingId" RETURNING "ledgerAccountId" INTO ledger_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cash/bank mapping missing' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName" OR NEW."completedById" IS NOT NULL OR NEW."completedAt" IS NOT NULL OR NEW."voidedById" IS NOT NULL THEN RAISE EXCEPTION 'Reconciliations start as uncompleted drafts' USING ERRCODE='23514'; END IF;
  IF NEW.code !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' OR EXISTS (SELECT 1 FROM "BankReconciliation" WHERE "mappingId"=NEW."mappingId" AND status<>'voided' AND "startDate"<=NEW."endDate" AND "endDate">=NEW."startDate") THEN RAISE EXCEPTION 'Overlapping reconciliation period or invalid code' USING ERRCODE='23514'; END IF;
  SELECT * INTO previous FROM "BankReconciliation" WHERE "mappingId"=NEW."mappingId" AND status='completed' ORDER BY "endDate" DESC LIMIT 1;
  IF FOUND THEN
   IF NEW."startDate"<>previous."endDate"+1 OR NEW."openingBalance"<>previous."closingBalance" THEN RAISE EXCEPTION 'Reconciliation must continue the previous completed statement and closing balance' USING ERRCODE='23514'; END IF;
  ELSE
   SELECT coalesce(sum(l.debit-l.credit),0) INTO book_opening FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=ledger_id AND j.status='posted' AND j."postingDate"<NEW."startDate";
   IF NEW."openingBalance"<>book_opening THEN RAISE EXCEPTION 'First statement opening must equal committed book opening' USING ERRCODE='23514'; END IF;
  END IF;
  NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
  IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','completedById','completedByName','completedAt','completionReason','duplicateReviewReason','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','completedById','completedByName','completedAt','completionReason','duplicateReviewReason','voidedById','voidedByName','voidedAt','voidReason']) THEN RAISE EXCEPTION 'Bank statement header is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.status='draft' AND NEW.status='completed' THEN
   IF NEW."completedById" IS DISTINCT FROM NEW."updatedById" OR NEW."completedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."createdById"=NEW."completedById" THEN RAISE EXCEPTION 'Independent bank reconciliation completion required' USING ERRCODE='23514'; END IF;
   state:=accounting_bank_state(NEW.id);
   IF (state->>'statementDifference')::numeric<>0 OR (state->>'bookDifference')::numeric<>0 OR (state->>'unmatchedStatementCount')::integer<>0 THEN RAISE EXCEPTION 'Bank statement must match and reconcile exactly before completion' USING ERRCODE='23514'; END IF;
   IF (state->>'duplicateGroupCount')::integer>0 AND coalesce(NEW."duplicateReviewReason",'') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Potential duplicate bank movements require explicit independent review' USING ERRCODE='23514'; END IF;
   SELECT * INTO previous FROM "BankReconciliation" WHERE "mappingId"=NEW."mappingId" AND status='completed' ORDER BY "endDate" DESC LIMIT 1;
   IF previous.id IS NULL THEN
    SELECT coalesce(sum(l.debit-l.credit),0) INTO book_opening FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE l."accountId"=ledger_id AND j.status='posted' AND j."postingDate"<NEW."startDate";
    IF NEW."openingBalance"<>book_opening THEN RAISE EXCEPTION 'Book opening changed; recreate the bank reconciliation' USING ERRCODE='23514'; END IF;
   ELSIF NEW."startDate"<>previous."endDate"+1 OR NEW."openingBalance"<>previous."closingBalance" THEN RAISE EXCEPTION 'Previous reconciliation chain changed' USING ERRCODE='23514'; END IF;
   NEW."completedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status IN ('draft','completed') AND NEW.status='voided' THEN
   IF EXISTS (SELECT 1 FROM "BankReconciliation" WHERE "mappingId"=NEW."mappingId" AND status<>'voided' AND "startDate">OLD."endDate") THEN RAISE EXCEPTION 'Void later reconciliations before changing this period' USING ERRCODE='23514'; END IF;
   IF NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."completedById" IS DISTINCT FROM OLD."completedById" OR NEW."completedByName" IS DISTINCT FROM OLD."completedByName" OR NEW."completedAt" IS DISTINCT FROM OLD."completedAt" OR NEW."completionReason" IS DISTINCT FROM OLD."completionReason" OR NEW."duplicateReviewReason" IS DISTINCT FROM OLD."duplicateReviewReason" THEN RAISE EXCEPTION 'Bank reconciliation void must preserve its evidence and approval' USING ERRCODE='23514'; END IF;
   NEW."voidedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Invalid or immutable bank reconciliation transition' USING ERRCODE='23514'; END IF;
  NEW.revision:=OLD.revision+1;
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_bank_reconciliation_guard BEFORE INSERT OR UPDATE ON "BankReconciliation" FOR EACH ROW EXECUTE FUNCTION accounting_bank_reconciliation_guard();
CREATE FUNCTION accounting_bank_statement_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rec "BankReconciliation";
BEGIN
 SELECT * INTO rec FROM "BankReconciliation" WHERE id=NEW."reconciliationId" FOR UPDATE;
 UPDATE "CashBankMapping" SET revision=revision+1 WHERE id=rec."mappingId";
 IF rec.status IS DISTINCT FROM 'draft' OR NEW.date NOT BETWEEN rec."startDate" AND rec."endDate" OR EXISTS (SELECT 1 FROM "BankStatementLine" s JOIN "BankReconciliation" r ON r.id=s."reconciliationId" WHERE r."mappingId"=rec."mappingId" AND r.status<>'voided' AND s."externalId"=NEW."externalId") THEN RAISE EXCEPTION 'Duplicate bank external movement identity, closed statement or invalid date' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_bank_statement_guard BEFORE INSERT ON "BankStatementLine" FOR EACH ROW EXECUTE FUNCTION accounting_bank_statement_guard();
CREATE FUNCTION accounting_bank_statement_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE reconciliation_id TEXT; rec "BankReconciliation"; total NUMERIC; line_count INTEGER;
BEGIN
 IF TG_TABLE_NAME='BankReconciliation' THEN reconciliation_id:=NEW.id; ELSE reconciliation_id:=NEW."reconciliationId"; END IF;
 SELECT * INTO rec FROM "BankReconciliation" WHERE id=reconciliation_id;
 SELECT count(*),coalesce(sum(amount),0) INTO line_count,total FROM "BankStatementLine" WHERE "reconciliationId"=rec.id;
 IF line_count<>rec."statementLineCount" OR rec."openingBalance"+total<>rec."closingBalance" THEN RAISE EXCEPTION 'Immutable bank statement line count and total must equal the statement header' USING ERRCODE='23514'; END IF; RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_bank_statement_header_commit AFTER INSERT ON "BankReconciliation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_bank_statement_commit();
CREATE CONSTRAINT TRIGGER accounting_bank_statement_line_commit AFTER INSERT ON "BankStatementLine" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_bank_statement_commit();
CREATE FUNCTION accounting_bank_match_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rec "BankReconciliation"; statement "BankStatementLine"; line "JournalLine"; header "JournalEntry"; ledger_id TEXT; first_date DATE;
BEGIN
 PERFORM accounting_cash_actor(NEW."matchedById",NEW."matchedByName");
 SELECT * INTO rec FROM "BankReconciliation" WHERE id=NEW."reconciliationId" FOR UPDATE;
 UPDATE "CashBankMapping" SET revision=revision+1 WHERE id=rec."mappingId" RETURNING "ledgerAccountId" INTO ledger_id;
 SELECT * INTO statement FROM "BankStatementLine" WHERE id=NEW."statementLineId";
 SELECT * INTO line FROM "JournalLine" WHERE id=NEW."journalLineId";
 SELECT * INTO header FROM "JournalEntry" WHERE id=line."journalEntryId";
 SELECT min("startDate") INTO first_date FROM "BankReconciliation" WHERE "mappingId"=rec."mappingId" AND (status='completed' OR id=rec.id);
 IF rec.status IS DISTINCT FROM 'draft' OR statement."reconciliationId" IS DISTINCT FROM rec.id OR header.status IS DISTINCT FROM 'posted' OR line."accountId" IS DISTINCT FROM ledger_id OR statement.amount IS DISTINCT FROM line.debit-line.credit OR header."postingDate" NOT BETWEEN first_date AND rec."endDate"
  OR EXISTS (SELECT 1 FROM "BankReconciliationMatch" m JOIN "BankReconciliation" r ON r.id=m."reconciliationId" WHERE m."journalLineId"=line.id AND r.status<>'voided') THEN RAISE EXCEPTION 'Statement/journal account, amount, period or unique match is invalid' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_bank_match_guard BEFORE INSERT ON "BankReconciliationMatch" FOR EACH ROW EXECUTE FUNCTION accounting_bank_match_guard();
CREATE FUNCTION accounting_bank_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "BankReconciliationEvent" (id,"reconciliationId",action,"actorId","actorName",reason,snapshot) VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."completionReason",NEW.reason),to_jsonb(NEW)); RETURN NEW;
END $$;
CREATE TRIGGER accounting_bank_event AFTER INSERT OR UPDATE ON "BankReconciliation" FOR EACH ROW EXECUTE FUNCTION accounting_bank_event();
DO $$
DECLARE name TEXT;
BEGIN
 FOREACH name IN ARRAY ARRAY['CashBankMapping','CashMovement','BankReconciliation'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);
  EXECUTE format('CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',name);
 END LOOP;
 FOREACH name IN ARRAY ARRAY['CashMovementEvent','BankStatementLine','BankReconciliationMatch','BankReconciliationEvent'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_update_delete BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',name);
  EXECUTE format('CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',name);
 END LOOP;
END $$;

CREATE FUNCTION accounting_cash_ar_mapping_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM "CashBankMapping" WHERE "ledgerAccountId"=NEW."accountId") THEN RAISE EXCEPTION 'Receivable control cannot share a cash/bank ledger mapping' USING ERRCODE='23514'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER accounting_cash_ar_mapping_guard BEFORE INSERT ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION accounting_cash_ar_mapping_guard();

ALTER TABLE "CashMovement" ADD CHECK (status='voided' OR ("voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL));
ALTER TABLE "BankReconciliation" ADD CHECK (status='voided' OR ("voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL));
