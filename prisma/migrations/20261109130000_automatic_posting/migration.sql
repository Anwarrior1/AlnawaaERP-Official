BEGIN;
-- AC16 additive only: no historical writes, seed or automatic activation.
-- CreateTable
CREATE TABLE "AutomaticPostingPolicy" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "serviceActorId" TEXT NOT NULL,
    "cutoverDate" DATE NOT NULL,
    "configuration" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "sequence" INTEGER,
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
    "voidReason" TEXT,

    CONSTRAINT "AutomaticPostingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticOperation" (
    "id" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "eligible" BOOLEAN NOT NULL,
    "origin" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticSourceFact" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "context" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticSourceFact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticSourceAlias" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticSourceAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticPostingPlan" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "factId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "postingDate" DATE NOT NULL,
    "parameters" JSONB NOT NULL,
    "semantics" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "originalPlanId" TEXT,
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
    "postedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "AutomaticPostingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticPostingRole" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "workflowType" TEXT,
    "workflowId" TEXT,
    "journalEntryId" TEXT,
    "semanticHash" TEXT NOT NULL,
    "references" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticPostingRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticPostingPermit" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "backendPid" INTEGER NOT NULL,
    "serviceActorId" TEXT NOT NULL,
    "approverId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "role" TEXT,
    "module" TEXT,
    "childType" TEXT,
    "childId" TEXT,
    "childHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticPostingPermit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticPostingEvent" (
    "id" TEXT NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "operationId" TEXT,
    "planId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticPostingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticSourceBirth" (
    "id" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "origin" JSONB NOT NULL,
    "eligible" BOOLEAN NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticSourceBirth_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomaticPayrollPosting" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "salaryId" TEXT NOT NULL,
    "employeeReference" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "salaryMonth" TEXT NOT NULL,
    "postingDate" DATE NOT NULL,
    "gross" DECIMAL(14,3) NOT NULL,
    "deductions" DECIMAL(14,3) NOT NULL,
    "advances" DECIMAL(14,3) NOT NULL,
    "net" DECIMAL(14,3) NOT NULL,
    "expenseAccountId" TEXT NOT NULL,
    "payableAccountId" TEXT NOT NULL,
    "deductionAccountId" TEXT NOT NULL,
    "advanceAccountId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'posted',
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomaticPayrollPosting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPostingPolicy_sequence_key" ON "AutomaticPostingPolicy"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticOperation_sourceType_sourceId_event_key" ON "AutomaticOperation"("sourceType", "sourceId", "event");

-- CreateIndex
CREATE INDEX "AutomaticSourceFact_operationId_at_idx" ON "AutomaticSourceFact"("operationId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticSourceFact_operationId_version_key" ON "AutomaticSourceFact"("operationId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticSourceAlias_sourceType_sourceId_event_key" ON "AutomaticSourceAlias"("sourceType", "sourceId", "event");

-- CreateIndex
CREATE INDEX "AutomaticPostingPlan_status_createdAt_idx" ON "AutomaticPostingPlan"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPostingPlan_operationId_version_key" ON "AutomaticPostingPlan"("operationId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPostingRole_journalEntryId_key" ON "AutomaticPostingRole"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPostingRole_planId_role_key" ON "AutomaticPostingRole"("planId", "role");

-- CreateIndex
CREATE INDEX "AutomaticPostingPermit_transactionId_planId_idx" ON "AutomaticPostingPermit"("transactionId", "planId");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPostingEvent_sequence_key" ON "AutomaticPostingEvent"("sequence");

-- CreateIndex
CREATE INDEX "AutomaticPostingEvent_operationId_sequence_idx" ON "AutomaticPostingEvent"("operationId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticSourceBirth_sourceType_sourceId_key" ON "AutomaticSourceBirth"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPayrollPosting_planId_key" ON "AutomaticPayrollPosting"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPayrollPosting_salaryId_key" ON "AutomaticPayrollPosting"("salaryId");

-- CreateIndex
CREATE UNIQUE INDEX "AutomaticPayrollPosting_journalEntryId_key" ON "AutomaticPayrollPosting"("journalEntryId");

-- CreateIndex
CREATE INDEX "AutomaticPayrollPosting_employeeReference_advanceAccountId__idx" ON "AutomaticPayrollPosting"("employeeReference", "advanceAccountId", "postingDate");

-- AddForeignKey
ALTER TABLE "AutomaticPostingPolicy" ADD CONSTRAINT "AutomaticPostingPolicy_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPolicy" ADD CONSTRAINT "AutomaticPostingPolicy_serviceActorId_fkey" FOREIGN KEY ("serviceActorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticOperation" ADD CONSTRAINT "AutomaticOperation_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "AutomaticPostingPolicy"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticSourceFact" ADD CONSTRAINT "AutomaticSourceFact_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "AutomaticOperation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticSourceAlias" ADD CONSTRAINT "AutomaticSourceAlias_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "AutomaticOperation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPlan" ADD CONSTRAINT "AutomaticPostingPlan_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "AutomaticOperation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPlan" ADD CONSTRAINT "AutomaticPostingPlan_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "AutomaticPostingPolicy"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPlan" ADD CONSTRAINT "AutomaticPostingPlan_factId_fkey" FOREIGN KEY ("factId") REFERENCES "AutomaticSourceFact"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPlan" ADD CONSTRAINT "AutomaticPostingPlan_originalPlanId_fkey" FOREIGN KEY ("originalPlanId") REFERENCES "AutomaticPostingPlan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingRole" ADD CONSTRAINT "AutomaticPostingRole_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AutomaticPostingPlan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingRole" ADD CONSTRAINT "AutomaticPostingRole_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingPermit" ADD CONSTRAINT "AutomaticPostingPermit_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AutomaticPostingPlan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingEvent" ADD CONSTRAINT "AutomaticPostingEvent_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "AutomaticOperation"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPostingEvent" ADD CONSTRAINT "AutomaticPostingEvent_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AutomaticPostingPlan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPayrollPosting" ADD CONSTRAINT "AutomaticPayrollPosting_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AutomaticPostingPlan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AutomaticPayrollPosting" ADD CONSTRAINT "AutomaticPayrollPosting_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;


CREATE OR REPLACE FUNCTION ac_registry() RETURNS JSONB LANGUAGE sql IMMUTABLE AS $registry$ SELECT '{"settings.read":["Admin","Accountant","Manager"],"settings.configure":["Admin"],"settings.draft":["Admin","Accountant"],"settings.edit":["Admin","Accountant"],"settings.approve":["Admin"],"settings.post":["Admin","Accountant"],"settings.reverse":["Admin"],"settings.void":["Admin"],"settings.allocate":["Admin","Accountant"],"settings.reconcile":["Admin","Accountant"],"settings.lock":["Admin"],"settings.reopen":["Admin"],"settings.opening":["Admin","Accountant"],"accounts.read":["Admin","Accountant","Manager"],"accounts.configure":["Admin","Accountant"],"accounts.draft":["Admin","Accountant"],"accounts.edit":["Admin","Accountant"],"accounts.approve":["Admin"],"accounts.post":["Admin","Accountant"],"accounts.reverse":["Admin"],"accounts.void":["Admin"],"accounts.allocate":["Admin","Accountant"],"accounts.reconcile":["Admin","Accountant"],"accounts.lock":["Admin"],"accounts.reopen":["Admin"],"accounts.opening":["Admin","Accountant"],"journals.read":["Admin","Accountant","Manager"],"journals.configure":["Admin"],"journals.draft":["Admin","Accountant"],"journals.edit":["Admin","Accountant"],"journals.approve":["Admin"],"journals.post":["Admin","Accountant"],"journals.reverse":["Admin"],"journals.void":["Admin"],"journals.allocate":["Admin","Accountant"],"journals.reconcile":["Admin","Accountant"],"journals.lock":["Admin"],"journals.reopen":["Admin"],"journals.opening":["Admin","Accountant"],"reports.read":["Admin","Accountant","Manager"],"reports.configure":["Admin"],"reports.draft":["Admin","Accountant"],"reports.edit":["Admin","Accountant"],"reports.approve":["Admin"],"reports.post":["Admin","Accountant"],"reports.reverse":["Admin"],"reports.void":["Admin"],"reports.allocate":["Admin","Accountant"],"reports.reconcile":["Admin","Accountant"],"reports.lock":["Admin"],"reports.reopen":["Admin"],"reports.opening":["Admin","Accountant"],"receivables.read":["Admin","Accountant","Manager"],"receivables.configure":["Admin"],"receivables.draft":["Admin","Accountant"],"receivables.edit":["Admin","Accountant"],"receivables.approve":["Admin"],"receivables.post":["Admin","Accountant"],"receivables.reverse":["Admin"],"receivables.void":["Admin"],"receivables.allocate":["Admin","Accountant"],"receivables.reconcile":["Admin","Accountant"],"receivables.lock":["Admin"],"receivables.reopen":["Admin"],"receivables.opening":["Admin","Accountant"],"payables.read":["Admin","Accountant","Manager"],"payables.configure":["Admin"],"payables.draft":["Admin","Accountant"],"payables.edit":["Admin","Accountant"],"payables.approve":["Admin"],"payables.post":["Admin","Accountant"],"payables.reverse":["Admin"],"payables.void":["Admin"],"payables.allocate":["Admin","Accountant"],"payables.reconcile":["Admin","Accountant"],"payables.lock":["Admin"],"payables.reopen":["Admin"],"payables.opening":["Admin","Accountant"],"cash-bank.read":["Admin","Accountant","Manager"],"cash-bank.configure":["Admin"],"cash-bank.draft":["Admin","Accountant"],"cash-bank.edit":["Admin","Accountant"],"cash-bank.approve":["Admin"],"cash-bank.post":["Admin","Accountant"],"cash-bank.reverse":["Admin"],"cash-bank.void":["Admin"],"cash-bank.allocate":["Admin","Accountant"],"cash-bank.reconcile":["Admin","Accountant"],"cash-bank.lock":["Admin"],"cash-bank.reopen":["Admin"],"cash-bank.opening":["Admin","Accountant"],"sales.read":["Admin","Accountant","Manager"],"sales.configure":["Admin"],"sales.draft":["Admin","Accountant"],"sales.edit":["Admin","Accountant"],"sales.approve":["Admin"],"sales.post":["Admin","Accountant"],"sales.reverse":["Admin"],"sales.void":["Admin"],"sales.allocate":["Admin","Accountant"],"sales.reconcile":["Admin","Accountant"],"sales.lock":["Admin"],"sales.reopen":["Admin"],"sales.opening":["Admin","Accountant"],"purchases.read":["Admin","Accountant","Manager"],"purchases.configure":["Admin"],"purchases.draft":["Admin","Accountant"],"purchases.edit":["Admin","Accountant"],"purchases.approve":["Admin"],"purchases.post":["Admin","Accountant"],"purchases.reverse":["Admin"],"purchases.void":["Admin"],"purchases.allocate":["Admin","Accountant"],"purchases.reconcile":["Admin","Accountant"],"purchases.lock":["Admin"],"purchases.reopen":["Admin"],"purchases.opening":["Admin","Accountant"],"inventory.read":["Admin","Accountant","Manager"],"inventory.configure":["Admin"],"inventory.draft":["Admin","Accountant"],"inventory.edit":["Admin","Accountant"],"inventory.approve":["Admin"],"inventory.post":["Admin","Accountant"],"inventory.reverse":["Admin"],"inventory.void":["Admin"],"inventory.allocate":["Admin","Accountant"],"inventory.reconcile":["Admin","Accountant"],"inventory.lock":["Admin"],"inventory.reopen":["Admin"],"inventory.opening":["Admin","Accountant"],"fixed-assets.read":["Admin","Accountant"],"fixed-assets.configure":["Admin"],"fixed-assets.draft":["Admin","Accountant"],"fixed-assets.edit":["Admin","Accountant"],"fixed-assets.approve":["Admin"],"fixed-assets.post":["Admin","Accountant"],"fixed-assets.reverse":["Admin"],"fixed-assets.void":["Admin"],"fixed-assets.allocate":["Admin","Accountant"],"fixed-assets.reconcile":["Admin","Accountant"],"fixed-assets.lock":["Admin"],"fixed-assets.reopen":["Admin"],"fixed-assets.opening":["Admin","Accountant"],"expenses-revenue.read":["Admin","Accountant"],"expenses-revenue.configure":["Admin"],"expenses-revenue.draft":["Admin","Accountant"],"expenses-revenue.edit":["Admin","Accountant"],"expenses-revenue.approve":["Admin"],"expenses-revenue.post":["Admin","Accountant"],"expenses-revenue.reverse":["Admin"],"expenses-revenue.void":["Admin"],"expenses-revenue.allocate":["Admin","Accountant"],"expenses-revenue.reconcile":["Admin","Accountant"],"expenses-revenue.lock":["Admin"],"expenses-revenue.reopen":["Admin"],"expenses-revenue.opening":["Admin","Accountant"],"tax-currencies.read":["Admin","Accountant"],"tax-currencies.configure":["Admin"],"tax-currencies.draft":["Admin","Accountant"],"tax-currencies.edit":["Admin","Accountant"],"tax-currencies.approve":["Admin"],"tax-currencies.post":["Admin","Accountant"],"tax-currencies.reverse":["Admin"],"tax-currencies.void":["Admin"],"tax-currencies.allocate":["Admin","Accountant"],"tax-currencies.reconcile":["Admin","Accountant"],"tax-currencies.lock":["Admin"],"tax-currencies.reopen":["Admin"],"tax-currencies.opening":["Admin","Accountant"],"financial-statements.read":["Admin","Accountant"],"financial-statements.configure":["Admin"],"financial-statements.draft":["Admin","Accountant"],"financial-statements.edit":["Admin","Accountant"],"financial-statements.approve":["Admin"],"financial-statements.post":["Admin","Accountant"],"financial-statements.reverse":["Admin"],"financial-statements.void":["Admin"],"financial-statements.allocate":["Admin","Accountant"],"financial-statements.reconcile":["Admin","Accountant"],"financial-statements.lock":["Admin"],"financial-statements.reopen":["Admin"],"financial-statements.opening":["Admin","Accountant"],"controls.read":["Admin","Accountant"],"controls.configure":["Admin"],"controls.draft":["Admin"],"controls.edit":["Admin"],"controls.approve":["Admin"],"controls.post":["Admin"],"controls.reverse":["Admin"],"controls.void":["Admin"],"controls.allocate":["Admin"],"controls.reconcile":["Admin"],"controls.lock":["Admin"],"controls.reopen":["Admin"],"controls.opening":["Admin"],"automatic-posting.read":["Admin","Accountant"],"automatic-posting.configure":["Admin"],"automatic-posting.draft":["Admin","Accountant"],"automatic-posting.edit":["Admin","Accountant"],"automatic-posting.approve":["Admin"],"automatic-posting.post":["Admin","Accountant"],"automatic-posting.reverse":["Admin"],"automatic-posting.void":["Admin"],"automatic-posting.allocate":["Admin","Accountant"],"automatic-posting.reconcile":["Admin","Accountant"],"automatic-posting.lock":["Admin"],"automatic-posting.reopen":["Admin"],"automatic-posting.opening":["Admin","Accountant"],"payroll.read":["Admin","Accountant"],"payroll.configure":["Admin"],"payroll.draft":["Admin","Accountant"],"payroll.edit":["Admin","Accountant"],"payroll.approve":["Admin"],"payroll.post":["Admin","Accountant"],"payroll.reverse":["Admin"],"payroll.void":["Admin"],"payroll.allocate":["Admin","Accountant"],"payroll.reconcile":["Admin","Accountant"],"payroll.lock":["Admin"],"payroll.reopen":["Admin"],"payroll.opening":["Admin","Accountant"]}'::jsonb $registry$;

CREATE FUNCTION auto_policy() RETURNS "AutomaticPostingPolicy" LANGUAGE sql STABLE AS $$ SELECT p FROM "AutomaticPostingPolicy" p WHERE p.status='active' ORDER BY sequence DESC LIMIT 1 $$;
CREATE FUNCTION auto_table_module(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN t IN ('AutomaticPostingPolicy','AutomaticOperation','AutomaticSourceFact','AutomaticSourceAlias','AutomaticPostingPlan','AutomaticPostingRole','AutomaticPostingEvent') THEN 'automatic-posting' END $$;
ALTER FUNCTION ac_table_module(TEXT) RENAME TO ac_table_module_ac15;
CREATE FUNCTION ac_table_module(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT coalesce(auto_table_module(t),ac_table_module_ac15(t)) $$;
CREATE FUNCTION auto_policy_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";u "User";s TEXT;
BEGIN
 PERFORM er_lock();c:=ac_ticket();IF c.id IS NULL OR c.module<>'automatic-posting' OR NOT ac_active() THEN RAISE EXCEPTION 'Automatic posting: Active accounting controls and authenticated integration context required' USING ERRCODE='23514';END IF;
 PERFORM ac_require(c."actorId",'automatic-posting.'||c.action);SELECT * INTO u FROM "User" WHERE id=NEW."serviceActorId";
 IF NEW."companyId"<>'default' OR u.role IS DISTINCT FROM 'Accountant' OR u.status IS DISTINCT FROM 'Active' OR u.id=c."actorId" OR NEW."cutoverDate"<(SELECT "cutoverDate" FROM "AccountingSettings" WHERE "companyId"='default') OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Automatic posting: Explicit active independent accounting service, valid cutover and reason required' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  PERFORM ac_require(c."actorId",'automatic-posting.configure');
  IF NEW.status<>'draft' OR NEW.sequence IS NOT NULL OR NEW."createdById"<>c."actorId" OR NEW."createdByName"<>c."actorName" OR NEW."updatedById"<>c."actorId" OR NEW."updatedByName"<>c."actorName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Automatic posting: Start with an unapproved policy draft' USING ERRCODE='23514';END IF;
  IF jsonb_typeof(NEW.configuration) IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.configuration->'scopes') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.configuration->'scopes')>30 OR NEW.configuration-ARRAY['scopes','payroll','expenses','withdrawals','bankMovements','inventory','assets','taxCurrencies']<>'{}'::jsonb THEN RAISE EXCEPTION 'Automatic posting: Explicit supported integration scopes and configuration required' USING ERRCODE='23514';END IF;
  FOR s IN SELECT jsonb_array_elements_text(NEW.configuration->'scopes') LOOP
   IF s NOT IN ('sale','purchase','customer-payment','supplier-payment','expense','salary-payment','withdrawal','internal-transfer','account-transaction','inventory','fixed-assets','expenses-revenue','tax-currencies','cash-bank','receivables','payables','sales','purchases') THEN RAISE EXCEPTION 'Automatic posting: Unsupported source scope' USING ERRCODE='23514';END IF;
  END LOOP;NEW.revision:=1;
 ELSE
  IF OLD.status<>'draft' OR to_jsonb(NEW)-ARRAY['status','sequence','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','sequence','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidReason'] OR NEW."updatedById"<>c."actorId" OR NEW."updatedByName"<>c."actorName" THEN RAISE EXCEPTION 'Automatic posting: Historical policy versions are immutable' USING ERRCODE='23514';END IF;
  IF NEW.status='active' THEN
   PERFORM ac_require(c."actorId",'automatic-posting.approve');PERFORM ac_require(OLD."createdById",'automatic-posting.configure');
   IF NEW."approvedById" IS DISTINCT FROM c."actorId" OR NEW."approvedByName" IS DISTINCT FROM c."actorName" OR c."actorId"=OLD."createdById" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Automatic posting: Independent policy approval required' USING ERRCODE='23514';END IF;
   SELECT coalesce(max(sequence),0)+1 INTO NEW.sequence FROM "AutomaticPostingPolicy";NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF NEW.status='voided' THEN
   PERFORM ac_require(c."actorId",'automatic-posting.void');IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 OR NEW.sequence IS NOT NULL OR ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Automatic posting: Void only an unactivated proposal' USING ERRCODE='23514';END IF;
  ELSE RAISE EXCEPTION 'Automatic posting: Invalid policy transition' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 END IF;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER auto_policy_guard BEFORE INSERT OR UPDATE ON "AutomaticPostingPolicy" FOR EACH ROW EXECUTE FUNCTION auto_policy_guard();
DO $$DECLARE t TEXT;BEGIN FOREACH t IN ARRAY ARRAY['AutomaticPostingPolicy','AutomaticOperation','AutomaticSourceFact','AutomaticSourceAlias','AutomaticPostingRole','AutomaticPostingPermit','AutomaticPostingEvent'] LOOP
 EXECUTE format('CREATE TRIGGER auto_immutable BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',t);
 IF t='AutomaticPostingPolicy' THEN EXECUTE format('DROP TRIGGER auto_immutable ON %I',t);EXECUTE format('CREATE TRIGGER auto_no_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION accounting_immutable()',t);END IF;
 EXECUTE format('CREATE TRIGGER auto_no_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',t);
 IF t<>'AutomaticPostingPermit' THEN EXECUTE format('CREATE TRIGGER zz_ac_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION ac_audit_capture()',t);END IF;
END LOOP;END $$;
REVOKE ALL ON "AutomaticPostingPermit" FROM PUBLIC;

CREATE FUNCTION auto_row(table_name TEXT,source_id TEXT) RETURNS JSONB LANGUAGE plpgsql STABLE AS $$
DECLARE r JSONB;k TEXT;
BEGIN
 IF table_name NOT IN ('Sale','SaleItem','Purchase','CustomerPayment','SupplierPayment','Expense','SalaryPayment','Withdrawal','InternalTransfer','AccountTransaction','CashMovement','ReceivableWorkflow','PayableWorkflow','SalesAccountingWorkflow','PurchaseAccountingWorkflow','InventoryAccountingWorkflow','FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow') THEN RAISE EXCEPTION 'Automatic posting: Unsupported source table' USING ERRCODE='23514';END IF;
 EXECUTE format('SELECT to_jsonb(t) FROM %I t WHERE id=$1',table_name) INTO r USING source_id;IF r IS NULL THEN RETURN NULL;END IF;
 FOR k IN SELECT a.attname FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relname=table_name AND a.atttypid=1700 AND a.attnum>0 AND NOT a.attisdropped LOOP r:=jsonb_set(r,ARRAY[k],coalesce(to_jsonb(r->>k),'null'::jsonb));END LOOP;
 RETURN r-ARRAY['sortOrder','createdAt','updatedAt','createdById','createdByName','updatedById','updatedByName'];
END $$;
CREATE FUNCTION auto_source(source_type TEXT,source_id TEXT,depth INTEGER DEFAULT 0) RETURNS JSONB LANGUAGE plpgsql STABLE AS $$
DECLARE table_name TEXT;r JSONB;aliases JSONB:='[]';items JSONB;parents JSONB;parent JSONB;root JSONB;ids TEXT[];salary "SalaryPayment";expense "Expense";bank "AccountTransaction";why TEXT;resolved_expense TEXT;event_type TEXT;source_date DATE;
BEGIN
 IF depth>16 THEN RAISE EXCEPTION 'Automatic posting: Source graph cycle requires review' USING ERRCODE='23514';END IF;
 table_name:=CASE source_type WHEN 'sale' THEN 'Sale' WHEN 'purchase' THEN 'Purchase' WHEN 'customer-payment' THEN 'CustomerPayment' WHEN 'supplier-payment' THEN 'SupplierPayment' WHEN 'expense' THEN 'Expense' WHEN 'salary-payment' THEN 'SalaryPayment' WHEN 'withdrawal' THEN 'Withdrawal' WHEN 'internal-transfer' THEN 'InternalTransfer' WHEN 'account-transaction' THEN 'AccountTransaction' END;
 IF table_name IS NULL THEN RETURN NULL;END IF;r:=auto_row(table_name,source_id);IF r IS NULL THEN RETURN NULL;END IF;
 IF source_type='account-transaction' THEN
  SELECT jsonb_agg(jsonb_build_object('type',t,'id',id)) INTO parents FROM (
   SELECT 'customer-payment' t,id FROM "CustomerPayment" WHERE "accountTransactionId"=source_id UNION ALL
   SELECT 'supplier-payment',id FROM "SupplierPayment" WHERE "accountTransactionId"=source_id UNION ALL
   SELECT 'expense',id FROM "Expense" WHERE "accountTransactionId"=source_id UNION ALL
   SELECT 'withdrawal',id FROM "Withdrawal" WHERE "accountTransactionId"=source_id UNION ALL
   SELECT 'internal-transfer',id FROM "InternalTransfer" WHERE source_id IN ("outTransactionId","inTransactionId")) p;
  IF jsonb_array_length(parents)=1 THEN parent:=parents->0;RETURN auto_source(parent->>'type',parent->>'id',depth+1);ELSIF jsonb_array_length(parents)>1 THEN why:='Bank movement has conflicting economic parents';END IF;
 END IF;
 IF source_type='expense' THEN
  SELECT * INTO expense FROM "Expense" WHERE id=source_id;
  SELECT array_agg(s.id ORDER BY s.id) INTO ids FROM "SalaryPayment" s WHERE s."expenseId"=expense.id OR
   (s."expenseId" IS NULL AND s.date=expense.date AND s."netPaidAmount"=expense.amount AND s."paidFromAccountId"=expense."paidFromAccountId" AND btrim(s."employeeName")<>'' AND btrim(s.month)<>'' AND
    (lower(regexp_replace(btrim(expense.description),'\s+',' ','g'))=lower(regexp_replace('Salary payment for '||btrim(s."employeeName")||' '||btrim(s.month),'\s+',' ','g')) OR lower(regexp_replace(btrim(coalesce(expense.notes,'')),'\s+',' ','g'))=lower(regexp_replace('Salary payment for '||btrim(s."employeeName")||' '||btrim(s.month),'\s+',' ','g'))));
  IF cardinality(ids)=1 THEN RETURN auto_source('salary-payment',ids[1],depth+1);END IF;
  IF cardinality(ids)>1 OR lower(btrim(expense.source))='salary' OR lower(btrim(expense."categoryName"))='salaries' THEN why:='Payroll expense has no unambiguous salary owner';END IF;
 END IF;
 event_type:=CASE WHEN source_type IN ('customer-payment','supplier-payment') THEN 'settlement' WHEN source_type='sale' OR source_type='purchase' THEN 'recognition' ELSE 'movement' END;
 aliases:=jsonb_build_array(jsonb_build_object('type',source_type,'id',source_id,'event',event_type));
 IF source_type='sale' THEN
  r:=r-ARRAY['totalPaid','remainingBalance','paymentStatus','deliveryStatus','paymentMethod','notes'];
  SELECT coalesce(jsonb_agg(auto_row('SaleItem',id) ORDER BY "lineNo",id),'[]') INTO items FROM "SaleItem" WHERE "saleId"=source_id;
 ELSIF source_type='purchase' THEN r:=r-ARRAY['paidAmount','remainingBalance','paymentStatus','notes'];
 ELSIF source_type='salary-payment' THEN
  SELECT * INTO salary FROM "SalaryPayment" WHERE id=source_id;
  IF salary."expenseId" IS NOT NULL THEN resolved_expense:=salary."expenseId";
  ELSE
   SELECT array_agg(e.id ORDER BY e.id) INTO ids FROM "Expense" e WHERE e.date=salary.date AND e.amount=salary."netPaidAmount" AND e."paidFromAccountId"=salary."paidFromAccountId" AND
   (lower(regexp_replace(btrim(e.description),'\s+',' ','g'))=lower(regexp_replace('Salary payment for '||btrim(salary."employeeName")||' '||btrim(salary.month),'\s+',' ','g')) OR lower(regexp_replace(btrim(coalesce(e.notes,'')),'\s+',' ','g'))=lower(regexp_replace('Salary payment for '||btrim(salary."employeeName")||' '||btrim(salary.month),'\s+',' ','g')));
   IF cardinality(ids)=1 THEN resolved_expense:=ids[1];ELSIF cardinality(ids)>1 THEN why:='Salary has multiple matching expense representations';END IF;
  END IF;
  IF resolved_expense IS NULL THEN why:=coalesce(why,'Salary cash representation requires explicit review');ELSE
   SELECT * INTO expense FROM "Expense" WHERE id=resolved_expense;
   aliases:=aliases||jsonb_build_array(jsonb_build_object('type','expense','id',resolved_expense,'event','movement'));r:=r||jsonb_build_object('expense',auto_row('Expense',resolved_expense));
   IF expense.amount<>salary."netPaidAmount" OR expense.date<>salary.date OR expense."paidFromAccountId"<>salary."paidFromAccountId" THEN why:='Salary and expense cash facts disagree';END IF;
  END IF;
 END IF;
 IF source_type IN ('expense','withdrawal','customer-payment','supplier-payment','salary-payment') THEN
  SELECT * INTO bank FROM "AccountTransaction" WHERE id=CASE WHEN source_type='salary-payment' THEN expense."accountTransactionId" ELSE r->>'accountTransactionId' END;
  IF bank.id IS NOT NULL THEN aliases:=aliases||jsonb_build_array(jsonb_build_object('type','account-transaction','id',bank.id,'event','movement'));r:=r||jsonb_build_object('bankMovement',auto_row('AccountTransaction',bank.id));END IF;
 ELSIF source_type='internal-transfer' THEN
  items:='[]'::jsonb;
  FOR bank IN SELECT * FROM "AccountTransaction" WHERE id IN (r->>'outTransactionId',r->>'inTransactionId') ORDER BY id LOOP
   aliases:=aliases||jsonb_build_array(jsonb_build_object('type','account-transaction','id',bank.id,'event','movement'));items:=items||jsonb_build_array(auto_row('AccountTransaction',bank.id));
   IF bank.reversed OR bank.date<>(r->>'date')::date OR (bank.id=r->>'outTransactionId' AND (bank."accountId"<>r->>'fromAccountId' OR bank.type<>'withdrawal' OR bank.amount<>-(r->>'amount')::numeric)) OR (bank.id=r->>'inTransactionId' AND (bank."accountId"<>r->>'toAccountId' OR bank.type<>'deposit' OR bank.amount<>(r->>'amount')::numeric)) THEN why:='Transfer bank legs disagree with the reviewed money, dates, accounts or reversal state';END IF;
  END LOOP;
  r:=r||jsonb_build_object('bankLegs',items);items:=NULL;
  IF r->>'outTransactionId' IS NULL OR r->>'inTransactionId' IS NULL THEN why:='Transfer requires both auditable bank legs';END IF;
 END IF;
 source_date:=(r->>'date')::date;
 RETURN jsonb_build_object('type',source_type,'id',source_id,'event',event_type,'date',source_date,'row',r,'items',items,'aliases',aliases,'review',why);
END $$;
CREATE FUNCTION auto_origin_allowed(table_name TEXT,path TEXT,method TEXT) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE table_name WHEN 'Sale' THEN method='POST' AND path='/api/sales' WHEN 'Purchase' THEN method='POST' AND path='/api/purchases'
 WHEN 'Expense' THEN method='POST' AND path IN ('/api/expenses','/api/salaries') WHEN 'SalaryPayment' THEN method='POST' AND path='/api/salaries'
 WHEN 'CustomerPayment' THEN (method='POST' AND (path='/api/sales' OR path ~ '^/api/sales/[^/]+/payments$')) OR (method='PATCH' AND path ~ '^/api/sales/[^/]+/payment$')
 WHEN 'SupplierPayment' THEN method='POST' AND (path='/api/purchases' OR path ~ '^/api/purchases/[^/]+/payments$')
 WHEN 'Withdrawal' THEN method='POST' AND path='/api/withdrawals' WHEN 'InternalTransfer' THEN method='POST' AND path='/api/internal-transfers'
 WHEN 'AccountTransaction' THEN (method='POST' AND path ~ '^/api/(sales|purchases|expenses|salaries|withdrawals|internal-transfers)(/|$)') OR (method='PATCH' AND path ~ '^/api/bank-accounts/[^/]+$')
 ELSE false END
$$;
CREATE FUNCTION auto_capture_source() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p "AutomaticPostingPolicy";c "AccountingControlContext";s JSONB;op "AutomaticOperation";fact "AutomaticSourceFact";a JSONB;h TEXT;t TEXT;source_id TEXT;v INTEGER;eligible BOOLEAN;new_origin BOOLEAN;birth "AutomaticSourceBirth";node JSONB;
BEGIN
 p:=auto_policy();IF p.id IS NULL THEN RETURN NULL;END IF;c:=ac_ticket();IF c.id IS NULL OR NOT c."actorVerified" OR c.module<>'operational' OR coalesce(c."requestPath",'') ~ '^/api/(import|reset|restore|backups)(/|$)' THEN RETURN NULL;END IF;
 t:=CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' WHEN 'SaleItem' THEN 'sale' WHEN 'Purchase' THEN 'purchase' WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'SupplierPayment' THEN 'supplier-payment' WHEN 'Expense' THEN 'expense' WHEN 'SalaryPayment' THEN 'salary-payment' WHEN 'Withdrawal' THEN 'withdrawal' WHEN 'InternalTransfer' THEN 'internal-transfer' WHEN 'AccountTransaction' THEN 'account-transaction' END;
 node:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;source_id:=CASE WHEN TG_TABLE_NAME='SaleItem' THEN node->>'saleId' ELSE node->>'id' END;
 SELECT o.* INTO op FROM "AutomaticSourceAlias" a JOIN "AutomaticOperation" o ON o.id=a."operationId" WHERE a."sourceType"=t AND a."sourceId"=source_id;
 IF op.id IS NOT NULL THEN
  s:=auto_source(op."sourceType",op."sourceId");
  IF s IS NULL THEN
   SELECT * INTO fact FROM "AutomaticSourceFact" WHERE "operationId"=op.id ORDER BY version DESC LIMIT 1;
   IF fact.snapshot->>'deleted'='true' THEN RETURN NULL;END IF;
   s:=jsonb_build_object('type',op."sourceType",'id',op."sourceId",'event',op.event,'date',fact.snapshot->'date','deleted',true,'lastLiveSourceHash',fact."sourceHash",'review','Operational source was voided or deleted; never post stale pending evidence','aliases','[]'::jsonb);
  END IF;
 ELSE s:=auto_source(t,source_id);END IF;
 IF s IS NULL OR NOT(p.configuration->'scopes' ? (s->>'type')) THEN RETURN NULL;END IF;
 SELECT * INTO op FROM "AutomaticOperation" WHERE "sourceType"=s->>'type' AND "sourceId"=s->>'id' AND event=s->>'event';
 new_origin:=TG_OP='INSERT' AND auto_origin_allowed(CASE WHEN TG_TABLE_NAME='SaleItem' THEN 'Sale' ELSE TG_TABLE_NAME END,c."requestPath",c."requestMethod");
 SELECT * INTO birth FROM "AutomaticSourceBirth" WHERE "sourceType"=s->>'type' AND "sourceId"=s->>'id';
 IF op.id IS NULL AND (NOT coalesce(new_origin,false) OR birth.id IS NULL OR NOT birth.eligible OR birth."transactionId"<>txid_current()::text) THEN
  IF coalesce(new_origin,false) AND (s->>'type'<>t OR s->>'id'<>source_id) THEN INSERT INTO "AutomaticPostingEvent"(id,action,"actorId","actorName",reason,snapshot) VALUES('review-'||gen_random_uuid(),'review-required',c."actorId",c."actorName",'Canonical owner lacks authorized creation provenance; historical alias requires review',s);END IF;RETURN NULL;
 END IF;
 eligible:=s->>'review' IS NULL AND (s->>'date')::date>=p."cutoverDate";
 IF op.id IS NULL THEN
  INSERT INTO "AutomaticOperation"(id,"sourceType","sourceId",event,"policyId",eligible,origin,"createdById","createdByName") VALUES('auto-'||gen_random_uuid(),s->>'type',s->>'id',s->>'event',birth."policyId",eligible,'operational',birth."actorId",birth."actorName") ON CONFLICT("sourceType","sourceId",event) DO NOTHING;
  SELECT * INTO op FROM "AutomaticOperation" WHERE "sourceType"=s->>'type' AND "sourceId"=s->>'id' AND event=s->>'event';
 END IF;
 h:=encode(sha256(convert_to(s::text,'UTF8')),'hex');SELECT * INTO fact FROM "AutomaticSourceFact" WHERE "operationId"=op.id ORDER BY version DESC LIMIT 1;
 IF fact."sourceHash"=h THEN RETURN NULL;END IF;v:=coalesce(fact.version,0)+1;
 INSERT INTO "AutomaticSourceFact"(id,"operationId",version,snapshot,"sourceHash","transactionId",context,reason) VALUES('fact-'||gen_random_uuid(),op.id,v,s,h,txid_current()::text,jsonb_build_object('actorId',c."actorId",'actorName',c."actorName",'method',c."requestMethod",'path',c."requestPath",'requestHash',c."requestHash",'keyHash',c."keyHash",'policyId',p.id),coalesce(s->>'review',CASE WHEN eligible THEN 'New operational source awaiting independent accounting approval' ELSE 'Outside automatic cutover; explicit historical review required' END));
 FOR a IN SELECT * FROM jsonb_array_elements(s->'aliases') LOOP
  IF EXISTS(SELECT 1 FROM "AutomaticSourceAlias" WHERE "sourceType"=a->>'type' AND "sourceId"=a->>'id' AND event=a->>'event' AND "operationId"<>op.id) THEN RAISE EXCEPTION 'Automatic posting: Conflicting canonical alias requires review' USING ERRCODE='23514';END IF;
  INSERT INTO "AutomaticSourceAlias"(id,"operationId","sourceType","sourceId",event,reason) VALUES('alias-'||gen_random_uuid(),op.id,a->>'type',a->>'id',a->>'event','Explicit source graph ownership') ON CONFLICT("sourceType","sourceId",event) DO NOTHING;
 END LOOP;RETURN NULL;
END $$;
DO $$DECLARE t TEXT;BEGIN FOREACH t IN ARRAY ARRAY['Sale','SaleItem','Purchase','CustomerPayment','SupplierPayment','Expense','SalaryPayment','Withdrawal','InternalTransfer','AccountTransaction'] LOOP EXECUTE format('CREATE CONSTRAINT TRIGGER auto_capture AFTER INSERT OR UPDATE OR DELETE ON %I DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION auto_capture_source()',t);END LOOP;END $$;
-- Source facts can only be generated by nested trusted database capture.
CREATE FUNCTION auto_capture_insert_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN IF pg_trigger_depth()<2 OR current_user IS DISTINCT FROM (SELECT pg_catalog.pg_get_userbyid(relowner) FROM pg_catalog.pg_class WHERE oid=TG_RELID) THEN RAISE EXCEPTION 'Automatic posting: Trusted canonical capture required' USING ERRCODE='42501';END IF;RETURN NEW;END $$;
CREATE TRIGGER auto_capture_only BEFORE INSERT ON "AutomaticOperation" FOR EACH ROW EXECUTE FUNCTION auto_capture_insert_guard();
CREATE TRIGGER auto_capture_only BEFORE INSERT ON "AutomaticSourceFact" FOR EACH ROW EXECUTE FUNCTION auto_capture_insert_guard();
CREATE TRIGGER auto_capture_only BEFORE INSERT ON "AutomaticSourceAlias" FOR EACH ROW EXECUTE FUNCTION auto_capture_insert_guard();

CREATE FUNCTION auto_source_birth() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p "AutomaticPostingPolicy";c "AccountingControlContext";t TEXT;
BEGIN
 p:=auto_policy();IF p.id IS NULL THEN RETURN NEW;END IF;c:=ac_ticket();
 IF c.id IS NULL OR NOT c."actorVerified" OR c.module<>'operational' OR NOT coalesce(auto_origin_allowed(TG_TABLE_NAME,c."requestPath",c."requestMethod"),false) THEN RETURN NEW;END IF;
 t:=CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' WHEN 'Purchase' THEN 'purchase' WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'SupplierPayment' THEN 'supplier-payment' WHEN 'Expense' THEN 'expense' WHEN 'SalaryPayment' THEN 'salary-payment' WHEN 'Withdrawal' THEN 'withdrawal' WHEN 'InternalTransfer' THEN 'internal-transfer' WHEN 'AccountTransaction' THEN 'account-transaction' END;
 INSERT INTO "AutomaticSourceBirth"(id,"sourceType","sourceId","policyId","transactionId","actorId","actorName",origin,eligible) VALUES('birth-'||gen_random_uuid(),t,to_jsonb(NEW)->>'id',p.id,txid_current()::text,c."actorId",c."actorName",jsonb_build_object('method',c."requestMethod",'path',c."requestPath"),p.configuration->'scopes' ? t);RETURN NEW;
END $$;
CREATE TRIGGER auto_birth_only BEFORE INSERT ON "AutomaticSourceBirth" FOR EACH ROW EXECUTE FUNCTION auto_capture_insert_guard();
CREATE TRIGGER auto_birth_immutable BEFORE UPDATE OR DELETE ON "AutomaticSourceBirth" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER auto_birth_no_truncate BEFORE TRUNCATE ON "AutomaticSourceBirth" EXECUTE FUNCTION accounting_immutable();
DO $$DECLARE t TEXT;BEGIN FOREACH t IN ARRAY ARRAY['Sale','Purchase','CustomerPayment','SupplierPayment','Expense','SalaryPayment','Withdrawal','InternalTransfer','AccountTransaction'] LOOP EXECUTE format('CREATE TRIGGER auto_birth AFTER INSERT ON %I FOR EACH ROW EXECUTE FUNCTION auto_source_birth()',t);END LOOP;END $$;

CREATE UNIQUE INDEX auto_live_draft ON "AutomaticPostingPlan"("operationId") WHERE status IN ('draft','approved') AND "originalPlanId" IS NULL;
CREATE UNIQUE INDEX auto_original_posted ON "AutomaticPostingPlan"("operationId") WHERE status='posted' AND "originalPlanId" IS NULL;
CREATE FUNCTION auto_lines(input JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE r JSONB;d NUMERIC:=0;c NUMERIC:=0;result JSONB;
BEGIN
 IF jsonb_typeof(input) IS DISTINCT FROM 'array' OR jsonb_array_length(input) NOT BETWEEN 2 AND 500 THEN RAISE EXCEPTION 'Automatic posting: Non-zero balanced role lines required' USING ERRCODE='23514';END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(input) LOOP
  IF coalesce(r->>'accountId','')='' OR coalesce(r->>'debit','0') !~ '^\d{1,11}(\.\d{1,3})?$' OR coalesce(r->>'credit','0') !~ '^\d{1,11}(\.\d{1,3})?$' OR (coalesce(r->>'debit','0')::numeric>0 AND coalesce(r->>'credit','0')::numeric>0) OR coalesce(r->>'debit','0')::numeric+coalesce(r->>'credit','0')::numeric=0 THEN RAISE EXCEPTION 'Automatic posting: Invalid exact role amount or account' USING ERRCODE='23514';END IF;
  d:=d+coalesce(r->>'debit','0')::numeric;c:=c+coalesce(r->>'credit','0')::numeric;
 END LOOP;
 IF d=0 OR d<>c THEN RAISE EXCEPTION 'Automatic posting: Role debits and credits must balance exactly' USING ERRCODE='23514';END IF;
 SELECT jsonb_agg(jsonb_build_object('accountId',id,'debit',debit::numeric(40,3)::text,'credit',credit::numeric(40,3)::text) ORDER BY id COLLATE "C") INTO result FROM (SELECT x->>'accountId' id,sum(coalesce(x->>'debit','0')::numeric) debit,sum(coalesce(x->>'credit','0')::numeric) credit FROM jsonb_array_elements(input) x GROUP BY x->>'accountId') q;RETURN result;
END $$;
CREATE FUNCTION auto_prepare_semantics(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";p "AutomaticPostingPolicy";s JSONB;r JSONB;mapping "CashBankMapping";destination "CashBankMapping";lines JSONB;step JSONB;c "AccountingControlContext";account_id TEXT;period_id TEXT;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;c:=ac_ticket();
 IF op.id IS NULL OR NOT op.eligible OR p.status IS DISTINCT FROM 'active' OR p.id IS DISTINCT FROM (auto_policy()).id OR NOT(p.configuration->'scopes' ? op."sourceType") THEN RAISE EXCEPTION 'Automatic posting: Eligible source and current activated policy required' USING ERRCODE='23514';END IF;
 s:=auto_source(op."sourceType",op."sourceId");IF s IS NULL OR s->>'review' IS NOT NULL OR posting_date<(s->>'date')::date OR posting_date<p."cutoverDate" THEN RAISE EXCEPTION 'Automatic posting: Source, recognition date or economic owner requires review' USING ERRCODE='23514';END IF;r:=s->'row';period_id:=accounting_assert_posting_date(posting_date);
 IF op."sourceType"='internal-transfer' THEN
  IF parameters<>'{}'::jsonb THEN RAISE EXCEPTION 'Automatic posting: Transfer has no editable economic parameters' USING ERRCODE='23514';END IF;
  SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'fromAccountId';SELECT * INTO destination FROM "CashBankMapping" WHERE "bankAccountId"=r->>'toAccountId';
  IF mapping.id IS NULL OR destination.id IS NULL OR mapping."ledgerAccountId"=destination."ledgerAccountId" THEN RAISE EXCEPTION 'Automatic posting: Distinct mapped transfer accounts required' USING ERRCODE='23514';END IF;
  PERFORM ac_require(c."actorId",'cash-bank.read');PERFORM accounting_assert_ledger_account(mapping."ledgerAccountId");PERFORM accounting_assert_ledger_account(destination."ledgerAccountId");
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',destination."ledgerAccountId",'debit',r->>'amount'),jsonb_build_object('accountId',mapping."ledgerAccountId",'credit',r->>'amount')));
  step:=jsonb_build_object('key','cash','module','cash-bank','workflowType','CashMovement','input',jsonb_build_object('kind','transfer','mappingId',mapping.id,'destinationMappingId',destination.id,'postingDate',posting_date,'description','Canonical transfer '||op."sourceId",'source',jsonb_build_object('type','internal-transfer','id',op."sourceId")),'expected',jsonb_build_object('kind','transfer','sourceType','internal-transfer','sourceId',op."sourceId",'postingDate',posting_date,'amount',r->>'amount','mappingId',mapping.id,'destinationMappingId',destination.id),'roles',jsonb_build_array(jsonb_build_object('key','cash','lines',lines)));
 ELSE RAISE EXCEPTION 'Automatic posting: Source adapter requires explicit reviewed configuration' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('steps',jsonb_build_array(step),'periods',jsonb_build_array(ac_period_snapshot(period_id)),'controlPolicy',coalesce((SELECT max(sequence) FROM "AccountingControlPolicy" WHERE status='active'),0),'accountingPolicy',(SELECT id FROM "AccountingPolicyVersion" WHERE "effectiveDate"<=posting_date ORDER BY "effectiveDate" DESC LIMIT 1));
END $$;
CREATE FUNCTION auto_plan_fingerprint(fact_hash TEXT,policy_id TEXT,posting_date DATE,parameters JSONB,semantics JSONB) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT encode(sha256(convert_to(jsonb_build_object('sourceHash',fact_hash,'policyId',policy_id,'postingDate',posting_date,'parameters',parameters,'semantics',semantics)::text,'UTF8')),'hex') $$;
CREATE FUNCTION auto_plan_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";op "AutomaticOperation";fact "AutomaticSourceFact";p "AutomaticPostingPolicy";current_source JSONB;computed JSONB;step JSONB;required_count INTEGER;actual_count INTEGER;
BEGIN
 PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';c:=ac_ticket();IF c.id IS NULL OR c.module<>'automatic-posting' THEN RAISE EXCEPTION 'Automatic posting: Authenticated canonical plan context required' USING ERRCODE='42501';END IF;PERFORM ac_require(c."actorId",'automatic-posting.'||c.action);
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=NEW."operationId" FOR UPDATE;SELECT * INTO fact FROM "AutomaticSourceFact" WHERE id=NEW."factId";SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=NEW."policyId";
 IF op.id IS NULL OR NOT op.eligible OR fact."operationId" IS DISTINCT FROM op.id OR p.id IS DISTINCT FROM (auto_policy()).id THEN RAISE EXCEPTION 'Automatic posting: Eligible canonical source, fact and current policy required' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' OR NEW.status IN ('approved','posted') THEN
  current_source:=auto_source(op."sourceType",op."sourceId");-- auto_begin holds the serialization barrier and validates full availability
  -- before any role writes. Own committed roles change carrying/stock balances;
  -- at completion their exact vectors and source hash are checked instead.
  computed:=CASE WHEN TG_OP='UPDATE' AND NEW.status='posted' THEN NEW.semantics ELSE auto_prepare_semantics(op.id,NEW."postingDate",NEW.parameters,p.id) END;
  IF current_source IS NULL OR encode(sha256(convert_to(current_source::text,'UTF8')),'hex')<>fact."sourceHash" OR NEW.semantics IS DISTINCT FROM computed OR NEW.fingerprint<>auto_plan_fingerprint(fact."sourceHash",p.id,NEW."postingDate",NEW.parameters,computed) OR NEW."factId" IS DISTINCT FROM (SELECT id FROM "AutomaticSourceFact" WHERE "operationId"=op.id ORDER BY version DESC LIMIT 1) THEN RAISE EXCEPTION 'Automatic posting: Stale or changed source, periods, mappings or approved role semantics' USING ERRCODE='23514';END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  PERFORM ac_require(c."actorId",'automatic-posting.draft');
  IF NEW.status<>'draft' OR NEW."createdById"<>c."actorId" OR NEW."createdByName"<>c."actorName" OR NEW."updatedById"<>c."actorId" OR NEW."updatedByName"<>c."actorName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."postedAt" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Automatic posting: Start with a clean reviewed draft plan' USING ERRCODE='23514';END IF;
  SELECT coalesce(max(version),0)+1 INTO NEW.version FROM "AutomaticPostingPlan" WHERE "operationId"=op.id;NEW.revision:=1;
 ELSE
  IF to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedAt','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedAt','voidReason'] OR NEW."updatedById"<>c."actorId" OR NEW."updatedByName"<>c."actorName" THEN RAISE EXCEPTION 'Automatic posting: Plan identity and reviewed economics are immutable' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   PERFORM ac_require(c."actorId",'automatic-posting.approve');
   IF c."actorId" IN (OLD."createdById",OLD."updatedById",op."createdById",p."serviceActorId") OR NEW."approvedById" IS DISTINCT FROM c."actorId" OR NEW."approvedByName" IS DISTINCT FROM c."actorName" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Automatic posting: Independent real human approval required' USING ERRCODE='23514';END IF;
   FOR step IN SELECT * FROM jsonb_array_elements(NEW.semantics->'steps') LOOP PERFORM ac_require(c."actorId",step->>'module'||'.approve');END LOOP;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   PERFORM ac_require(c."actorId",'automatic-posting.void');IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Automatic posting: Void reason required' USING ERRCODE='23514';END IF;
  ELSIF OLD.status='approved' AND NEW.status='posted' THEN
   PERFORM ac_require(c."actorId",'automatic-posting.post');IF (auto_execution_ticket())."planId" IS DISTINCT FROM NEW.id OR c."actorId"<>p."serviceActorId" OR c."actorId"=OLD."approvedById" OR NOT ac_permitted(OLD."approvedById",'automatic-posting.approve') THEN RAISE EXCEPTION 'Automatic posting: Current configured service and independent approval required' USING ERRCODE='23514';END IF;
   SELECT sum(jsonb_array_length(s->'roles')) INTO required_count FROM jsonb_array_elements(NEW.semantics->'steps') s;SELECT count(*) INTO actual_count FROM "AutomaticPostingRole" WHERE "planId"=NEW.id;
   IF actual_count<>required_count THEN RAISE EXCEPTION 'Automatic posting: Every approved role must commit atomically' USING ERRCODE='23514';END IF;NEW."postedAt":=CURRENT_TIMESTAMP;
  ELSE RAISE EXCEPTION 'Automatic posting: Invalid or immutable plan transition' USING ERRCODE='23514';END IF;
  IF NEW.status<>'approved' AND ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Automatic posting: Immutable human approval evidence' USING ERRCODE='23514';END IF;
  IF NEW.status<>'posted' AND NEW."postedAt" IS DISTINCT FROM OLD."postedAt" OR NEW.status<>'voided' AND NEW."voidReason" IS DISTINCT FROM OLD."voidReason" THEN RAISE EXCEPTION 'Automatic posting: Invalid terminal metadata' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 END IF;IF length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Automatic posting: Plan evidence reason required' USING ERRCODE='23514';END IF;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER auto_plan_guard BEFORE INSERT OR UPDATE ON "AutomaticPostingPlan" FOR EACH ROW EXECUTE FUNCTION auto_plan_guard();
CREATE TRIGGER auto_plan_no_delete BEFORE DELETE ON "AutomaticPostingPlan" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER auto_plan_no_truncate BEFORE TRUNCATE ON "AutomaticPostingPlan" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER zz_ac_audit AFTER INSERT OR UPDATE ON "AutomaticPostingPlan" FOR EACH ROW EXECUTE FUNCTION ac_audit_capture();

CREATE FUNCTION auto_execution_ticket() RETURNS "AutomaticPostingPermit" LANGUAGE sql STABLE AS $$ SELECT p FROM "AutomaticPostingPermit" p WHERE p.id=current_setting('alnawaa.automatic_execution',true) AND p."transactionId"=txid_current()::text AND p."backendPid"=pg_backend_pid() AND p.purpose='execute' AND p."serviceActorId"=(ac_ticket())."actorId" $$;
CREATE FUNCTION auto_begin(plan_id TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";p "AutomaticPostingPlan";policy "AutomaticPostingPolicy";op "AutomaticOperation";fact "AutomaticSourceFact";s JSONB;step JSONB;ticket TEXT:=gen_random_uuid()::text;
BEGIN
 c:=ac_ticket();SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=plan_id FOR UPDATE;SELECT * INTO policy FROM "AutomaticPostingPolicy" WHERE id=p."policyId";SELECT * INTO op FROM "AutomaticOperation" WHERE id=p."operationId";SELECT * INTO fact FROM "AutomaticSourceFact" WHERE id=p."factId";
 IF c.id IS NULL OR c.module<>'automatic-posting' OR c.action<>'post' OR c."actorId" IS DISTINCT FROM policy."serviceActorId" OR policy.id IS DISTINCT FROM (auto_policy()).id OR p.status IS DISTINCT FROM 'approved' OR p."approvedById"=c."actorId" THEN RAISE EXCEPTION 'Automatic posting: Configured service and independently approved plan required' USING ERRCODE='23514';END IF;
 PERFORM ac_require(c."actorId",'automatic-posting.post');PERFORM ac_require(p."approvedById",'automatic-posting.approve');
 s:=auto_source(op."sourceType",op."sourceId");IF s IS NULL OR encode(sha256(convert_to(s::text,'UTF8')),'hex')<>fact."sourceHash" OR auto_prepare_semantics(op.id,p."postingDate",p.parameters,policy.id) IS DISTINCT FROM p.semantics THEN RAISE EXCEPTION 'Automatic posting: Source or reviewed semantics changed; new review required' USING ERRCODE='23514';END IF;
 FOR step IN SELECT * FROM jsonb_array_elements(p.semantics->'steps') LOOP PERFORM ac_require(c."actorId",step->>'module'||'.post');PERFORM ac_require(p."approvedById",step->>'module'||'.approve');END LOOP;
 INSERT INTO "AutomaticPostingPermit"(id,"planId","transactionId","backendPid","serviceActorId","approverId",purpose) VALUES(ticket,p.id,txid_current()::text,pg_backend_pid(),c."actorId",p."approvedById",'execute');PERFORM set_config('alnawaa.automatic_execution',ticket,true);RETURN ticket;
END $$;
CREATE FUNCTION auto_numeric_row(table_name TEXT,r JSONB) RETURNS JSONB LANGUAGE plpgsql STABLE AS $$
DECLARE k TEXT;
BEGIN
 IF table_name NOT IN ('CashMovement','SalesAccountingWorkflow','PurchaseAccountingWorkflow','ReceivableWorkflow','PayableWorkflow','InventoryAccountingWorkflow','FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow') THEN RETURN NULL;END IF;
 FOR k IN SELECT a.attname FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relname=table_name AND a.atttypid=1700 AND a.attnum>0 AND NOT a.attisdropped LOOP r:=jsonb_set(r,ARRAY[k],coalesce(to_jsonb(r->>k),'null'::jsonb));END LOOP;RETURN r;
END $$;
CREATE FUNCTION auto_child_hash(table_name TEXT,r JSONB) RETURNS TEXT LANGUAGE sql STABLE AS $$ SELECT encode(sha256(convert_to((auto_numeric_row(table_name,r)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','createdAt','approvedById','approvedByName','approvedAt','approvalReason','postedAt','journalEntryId','discountJournalEntryId','postedDocumentId'])::text,'UTF8')),'hex') $$;
CREATE FUNCTION auto_child_matches(plan_id TEXT,step_key TEXT,table_name TEXT,r JSONB) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE p "AutomaticPostingPlan";step JSONB;
BEGIN
 SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=plan_id;SELECT value INTO step FROM jsonb_array_elements(p.semantics->'steps') WHERE value->>'key'=step_key;
 RETURN coalesce(step->>'workflowType'=table_name AND auto_numeric_row(table_name,r) @> (step->'expected'),false);
END $$;
CREATE FUNCTION auto_approval_ticket() RETURNS "AutomaticPostingPermit" LANGUAGE sql STABLE AS $$ SELECT p FROM "AutomaticPostingPermit" p WHERE p.id=current_setting('alnawaa.automatic_approval',true) AND p."transactionId"=txid_current()::text AND p."backendPid"=pg_backend_pid() AND p.purpose='approve-child' AND p."serviceActorId"=(ac_ticket())."actorId" AND p."planId"=(auto_execution_ticket())."planId" $$;
CREATE FUNCTION auto_approval_actor_ok(actor_id TEXT,actor_name TEXT) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";c "AccountingControlContext";
BEGIN
 t:=auto_approval_ticket();IF t.id IS NULL THEN RETURN false;END IF;p:=(SELECT r FROM "AutomaticPostingPlan" r WHERE id=t."planId");c:=ac_ticket();
 RETURN coalesce(p.status='approved' AND t."serviceActorId"=actor_id AND c.module=t.module AND c.action='post' AND actor_name=c."actorName" AND p."approvedById"=t."approverId" AND p."approvedById"<>actor_id AND ac_permitted(actor_id,'automatic-posting.post') AND ac_permitted(actor_id,t.module||'.post') AND ac_permitted(t."approverId",'automatic-posting.approve') AND ac_permitted(t."approverId",t.module||'.approve'),false);
END $$;
CREATE FUNCTION auto_approval_matches(table_name TEXT,r JSONB) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";
BEGIN
 t:=auto_approval_ticket();IF t.id IS NULL OR t."childType" IS DISTINCT FROM table_name OR t."childId" IS DISTINCT FROM r->>'id' OR r->>'status' IS DISTINCT FROM 'approved' THEN RETURN false;END IF;SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=t."planId";
 RETURN coalesce(auto_approval_actor_ok(r->>'updatedById',r->>'updatedByName') AND r->>'approvedById'=t."approverId" AND r->>'approvedByName'=(SELECT name FROM "User" WHERE id=t."approverId") AND r->>'approvedById'<>r->>'createdById' AND r->>'approvalReason'=p."approvalReason" AND auto_child_hash(table_name,r)=t."childHash" AND auto_child_matches(t."planId",t.role,table_name,r),false);
END $$;
CREATE FUNCTION auto_approval_authority(table_name TEXT,r JSONB,fallback_actor TEXT) RETURNS TEXT LANGUAGE sql STABLE AS $$ SELECT CASE WHEN auto_approval_matches(table_name,r) THEN r->>'approvedById' ELSE fallback_actor END $$;
CREATE FUNCTION auto_approve_child(plan_id TEXT,step_key TEXT,table_name TEXT,child_id TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";step JSONB;r JSONB;c "AccountingControlContext";ticket TEXT:=gen_random_uuid()::text;old_ticket TEXT:=current_setting('alnawaa.automatic_approval',true);human "User";
BEGIN
 t:=auto_execution_ticket();SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=plan_id;SELECT value INTO step FROM jsonb_array_elements(p.semantics->'steps') WHERE value->>'key'=step_key;c:=ac_ticket();SELECT * INTO human FROM "User" WHERE id=p."approvedById";
 IF t.id IS NULL OR t."planId"<>p.id OR step->>'workflowType' IS DISTINCT FROM table_name OR table_name NOT IN ('CashMovement','SalesAccountingWorkflow','PurchaseAccountingWorkflow','ReceivableWorkflow','PayableWorkflow','InventoryAccountingWorkflow','FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow') THEN RAISE EXCEPTION 'Automatic posting: Private parent approval role authority required' USING ERRCODE='23514';END IF;
 EXECUTE format('SELECT to_jsonb(r) FROM %I r WHERE id=$1 FOR UPDATE',table_name) INTO r USING child_id;
 IF r->>'status' IS DISTINCT FROM 'draft' OR r->>'createdById'=human.id OR NOT auto_child_matches(p.id,step_key,table_name,r) THEN RAISE EXCEPTION 'Automatic posting: Child economics do not match independent parent approval' USING ERRCODE='23514';END IF;
 PERFORM ac_context(c."actorId",step->>'module','post','Execute independently approved canonical role',jsonb_build_object('rootPermission','automatic-posting.post'),child_id);c:=ac_ticket();
 INSERT INTO "AutomaticPostingPermit"(id,"planId","transactionId","backendPid","serviceActorId","approverId",purpose,role,module,"childType","childId","childHash") VALUES(ticket,p.id,txid_current()::text,pg_backend_pid(),c."actorId",p."approvedById",'approve-child',step_key,step->>'module',table_name,child_id,auto_child_hash(table_name,r));PERFORM set_config('alnawaa.automatic_approval',ticket,true);
 EXECUTE format($update$UPDATE %I SET status='approved',"updatedById"=$1,"updatedByName"=$2,"approvedById"=$3,"approvedByName"=$4,"approvalReason"=$5 WHERE id=$6$update$,table_name) USING c."actorId",c."actorName",human.id,human.name,p."approvalReason",child_id;
 INSERT INTO "AutomaticPostingEvent"(id,"operationId","planId",action,"actorId","actorName",reason,snapshot) VALUES('event-'||gen_random_uuid(),p."operationId",p.id,'parent-approval-applied',c."actorId",c."actorName",p."approvalReason",jsonb_build_object('humanApproverId',human.id,'childType',table_name,'childId',child_id,'step',step_key));
 PERFORM set_config('alnawaa.automatic_approval',coalesce(old_ticket,''),true);
END $$;
-- Narrow compatibility extension. Ordinary approvals retain their existing actor checks.
ALTER FUNCTION accounting_cash_actor(TEXT,TEXT,BOOLEAN) RENAME TO accounting_cash_actor_ac07;
CREATE FUNCTION accounting_cash_actor(actor_id TEXT,actor_name TEXT,admin_only BOOLEAN DEFAULT false) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF admin_only AND auto_approval_actor_ok(actor_id,actor_name) THEN PERFORM accounting_cash_actor_ac07(actor_id,actor_name,false);ELSE PERFORM accounting_cash_actor_ac07(actor_id,actor_name,admin_only);END IF;END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('accounting_cash_movement_guard()'::regprocedure) INTO f;
 updated:=replace(replace(f,'NEW."approvedById" IS DISTINCT FROM NEW."updatedById"','(NEW."approvedById" IS DISTINCT FROM NEW."updatedById" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))'),'NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName"','(NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected approval guard contract changed';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('ac_write_guard()'::regprocedure) INTO f;
 updated:=replace(f,'PERFORM ac_require(c."actorId",m||''.''||cap);','PERFORM ac_require(CASE WHEN cap=''approve'' THEN auto_approval_authority(TG_TABLE_NAME,r,c."actorId") ELSE c."actorId" END,m||''.''||cap);');
 updated:=replace(updated,'c."actorId" IN (r->>''createdById'',o->>''updatedById'') OR r->>''approvedById'' IS DISTINCT FROM c."actorId"','auto_approval_authority(TG_TABLE_NAME,r,c."actorId") IN (r->>''createdById'',o->>''updatedById'') OR r->>''approvedById'' IS DISTINCT FROM auto_approval_authority(TG_TABLE_NAME,r,c."actorId")');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected server approval boundary changed';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('ac_posted_owner_guard()'::regprocedure) INTO f;
 updated:=replace(f,'c:=ac_ticket();','SELECT * INTO c FROM "AccountingControlContext" WHERE "postingJournalId"=NEW.id AND "transactionId"=txid_current()::text AND "backendPid"=pg_backend_pid() ORDER BY "createdAt" DESC LIMIT 1;IF c.id IS NULL THEN RAISE EXCEPTION ''Accounting control: Originating posting permit required'' USING ERRCODE=''23514'';END IF;');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected originating owner boundary changed';END IF;EXECUTE updated;
END $$;
CREATE TRIGGER auto_private_permit BEFORE INSERT ON "AutomaticPostingPermit" FOR EACH ROW EXECUTE FUNCTION ac_private_insert_guard();
CREATE FUNCTION auto_track_journal() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE t "AutomaticPostingPermit";step_key TEXT:=current_setting('alnawaa.automatic_step',true);
BEGIN
 t:=auto_execution_ticket();IF t.id IS NULL THEN RETURN NEW;END IF;
 IF NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" p CROSS JOIN LATERAL jsonb_array_elements(p.semantics->'steps') s WHERE p.id=t."planId" AND p.status='approved' AND s->>'key'=step_key) THEN RAISE EXCEPTION 'Automatic posting: Reviewed canonical journal step required' USING ERRCODE='23514';END IF;
 INSERT INTO "AutomaticPostingPermit"(id,"planId","transactionId","backendPid","serviceActorId","approverId",purpose,role,"childType","childId") VALUES(gen_random_uuid()::text,t."planId",txid_current()::text,pg_backend_pid(),t."serviceActorId",t."approverId",'journal',step_key,'JournalEntry',NEW.id);RETURN NEW;
END $$;
CREATE TRIGGER a_auto_track BEFORE INSERT ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION auto_track_journal();
CREATE FUNCTION auto_role_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";step JSONB;role_data JSONB;j "JournalEntry";actual_lines JSONB;child JSONB;
BEGIN
 t:=auto_execution_ticket();SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=NEW."planId";SELECT s,r INTO step,role_data FROM jsonb_array_elements(p.semantics->'steps') s CROSS JOIN LATERAL jsonb_array_elements(s->'roles') r WHERE r->>'key'=NEW.role;
 IF t.id IS NULL OR t."planId" IS DISTINCT FROM p.id OR p.status<>'approved' OR step IS NULL OR NEW.module IS DISTINCT FROM step->>'module' OR NEW."workflowType" IS DISTINCT FROM step->>'workflowType' OR NEW."semanticHash"<>encode(sha256(convert_to(role_data::text,'UTF8')),'hex') THEN RAISE EXCEPTION 'Automatic posting: Exact canonical role and execution authority required' USING ERRCODE='23514';END IF;
 SELECT * INTO j FROM "JournalEntry" WHERE id=NEW."journalEntryId";
 IF j.status IS DISTINCT FROM 'posted' OR j."originalJournalId" IS NOT NULL OR j."postedById"<>t."serviceActorId" OR j."postingDate"<>(step->'input'->>'postingDate')::date OR NOT EXISTS(SELECT 1 FROM "AutomaticPostingPermit" WHERE "planId"=p.id AND purpose='journal' AND "childId"=j.id AND role=step->>'key' AND "transactionId"=txid_current()::text AND "backendPid"=pg_backend_pid()) THEN RAISE EXCEPTION 'Automatic posting: Original journal must belong to this atomic role execution' USING ERRCODE='23514';END IF;
 SELECT jsonb_agg(jsonb_build_object('accountId',"accountId",'debit',debit::text,'credit',credit::text)) INTO actual_lines FROM "JournalLine" WHERE "journalEntryId"=j.id;
 IF auto_lines(actual_lines) IS DISTINCT FROM role_data->'lines' THEN RAISE EXCEPTION 'Automatic posting: Journal differs from exact approved role lines' USING ERRCODE='23514';END IF;
 EXECUTE format('SELECT to_jsonb(r) FROM %I r WHERE id=$1',NEW."workflowType") INTO child USING NEW."workflowId";
 IF child->>'status' IS DISTINCT FROM 'posted' OR child->>'journalEntryId' IS DISTINCT FROM j.id OR NOT auto_child_matches(p.id,step->>'key',NEW."workflowType",child) THEN RAISE EXCEPTION 'Automatic posting: Exact posted source workflow linkage required' USING ERRCODE='23514';END IF;
 NEW.references:=NEW.references||jsonb_build_object('humanApproverId',t."approverId",'executorId',t."serviceActorId",'parentPlanId',p.id,'step',step->>'key');RETURN NEW;
END $$;
CREATE TRIGGER auto_role_guard BEFORE INSERT ON "AutomaticPostingRole" FOR EACH ROW EXECUTE FUNCTION auto_role_guard();
CREATE FUNCTION auto_journal_complete() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p RECORD;
BEGIN
 SELECT * INTO p FROM "AutomaticPostingPermit" WHERE purpose='journal' AND "childId"=NEW.id AND "transactionId"=txid_current()::text AND "backendPid"=pg_backend_pid();IF NOT FOUND THEN RETURN NULL;END IF;
 IF NOT EXISTS(SELECT 1 FROM "AutomaticPostingRole" r JOIN "AutomaticPostingPlan" q ON q.id=r."planId" WHERE r."journalEntryId"=NEW.id AND r."planId"=p."planId" AND q.status='posted') THEN RAISE EXCEPTION 'Automatic posting: No partial or unclaimed canonical journal may commit' USING ERRCODE='23514';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER auto_complete_journal AFTER UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status='posted' AND OLD.status='draft') EXECUTE FUNCTION auto_journal_complete();

CREATE UNIQUE INDEX auto_one_child_approval ON "AutomaticPostingPermit"("planId",role) WHERE purpose='approve-child';
CREATE FUNCTION auto_permit_complete() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p "AutomaticPostingPlan";
BEGIN
 SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=NEW."planId";
 IF p.status IS DISTINCT FROM 'posted' THEN RAISE EXCEPTION 'Automatic posting: Private execution and approval cannot escape an incomplete canonical operation' USING ERRCODE='23514';END IF;
 IF NEW.purpose='approve-child' AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingRole" WHERE "planId"=p.id AND "workflowType"=NEW."childType" AND "workflowId"=NEW."childId" AND "references"->>'step'=NEW.role) THEN RAISE EXCEPTION 'Automatic posting: Every delegated child must belong to its completed role' USING ERRCODE='23514';END IF;
 IF NEW.purpose='journal' AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingRole" WHERE "planId"=p.id AND "journalEntryId"=NEW."childId") THEN RAISE EXCEPTION 'Automatic posting: Every generated journal must belong to a completed role' USING ERRCODE='23514';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER auto_complete_permit AFTER INSERT ON "AutomaticPostingPermit" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION auto_permit_complete();
CREATE FUNCTION auto_event_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";t "AutomaticPostingPermit";p "AutomaticPostingPlan";
BEGIN
 c:=ac_ticket();IF c.id IS NULL OR NOT c."actorVerified" OR NEW."actorId"<>c."actorId" OR NEW."actorName"<>c."actorName" OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(NEW.snapshot)<>'object' THEN RAISE EXCEPTION 'Automatic posting: Verified event issuer and exact actor attribution required' USING ERRCODE='42501';END IF;
 IF NEW.action='review-required' THEN
  IF c.module<>'operational' OR pg_trigger_depth()<2 THEN RAISE EXCEPTION 'Automatic posting: Review event requires database source capture' USING ERRCODE='42501';END IF;
 ELSIF NEW.action='parent-approval-applied' THEN
  t:=auto_approval_ticket();IF t.id IS NULL OR t."planId" IS DISTINCT FROM NEW."planId" OR NEW.snapshot->>'humanApproverId' IS DISTINCT FROM t."approverId" OR NEW.snapshot->>'childId' IS DISTINCT FROM t."childId" OR NEW.snapshot->>'childType' IS DISTINCT FROM t."childType" OR NEW.snapshot->>'step' IS DISTINCT FROM t.role THEN RAISE EXCEPTION 'Automatic posting: Event must reference its exact independent parent approval' USING ERRCODE='42501';END IF;
 ELSE
  IF c.module<>'automatic-posting' OR NEW.action NOT IN ('prepared','approved','voided','posted','attempt-failed') THEN RAISE EXCEPTION 'Automatic posting: Unsupported authenticated event' USING ERRCODE='42501';END IF;
  SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=NEW."planId";PERFORM ac_require(c."actorId",'automatic-posting.'||c.action);
  IF p.id IS NULL OR p."operationId" IS DISTINCT FROM NEW."operationId" OR (NEW.action='approved' AND (p.status<>'approved' OR p."approvedById"<>c."actorId")) OR (NEW.action='posted' AND (p.status<>'posted' OR (auto_execution_ticket())."planId" IS DISTINCT FROM p.id)) OR (NEW.action='voided' AND p.status<>'voided') THEN RAISE EXCEPTION 'Automatic posting: Event must describe the actual committed plan state' USING ERRCODE='42501';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER auto_event_guard BEFORE INSERT ON "AutomaticPostingEvent" FOR EACH ROW EXECUTE FUNCTION auto_event_guard();
CREATE FUNCTION auto_source_type(table_name TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT CASE table_name WHEN 'Sale' THEN 'sale' WHEN 'SaleItem' THEN 'sale' WHEN 'Purchase' THEN 'purchase' WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'SupplierPayment' THEN 'supplier-payment' WHEN 'Expense' THEN 'expense' WHEN 'SalaryPayment' THEN 'salary-payment' WHEN 'Withdrawal' THEN 'withdrawal' WHEN 'InternalTransfer' THEN 'internal-transfer' WHEN 'AccountTransaction' THEN 'account-transaction' END $$;
CREATE FUNCTION auto_source_barrier() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF (auto_policy()).id IS NOT NULL THEN PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';END IF;RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE FUNCTION auto_posted_source_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE node JSONB;source_id TEXT;t TEXT;op "AutomaticOperation";p "AutomaticPostingPlan";fact "AutomaticSourceFact";current_source JSONB;reversed BOOLEAN;
BEGIN
 node:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;t:=auto_source_type(TG_TABLE_NAME);source_id:=CASE WHEN TG_TABLE_NAME='SaleItem' THEN node->>'saleId' ELSE node->>'id' END;
 FOR op IN SELECT o.* FROM "AutomaticSourceAlias" a JOIN "AutomaticOperation" o ON o.id=a."operationId" WHERE a."sourceType"=t AND a."sourceId"=source_id LOOP
  SELECT * INTO p FROM "AutomaticPostingPlan" WHERE "operationId"=op.id AND status='posted' AND "originalPlanId" IS NULL;
  IF p.id IS NULL THEN CONTINUE;END IF;SELECT * INTO fact FROM "AutomaticSourceFact" WHERE id=p."factId";current_source:=auto_source(op."sourceType",op."sourceId");SELECT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "originalPlanId"=p.id AND status='posted') INTO reversed;
  IF current_source IS NULL AND reversed THEN CONTINUE;END IF;
  IF current_source IS NULL OR encode(sha256(convert_to(current_source::text,'UTF8')),'hex')<>fact."sourceHash" THEN RAISE EXCEPTION 'Automatic posting: Posted source economics are immutable; use approved canonical reversal and replacement' USING ERRCODE='23514';END IF;
 END LOOP;RETURN NULL;
END $$;
DO $$DECLARE t TEXT;BEGIN FOREACH t IN ARRAY ARRAY['Sale','SaleItem','Purchase','CustomerPayment','SupplierPayment','Expense','SalaryPayment','Withdrawal','InternalTransfer','AccountTransaction'] LOOP
 EXECUTE format('CREATE TRIGGER a_auto_source_barrier BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION auto_source_barrier()',t);
 EXECUTE format('CREATE CONSTRAINT TRIGGER auto_protect_posted AFTER INSERT OR UPDATE OR DELETE ON %I DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION auto_posted_source_guard()',t);
END LOOP;END $$;
CREATE FUNCTION auto_claim_operation(journal_id TEXT,source_type TEXT,source_id TEXT) RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
DECLARE target_type TEXT:=source_type;target_id TEXT:=source_id;j "JournalEntry";op_id TEXT;
BEGIN
 SELECT * INTO j FROM "JournalEntry" WHERE id=journal_id;
 IF source_type='inventory-issue' THEN target_type:='sale';ELSIF source_type='inventory-receipt' THEN target_type:='purchase';
 ELSIF j."sourceSnapshot" ? 'salesWorkflowId' THEN SELECT "saleId" INTO target_id FROM "SalesAccountingWorkflow" WHERE id=j."sourceSnapshot"->>'salesWorkflowId';target_type:='sale';
 ELSIF j."sourceSnapshot" ? 'purchaseWorkflowId' THEN SELECT "purchaseId" INTO target_id FROM "PurchaseAccountingWorkflow" WHERE id=j."sourceSnapshot"->>'purchaseWorkflowId';target_type:='purchase';
 ELSIF source_type IN ('cash-deposit','cash-withdrawal') THEN target_type:='account-transaction';END IF;
 SELECT "operationId" INTO op_id FROM "AutomaticSourceAlias" WHERE "sourceType"=target_type AND ("sourceId"=target_id OR (source_type IN ('cash-deposit','cash-withdrawal') AND upper("sourceId")=target_id)) LIMIT 1;RETURN op_id;
END $$;
CREATE FUNCTION auto_source_claim_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE op_id TEXT;t "AutomaticPostingPermit";
BEGIN
 op_id:=auto_claim_operation(NEW."journalEntryId",NEW."sourceType",NEW."sourceId");IF op_id IS NULL OR NOT EXISTS(SELECT 1 FROM "AutomaticOperation" WHERE id=op_id AND eligible) THEN RETURN NEW;END IF;
 t:=auto_execution_ticket();IF t.id IS NULL OR NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE id=t."planId" AND "operationId"=op_id AND status='approved') THEN RAISE EXCEPTION 'Automatic posting: Source is reserved by its canonical economic operation' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER auto_canonical_source_claim BEFORE INSERT ON "JournalSourceClaim" FOR EACH ROW EXECUTE FUNCTION auto_source_claim_guard();
CREATE FUNCTION auto_reversal_owner_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE original_plan TEXT;t "AutomaticPostingPermit";
BEGIN
 IF NEW."originalJournalId" IS NULL THEN RETURN NEW;END IF;SELECT "planId" INTO original_plan FROM "AutomaticPostingRole" WHERE "journalEntryId"=NEW."originalJournalId";
 IF original_plan IS NULL THEN RETURN NEW;END IF;t:=auto_execution_ticket();
 IF t.id IS NULL OR NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE id=t."planId" AND "originalPlanId"=original_plan AND status='approved') THEN RAISE EXCEPTION 'Automatic posting: Use independently approved canonical operation reversal' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;
CREATE TRIGGER a_auto_reversal_owner BEFORE INSERT ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION auto_reversal_owner_guard();

CREATE FUNCTION auto_signed_lines(components JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE lines JSONB;
BEGIN
 SELECT coalesce(jsonb_agg(jsonb_build_object('accountId',id,'debit',greatest(amount,0)::numeric(40,3)::text,'credit',greatest(-amount,0)::numeric(40,3)::text)),'[]') INTO lines FROM (SELECT e->>'accountId' id,sum((e->>'signed')::numeric) amount FROM jsonb_array_elements(components) e GROUP BY e->>'accountId' HAVING sum((e->>'signed')::numeric)<>0) x;
 IF jsonb_array_length(lines)=0 THEN RETURN lines;END IF;RETURN auto_lines(lines);
END $$;
CREATE FUNCTION auto_invoice_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";p "AutomaticPostingPolicy";source JSONB;settings JSONB;inv "InventoryAccountingSettings";steps JSONB:='[]';roles JSONB;lines JSONB;components JSONB;movement_lines JSONB:='[]';expected JSONB;input JSONB;item JSONB;med JSONB;opening JSONB;gross NUMERIC;discount NUMERIC;net NUMERIC;cost NUMERIC:=0;qty INTEGER;item_value NUMERIC;module_name TEXT;kind TEXT;workflow_type TEXT;financial_input JSONB;stock_input JSONB;c "AccountingControlContext";book_qty BIGINT;book_value NUMERIC;requested_qty BIGINT;requested_value NUMERIC;account_id TEXT;needs_inventory BOOLEAN;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;c:=ac_ticket();
 IF jsonb_typeof(parameters)<>'object' OR parameters-ARRAY['discountAmount','evidenceReason','expiryReviewReason','dueDate','acquisitionUse']<>'{}'::jsonb OR coalesce(parameters->>'discountAmount','0') !~ '^\d{1,11}(\.\d{1,3})?$' THEN RAISE EXCEPTION 'Automatic posting: Explicit supported invoice economics required' USING ERRCODE='23514';END IF;
 SELECT * INTO inv FROM "InventoryAccountingSettings" WHERE "companyId"='default';
 IF op."sourceType"='sale' THEN
  module_name:='sales';kind:='issue';workflow_type:='SalesAccountingWorkflow';source:=accounting_sales_invoice_source(op."sourceId",false);SELECT to_jsonb(s) INTO settings FROM "SalesAccountingSettings" s WHERE "companyId"='default';
 ELSE
  module_name:='purchases';kind:='receipt';workflow_type:='PurchaseAccountingWorkflow';source:=accounting_purchase_invoice_source(op."sourceId",false);SELECT to_jsonb(s) INTO settings FROM "PurchaseAccountingSettings" s WHERE "companyId"='default';
 END IF;
 PERFORM ac_require(c."actorId",module_name||'.read');PERFORM ac_require(c."actorId",'inventory.read');
 IF source IS NULL OR settings IS NULL THEN RAISE EXCEPTION 'Automatic posting: Exact invoice source and mappings required' USING ERRCODE='23514';END IF;
 IF module_name='purchases' THEN
  IF settings->>'acquisitionTreatment'='expense' AND coalesce(parameters->>'acquisitionUse','') NOT IN ('expense','fixed-asset','inventory') THEN RAISE EXCEPTION 'Automatic posting: Expense acquisition needs explicit expense, fixed-asset or inventory use review' USING ERRCODE='23514';END IF;
  IF settings->>'acquisitionTreatment'='inventory-clearing' AND parameters ? 'acquisitionUse' AND parameters->>'acquisitionUse'<>'inventory' THEN RAISE EXCEPTION 'Automatic posting: Acquisition use conflicts with approved inventory clearing policy' USING ERRCODE='23514';END IF;
 ELSE IF parameters ? 'acquisitionUse' THEN RAISE EXCEPTION 'Automatic posting: Sales use recorded stock cost only' USING ERRCODE='23514';END IF;END IF;
 needs_inventory:=module_name='sales' OR settings->>'acquisitionTreatment'='inventory-clearing' OR parameters->>'acquisitionUse'='inventory';
 IF needs_inventory AND (inv.method IS DISTINCT FROM 'recorded-transaction-cost' OR posting_date<inv."effectiveDate" OR NOT(p.configuration->'scopes' ? 'inventory')) THEN RAISE EXCEPTION 'Automatic posting: Approved actual inventory valuation and scope required' USING ERRCODE='23514';END IF;

 gross:=(source->>'total')::numeric;discount:=coalesce(parameters->>'discountAmount','0')::numeric;net:=gross-discount;
 IF gross<=0 OR net<0 THEN RAISE EXCEPTION 'Automatic posting: Invalid approved gross or discount amount' USING ERRCODE='23514';END IF;
 financial_input:=jsonb_build_object(CASE WHEN module_name='sales' THEN 'saleId' ELSE 'purchaseId' END,op."sourceId",'mode','credit','recognitionDate',posting_date,'description','Canonical '||op."sourceType"||' '||op."sourceId",'discountAmount',discount::numeric(14,3)::text);
 expected:=jsonb_build_object('kind','invoice','mode','credit',CASE WHEN module_name='sales' THEN 'saleId' ELSE 'purchaseId' END,op."sourceId",'sourceType',op."sourceType",'sourceId',op."sourceId",'recognitionDate',posting_date,'grossAmount',gross::numeric(14,3)::text,'discountAmount',discount::numeric(14,3)::text,'amount',net::numeric(14,3)::text);
 IF module_name='sales' THEN
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'receivableAccountId','debit',gross::numeric(14,3)::text),jsonb_build_object('accountId',settings->>'revenueAccountId','credit',gross::numeric(14,3)::text)));
 ELSE
  IF parameters->>'dueDate' IS NULL OR (parameters->>'dueDate')::date<(source->>'date')::date THEN RAISE EXCEPTION 'Automatic posting: Supplier due date needs explicit reviewed terms' USING ERRCODE='23514';END IF;
  financial_input:=financial_input||jsonb_build_object('dueDate',(parameters->>'dueDate')::date);expected:=expected||jsonb_build_object('dueDate',(parameters->>'dueDate')::date);
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'acquisitionAccountId','debit',gross::numeric(14,3)::text),jsonb_build_object('accountId',settings->>'payableAccountId','credit',gross::numeric(14,3)::text)));
 END IF;
 roles:=jsonb_build_array(jsonb_build_object('key','recognition','journalField','journalEntryId','lines',lines));
 IF discount>0 THEN
  IF module_name='sales' THEN lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'discountAccountId','debit',discount::numeric(14,3)::text),jsonb_build_object('accountId',settings->>'receivableAccountId','credit',discount::numeric(14,3)::text)));
  ELSE lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'payableAccountId','debit',discount::numeric(14,3)::text),jsonb_build_object('accountId',settings->>'discountAccountId','credit',discount::numeric(14,3)::text)));END IF;
  roles:=roles||jsonb_build_array(jsonb_build_object('key','discount','journalField','discountJournalEntryId','lines',lines));
 END IF;
 steps:=jsonb_build_array(jsonb_build_object('key','invoice','module',module_name,'kind','invoice','workflowType',workflow_type,'input',financial_input,'expected',expected,'expectedSnapshotSource',source,'roles',roles));
 IF NOT needs_inventory THEN
  FOR account_id IN SELECT DISTINCT r->>'accountId' FROM jsonb_array_elements(steps) s CROSS JOIN LATERAL jsonb_array_elements(s->'roles') k CROSS JOIN LATERAL jsonb_array_elements(k->'lines') r LOOP PERFORM accounting_assert_ledger_account(account_id);END LOOP;
  RETURN jsonb_build_array((steps->0)||jsonb_build_object('acquisitionUse',parameters->>'acquisitionUse','inventoryStatus','Explicit non-stock acquisition; capitalization requires its own approved asset register/workflow'));
 END IF;
 stock_input:=jsonb_build_object('kind',kind,CASE WHEN module_name='sales' THEN 'saleId' ELSE 'purchaseId' END,op."sourceId",'postingDate',posting_date,'evidenceReason',coalesce(nullif(btrim(parameters->>'evidenceReason'),''),'Independently reviewed canonical source costs: '||op."sourceId"));
 IF parameters ? 'expiryReviewReason' THEN stock_input:=stock_input||jsonb_build_object('expiryReviewReason',parameters->>'expiryReviewReason');END IF;
 IF module_name='sales' THEN
  IF jsonb_array_length(source->'items')=0 THEN RAISE EXCEPTION 'Automatic posting: Recorded item costs unavailable; do not invent COGS' USING ERRCODE='23514';END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(source->'items') LOOP
   med:=inventory_medicine(item->>'medicineId');qty:=(item->>'quantity')::integer;item_value:=qty::numeric*(item->>'unitCost')::numeric;
   IF qty<=0 OR item_value<0 THEN RAISE EXCEPTION 'Automatic posting: Invalid recorded item quantity/cost' USING ERRCODE='23514';END IF;
   cost:=cost+item_value;movement_lines:=movement_lines||jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',-qty,'value',(-item_value)::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',item->>'id','returnedMovementId',NULL,'kind','issue'));
  END LOOP;
  components:=jsonb_build_array(jsonb_build_object('accountId',inv."cogsAccountId",'signed',cost::text),jsonb_build_object('accountId',inv."inventoryAccountId",'signed',(-cost)::text));
 ELSE
  med:=inventory_medicine(source->>'medicineId');qty:=(source->>'quantity')::integer;
  movement_lines:=jsonb_build_array(jsonb_build_object('medicineId',med->>'id','quantity',qty,'value',net::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',med,'sourceLineId',op."sourceId",'returnedMovementId',NULL,'kind','receipt'));
  components:=jsonb_build_array(jsonb_build_object('accountId',inv."inventoryAccountId",'signed',net::text),jsonb_build_object('accountId',settings->>'acquisitionAccountId','signed',(-gross)::text));IF discount>0 THEN components:=components||jsonb_build_array(jsonb_build_object('accountId',settings->>'discountAccountId','signed',discount::text));END IF;
 END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(movement_lines) LOOP
  opening:=inventory_opening(item->>'medicineId');
  IF opening IS NULL OR (opening->>'reversed')::boolean OR (source->>'date')::date<(opening->>'date')::date OR (opening->'snapshot'->'source'->CASE WHEN kind='receipt' THEN 'coveredPurchases' ELSE 'coveredSales' END ? op."sourceId") THEN RAISE EXCEPTION 'Automatic posting: Reviewed opening required; source cannot already be covered' USING ERRCODE='23514';END IF;
  IF kind='issue' THEN
   SELECT coalesce(sum(quantity),0),coalesce(sum(value),0) INTO book_qty,book_value FROM "InventoryMovement" WHERE "medicineId"=item->>'medicineId' AND date<=posting_date;
   SELECT -sum((x->>'quantity')::integer),-sum((x->>'value')::numeric) INTO requested_qty,requested_value FROM jsonb_array_elements(movement_lines) x WHERE x->>'medicineId'=item->>'medicineId';
   IF book_qty<requested_qty OR book_value<requested_value THEN RAISE EXCEPTION 'Automatic posting: Unsupported inventory quantity/value; review valuation correction first' USING ERRCODE='23514';END IF;
   IF (item->'productSnapshot'->>'expiry')::date<posting_date AND coalesce(parameters->>'expiryReviewReason','') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Automatic posting: Expired stock requires explicit approval evidence' USING ERRCODE='23514';END IF;
  END IF;
 END LOOP;
 lines:=auto_signed_lines(components);roles:=jsonb_build_array(jsonb_build_object('key','stock-cost','journalField','journalEntryId','lines',lines,'nonFinancial',jsonb_array_length(lines)=0,'reason',CASE WHEN jsonb_array_length(lines)=0 THEN 'Recorded zero carrying value; quantities remain audited' ELSE 'Approved actual recorded transaction cost' END));
 steps:=steps||jsonb_build_array(jsonb_build_object('key','stock','module','inventory','workflowType','InventoryAccountingWorkflow','input',stock_input,'expected',jsonb_build_object('kind',kind,'sourceType','inventory-'||kind,'sourceId',op."sourceId",'postingDate',posting_date),'movementLines',movement_lines,'roles',roles));
 FOR account_id IN SELECT DISTINCT r->>'accountId' FROM jsonb_array_elements(steps) s CROSS JOIN LATERAL jsonb_array_elements(s->'roles') k CROSS JOIN LATERAL jsonb_array_elements(k->'lines') r LOOP PERFORM accounting_assert_ledger_account(account_id);END LOOP;
 RETURN steps;
END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;
 updated:=replace(f,'step JSONB;','step JSONB;steps_json JSONB;');updated:=replace(updated,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF op."sourceType" IN (''sale'',''purchase'') THEN steps_json:=auto_invoice_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');updated:=replace(updated,'''steps'',jsonb_build_array(step)','''steps'',coalesce(steps_json,jsonb_build_array(step))');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Invoice semantic contract extension missing';END IF;EXECUTE updated;
 FOR f IN SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND p.proname IN ('accounting_sales_workflow_guard','accounting_purchase_workflow_guard','inventory_workflow_guard') LOOP
  updated:=replace(replace(f,'NEW."approvedById" IS DISTINCT FROM NEW."updatedById"','(NEW."approvedById" IS DISTINCT FROM NEW."updatedById" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))'),'NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName"','(NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected invoice/stock approval boundary changed';END IF;EXECUTE updated;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION auto_child_matches(plan_id TEXT,step_key TEXT,table_name TEXT,r JSONB) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE p "AutomaticPostingPlan";step JSONB;
BEGIN
 SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=plan_id;SELECT value INTO step FROM jsonb_array_elements(p.semantics->'steps') WHERE value->>'key'=step_key;
 IF NOT coalesce(step->>'workflowType'=table_name AND auto_numeric_row(table_name,r) @> (step->'expected'),false) THEN RETURN false;END IF;
 IF step ? 'expectedSnapshotSource' AND r->'snapshot'->'source' IS DISTINCT FROM step->'expectedSnapshotSource' THEN RETURN false;END IF;
 IF table_name='InventoryAccountingWorkflow' THEN RETURN r->'snapshot'->'lines' IS NOT DISTINCT FROM step->'movementLines' AND auto_signed_lines(r->'snapshot'->'components') IS NOT DISTINCT FROM step->'roles'->0->'lines';END IF;RETURN true;
END $$;
-- Role linkage selects only its declared primary/discount field, never another journal.
DO $$DECLARE f TEXT;updated TEXT;BEGIN SELECT pg_get_functiondef('auto_role_guard()'::regprocedure) INTO f;updated:=replace(f,'(step->''input''->>''postingDate'')::date','coalesce(step->''input''->>''postingDate'',step->''input''->>''recognitionDate'')::date');updated:=replace(updated,'child->>''journalEntryId'' IS DISTINCT FROM j.id','child->>coalesce(role_data->>''journalField'',''journalEntryId'') IS DISTINCT FROM j.id');EXECUTE updated;END $$;

CREATE FUNCTION auto_settlement_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";s JSONB;r JSONB;bank JSONB;mapping "CashBankMapping";control_id TEXT;party_id TEXT;party_name TEXT;invoice_id TEXT;invoice_date DATE;invoice_journal TEXT;module_name TEXT;workflow_type TEXT;fingerprint JSONB;snapshot JSONB;lines JSONB;expected JSONB;amount NUMERIC;c "AccountingControlContext";
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;s:=auto_source(op."sourceType",op."sourceId");r:=s->'row';bank:=r->'bankMovement';c:=ac_ticket();amount:=(r->>'amount')::numeric;
 IF parameters<>'{}' OR amount<=0 OR bank IS NULL OR (bank->>'reversed')::boolean OR bank->>'accountId' IS DISTINCT FROM r->>'bankAccountId' OR (bank->>'date')::date<>(r->>'date')::date OR (op."sourceType"='customer-payment' AND (bank->>'type'<>'deposit' OR (bank->>'amount')::numeric<>amount)) OR (op."sourceType"='supplier-payment' AND (bank->>'type'<>'withdrawal' OR (bank->>'amount')::numeric<>-amount)) THEN RAISE EXCEPTION 'Automatic posting: Exact actual receipt/payment and bank evidence required' USING ERRCODE='23514';END IF;
 SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'bankAccountId';IF mapping.id IS NULL THEN RAISE EXCEPTION 'Automatic posting: Settlement cash mapping required' USING ERRCODE='23514';END IF;
 IF op."sourceType"='customer-payment' THEN
  module_name:='receivables';workflow_type:='ReceivableWorkflow';party_id:=r->>'customerId';SELECT name INTO party_name FROM "Customer" WHERE id=party_id;SELECT "accountId" INTO control_id FROM "ReceivableControl" WHERE "companyId"='default';
  SELECT d.id,d.date,d."journalEntryId" INTO invoice_id,invoice_date,invoice_journal FROM "ReceivableDocument" d JOIN "JournalEntry" j ON j.id=d."journalEntryId" WHERE d."sourceType"='sale' AND d."sourceId"=r->>'saleId' AND d.kind='invoice' AND d."customerId"=party_id AND j.status='posted' AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id AND status='posted');
  fingerprint:=jsonb_build_object('customerId',party_id,'amount',amount::numeric(14,3)::text,'date',r->'date','saleId',r->'saleId','reference',r->'receiptNumber','bankAccountId',r->'bankAccountId');
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',mapping."ledgerAccountId",'debit',amount::numeric(14,3)::text),jsonb_build_object('accountId',control_id,'credit',amount::numeric(14,3)::text)));
 ELSE
  module_name:='payables';workflow_type:='PayableWorkflow';party_id:=r->>'supplierId';SELECT name INTO party_name FROM "Supplier" WHERE id=party_id;SELECT "accountId" INTO control_id FROM "PayableControl" WHERE "companyId"='default';
  SELECT d.id,d.date,d."journalEntryId" INTO invoice_id,invoice_date,invoice_journal FROM "PayableDocument" d JOIN "JournalEntry" j ON j.id=d."journalEntryId" WHERE d."sourceType"='purchase' AND d."sourceId"=r->>'purchaseId' AND d.kind='invoice' AND d."supplierId"=party_id AND j.status='posted' AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id AND status='posted');
  fingerprint:=jsonb_build_object('supplierId',party_id,'amount',amount::numeric(14,3)::text,'date',r->'date','purchaseId',r->'purchaseId','reference',r->'voucherNumber','bankAccountId',r->'bankAccountId');
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',control_id,'debit',amount::numeric(14,3)::text),jsonb_build_object('accountId',mapping."ledgerAccountId",'credit',amount::numeric(14,3)::text)));
 END IF;
 PERFORM ac_require(c."actorId",module_name||'.read');PERFORM ac_require(c."actorId",'cash-bank.read');PERFORM accounting_assert_ledger_account(mapping."ledgerAccountId");PERFORM accounting_assert_ledger_account(control_id);
 IF invoice_id IS NULL OR invoice_date>posting_date THEN RAISE EXCEPTION 'Automatic posting: Registered unreversed invoice required; never invent historical AR/AP opening' USING ERRCODE='23514';END IF;
 snapshot:=jsonb_build_object(CASE WHEN module_name='receivables' THEN 'customerId' ELSE 'supplierId' END,party_id,CASE WHEN module_name='receivables' THEN 'customerName' ELSE 'supplierName' END,party_name,'amount',amount::numeric(14,3)::text,'dueDate',NULL,'kind','payment','reference',fingerprint->'reference','operationalFingerprint',fingerprint);
 expected:=jsonb_build_object('kind','payment','sourceType',op."sourceType",'sourceId',op."sourceId",CASE WHEN module_name='receivables' THEN 'customerId' ELSE 'supplierId' END,party_id,CASE WHEN module_name='receivables' THEN 'customerName' ELSE 'supplierName' END,party_name,'amount',amount::numeric(14,3)::text,'counterAccountId',mapping."ledgerAccountId",'postingDate',posting_date,'allocations','[]'::jsonb);
 RETURN jsonb_build_array(jsonb_build_object('key','settlement','module',module_name,'kind','payment','workflowType',workflow_type,'input',jsonb_build_object('legacyPaymentId',op."sourceId",'counterAccountId',mapping."ledgerAccountId",'postingDate',posting_date,'description','Canonical actual settlement '||op."sourceId",'allocations','[]'::jsonb),'expected',expected,'expectedSnapshot',snapshot,'invoiceReference',jsonb_build_object('documentId',invoice_id,'journalEntryId',invoice_journal,'date',invoice_date),'humanPermissions',jsonb_build_array('cash-bank.approve'),'executorPermissions',jsonb_build_array('cash-bank.post'),'roles',jsonb_build_array(jsonb_build_object('key','settlement','journalField','postedDocumentId','lines',lines))));
END $$;
CREATE FUNCTION auto_step_permitted(actor_id TEXT,step JSONB,phase TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT ac_permitted(actor_id,step->>'module'||CASE phase WHEN 'approval' THEN '.approve' ELSE '.post' END) AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(step->CASE phase WHEN 'approval' THEN 'humanPermissions' ELSE 'executorPermissions' END,'[]')) p WHERE NOT ac_permitted(actor_id,p))
$$;
CREATE FUNCTION auto_workflow_journal(table_name TEXT,r JSONB,journal_field TEXT) RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
DECLARE result TEXT;
BEGIN
 IF journal_field='postedDocumentId' THEN
  IF table_name='ReceivableWorkflow' THEN SELECT "journalEntryId" INTO result FROM "ReceivableDocument" WHERE id=r->>'postedDocumentId';ELSIF table_name='PayableWorkflow' THEN SELECT "journalEntryId" INTO result FROM "PayableDocument" WHERE id=r->>'postedDocumentId';END IF;RETURN result;
 END IF;RETURN r->>journal_field;
END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;updated:=replace(f,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF op."sourceType" IN (''customer-payment'',''supplier-payment'') THEN steps_json:=auto_settlement_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Settlement semantic extension missing';END IF;EXECUTE updated;
 FOR f IN SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND p.proname IN ('accounting_ar_workflow_guard','accounting_ap_workflow_guard') LOOP
  updated:=replace(replace(replace(f,'actor_role<>''Admin''','(actor_role<>''Admin'' AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))'),'NEW."approvedById" IS DISTINCT FROM NEW."updatedById"','(NEW."approvedById" IS DISTINCT FROM NEW."updatedById" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))'),'NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName"','(NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected AR/AP approval boundary changed';END IF;EXECUTE updated;
 END LOOP;
 SELECT pg_get_functiondef('auto_plan_guard()'::regprocedure) INTO f;updated:=replace(f,'PERFORM ac_require(c."actorId",step->>''module''||''.approve'');','IF NOT auto_step_permitted(c."actorId",step,''approval'') THEN RAISE EXCEPTION ''Automatic posting: Required module approval permissions denied'' USING ERRCODE=''42501'';END IF;');EXECUTE updated;
 SELECT pg_get_functiondef('auto_begin(TEXT)'::regprocedure) INTO f;updated:=replace(f,'PERFORM ac_require(c."actorId",step->>''module''||''.post'');PERFORM ac_require(p."approvedById",step->>''module''||''.approve'');','IF NOT auto_step_permitted(c."actorId",step,''execution'') OR NOT auto_step_permitted(p."approvedById",step,''approval'') THEN RAISE EXCEPTION ''Automatic posting: Required settlement/role permissions denied'' USING ERRCODE=''42501'';END IF;');EXECUTE updated;
 SELECT pg_get_functiondef('auto_approval_actor_ok(TEXT,TEXT)'::regprocedure) INTO f;updated:=replace(f,'ac_permitted(t."approverId",t.module||''.approve'')','auto_step_permitted(t."approverId",(SELECT s FROM jsonb_array_elements(p.semantics->''steps'') s WHERE s->>''key''=t.role),''approval'')');EXECUTE updated;
 SELECT pg_get_functiondef('auto_child_matches(TEXT,TEXT,TEXT,JSONB)'::regprocedure) INTO f;updated:=replace(f,'IF table_name=''InventoryAccountingWorkflow'' THEN','IF step ? ''expectedSnapshot'' AND r->''snapshot'' IS DISTINCT FROM step->''expectedSnapshot'' THEN RETURN false;END IF;IF table_name=''InventoryAccountingWorkflow'' THEN');EXECUTE updated;
 SELECT pg_get_functiondef('auto_role_guard()'::regprocedure) INTO f;updated:=replace(f,'child->>coalesce(role_data->>''journalField'',''journalEntryId'')','auto_workflow_journal(NEW."workflowType",child,coalesce(role_data->>''journalField'',''journalEntryId''))');EXECUTE updated;
END $$;

-- An approved reversal is a second immutable canonical plan. Original roles,
-- source snapshots and domain history remain intact.
CREATE FUNCTION auto_reversal_semantics(original_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE original "AutomaticPostingPlan";p "AutomaticPostingPolicy";step JSONB;role_data JSONB;owned "AutomaticPostingRole";j "JournalEntry";result JSONB:='[]';rs JSONB;lines JSONB;target_id TEXT;child JSONB;period_id TEXT;
BEGIN
 SELECT * INTO original FROM "AutomaticPostingPlan" WHERE id=original_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;
 IF original.status IS DISTINCT FROM 'posted' OR original."originalPlanId" IS NOT NULL OR p.id IS DISTINCT FROM (auto_policy()).id OR parameters<>'{}' OR posting_date<original."postingDate" OR posting_date<p."cutoverDate" THEN RAISE EXCEPTION 'Automatic posting: Unreversed canonical original and current open reversal date required' USING ERRCODE='23514';END IF;
 period_id:=accounting_assert_posting_date(posting_date);
 FOR step IN SELECT s FROM jsonb_array_elements(original.semantics->'steps') WITH ORDINALITY q(s,n) ORDER BY n DESC LOOP
  rs:='[]';target_id:=NULL;
  FOR role_data IN SELECT * FROM jsonb_array_elements(step->'roles') LOOP
   SELECT * INTO owned FROM "AutomaticPostingRole" WHERE "planId"=original.id AND role=role_data->>'key';SELECT * INTO j FROM "JournalEntry" WHERE id=owned."journalEntryId";
   IF owned.id IS NULL OR (j.id IS NOT NULL AND (j.status<>'posted' OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id))) THEN RAISE EXCEPTION 'Automatic posting: Every original role must remain unreversed' USING ERRCODE='23514';END IF;
   SELECT jsonb_agg(jsonb_build_object('accountId',x->>'accountId','debit',x->>'credit','credit',x->>'debit') ORDER BY x->>'accountId' COLLATE "C") INTO lines FROM jsonb_array_elements(role_data->'lines') x;
   rs:=rs||jsonb_build_array(role_data||jsonb_build_object('lines',coalesce(lines,'[]'),'originalJournalId',j.id,'originalRoleId',owned.id));
   target_id:=owned."workflowId";
  END LOOP;
  EXECUTE format('SELECT to_jsonb(r) FROM %I r WHERE id=$1',step->>'workflowType') INTO child USING target_id;
  IF child->>'status' IS DISTINCT FROM 'posted' THEN RAISE EXCEPTION 'Automatic posting: Original source workflow is unavailable' USING ERRCODE='23514';END IF;
  IF step->>'module'='cash-bank' THEN target_id:=child->>'journalEntryId';ELSIF step->>'module' IN ('receivables','payables') THEN target_id:=child->>'postedDocumentId';END IF;
  result:=result||jsonb_build_array(step||jsonb_build_object('reverseTarget',target_id,'existingWorkflowId',child->>'id','input',jsonb_build_object('postingDate',posting_date),'roles',rs));
 END LOOP;
 RETURN jsonb_build_object('steps',result,'periods',jsonb_build_array(ac_period_snapshot(period_id)),'controlPolicy',coalesce((SELECT max(sequence) FROM "AccountingControlPolicy" WHERE status='active'),0),'accountingPolicy',(SELECT id FROM "AccountingPolicyVersion" WHERE "effectiveDate"<=posting_date ORDER BY "effectiveDate" DESC LIMIT 1));
END $$;
CREATE FUNCTION auto_compile_plan(original_id TEXT,operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
BEGIN IF original_id IS NULL THEN RETURN auto_prepare_semantics(operation_id,posting_date,parameters,policy_id);END IF;RETURN auto_reversal_semantics(original_id,posting_date,parameters,policy_id);END $$;
-- This does not grant the service an administrative role. It delegates only the
-- approved current reversal step to the real executor, under the human's current
-- permissions. A private transaction/PID ticket and completed-plan guard bind it.
CREATE FUNCTION auto_service_reverse_authorized(actor_id TEXT,permission TEXT DEFAULT NULL) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";step JSONB;c "AccountingControlContext";policy "AutomaticPostingPolicy";human "User";
BEGIN
 t:=auto_execution_ticket();IF t.id IS NULL OR t."serviceActorId"<>actor_id THEN RETURN false;END IF;SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=t."planId";IF p."originalPlanId" IS NULL OR p.status<>'approved' THEN RETURN false;END IF;
 c:=ac_ticket();SELECT * INTO policy FROM "AutomaticPostingPolicy" WHERE id=p."policyId";SELECT * INTO human FROM "User" WHERE id=p."approvedById";SELECT s INTO step FROM jsonb_array_elements(p.semantics->'steps') s WHERE s->>'key'=current_setting('alnawaa.automatic_step',true);
 IF policy.id IS DISTINCT FROM (auto_policy()).id OR policy."serviceActorId"<>actor_id OR c."actorId"<>actor_id OR human.status IS DISTINCT FROM 'Active' OR human.role IS DISTINCT FROM 'Admin' OR step IS NULL OR NOT ac_permitted_ac15(actor_id,'automatic-posting.post') OR NOT ac_permitted_ac15(human.id,'automatic-posting.approve') OR NOT ac_permitted_ac15(human.id,'automatic-posting.reverse') OR NOT ac_permitted_ac15(human.id,step->>'module'||'.reverse') THEN RETURN false;END IF;
 IF permission IS NULL THEN RETURN c.module=step->>'module' AND c.action='reverse' AND c."operationId"=step->>'reverseTarget';END IF;
 RETURN permission IN (step->>'module'||'.reverse','cash-bank.reverse','journals.reverse') AND ac_permitted_ac15(human.id,permission) AND ac_permitted_ac15(actor_id,step->>'module'||'.post');
END $$;
ALTER FUNCTION ac_permitted(TEXT,TEXT) RENAME TO ac_permitted_ac15;
CREATE FUNCTION ac_permitted(actor_id TEXT,permission TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT ac_permitted_ac15(actor_id,permission) OR (permission LIKE '%.reverse' AND auto_service_reverse_authorized(actor_id,permission)) $$;
-- Retain all ordinary role checks outside the exact private reversal scope.
CREATE OR REPLACE FUNCTION accounting_cash_actor(actor_id TEXT,actor_name TEXT,admin_only BOOLEAN DEFAULT false) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF admin_only AND (auto_approval_actor_ok(actor_id,actor_name) OR auto_service_reverse_authorized(actor_id)) THEN PERFORM accounting_cash_actor_ac07(actor_id,actor_name,false);ELSE PERFORM accounting_cash_actor_ac07(actor_id,actor_name,admin_only);END IF;END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_plan_guard()'::regprocedure) INTO f;
 updated:=replace(f,'p.id IS DISTINCT FROM (auto_policy()).id THEN','(p.id IS DISTINCT FROM (auto_policy()).id AND NEW.status<>''voided'') THEN');
 updated:=replace(updated,'auto_prepare_semantics(op.id,NEW."postingDate",NEW.parameters,p.id)','auto_compile_plan(NEW."originalPlanId",op.id,NEW."postingDate",NEW.parameters,p.id)');
 updated:=replace(updated,'PERFORM ac_require(c."actorId",''automatic-posting.draft'');','PERFORM ac_require(c."actorId",CASE WHEN NEW."originalPlanId" IS NULL THEN ''automatic-posting.draft'' ELSE ''automatic-posting.reverse'' END);IF NEW."originalPlanId" IS NULL AND EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE "operationId"=op.id AND status=''posted'' AND "originalPlanId" IS NULL) THEN RAISE EXCEPTION ''Automatic posting: Source already posted; use reversal'' USING ERRCODE=''23514'';END IF;IF NEW."originalPlanId" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE id=NEW."originalPlanId" AND "operationId"=op.id AND "factId"=NEW."factId" AND status=''posted'' AND "originalPlanId" IS NULL) THEN RAISE EXCEPTION ''Automatic posting: Exact canonical original required'' USING ERRCODE=''23514'';END IF;');
 updated:=replace(updated,'FOR step IN SELECT * FROM jsonb_array_elements(NEW.semantics->''steps'') LOOP','IF NEW."originalPlanId" IS NOT NULL THEN PERFORM ac_require(c."actorId",''automatic-posting.reverse'');END IF;FOR step IN SELECT * FROM jsonb_array_elements(NEW.semantics->''steps'') LOOP IF NEW."originalPlanId" IS NOT NULL THEN PERFORM ac_require(c."actorId",step->>''module''||''.reverse'');IF EXISTS(SELECT 1 FROM jsonb_array_elements(step->''roles'') r CROSS JOIN LATERAL jsonb_array_elements(r->''lines'') l JOIN "CashBankMapping" m ON m."ledgerAccountId"=l->>''accountId'') THEN PERFORM ac_require(c."actorId",''cash-bank.reverse'');END IF;END IF;');
 EXECUTE updated;
 SELECT pg_get_functiondef('auto_begin(TEXT)'::regprocedure) INTO f;updated:=replace(f,'auto_prepare_semantics(op.id,p."postingDate",p.parameters,policy.id)','auto_compile_plan(p."originalPlanId",op.id,p."postingDate",p.parameters,policy.id)');EXECUTE updated;
END $$;
-- Every role is checked against its own reviewed journal vector. Non-financial
-- roles are explicit, carry an empty vector and cannot smuggle a journal.
CREATE OR REPLACE FUNCTION auto_role_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";step JSONB;role_data JSONB;j "JournalEntry";actual_lines JSONB;child JSONB;original_role "AutomaticPostingRole";link TEXT;
BEGIN
 t:=auto_execution_ticket();SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=NEW."planId";SELECT s,r INTO step,role_data FROM jsonb_array_elements(p.semantics->'steps') s CROSS JOIN LATERAL jsonb_array_elements(s->'roles') r WHERE r->>'key'=NEW.role;
 IF t.id IS NULL OR t."planId" IS DISTINCT FROM p.id OR p.status<>'approved' OR step IS NULL OR NEW.module IS DISTINCT FROM step->>'module' OR NEW."workflowType" IS DISTINCT FROM step->>'workflowType' OR NEW."semanticHash"<>encode(sha256(convert_to(role_data::text,'UTF8')),'hex') THEN RAISE EXCEPTION 'Automatic posting: Exact canonical role and execution authority required' USING ERRCODE='23514';END IF;
 EXECUTE format('SELECT to_jsonb(r) FROM %I r WHERE id=$1',NEW."workflowType") INTO child USING NEW."workflowId";
 IF child->>'status' IS DISTINCT FROM 'posted' THEN RAISE EXCEPTION 'Automatic posting: Posted source workflow required' USING ERRCODE='23514';END IF;
 SELECT * INTO j FROM "JournalEntry" WHERE id=NEW."journalEntryId";
 IF coalesce((role_data->>'nonFinancial')::boolean,false) THEN
  IF NEW."journalEntryId" IS NOT NULL OR role_data->'lines'<>'[]' THEN RAISE EXCEPTION 'Automatic posting: Nonfinancial role cannot create financial value' USING ERRCODE='23514';END IF;
 ELSE
  IF j.status IS DISTINCT FROM 'posted' OR j."originalJournalId" IS DISTINCT FROM role_data->>'originalJournalId' OR j."postedById"<>t."serviceActorId" OR j."postingDate"<>p."postingDate" OR NOT EXISTS(SELECT 1 FROM "AutomaticPostingPermit" WHERE "planId"=p.id AND purpose='journal' AND "childId"=j.id AND role=step->>'key' AND "transactionId"=txid_current()::text AND "backendPid"=pg_backend_pid()) THEN RAISE EXCEPTION 'Automatic posting: Journal must belong to this atomic role execution' USING ERRCODE='23514';END IF;
  SELECT jsonb_agg(jsonb_build_object('accountId',"accountId",'debit',debit::text,'credit',credit::text)) INTO actual_lines FROM "JournalLine" WHERE "journalEntryId"=j.id;
  IF auto_lines(actual_lines) IS DISTINCT FROM role_data->'lines' THEN RAISE EXCEPTION 'Automatic posting: Journal differs from exact approved role lines' USING ERRCODE='23514';END IF;
 END IF;
 IF p."originalPlanId" IS NULL THEN
  link:=auto_workflow_journal(NEW."workflowType",child,coalesce(role_data->>'journalField','journalEntryId'));
  IF link IS DISTINCT FROM NEW."journalEntryId" OR NOT auto_child_matches(p.id,step->>'key',NEW."workflowType",child) THEN RAISE EXCEPTION 'Automatic posting: Exact posted source workflow linkage required' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO original_role FROM "AutomaticPostingRole" WHERE id=role_data->>'originalRoleId' AND "planId"=p."originalPlanId";
  IF original_role.id IS NULL OR original_role."workflowId" IS DISTINCT FROM NEW."workflowId" OR original_role."workflowType"<>NEW."workflowType" OR original_role."journalEntryId" IS DISTINCT FROM role_data->>'originalJournalId' THEN RAISE EXCEPTION 'Automatic posting: Exact original role lineage required' USING ERRCODE='23514';END IF;
 END IF;
 NEW.references:=NEW.references||jsonb_build_object('humanApproverId',t."approverId",'executorId',t."serviceActorId",'parentPlanId',p.id,'step',step->>'key','originalRoleId',role_data->>'originalRoleId');RETURN NEW;
END $$;

CREATE UNIQUE INDEX auto_live_reversal ON "AutomaticPostingPlan"("originalPlanId") WHERE "originalPlanId" IS NOT NULL AND status IN ('draft','approved','posted');

CREATE FUNCTION auto_workflow_module(table_name TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT CASE table_name WHEN 'InventoryAccountingWorkflow' THEN 'inventory' WHEN 'FixedAssetWorkflow' THEN 'fixed-assets' WHEN 'ExpenseRevenueWorkflow' THEN 'expenses-revenue' WHEN 'TaxCurrencyWorkflow' THEN 'tax-currencies' WHEN 'CashMovement' THEN 'cash-bank' WHEN 'ReceivableWorkflow' THEN 'receivables' WHEN 'PayableWorkflow' THEN 'payables' WHEN 'SalesAccountingWorkflow' THEN 'sales' WHEN 'PurchaseAccountingWorkflow' THEN 'purchases' END $$;
CREATE FUNCTION auto_workflow_table(module_name TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT CASE module_name WHEN 'inventory' THEN 'InventoryAccountingWorkflow' WHEN 'fixed-assets' THEN 'FixedAssetWorkflow' WHEN 'expenses-revenue' THEN 'ExpenseRevenueWorkflow' WHEN 'tax-currencies' THEN 'TaxCurrencyWorkflow' WHEN 'cash-bank' THEN 'CashMovement' WHEN 'receivables' THEN 'ReceivableWorkflow' WHEN 'payables' THEN 'PayableWorkflow' WHEN 'sales' THEN 'SalesAccountingWorkflow' WHEN 'purchases' THEN 'PurchaseAccountingWorkflow' END $$;
CREATE FUNCTION auto_workflow_economics(table_name TEXT,r JSONB) RETURNS JSONB LANGUAGE sql STABLE AS $$ SELECT auto_numeric_row(table_name,r)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','createdAt','createdById','createdByName','approvedById','approvedByName','approvedAt','approvalReason','postedAt','journalEntryId','discountJournalEntryId','postedDocumentId','arDocumentId','apDocumentId','discountDocumentId','sequence','reversedAt','reversalDate','reversalJournalId','reversalReason','reversedById','reversedByName','voidedById','voidedByName','voidReason'] $$;
ALTER FUNCTION auto_source(TEXT,TEXT,INTEGER) RENAME TO auto_source_raw;
CREATE FUNCTION auto_source(source_type TEXT,source_id TEXT,depth INTEGER DEFAULT 0) RETURNS JSONB LANGUAGE plpgsql STABLE AS $$
DECLARE t TEXT:=auto_workflow_table(source_type);r JSONB;why TEXT;
BEGIN
 IF t IS NULL THEN RETURN auto_source_raw(source_type,source_id,depth);END IF;r:=auto_row(t,source_id);IF r IS NULL THEN RETURN NULL;END IF;
 IF r->>'status'='voided' THEN why:='Accounting source draft was voided; never post stale evidence';END IF;
 RETURN jsonb_build_object('type',source_type,'id',source_id,'event','workflow','date',coalesce(r->>'postingDate',r->>'recognitionDate'),'row',auto_workflow_economics(t,r),'terminal',r->>'status'='voided','review',why,'aliases',jsonb_build_array(jsonb_build_object('type',source_type,'id',source_id,'event','workflow')));
END $$;
CREATE FUNCTION auto_capture_workflow() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p "AutomaticPostingPolicy";c "AccountingControlContext";s JSONB;r JSONB;m TEXT:=auto_workflow_module(TG_TABLE_NAME);op "AutomaticOperation";birth "AutomaticSourceBirth";fact "AutomaticSourceFact";h TEXT;t TEXT;source_id TEXT;
BEGIN
 p:=auto_policy();c:=ac_ticket();IF p.id IS NULL OR NOT(p.configuration->'scopes' ? m) OR c.id IS NULL OR NOT c."actorVerified" OR (auto_execution_ticket()).id IS NOT NULL THEN RETURN NULL;END IF;
 r:=to_jsonb(NEW);IF TG_OP='INSERT' AND (c.module<>m OR c.action<>'draft') THEN RETURN NULL;END IF;
 -- Existing raw adapters already own these roles. Never manufacture a second
 -- economic operation from a workflow representation of their source.
 IF (m IN ('sales','purchases') AND r->>'kind'='invoice') OR (m='inventory' AND r->>'kind' IN ('receipt','issue')) OR (m IN ('receivables','payables') AND r->>'sourceType' IN ('customer-payment','supplier-payment','sale','purchase')) OR (m='cash-bank' AND r->>'sourceType' IN ('expense','salary-payment','internal-transfer','withdrawal')) THEN RETURN NULL;END IF;
 SELECT * INTO op FROM "AutomaticOperation" WHERE "sourceType"=m AND "sourceId"=r->>'id' AND event='workflow';
 IF TG_OP<>'INSERT' AND op.id IS NULL THEN RETURN NULL;END IF;
 s:=auto_source(m,r->>'id');h:=encode(sha256(convert_to(s::text,'UTF8')),'hex');
 IF op.id IS NULL THEN
  INSERT INTO "AutomaticSourceBirth"(id,"sourceType","sourceId","policyId","transactionId","actorId","actorName",origin,eligible) VALUES('birth-'||gen_random_uuid(),m,r->>'id',p.id,txid_current()::text,c."actorId",c."actorName",jsonb_build_object('module',m,'action',c.action),true);
  INSERT INTO "AutomaticOperation"(id,"sourceType","sourceId",event,"policyId",eligible,origin,"createdById","createdByName") VALUES('auto-'||gen_random_uuid(),m,r->>'id','workflow',p.id,(s->>'date')::date>=p."cutoverDate",'accounting-workflow',c."actorId",c."actorName") RETURNING * INTO op;
  INSERT INTO "AutomaticSourceAlias"(id,"operationId","sourceType","sourceId",event,reason) VALUES('alias-'||gen_random_uuid(),op.id,m,r->>'id','workflow','Explicit accounting workflow identity');
 END IF;
 SELECT * INTO fact FROM "AutomaticSourceFact" WHERE "operationId"=op.id ORDER BY version DESC LIMIT 1;IF fact."sourceHash"=h THEN RETURN NULL;END IF;
 INSERT INTO "AutomaticSourceFact"(id,"operationId",version,snapshot,"sourceHash","transactionId",context,reason) VALUES('fact-'||gen_random_uuid(),op.id,coalesce(fact.version,0)+1,s,h,txid_current()::text,jsonb_build_object('actorId',c."actorId",'module',c.module,'action',c.action),coalesce(s->>'review','Explicit domain draft awaiting canonical accounting approval'));RETURN NULL;
END $$;
DO $$DECLARE t TEXT;BEGIN FOREACH t IN ARRAY ARRAY['InventoryAccountingWorkflow','FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow','CashMovement','ReceivableWorkflow','PayableWorkflow','SalesAccountingWorkflow','PurchaseAccountingWorkflow'] LOOP EXECUTE format('CREATE CONSTRAINT TRIGGER auto_capture_workflow AFTER INSERT OR UPDATE ON %I DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION auto_capture_workflow()',t);END LOOP;END $$;
CREATE FUNCTION auto_workflow_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";r JSONB;table_name TEXT;computed JSONB;lines JSONB;step JSONB;roles JSONB;control_id TEXT;positive BOOLEAN;cash "CashBankMapping";dest "CashBankMapping";counter TEXT;settings JSONB;amount TEXT;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;table_name:=auto_workflow_table(op."sourceType");r:=auto_row(table_name,op."sourceId");PERFORM ac_require((ac_ticket())."actorId",op."sourceType"||'.read');
 IF parameters<>'{}' OR r->>'status'<>'draft' OR posting_date<>coalesce(r->>'postingDate',r->>'recognitionDate')::date THEN RAISE EXCEPTION 'Automatic posting: Current domain draft and its exact recognition date required' USING ERRCODE='23514';END IF;
 IF op."sourceType"='inventory' THEN computed:=inventory_plan(r->>'kind',r->'payload',posting_date);
 ELSIF op."sourceType"='fixed-assets' THEN computed:=fixed_asset_plan(r->>'assetId',r->>'kind',r->'payload',posting_date);
 ELSIF op."sourceType"='expenses-revenue' THEN
  IF r->>'kind'='adopt' THEN RAISE EXCEPTION 'Automatic posting: Existing journal attribution is not a new financial posting; use explicit read/review' USING ERRCODE='23514';END IF;computed:=er_plan(r->>'documentId',r->>'kind',r->'payload',posting_date);
 ELSIF op."sourceType"='tax-currencies' THEN computed:=tc_plan(r->>'documentId',r->>'kind',r->'payload',posting_date);
 ELSIF op."sourceType" IN ('receivables','payables') THEN
  IF op."sourceType"='receivables' THEN SELECT "accountId" INTO control_id FROM "ReceivableControl" WHERE "companyId"='default';ELSE SELECT "accountId" INTO control_id FROM "PayableControl" WHERE "companyId"='default';END IF;
  positive:=(r->>'kind' IN ('invoice','debit-adjustment'));IF op."sourceType"='payables' THEN positive:=NOT(r->>'kind' IN ('invoice','credit-adjustment'));END IF;
  lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',CASE WHEN positive THEN control_id ELSE r->>'counterAccountId' END,'debit',r->>'amount'),jsonb_build_object('accountId',CASE WHEN positive THEN r->>'counterAccountId' ELSE control_id END,'credit',r->>'amount')));
 ELSIF op."sourceType"='cash-bank' THEN
  SELECT * INTO cash FROM "CashBankMapping" WHERE id=r->>'mappingId';SELECT * INTO dest FROM "CashBankMapping" WHERE id=r->>'destinationMappingId';counter:=r->>'counterAccountId';amount:=r->>'amount';
  positive:=r->>'kind' IN ('receipt','deposit');lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',CASE WHEN r->>'kind'='transfer' THEN dest."ledgerAccountId" WHEN positive THEN cash."ledgerAccountId" ELSE counter END,'debit',amount),jsonb_build_object('accountId',CASE WHEN positive THEN counter ELSE cash."ledgerAccountId" END,'credit',amount)));
 ELSE RAISE EXCEPTION 'Automatic posting: Financial return needs its reviewed stock disposition plan' USING ERRCODE='23514';END IF;
 IF computed IS NOT NULL THEN IF computed IS DISTINCT FROM r->'snapshot' THEN RAISE EXCEPTION 'Automatic posting: Domain costing, schedule, rate or carrying state changed; replace source draft' USING ERRCODE='23514';END IF;lines:=auto_signed_lines(computed->'components');END IF;
 roles:=jsonb_build_array(jsonb_build_object('key','domain','lines',lines,'nonFinancial',jsonb_array_length(lines)=0,'journalField',CASE WHEN op."sourceType" IN ('receivables','payables') THEN 'postedDocumentId' ELSE 'journalEntryId' END));
 step:=jsonb_build_object('key','domain','module',op."sourceType",'workflowType',table_name,'existingWorkflowId',op."sourceId",'input',jsonb_build_object('postingDate',posting_date),'expected',auto_workflow_economics(table_name,r),'expectedSnapshot',r->'snapshot','roles',roles);
 IF op."sourceType"='inventory' THEN step:=step||jsonb_build_object('movementLines',computed->'lines');END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(lines) l JOIN "CashBankMapping" m ON m."ledgerAccountId"=l->>'accountId') THEN step:=step||jsonb_build_object('humanPermissions',jsonb_build_array('cash-bank.approve'),'executorPermissions',jsonb_build_array('cash-bank.post'));END IF;
 RETURN jsonb_build_array(step);
END $$;
CREATE FUNCTION auto_reserved_workflow() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE op_id TEXT;
BEGIN
 IF NEW.status='posted' AND OLD.status IS DISTINCT FROM 'posted' THEN
  SELECT id INTO op_id FROM "AutomaticOperation" WHERE "sourceType"=auto_workflow_module(TG_TABLE_NAME) AND "sourceId"=NEW.id AND event='workflow' AND eligible;
  IF op_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingPlan" WHERE id=(auto_execution_ticket())."planId" AND "operationId"=op_id AND status='approved') THEN RAISE EXCEPTION 'Automatic posting: Source workflow is reserved by its canonical operation' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
DO $$DECLARE t TEXT;f TEXT;updated TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['InventoryAccountingWorkflow','FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow','CashMovement','ReceivableWorkflow','PayableWorkflow','SalesAccountingWorkflow','PurchaseAccountingWorkflow'] LOOP EXECUTE format('CREATE TRIGGER auto_reserved_workflow BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION auto_reserved_workflow()',t);END LOOP;
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;updated:=replace(f,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF auto_workflow_table(op."sourceType") IS NOT NULL THEN steps_json:=auto_workflow_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');EXECUTE updated;
 FOR f IN SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND p.proname IN ('fixed_asset_workflow_guard','er_workflow_guard','tc_workflow_guard') LOOP
  updated:=replace(replace(f,'NEW."approvedById" IS DISTINCT FROM NEW."updatedById"','(NEW."approvedById" IS DISTINCT FROM NEW."updatedById" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))'),'NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName"','(NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" AND NOT auto_approval_matches(TG_TABLE_NAME,to_jsonb(NEW)))');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected domain approval contract missing';END IF;EXECUTE updated;
 END LOOP;
END $$;
-- Protect financial and nonfinancial reversals at the domain mutation boundary.
CREATE FUNCTION auto_workflow_reversal_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE r JSONB:=to_jsonb(NEW);o JSONB;workflow_type TEXT:=TG_TABLE_NAME;workflow_id TEXT;original_plan TEXT;t "AutomaticPostingPermit";p "AutomaticPostingPlan";step JSONB;is_reversal BOOLEAN;
BEGIN
 IF TG_OP='UPDATE' THEN o:=to_jsonb(OLD);END IF;
 IF TG_TABLE_NAME='InventoryMovement' THEN
  is_reversal:=r->>'originalMovementId' IS NOT NULL;workflow_type:='InventoryAccountingWorkflow';workflow_id:=r->>'workflowId';
 ELSE is_reversal:=r->>'reversalDate' IS DISTINCT FROM o->>'reversalDate' AND r->>'reversalDate' IS NOT NULL;workflow_id:=r->>'id';END IF;
 IF NOT coalesce(is_reversal,false) THEN RETURN NEW;END IF;
 SELECT q."planId" INTO original_plan FROM "AutomaticPostingRole" q JOIN "AutomaticPostingPlan" a ON a.id=q."planId" AND a.status='posted' AND a."originalPlanId" IS NULL WHERE q."workflowType"=workflow_type AND q."workflowId"=workflow_id LIMIT 1;
 t:=auto_execution_ticket();
 IF original_plan IS NULL AND t.id IS NULL THEN RETURN NEW;END IF;
 SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=t."planId";SELECT s INTO step FROM jsonb_array_elements(p.semantics->'steps') s WHERE s->>'key'=current_setting('alnawaa.automatic_step',true);
 IF t.id IS NULL OR p."originalPlanId" IS NULL OR (original_plan IS NOT NULL AND original_plan<>p."originalPlanId") OR step->>'workflowType' IS DISTINCT FROM workflow_type OR step->>'existingWorkflowId' IS DISTINCT FROM workflow_id OR (ac_ticket()).module IS DISTINCT FROM step->>'module' OR (ac_ticket()).action<>'reverse' OR (ac_ticket())."operationId" IS DISTINCT FROM step->>'reverseTarget' THEN RAISE EXCEPTION 'Automatic posting: Reversal mutation requires the exact independently approved canonical target' USING ERRCODE='23514';END IF;
 IF TG_TABLE_NAME='InventoryMovement' THEN
  IF (r->>'date')::date<>p."postingDate" OR r->>'actorId'<>t."serviceActorId" OR r->>'reason'<>p.reason THEN RAISE EXCEPTION 'Automatic posting: Exact inverse movement executor, date and reason required' USING ERRCODE='23514';END IF;
 ELSE
  IF (r->>'reversalDate')::date<>p."postingDate" OR r->>'reversedById'<>t."serviceActorId" OR r->>'reversalReason'<>p.reason THEN RAISE EXCEPTION 'Automatic posting: Exact domain reversal attribution required' USING ERRCODE='23514';END IF;
 END IF;
 INSERT INTO "AutomaticPostingPermit"(id,"planId","transactionId","backendPid","serviceActorId","approverId",purpose,role,module,"childType","childId","childHash") VALUES(gen_random_uuid()::text,p.id,txid_current()::text,pg_backend_pid(),t."serviceActorId",t."approverId",'reverse-child',step->>'key',step->>'module',workflow_type,workflow_id,encode(sha256(convert_to(r::text,'UTF8')),'hex'));RETURN NEW;
END $$;
DO $$DECLARE t TEXT;f TEXT;BEGIN
 FOREACH t IN ARRAY ARRAY['FixedAssetWorkflow','ExpenseRevenueWorkflow','TaxCurrencyWorkflow'] LOOP EXECUTE format('CREATE TRIGGER auto_reversal_target BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION auto_workflow_reversal_guard()',t);END LOOP;
 CREATE TRIGGER auto_reversal_movement_target BEFORE INSERT ON "InventoryMovement" FOR EACH ROW EXECUTE FUNCTION auto_workflow_reversal_guard();
 SELECT pg_get_functiondef('auto_role_guard()'::regprocedure) INTO f;
 EXECUTE replace(f,'SELECT * INTO original_role FROM','IF coalesce((role_data->>''nonFinancial'')::boolean,false) AND NOT EXISTS(SELECT 1 FROM "AutomaticPostingPermit" WHERE "planId"=p.id AND purpose=''reverse-child'' AND "childType"=NEW."workflowType" AND "childId"=NEW."workflowId" AND role=step->>''key'' AND "transactionId"=txid_current()::text AND "backendPid"=pg_backend_pid() AND "serviceActorId"=t."serviceActorId") THEN RAISE EXCEPTION ''Automatic posting: Nonfinancial reversal requires exact domain evidence in this transaction'' USING ERRCODE=''23514'';END IF;SELECT * INTO original_role FROM');
 SELECT pg_get_functiondef('auto_permit_complete()'::regprocedure) INTO f;EXECUTE replace(f,$find$NEW.purpose='approve-child'$find$,$replace$NEW.purpose IN ('approve-child','reverse-child')$replace$);
END $$;

ALTER TABLE "AutomaticPayrollPosting" ADD CHECK(status='posted' AND gross>0 AND deductions>=0 AND advances>=0 AND net>0 AND gross=deductions+advances+net AND "employeeReference" ~ '[^[:space:]]' AND "salaryMonth" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
CREATE FUNCTION auto_payroll_mapping(configuration JSONB) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE p JSONB:=configuration->'payroll';k TEXT;t TEXT;employee RECORD;
BEGIN
 IF p IS NULL THEN RETURN;END IF;
 IF jsonb_typeof(p)<>'object' OR p-ARRAY['expenseAccountId','payableAccountId','deductionAccountId','advanceAccountId','deductionTreatment','employees']<>'{}' OR p->>'deductionTreatment' NOT IN ('liability','wage-reduction') OR p->>'deductionTreatment' IS NULL OR jsonb_typeof(p->'employees') IS DISTINCT FROM 'object' OR (SELECT count(DISTINCT p->>x) FROM unnest(ARRAY['expenseAccountId','payableAccountId','deductionAccountId','advanceAccountId']) x)<>4 THEN RAISE EXCEPTION 'Automatic posting: Explicit payroll accounts, deduction policy and employee reference map required' USING ERRCODE='23514';END IF;
 FOREACH k IN ARRAY ARRAY['expenseAccountId','payableAccountId','deductionAccountId','advanceAccountId'] LOOP
  PERFORM accounting_assert_ledger_account(p->>k);SELECT type INTO t FROM "LedgerAccount" WHERE id=p->>k;
  IF t IS DISTINCT FROM (CASE k WHEN 'expenseAccountId' THEN 'expense' WHEN 'payableAccountId' THEN 'liability' WHEN 'advanceAccountId' THEN 'asset' ELSE CASE WHEN p->>'deductionTreatment'='liability' THEN 'liability' ELSE 'expense' END END) THEN RAISE EXCEPTION 'Automatic posting: Invalid payroll account classification' USING ERRCODE='23514';END IF;
 END LOOP;
 FOR employee IN SELECT * FROM jsonb_each(p->'employees') LOOP IF btrim(employee.key)='' OR jsonb_typeof(employee.value)<>'string' OR length(btrim(employee.value#>>'{}')) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Automatic posting: Stable explicit employee references required' USING ERRCODE='23514';END IF;END LOOP;
 IF (SELECT count(*) FROM jsonb_each_text(p->'employees'))<>(SELECT count(DISTINCT value) FROM jsonb_each_text(p->'employees')) THEN RAISE EXCEPTION 'Automatic posting: Duplicate employee references require identity review' USING ERRCODE='23514';END IF;
END $$;
CREATE FUNCTION auto_policy_payroll_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE k TEXT;
BEGIN
 IF NEW.configuration->'scopes' ? 'salary-payment' THEN PERFORM auto_payroll_mapping(NEW.configuration);END IF;
 IF TG_OP='INSERT' AND NEW.configuration ? 'payroll' THEN
  PERFORM auto_payroll_mapping(NEW.configuration);
  FOREACH k IN ARRAY ARRAY['expenseAccountId','payableAccountId','deductionAccountId','advanceAccountId'] LOOP
   INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('ref-'||gen_random_uuid(),NEW.configuration->'payroll'->>k,'mapping','automatic-payroll-policy',NEW.id,NEW."createdById",NEW."createdByName");
  END LOOP;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER zz_auto_payroll_policy AFTER INSERT OR UPDATE ON "AutomaticPostingPolicy" FOR EACH ROW EXECUTE FUNCTION auto_policy_payroll_guard();
CREATE FUNCTION auto_advance_balance(employee_ref TEXT,account_id TEXT,as_of DATE) RETURNS NUMERIC LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT sum(m.amount) FROM "CashMovement" m JOIN "JournalEntry" j ON j.id=m."journalEntryId" WHERE m.kind='employee-advance' AND m.status='posted' AND m.snapshot->>'employeeReference'=employee_ref AND m."counterAccountId"=account_id AND m."postingDate"<=as_of AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id AND status='posted' AND "postingDate"<=as_of)),0)-coalesce((SELECT sum(p.advances) FROM "AutomaticPayrollPosting" p JOIN "JournalEntry" j ON j.id=p."journalEntryId" WHERE p."employeeReference"=employee_ref AND p."advanceAccountId"=account_id AND p."postingDate"<=as_of AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id AND status='posted' AND "postingDate"<=as_of)),0)
$$;
CREATE FUNCTION auto_payroll_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";policy "AutomaticPostingPolicy";s JSONB;r JSONB;bank JSONB;p JSONB;mapping "CashBankMapping";gross NUMERIC;deduction NUMERIC;advance NUMERIC;net NUMERIC;employee TEXT;components JSONB;recognition JSONB;settlement JSONB;cash_source JSONB;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO policy FROM "AutomaticPostingPolicy" WHERE id=policy_id;PERFORM auto_payroll_mapping(policy.configuration);p:=policy.configuration->'payroll';s:=auto_source(op."sourceType",op."sourceId");r:=s->'row';bank:=r->'bankMovement';employee:=p->'employees'->>(r->>'employeeName');
 gross:=(r->>'baseSalary')::numeric+(r->>'bonuses')::numeric;deduction:=(r->>'deductions')::numeric;advance:=(r->>'advances')::numeric;net:=(r->>'netPaidAmount')::numeric;
 IF parameters<>'{}' OR employee IS NULL OR r->>'month' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR gross<=0 OR deduction<0 OR advance<0 OR net<=0 OR gross-deduction-advance<>net OR advance>auto_advance_balance(employee,p->>'advanceAccountId',posting_date) THEN RAISE EXCEPTION 'Automatic posting: Payroll identity, components, deduction policy or supported employee advance requires review' USING ERRCODE='23514';END IF;
 SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'paidFromAccountId';
 IF mapping.id IS NULL OR bank IS NULL OR bank->>'type'<>'withdrawal' OR (bank->>'amount')::numeric<>-net OR bank->>'accountId' IS DISTINCT FROM mapping."bankAccountId" OR (bank->>'date')::date<>(r->>'date')::date OR (bank->>'reversed')::boolean OR mapping."ledgerAccountId" IN (p->>'expenseAccountId',p->>'payableAccountId',p->>'deductionAccountId',p->>'advanceAccountId') THEN RAISE EXCEPTION 'Automatic posting: Exact salary cash evidence and distinct mapped cash account required' USING ERRCODE='23514';END IF;
 components:=jsonb_build_array(jsonb_build_object('accountId',p->>'expenseAccountId','signed',gross::text),jsonb_build_object('accountId',p->>'payableAccountId','signed',(-net)::text));IF deduction>0 THEN components:=components||jsonb_build_array(jsonb_build_object('accountId',p->>'deductionAccountId','signed',(-deduction)::text));END IF;IF advance>0 THEN components:=components||jsonb_build_array(jsonb_build_object('accountId',p->>'advanceAccountId','signed',(-advance)::text));END IF;
 recognition:=jsonb_build_object('key','payroll','module','payroll','workflowType','AutomaticPayrollPosting','input',jsonb_build_object('postingDate',posting_date),'expected',jsonb_build_object('salaryId',op."sourceId",'employeeReference',employee,'employeeName',r->>'employeeName','salaryMonth',r->>'month','postingDate',posting_date,'gross',gross::numeric(14,3)::text,'deductions',deduction::numeric(14,3)::text,'advances',advance::numeric(14,3)::text,'net',net::numeric(14,3)::text,'expenseAccountId',p->>'expenseAccountId','payableAccountId',p->>'payableAccountId','deductionAccountId',p->>'deductionAccountId','advanceAccountId',p->>'advanceAccountId'),'roles',jsonb_build_array(jsonb_build_object('key','payroll-accrual','lines',auto_signed_lines(components))));
 settlement:=jsonb_build_object('key','payroll-cash','module','cash-bank','workflowType','CashMovement','input',jsonb_build_object('kind','payroll-payment','mappingId',mapping.id,'counterAccountId',p->>'payableAccountId','postingDate',posting_date,'description','Canonical net salary settlement '||op."sourceId",'source',jsonb_build_object('type','salary-payment','id',op."sourceId")),'expected',jsonb_build_object('kind','payroll-payment','sourceType','salary-payment','sourceId',op."sourceId",'postingDate',posting_date,'amount',net::numeric(14,3)::text,'mappingId',mapping.id,'counterAccountId',p->>'payableAccountId'),'roles',jsonb_build_array(jsonb_build_object('key','payroll-settlement','lines',auto_lines(jsonb_build_array(jsonb_build_object('accountId',p->>'payableAccountId','debit',net::numeric(14,3)::text),jsonb_build_object('accountId',mapping."ledgerAccountId",'credit',net::numeric(14,3)::text))))));
 PERFORM ac_require((ac_ticket())."actorId",'payroll.read');PERFORM ac_require((ac_ticket())."actorId",'cash-bank.read');RETURN jsonb_build_array(recognition,settlement);
END $$;
CREATE FUNCTION auto_payroll_record_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";j "JournalEntry";op "AutomaticOperation";step JSONB;actual JSONB;
BEGIN
 t:=auto_execution_ticket();SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=NEW."planId";SELECT * INTO op FROM "AutomaticOperation" WHERE id=p."operationId";SELECT s INTO step FROM jsonb_array_elements(p.semantics->'steps') s WHERE s->>'key'='payroll';SELECT * INTO j FROM "JournalEntry" WHERE id=NEW."journalEntryId";
 IF t.id IS NULL OR t."planId"<>p.id OR p."originalPlanId" IS NOT NULL OR p.status<>'approved' OR (ac_ticket()).module<>'payroll' OR (ac_ticket()).action<>'post' OR NEW."salaryId"<>op."sourceId" OR NEW."actorId"<>t."serviceActorId" OR NEW."actorName"<>(ac_ticket())."actorName" OR j.status IS DISTINCT FROM 'posted' OR j."sourceType"<>'payroll-recognition' OR j."sourceId"<>NEW."salaryId" OR j."postedById"<>NEW."actorId" OR NOT(auto_numeric_row('AutomaticPayrollPosting',to_jsonb(NEW)) @> (step->'expected')) OR NEW.snapshot IS DISTINCT FROM jsonb_build_object('sourceFactId',p."factId",'planFingerprint',p.fingerprint,'policyId',p."policyId",'humanApproverId',p."approvedById") THEN RAISE EXCEPTION 'Automatic posting: Payroll register requires exact approved canonical accrual' USING ERRCODE='23514';END IF;
 PERFORM ac_require(NEW."actorId",'payroll.post');RETURN NEW;
END $$;
CREATE TRIGGER auto_payroll_record_guard BEFORE INSERT ON "AutomaticPayrollPosting" FOR EACH ROW EXECUTE FUNCTION auto_payroll_record_guard();
CREATE TRIGGER auto_payroll_immutable BEFORE UPDATE OR DELETE ON "AutomaticPayrollPosting" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER auto_payroll_no_truncate BEFORE TRUNCATE ON "AutomaticPayrollPosting" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER zz_ac_audit AFTER INSERT ON "AutomaticPayrollPosting" FOR EACH ROW EXECUTE FUNCTION ac_audit_capture();
CREATE FUNCTION auto_advance_prefix_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE e RECORD;d DATE;
BEGIN
 FOR e IN
  SELECT DISTINCT p."employeeReference" employee,p."advanceAccountId" account FROM "AutomaticPayrollPosting" p WHERE p.advances>0 AND p."journalEntryId" IN(NEW.id,NEW."originalJournalId")
  UNION SELECT DISTINCT m.snapshot->>'employeeReference',m."counterAccountId" FROM "CashMovement" m WHERE m.status='posted' AND m.kind='employee-advance' AND m."journalEntryId" IN(NEW.id,NEW."originalJournalId")
 LOOP
  FOR d IN
   SELECT p."postingDate" FROM "AutomaticPayrollPosting" p WHERE p."employeeReference"=e.employee AND p."advanceAccountId"=e.account AND p.advances>0
   UNION SELECT j."postingDate" FROM "JournalEntry" j JOIN "AutomaticPayrollPosting" p ON p."journalEntryId"=j."originalJournalId" WHERE j.status='posted' AND p."employeeReference"=e.employee AND p."advanceAccountId"=e.account AND p.advances>0
   UNION SELECT m."postingDate" FROM "CashMovement" m WHERE m.status='posted' AND m.kind='employee-advance' AND m.snapshot->>'employeeReference'=e.employee AND m."counterAccountId"=e.account
   UNION SELECT j."postingDate" FROM "JournalEntry" j JOIN "CashMovement" m ON m."journalEntryId"=j."originalJournalId" WHERE j.status='posted' AND m.status='posted' AND m.kind='employee-advance' AND m.snapshot->>'employeeReference'=e.employee AND m."counterAccountId"=e.account
  LOOP IF auto_advance_balance(e.employee,e.account,d)<0 THEN RAISE EXCEPTION 'Automatic posting: Employee advance recovery cannot exceed supported balance at any committed date' USING ERRCODE='23514';END IF;END LOOP;
 END LOOP;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER auto_advance_prefix AFTER UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status='posted' AND OLD.status='draft') EXECUTE FUNCTION auto_advance_prefix_guard();
ALTER FUNCTION ac_owner(TEXT) RENAME TO ac_owner_ac15;
CREATE FUNCTION ac_owner(journal_id TEXT) RETURNS TEXT LANGUAGE sql STABLE AS $$ SELECT CASE WHEN EXISTS(SELECT 1 FROM "AutomaticPayrollPosting" WHERE "journalEntryId"=journal_id) THEN 'payroll' ELSE ac_owner_ac15(journal_id) END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_table_module(TEXT)'::regprocedure) INTO f;EXECUTE replace(f,'''AutomaticPostingEvent''','''AutomaticPostingEvent'',''AutomaticPayrollPosting''');
 SELECT pg_get_functiondef('auto_numeric_row(TEXT,JSONB)'::regprocedure) INTO f;EXECUTE replace(f,'''CashMovement'',','''AutomaticPayrollPosting'',''CashMovement'',');
 SELECT pg_get_functiondef('auto_row(TEXT,TEXT)'::regprocedure) INTO f;EXECUTE replace(f,'''CashMovement'',','''AutomaticPayrollPosting'',''CashMovement'',');
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;updated:=replace(f,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF op."sourceType"=''salary-payment'' THEN steps_json:=auto_payroll_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');EXECUTE updated;
 SELECT pg_get_functiondef('auto_claim_operation(TEXT,TEXT,TEXT)'::regprocedure) INTO f;EXECUTE replace(f,'IF source_type=''inventory-issue'' THEN','IF source_type=''payroll-recognition'' THEN target_type:=''salary-payment'';ELSIF source_type=''inventory-issue'' THEN');
END $$;
CREATE INDEX auto_employee_advance_lookup ON "CashMovement"((snapshot->>'employeeReference'),"counterAccountId","postingDate") WHERE status='posted' AND kind='employee-advance';

CREATE FUNCTION auto_expense_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";p "AutomaticPostingPolicy";s JSONB;r JSONB;bank JSONB;c "ExpenseRevenueClass";mapping "CashBankMapping";source JSONB;registration JSONB;steps JSONB;step JSONB;class_id TEXT;amount TEXT;input JSONB;lines JSONB;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;s:=auto_source(op."sourceType",op."sourceId");r:=s->'row';bank:=r->'bankMovement';class_id:=p.configuration->'expenses'->'categories'->>(r->>'categoryName');
 SELECT * INTO c FROM "ExpenseRevenueClass" WHERE id=class_id;SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'paidFromAccountId';amount:=r->>'amount';
 IF parameters<>'{}' OR c.id IS NULL OR c.kind<>'expense' OR NOT(p.configuration->'scopes' ? 'expenses-revenue') OR mapping.id IS NULL OR bank IS NULL OR (bank->>'reversed')::boolean OR bank->>'type'<>'withdrawal' OR bank->>'accountId' IS DISTINCT FROM mapping."bankAccountId" OR (bank->>'amount')::numeric<>-amount::numeric OR (bank->>'date')::date<>(r->>'date')::date OR amount::numeric<=0 OR lower(btrim(r->>'source')) IN ('salary','payroll') OR lower(btrim(r->>'categoryName')) IN ('salary','salaries','payroll') OR EXISTS(SELECT 1 FROM "SalaryPayment" a WHERE a."expenseId"=op."sourceId" OR (a.date=(r->>'date')::date AND a."netPaidAmount"=amount::numeric AND a."paidFromAccountId"=r->>'paidFromAccountId' AND lower(regexp_replace(btrim('Salary payment for '||a."employeeName"||' '||a.month),'\s+',' ','g')) IN (lower(regexp_replace(btrim(r->>'description'),'\s+',' ','g')),lower(regexp_replace(btrim(coalesce(r->>'notes','')),'\s+',' ','g'))))) THEN RAISE EXCEPTION 'Automatic posting: Nonpayroll expense classification and actual cash evidence required' USING ERRCODE='23514';END IF;
 PERFORM er_assert_class(c.id);PERFORM ac_require((ac_ticket())."actorId",'expenses-revenue.read');PERFORM ac_require((ac_ticket())."actorId",'cash-bank.read');
 source:=jsonb_build_object('type','operational-expense','reference','AUTOEXP:'||upper(op."sourceId"),'date',s->>'date','partyReference',coalesce(r->>'vendorId','OPERATIONAL-VENDOR'),'description',r->>'description','expenseId',op."sourceId",'sourceHash',encode(sha256(convert_to(s::text,'UTF8')),'hex'));
 registration:=jsonb_build_object('classificationId',c.id,'mode','accrual','sourceType','operational-expense','sourceReference',source->>'reference','sourceDate',s->>'date','partyReference',source->>'partyReference','description',r->>'description','evidence','Independently reviewed canonical operational expense','sourceSnapshot',source,'amount',amount,'policy',jsonb_build_object('amount',amount,'rows','[]'::jsonb));
 steps:='[]';
 FOR input IN SELECT jsonb_build_object('kind','recognize','reference','AUTOEXP-REC:'||upper(op."sourceId"),'postingDate',posting_date) UNION ALL SELECT jsonb_build_object('kind','settle','reference','AUTOEXP-SET:'||upper(op."sourceId"),'postingDate',posting_date,'amount',amount,'mappingId',mapping.id,'paymentReference','AUTOEXP-PAY:'||upper(op."sourceId")) LOOP
  IF input->>'kind'='recognize' THEN lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',c."recognitionAccountId",'debit',amount),jsonb_build_object('accountId',c."accruedAccountId",'credit',amount)));ELSE lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',c."accruedAccountId",'debit',amount),jsonb_build_object('accountId',mapping."ledgerAccountId",'credit',amount)));END IF;
  step:=jsonb_build_object('key','expense-'||(input->>'kind'),'module','expenses-revenue','workflowType','ExpenseRevenueWorkflow','expenseDocument',registration,'input',input,'expected',jsonb_build_object('kind',input->>'kind','postingDate',posting_date),'roles',jsonb_build_array(jsonb_build_object('key','expense-'||(input->>'kind'),'lines',lines)));
  IF input->>'kind'='settle' THEN step:=step||jsonb_build_object('humanPermissions',jsonb_build_array('cash-bank.approve'),'executorPermissions',jsonb_build_array('cash-bank.post'));END IF;steps:=steps||jsonb_build_array(step);
 END LOOP;RETURN steps;
END $$;
CREATE FUNCTION auto_expense_document_matches(r JSONB) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE t "AutomaticPostingPermit";p "AutomaticPostingPlan";expected JSONB;
BEGIN
 t:=auto_execution_ticket();IF t.id IS NULL THEN RETURN false;END IF;SELECT * INTO p FROM "AutomaticPostingPlan" WHERE id=t."planId";expected:=p.semantics->'steps'->0->'expenseDocument';
 RETURN coalesce(p.status='approved' AND p."originalPlanId" IS NULL AND expected IS NOT NULL AND (auto_numeric_row('ExpenseRevenueDocument',r) @> expected) AND r->>'createdById'=t."serviceActorId" AND r->>'createdByName'=(ac_ticket())."actorName",false);
END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_numeric_row(TEXT,JSONB)'::regprocedure) INTO f;EXECUTE replace(f,'''CashMovement'',','''ExpenseRevenueDocument'',''CashMovement'',');
 SELECT pg_get_functiondef('er_document_guard()'::regprocedure) INTO f;updated:=replace(f,'IF NEW."sourceType"<>''external-''||c.kind','IF NOT auto_expense_document_matches(to_jsonb(NEW)) THEN IF NEW."sourceType"<>''external-''||c.kind');updated:=replace(updated,'IF NOT EXISTS(SELECT 1 FROM "AccountingSettings"','END IF;IF NOT EXISTS(SELECT 1 FROM "AccountingSettings"');IF updated=f THEN RAISE EXCEPTION 'Automatic posting: Expected external expense boundary changed';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('auto_child_matches(TEXT,TEXT,TEXT,JSONB)'::regprocedure) INTO f;updated:=replace(f,'IF step ? ''expectedSnapshot''','IF step ? ''expenseDocument'' AND NOT EXISTS(SELECT 1 FROM "ExpenseRevenueDocument" d WHERE d.id=r->>''documentId'' AND auto_numeric_row(''ExpenseRevenueDocument'',to_jsonb(d)) @> (step->''expenseDocument'')) THEN RETURN false;END IF;IF step ? ''expectedSnapshot''');EXECUTE updated;
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;updated:=replace(f,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF op."sourceType"=''expense'' THEN steps_json:=auto_expense_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');EXECUTE updated;
END $$;

CREATE FUNCTION auto_cash_source_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";p "AutomaticPostingPolicy";s JSONB;r JSONB;bank JSONB;mapping "CashBankMapping";rule JSONB;kind TEXT;counter_id TEXT;amount NUMERIC;input JSONB;expected JSONB;lines JSONB;employee TEXT;counter "LedgerAccount";
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;s:=auto_source(op."sourceType",op."sourceId");r:=s->'row';
 IF parameters<>'{}' THEN RAISE EXCEPTION 'Automatic posting: Cash classification comes from independently activated policy' USING ERRCODE='23514';END IF;
 IF op."sourceType"='withdrawal' THEN
  rule:=p.configuration->'withdrawals'->(r->>'type');bank:=r->'bankMovement';amount:=(r->>'amount')::numeric;kind:=rule->>'kind';
  IF kind IS NULL OR kind NOT IN ('owner-withdrawal','employee-advance','withdrawal') OR bank IS NULL OR bank->>'type'<>'withdrawal' OR (bank->>'amount')::numeric<>-amount OR bank->>'accountId' IS DISTINCT FROM r->>'accountId' OR (bank->>'date')::date<>(r->>'date')::date THEN RAISE EXCEPTION 'Automatic posting: Withdrawal classification and exact actual bank evidence required' USING ERRCODE='23514';END IF;
  SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'accountId';
 ELSE
  bank:=r;amount:=abs((r->>'amount')::numeric);kind:=CASE WHEN r->>'type'='deposit' THEN 'deposit' ELSE 'withdrawal' END;rule:=p.configuration->'bankMovements'->(r->>'source')->kind;
  IF r->>'source' IS DISTINCT FROM 'reconciliation_adjustment' OR ((r->>'type'='deposit') IS DISTINCT FROM ((r->>'amount')::numeric>0)) THEN RAISE EXCEPTION 'Automatic posting: Orphan settlement/transfer or unknown bank movement requires economic owner review' USING ERRCODE='23514';END IF;
  SELECT * INTO mapping FROM "CashBankMapping" WHERE "bankAccountId"=r->>'accountId';
 END IF;
 counter_id:=rule->>'counterAccountId';SELECT * INTO counter FROM "LedgerAccount" WHERE id=counter_id;
 IF mapping.id IS NULL OR counter.id IS NULL OR (bank->>'reversed')::boolean OR amount<=0 OR (kind='owner-withdrawal' AND counter.type<>'equity') OR (kind='employee-advance' AND counter.type<>'asset') OR (kind IN ('withdrawal','deposit') AND counter.type NOT IN ('asset','liability','equity')) THEN RAISE EXCEPTION 'Automatic posting: Explicit cash control mapping and supported classification required' USING ERRCODE='23514';END IF;
 PERFORM accounting_assert_ledger_account(counter.id);PERFORM ac_require((ac_ticket())."actorId",'cash-bank.read');
 input:=jsonb_build_object('kind',kind,'mappingId',mapping.id,'counterAccountId',counter.id,'postingDate',posting_date,'description','Canonical '||op."sourceType"||' '||op."sourceId");
 expected:=jsonb_build_object('kind',kind,'mappingId',mapping.id,'counterAccountId',counter.id,'postingDate',posting_date,'amount',amount::numeric(14,3)::text);
 IF op."sourceType"='withdrawal' THEN input:=input||jsonb_build_object('source',jsonb_build_object('type','withdrawal','id',op."sourceId"));expected:=expected||jsonb_build_object('sourceType','withdrawal','sourceId',op."sourceId");ELSE input:=input||jsonb_build_object('reference',upper(op."sourceId"),'amount',amount::numeric(14,3)::text);expected:=expected||jsonb_build_object('sourceType','cash-'||kind,'sourceId',upper(op."sourceId"));END IF;
 IF kind='employee-advance' THEN
  employee:=rule->'employees'->>(r->>'withdrawnBy');IF length(btrim(coalesce(employee,''))) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Automatic posting: Explicit stable advance employee reference required' USING ERRCODE='23514';END IF;input:=input||jsonb_build_object('employeeReference',employee,'employeeName',r->>'withdrawnBy');
 END IF;
 lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',CASE WHEN kind='deposit' THEN mapping."ledgerAccountId" ELSE counter.id END,'debit',amount::numeric(14,3)::text),jsonb_build_object('accountId',CASE WHEN kind='deposit' THEN counter.id ELSE mapping."ledgerAccountId" END,'credit',amount::numeric(14,3)::text)));
 RETURN jsonb_build_array(jsonb_build_object('key','cash','module','cash-bank','workflowType','CashMovement','input',input,'expected',expected,'roles',jsonb_build_array(jsonb_build_object('key','cash','lines',lines))));
END $$;
DO $$DECLARE f TEXT;BEGIN
 SELECT pg_get_functiondef('auto_prepare_semantics(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;EXECUTE replace(f,'ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''','ELSIF op."sourceType" IN (''withdrawal'',''account-transaction'') THEN steps_json:=auto_cash_source_steps(op.id,posting_date,parameters,p.id);ELSE RAISE EXCEPTION ''Automatic posting: Source adapter requires explicit reviewed configuration''');
END $$;
CREATE FUNCTION auto_policy_cash_references() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE r JSONB;k TEXT;mapping_id TEXT;
BEGIN
 FOR r IN SELECT value FROM jsonb_each(coalesce(NEW.configuration->'withdrawals','{}')) UNION ALL SELECT side FROM jsonb_each(coalesce(NEW.configuration->'bankMovements','{}')) x CROSS JOIN LATERAL jsonb_each(x.value) y(key,side) LOOP
  mapping_id:=r->>'counterAccountId';PERFORM accounting_assert_ledger_account(mapping_id);
  INSERT INTO "LedgerAccountReference"(id,"accountId",kind,"sourceType","sourceId","createdById","createdByName") VALUES('ref-'||gen_random_uuid(),mapping_id,'mapping','automatic-cash-policy',NEW.id,NEW."createdById",NEW."createdByName") ON CONFLICT DO NOTHING;
 END LOOP;RETURN NEW;
END $$;
CREATE TRIGGER zz_auto_cash_policy AFTER INSERT ON "AutomaticPostingPolicy" FOR EACH ROW EXECUTE FUNCTION auto_policy_cash_references();

CREATE FUNCTION auto_concession_steps(operation_id TEXT,posting_date DATE,parameters JSONB,policy_id TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE op "AutomaticOperation";p "AutomaticPostingPolicy";r JSONB;table_name TEXT;settings JSONB;mapping "CashBankMapping";inv "InventoryAccountingSettings";lines JSONB;steps JSONB;step JSONB;stock_input JSONB;movements JSONB:='[]';components JSONB;entry JSONB;original "InventoryMovement";owner "InventoryAccountingWorkflow";used_qty BIGINT;used_value NUMERIC;qty INTEGER;value NUMERIC;total NUMERIC:=0;kind TEXT;contra TEXT;book_qty BIGINT;book_value NUMERIC;opening JSONB;
BEGIN
 SELECT * INTO op FROM "AutomaticOperation" WHERE id=operation_id;SELECT * INTO p FROM "AutomaticPostingPolicy" WHERE id=policy_id;table_name:=auto_workflow_table(op."sourceType");r:=auto_row(table_name,op."sourceId");
 IF r->>'status'<>'draft' OR r->>'kind'='invoice' OR posting_date<>(r->>'recognitionDate')::date OR jsonb_typeof(parameters)<>'object' OR parameters-ARRAY['returns','disposition','evidenceReason','stockEffect']<>'{}' THEN RAISE EXCEPTION 'Automatic posting: Exact concession draft and explicit stock disposition required' USING ERRCODE='23514';END IF;
 IF op."sourceType"='sales' THEN SELECT to_jsonb(s) INTO settings FROM "SalesAccountingSettings" s WHERE "companyId"='default';kind:='sales-return';ELSE SELECT to_jsonb(s) INTO settings FROM "PurchaseAccountingSettings" s WHERE "companyId"='default';kind:='purchase-return';END IF;
 PERFORM ac_require((ac_ticket())."actorId",op."sourceType"||'.read');SELECT * INTO mapping FROM "CashBankMapping" WHERE id=r->>'mappingId';
 IF op."sourceType"='sales' THEN lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'returnsAccountId','debit',r->>'amount'),jsonb_build_object('accountId',CASE WHEN r->>'mode'='cash' THEN mapping."ledgerAccountId" ELSE settings->>'receivableAccountId' END,'credit',r->>'amount')));ELSE lines:=auto_lines(jsonb_build_array(jsonb_build_object('accountId',settings->>'payableAccountId','debit',r->>'amount'),jsonb_build_object('accountId',settings->>'returnsAccountId','credit',r->>'amount')));END IF;
 step:=jsonb_build_object('key','concession','module',op."sourceType",'workflowType',table_name,'existingWorkflowId',op."sourceId",'input',jsonb_build_object('postingDate',posting_date),'expected',auto_workflow_economics(table_name,r),'expectedSnapshot',r->'snapshot','roles',jsonb_build_array(jsonb_build_object('key','concession','lines',lines)));
 IF r->>'mode'='cash' THEN step:=step||jsonb_build_object('humanPermissions',jsonb_build_array('cash-bank.approve'),'executorPermissions',jsonb_build_array('cash-bank.post'));END IF;steps:=jsonb_build_array(step);
 IF NOT(parameters ? 'returns') THEN
  IF r->>'kind'='return' OR parameters IS DISTINCT FROM '{"stockEffect":"none"}'::jsonb THEN RAISE EXCEPTION 'Automatic posting: Financial-only credit/debit note needs explicit no-stock classification; returns require original movement allocations' USING ERRCODE='23514';END IF;RETURN steps;
 END IF;
 IF parameters ? 'stockEffect' OR NOT(p.configuration->'scopes' ? 'inventory') OR jsonb_typeof(parameters->'returns')<>'array' OR jsonb_array_length(parameters->'returns') NOT BETWEEN 1 AND 100 OR (SELECT count(DISTINCT x->>'movementId') FROM jsonb_array_elements(parameters->'returns') x)<>jsonb_array_length(parameters->'returns') OR (op."sourceType"='sales' AND coalesce(parameters->>'disposition','') NOT IN ('restock','write-off')) OR length(btrim(coalesce(parameters->>'evidenceReason',''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Automatic posting: Explicit original movement, stock disposition and evidence required' USING ERRCODE='23514';END IF;
 SELECT * INTO inv FROM "InventoryAccountingSettings" WHERE "companyId"='default';IF inv.method IS DISTINCT FROM 'recorded-transaction-cost' THEN RAISE EXCEPTION 'Automatic posting: Approved actual valuation policy required' USING ERRCODE='23514';END IF;PERFORM ac_require((ac_ticket())."actorId",'inventory.read');
 FOR entry IN SELECT * FROM jsonb_array_elements(parameters->'returns') LOOP
  IF entry-ARRAY['movementId','quantity']<>'{}' OR entry->>'quantity' !~ '^[1-9][0-9]{0,8}$' THEN RAISE EXCEPTION 'Automatic posting: Positive exact return quantity required' USING ERRCODE='23514';END IF;qty:=(entry->>'quantity')::integer;
  SELECT m.* INTO original FROM "InventoryMovement" m WHERE m.id=entry->>'movementId' AND m."originalMovementId" IS NULL AND m.kind=CASE WHEN op."sourceType"='sales' THEN 'issue' ELSE 'receipt' END;SELECT * INTO owner FROM "InventoryAccountingWorkflow" WHERE id=original."workflowId";
  IF original.id IS NULL OR original.date>posting_date OR (owner.payload->>(CASE WHEN op."sourceType"='sales' THEN 'saleId' ELSE 'purchaseId' END)) IS DISTINCT FROM (r->>(CASE WHEN op."sourceType"='sales' THEN 'saleId' ELSE 'purchaseId' END)) OR EXISTS(SELECT 1 FROM "InventoryMovement" WHERE "originalMovementId"=original.id) THEN RAISE EXCEPTION 'Automatic posting: Return must reference this invoice actual unreversed stock movement' USING ERRCODE='23514';END IF;
  SELECT coalesce(sum(abs(m.quantity)),0),coalesce(sum(abs(m.value)),0) INTO used_qty,used_value FROM "InventoryMovement" m JOIN "InventoryAccountingWorkflow" w ON w.id=m."workflowId" AND w.status='posted' WHERE m."returnedMovementId"=original.id AND m."originalMovementId" IS NULL AND NOT EXISTS(SELECT 1 FROM "InventoryMovement" WHERE "originalMovementId"=m.id);
  IF qty+used_qty>abs(original.quantity) THEN RAISE EXCEPTION 'Automatic posting: Return exceeds original quantity' USING ERRCODE='23514';END IF;
  value:=CASE WHEN qty+used_qty=abs(original.quantity) THEN abs(original.value)-used_value ELSE trunc(abs(original.value)*qty/abs(original.quantity),3) END;total:=total+value;opening:=inventory_opening(original."medicineId");IF opening IS NULL OR (opening->>'reversed')::boolean OR posting_date<(opening->>'date')::date OR (op."sourceType"='sales' AND parameters->>'disposition'='restock' AND (original."productSnapshot"->>'expiry')::date<posting_date) THEN RAISE EXCEPTION 'Automatic posting: Active opening and valid nonexpired restock required' USING ERRCODE='23514';END IF;
  movements:=movements||jsonb_build_array(jsonb_build_object('medicineId',original."medicineId",'quantity',CASE WHEN op."sourceType"='sales' THEN qty ELSE -qty END,'value',(CASE WHEN op."sourceType"='sales' THEN value ELSE -value END)::numeric(14,3)::text,'physicalQuantity',CASE WHEN op."sourceType"='purchases' THEN -qty WHEN parameters->>'disposition'='restock' THEN qty ELSE 0 END,'productSnapshot',original."productSnapshot",'sourceLineId',original."sourceLineId",'returnedMovementId',original.id,'kind',kind));
  IF op."sourceType"='sales' AND parameters->>'disposition'='write-off' THEN movements:=movements||jsonb_build_array(jsonb_build_object('medicineId',original."medicineId",'quantity',-qty,'value',(-value)::numeric(14,3)::text,'physicalQuantity',0,'productSnapshot',original."productSnapshot",'sourceLineId',original."sourceLineId",'returnedMovementId',NULL,'kind','write-off'));END IF;
 END LOOP;
 IF op."sourceType"='sales' THEN contra:=CASE WHEN parameters->>'disposition'='restock' THEN inv."inventoryAccountId" ELSE inv."writeoffAccountId" END;components:=jsonb_build_array(jsonb_build_object('accountId',contra,'signed',total::text),jsonb_build_object('accountId',inv."cogsAccountId",'signed',(-total)::text));ELSE components:=jsonb_build_array(jsonb_build_object('accountId',settings->>'returnsAccountId','signed',r->>'amount'),jsonb_build_object('accountId',inv."inventoryAccountId",'signed',(-total)::text),jsonb_build_object('accountId',inv."varianceAccountId",'signed',(total-(r->>'amount')::numeric)::text));END IF;
 stock_input:=jsonb_build_object('kind',kind,'postingDate',posting_date,'noteWorkflowId',op."sourceId",'returns',parameters->'returns','evidenceReason',parameters->>'evidenceReason');IF op."sourceType"='sales' THEN stock_input:=stock_input||jsonb_build_object('disposition',parameters->>'disposition');END IF;lines:=auto_signed_lines(components);
 RETURN steps||jsonb_build_array(jsonb_build_object('key','stock-return','module','inventory','workflowType','InventoryAccountingWorkflow','input',stock_input,'expected',jsonb_build_object('kind',kind,'postingDate',posting_date,'sourceType','inventory-'||kind,'sourceId',op."sourceId"),'movementLines',movements,'roles',jsonb_build_array(jsonb_build_object('key','stock-return','lines',lines,'nonFinancial',jsonb_array_length(lines)=0))));
END $$;
DO $$DECLARE f TEXT;updated TEXT;BEGIN
 SELECT pg_get_functiondef('auto_workflow_steps(TEXT,DATE,JSONB,TEXT)'::regprocedure) INTO f;EXECUTE replace(f,'IF parameters<>''{}'' OR r->>''status''','IF op."sourceType" IN (''sales'',''purchases'') THEN RETURN auto_concession_steps(op.id,posting_date,parameters,policy_id);END IF;IF parameters<>''{}'' OR r->>''status''');
 SELECT pg_get_functiondef('auto_claim_operation(TEXT,TEXT,TEXT)'::regprocedure) INTO f;
 updated:=replace(f,'SELECT "saleId" INTO target_id FROM "SalesAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''salesWorkflowId'';target_type:=''sale'';','IF EXISTS(SELECT 1 FROM "SalesAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''salesWorkflowId'' AND kind<>''invoice'') THEN target_id:=j."sourceSnapshot"->>''salesWorkflowId'';target_type:=''sales'';ELSE SELECT "saleId" INTO target_id FROM "SalesAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''salesWorkflowId'';target_type:=''sale'';END IF;');
 updated:=replace(updated,'SELECT "purchaseId" INTO target_id FROM "PurchaseAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''purchaseWorkflowId'';target_type:=''purchase'';','IF EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''purchaseWorkflowId'' AND kind<>''invoice'') THEN target_id:=j."sourceSnapshot"->>''purchaseWorkflowId'';target_type:=''purchases'';ELSE SELECT "purchaseId" INTO target_id FROM "PurchaseAccountingWorkflow" WHERE id=j."sourceSnapshot"->>''purchaseWorkflowId'';target_type:=''purchase'';END IF;');EXECUTE updated;
END $$;

CREATE FUNCTION auto_source_module(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT CASE t WHEN 'sale' THEN 'sales' WHEN 'purchase' THEN 'purchases' WHEN 'customer-payment' THEN 'receivables' WHEN 'supplier-payment' THEN 'payables' WHEN 'expense' THEN 'expenses-revenue' WHEN 'salary-payment' THEN 'payroll' WHEN 'withdrawal' THEN 'cash-bank' WHEN 'internal-transfer' THEN 'cash-bank' WHEN 'account-transaction' THEN 'cash-bank' ELSE t END $$;
CREATE FUNCTION auto_plan_event() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";action_name TEXT;
BEGIN
 c:=ac_ticket();action_name:=CASE WHEN TG_OP='INSERT' THEN 'prepared' WHEN NEW.status='approved' THEN 'approved' WHEN NEW.status='posted' THEN 'posted' WHEN NEW.status='voided' THEN 'voided' END;
 IF action_name IS NOT NULL THEN INSERT INTO "AutomaticPostingEvent"(id,"operationId","planId",action,"actorId","actorName",reason,snapshot) VALUES('event-'||gen_random_uuid(),NEW."operationId",NEW.id,action_name,c."actorId",c."actorName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.reason),jsonb_build_object('factId',NEW."factId",'policyId',NEW."policyId",'fingerprint',NEW.fingerprint,'originalPlanId',NEW."originalPlanId",'state',NEW.status));END IF;RETURN NEW;
END $$;
CREATE TRIGGER auto_plan_event AFTER INSERT OR UPDATE ON "AutomaticPostingPlan" FOR EACH ROW EXECUTE FUNCTION auto_plan_event();
CREATE UNIQUE INDEX auto_one_prepare_failure ON "AutomaticPostingEvent"("operationId",(snapshot->>'factId'),(snapshot->>'policyId')) WHERE action='attempt-failed' AND "planId" IS NULL;
CREATE UNIQUE INDEX auto_one_post_failure ON "AutomaticPostingEvent"("planId",(snapshot->>'requestId')) WHERE action='attempt-failed' AND "planId" IS NOT NULL;
DO $$DECLARE f TEXT;BEGIN
 SELECT pg_get_functiondef('auto_event_guard()'::regprocedure) INTO f;
 EXECUTE replace(f,'IF p.id IS NULL OR p."operationId"','IF NEW.action=''attempt-failed'' AND NEW."planId" IS NULL THEN IF c.action<>''draft'' OR NOT EXISTS(SELECT 1 FROM "AutomaticOperation" o JOIN "AutomaticSourceFact" f ON f."operationId"=o.id WHERE o.id=NEW."operationId" AND o.eligible AND f.id=NEW.snapshot->>''factId'' AND NEW.snapshot->>''policyId''=(auto_policy()).id AND c."actorId"=(auto_policy())."serviceActorId") THEN RAISE EXCEPTION ''Automatic posting: Exact service preparation review evidence required'' USING ERRCODE=''42501'';END IF;RETURN NEW;END IF;IF p.id IS NULL OR p."operationId"');
END $$;
DO $$DECLARE f TEXT;BEGIN
 SELECT pg_get_functiondef('auto_event_guard()'::regprocedure) INTO f;
 f:=replace(f,'''prepared'',''approved'',''voided'',''posted'',''attempt-failed''','''prepared'',''approved'',''voided'',''posted'',''attempt-failed'',''execution-requested''');
 f:=replace(f,'IF p.id IS NULL OR p."operationId"','IF NEW.action=''attempt-failed'' AND (c.action<>''post'' OR c."actorId"<>(auto_policy())."serviceActorId" OR p."factId" IS DISTINCT FROM NEW.snapshot->>''factId'' OR p."policyId" IS DISTINCT FROM NEW.snapshot->>''policyId'') OR NEW.action=''execution-requested'' AND (c.action<>''post'' OR p.status<>''approved'') THEN RAISE EXCEPTION ''Automatic posting: Actual service failure or authorized execution request required'' USING ERRCODE=''42501'';END IF;IF p.id IS NULL OR p."operationId"');EXECUTE f;
END $$;
CREATE FUNCTION auto_plan_transition_permissions() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE s JSONB;permission TEXT;
BEGIN
 permission:=CASE WHEN NEW.status='voided' THEN 'void' WHEN TG_OP='INSERT' AND NEW."originalPlanId" IS NOT NULL THEN 'reverse' END;
 IF permission IS NOT NULL THEN FOR s IN SELECT * FROM jsonb_array_elements(NEW.semantics->'steps') LOOP PERFORM ac_require((ac_ticket())."actorId",s->>'module'||'.'||permission);END LOOP;END IF;RETURN NEW;
END $$;
CREATE TRIGGER auto_plan_transition_permissions BEFORE INSERT OR UPDATE ON "AutomaticPostingPlan" FOR EACH ROW EXECUTE FUNCTION auto_plan_transition_permissions();
DO $$DECLARE f TEXT;BEGIN
 SELECT pg_get_functiondef('auto_event_guard()'::regprocedure) INTO f;
 f:=replace(f,'IF NEW.action=''attempt-failed'' AND NEW."planId" IS NULL THEN','IF NEW.action IN (''prepared'',''approved'',''voided'',''posted'') AND (pg_trigger_depth()<2 OR c.action IS DISTINCT FROM CASE NEW.action WHEN ''prepared'' THEN CASE WHEN p."originalPlanId" IS NULL THEN ''draft'' ELSE ''reverse'' END WHEN ''approved'' THEN ''approve'' WHEN ''voided'' THEN ''void'' ELSE ''post'' END OR NEW.snapshot IS DISTINCT FROM jsonb_build_object(''factId'',p."factId",''policyId'',p."policyId",''fingerprint'',p.fingerprint,''originalPlanId'',p."originalPlanId",''state'',p.status)) THEN RAISE EXCEPTION ''Automatic posting: Lifecycle events require the exact database plan transition'' USING ERRCODE=''42501'';END IF;IF NEW.action=''attempt-failed'' AND NEW."planId" IS NULL THEN');EXECUTE f;
END $$;

DO $$DECLARE f RECORD;BEGIN FOR f IN SELECT p.oid::regprocedure AS name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND p.proname LIKE 'auto\_%' ESCAPE '\' LOOP EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER SET search_path TO %I,pg_catalog,pg_temp',f.name,current_schema());EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',f.name);END LOOP;END $$;

DO $$BEGIN EXECUTE format('ALTER FUNCTION accounting_cash_actor(TEXT,TEXT,BOOLEAN) SECURITY DEFINER SET search_path TO %I,pg_catalog,pg_temp',current_schema());END $$;
REVOKE EXECUTE ON FUNCTION accounting_cash_actor(TEXT,TEXT,BOOLEAN) FROM PUBLIC;
DO $$DECLARE signature TEXT;BEGIN FOREACH signature IN ARRAY ARRAY['ac_permitted(TEXT,TEXT)','ac_owner(TEXT)'] LOOP EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER SET search_path TO %I,pg_catalog,pg_temp',signature,current_schema());EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',signature);END LOOP;END $$;

ALTER FUNCTION auto_capture_insert_guard() SECURITY INVOKER;
COMMIT;
