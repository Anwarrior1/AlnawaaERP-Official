BEGIN;
-- CreateTable
CREATE TABLE "AccountingControlState" (
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "revision" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "AccountingControlState_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "AccountingControlPolicy" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'default',
    "denials" JSONB NOT NULL,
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
    "approvalReason" TEXT,
    "approvedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "AccountingControlPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingControlContext" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "backendPid" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorVerified" BOOLEAN NOT NULL,
    "actorRole" TEXT,
    "policySequence" INTEGER NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "rootPermission" TEXT,
    "operationId" TEXT,
    "requestMethod" TEXT,
    "requestPath" TEXT,
    "requestHash" TEXT,
    "keyHash" TEXT,
    "postingJournalId" TEXT,
    "approvedHash" TEXT,
    "approvalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingControlContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingJournalApproval" (
    "id" TEXT NOT NULL,
    "journalId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'approved',
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedById" TEXT,
    "voidedByName" TEXT,
    "voidReason" TEXT,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "AccountingJournalApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingReversalRequest" (
    "id" TEXT NOT NULL,
    "originalJournalId" TEXT NOT NULL,
    "postingDate" DATE NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "reversalJournalId" TEXT,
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
    "appliedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "AccountingReversalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingPeriodReopen" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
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
    "appliedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "AccountingPeriodReopen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingAuditEvent" (
    "id" TEXT NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "transactionId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "permission" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "actorVerified" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "references" JSONB NOT NULL,
    "beforeData" JSONB,
    "afterData" JSONB,
    "beforeHash" TEXT NOT NULL,
    "afterHash" TEXT NOT NULL,
    "requestMethod" TEXT,
    "requestPath" TEXT,
    "requestHash" TEXT,
    "keyHash" TEXT,
    "approvalId" TEXT,

    CONSTRAINT "AccountingAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountingControlPolicy_companyId_sequence_key" ON "AccountingControlPolicy"("companyId", "sequence");

-- CreateIndex
CREATE INDEX "AccountingControlContext_transactionId_idx" ON "AccountingControlContext"("transactionId");

-- CreateIndex
CREATE INDEX "AccountingJournalApproval_journalId_contentHash_idx" ON "AccountingJournalApproval"("journalId", "contentHash");

-- CreateIndex
CREATE INDEX "AccountingReversalRequest_originalJournalId_idx" ON "AccountingReversalRequest"("originalJournalId");

-- CreateIndex
CREATE INDEX "AccountingPeriodReopen_periodId_idx" ON "AccountingPeriodReopen"("periodId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingAuditEvent_sequence_key" ON "AccountingAuditEvent"("sequence");

-- CreateIndex
CREATE INDEX "AccountingAuditEvent_entityType_entityId_sequence_idx" ON "AccountingAuditEvent"("entityType", "entityId", "sequence");

-- CreateIndex
CREATE INDEX "AccountingAuditEvent_actorId_sequence_idx" ON "AccountingAuditEvent"("actorId", "sequence");

-- CreateIndex
CREATE INDEX "AccountingAuditEvent_module_sequence_idx" ON "AccountingAuditEvent"("module", "sequence");

-- AddForeignKey
ALTER TABLE "AccountingControlState" ADD CONSTRAINT "AccountingControlState_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingControlPolicy" ADD CONSTRAINT "AccountingControlPolicy_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingJournalApproval" ADD CONSTRAINT "AccountingJournalApproval_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingReversalRequest" ADD CONSTRAINT "AccountingReversalRequest_originalJournalId_fkey" FOREIGN KEY ("originalJournalId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingPeriodReopen" ADD CONSTRAINT "AccountingPeriodReopen_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;


-- AC15 additive controls, no seed, activation, backfill or financial posting.
CREATE FUNCTION ac_registry() RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$ SELECT '{"settings.read":["Admin","Accountant","Manager"],"settings.configure":["Admin"],"settings.draft":["Admin","Accountant"],"settings.edit":["Admin","Accountant"],"settings.approve":["Admin"],"settings.post":["Admin","Accountant"],"settings.reverse":["Admin"],"settings.void":["Admin"],"settings.allocate":["Admin","Accountant"],"settings.reconcile":["Admin","Accountant"],"settings.lock":["Admin"],"settings.reopen":["Admin"],"settings.opening":["Admin","Accountant"],"accounts.read":["Admin","Accountant","Manager"],"accounts.configure":["Admin","Accountant"],"accounts.draft":["Admin","Accountant"],"accounts.edit":["Admin","Accountant"],"accounts.approve":["Admin"],"accounts.post":["Admin","Accountant"],"accounts.reverse":["Admin"],"accounts.void":["Admin"],"accounts.allocate":["Admin","Accountant"],"accounts.reconcile":["Admin","Accountant"],"accounts.lock":["Admin"],"accounts.reopen":["Admin"],"accounts.opening":["Admin","Accountant"],"journals.read":["Admin","Accountant","Manager"],"journals.configure":["Admin"],"journals.draft":["Admin","Accountant"],"journals.edit":["Admin","Accountant"],"journals.approve":["Admin"],"journals.post":["Admin","Accountant"],"journals.reverse":["Admin"],"journals.void":["Admin"],"journals.allocate":["Admin","Accountant"],"journals.reconcile":["Admin","Accountant"],"journals.lock":["Admin"],"journals.reopen":["Admin"],"journals.opening":["Admin","Accountant"],"reports.read":["Admin","Accountant","Manager"],"reports.configure":["Admin"],"reports.draft":["Admin","Accountant"],"reports.edit":["Admin","Accountant"],"reports.approve":["Admin"],"reports.post":["Admin","Accountant"],"reports.reverse":["Admin"],"reports.void":["Admin"],"reports.allocate":["Admin","Accountant"],"reports.reconcile":["Admin","Accountant"],"reports.lock":["Admin"],"reports.reopen":["Admin"],"reports.opening":["Admin","Accountant"],"receivables.read":["Admin","Accountant","Manager"],"receivables.configure":["Admin"],"receivables.draft":["Admin","Accountant"],"receivables.edit":["Admin","Accountant"],"receivables.approve":["Admin"],"receivables.post":["Admin","Accountant"],"receivables.reverse":["Admin"],"receivables.void":["Admin"],"receivables.allocate":["Admin","Accountant"],"receivables.reconcile":["Admin","Accountant"],"receivables.lock":["Admin"],"receivables.reopen":["Admin"],"receivables.opening":["Admin","Accountant"],"payables.read":["Admin","Accountant","Manager"],"payables.configure":["Admin"],"payables.draft":["Admin","Accountant"],"payables.edit":["Admin","Accountant"],"payables.approve":["Admin"],"payables.post":["Admin","Accountant"],"payables.reverse":["Admin"],"payables.void":["Admin"],"payables.allocate":["Admin","Accountant"],"payables.reconcile":["Admin","Accountant"],"payables.lock":["Admin"],"payables.reopen":["Admin"],"payables.opening":["Admin","Accountant"],"cash-bank.read":["Admin","Accountant","Manager"],"cash-bank.configure":["Admin"],"cash-bank.draft":["Admin","Accountant"],"cash-bank.edit":["Admin","Accountant"],"cash-bank.approve":["Admin"],"cash-bank.post":["Admin","Accountant"],"cash-bank.reverse":["Admin"],"cash-bank.void":["Admin"],"cash-bank.allocate":["Admin","Accountant"],"cash-bank.reconcile":["Admin","Accountant"],"cash-bank.lock":["Admin"],"cash-bank.reopen":["Admin"],"cash-bank.opening":["Admin","Accountant"],"sales.read":["Admin","Accountant","Manager"],"sales.configure":["Admin"],"sales.draft":["Admin","Accountant"],"sales.edit":["Admin","Accountant"],"sales.approve":["Admin"],"sales.post":["Admin","Accountant"],"sales.reverse":["Admin"],"sales.void":["Admin"],"sales.allocate":["Admin","Accountant"],"sales.reconcile":["Admin","Accountant"],"sales.lock":["Admin"],"sales.reopen":["Admin"],"sales.opening":["Admin","Accountant"],"purchases.read":["Admin","Accountant","Manager"],"purchases.configure":["Admin"],"purchases.draft":["Admin","Accountant"],"purchases.edit":["Admin","Accountant"],"purchases.approve":["Admin"],"purchases.post":["Admin","Accountant"],"purchases.reverse":["Admin"],"purchases.void":["Admin"],"purchases.allocate":["Admin","Accountant"],"purchases.reconcile":["Admin","Accountant"],"purchases.lock":["Admin"],"purchases.reopen":["Admin"],"purchases.opening":["Admin","Accountant"],"inventory.read":["Admin","Accountant","Manager"],"inventory.configure":["Admin"],"inventory.draft":["Admin","Accountant"],"inventory.edit":["Admin","Accountant"],"inventory.approve":["Admin"],"inventory.post":["Admin","Accountant"],"inventory.reverse":["Admin"],"inventory.void":["Admin"],"inventory.allocate":["Admin","Accountant"],"inventory.reconcile":["Admin","Accountant"],"inventory.lock":["Admin"],"inventory.reopen":["Admin"],"inventory.opening":["Admin","Accountant"],"fixed-assets.read":["Admin","Accountant"],"fixed-assets.configure":["Admin"],"fixed-assets.draft":["Admin","Accountant"],"fixed-assets.edit":["Admin","Accountant"],"fixed-assets.approve":["Admin"],"fixed-assets.post":["Admin","Accountant"],"fixed-assets.reverse":["Admin"],"fixed-assets.void":["Admin"],"fixed-assets.allocate":["Admin","Accountant"],"fixed-assets.reconcile":["Admin","Accountant"],"fixed-assets.lock":["Admin"],"fixed-assets.reopen":["Admin"],"fixed-assets.opening":["Admin","Accountant"],"expenses-revenue.read":["Admin","Accountant"],"expenses-revenue.configure":["Admin"],"expenses-revenue.draft":["Admin","Accountant"],"expenses-revenue.edit":["Admin","Accountant"],"expenses-revenue.approve":["Admin"],"expenses-revenue.post":["Admin","Accountant"],"expenses-revenue.reverse":["Admin"],"expenses-revenue.void":["Admin"],"expenses-revenue.allocate":["Admin","Accountant"],"expenses-revenue.reconcile":["Admin","Accountant"],"expenses-revenue.lock":["Admin"],"expenses-revenue.reopen":["Admin"],"expenses-revenue.opening":["Admin","Accountant"],"tax-currencies.read":["Admin","Accountant"],"tax-currencies.configure":["Admin"],"tax-currencies.draft":["Admin","Accountant"],"tax-currencies.edit":["Admin","Accountant"],"tax-currencies.approve":["Admin"],"tax-currencies.post":["Admin","Accountant"],"tax-currencies.reverse":["Admin"],"tax-currencies.void":["Admin"],"tax-currencies.allocate":["Admin","Accountant"],"tax-currencies.reconcile":["Admin","Accountant"],"tax-currencies.lock":["Admin"],"tax-currencies.reopen":["Admin"],"tax-currencies.opening":["Admin","Accountant"],"financial-statements.read":["Admin","Accountant"],"financial-statements.configure":["Admin"],"financial-statements.draft":["Admin","Accountant"],"financial-statements.edit":["Admin","Accountant"],"financial-statements.approve":["Admin"],"financial-statements.post":["Admin","Accountant"],"financial-statements.reverse":["Admin"],"financial-statements.void":["Admin"],"financial-statements.allocate":["Admin","Accountant"],"financial-statements.reconcile":["Admin","Accountant"],"financial-statements.lock":["Admin"],"financial-statements.reopen":["Admin"],"financial-statements.opening":["Admin","Accountant"],"controls.read":["Admin","Accountant"],"controls.configure":["Admin"],"controls.draft":["Admin"],"controls.edit":["Admin"],"controls.approve":["Admin"],"controls.post":["Admin"],"controls.reverse":["Admin"],"controls.void":["Admin"],"controls.allocate":["Admin"],"controls.reconcile":["Admin"],"controls.lock":["Admin"],"controls.reopen":["Admin"],"controls.opening":["Admin"]}'::jsonb $$;
CREATE FUNCTION ac_table_module(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT '{"AccountingSettings":"settings","AccountingFiscalYear":"settings","AccountingPeriod":"settings","AccountingPolicyVersion":"settings","AccountingSettingsChange":"settings","LedgerAccount":"accounts","LedgerAccountReference":"accounts","LedgerAccountHistory":"accounts","JournalEntry":"journals","JournalLine":"journals","JournalNumberCounter":"journals","JournalSourceClaim":"journals","JournalEvent":"journals","ReceivableControl":"receivables","ReceivableDocument":"receivables","ReceivableAllocation":"receivables","ReceivableWorkflow":"receivables","ReceivableWorkflowEvent":"receivables","ReceivableAllocationBatch":"receivables","ReceivableAllocationEvent":"receivables","PayableControl":"payables","PayableDocument":"payables","PayableWorkflow":"payables","PayableWorkflowEvent":"payables","PayableAllocationBatch":"payables","PayableAllocationEvent":"payables","CashBankMapping":"cash-bank","CashMovement":"cash-bank","CashMovementEvent":"cash-bank","BankReconciliation":"cash-bank","BankStatementLine":"cash-bank","BankReconciliationMatch":"cash-bank","BankReconciliationEvent":"cash-bank","SalesAccountingSettings":"sales","SalesAccountingWorkflow":"sales","SalesAccountingEvent":"sales","PurchaseAccountingSettings":"purchases","PurchaseAccountingWorkflow":"purchases","PurchaseAccountingEvent":"purchases","InventoryAccountingSettings":"inventory","InventoryAccountingWorkflow":"inventory","InventoryMovement":"inventory","InventoryAccountingEvent":"inventory","InventoryStockEvent":"inventory","InventorySourceEvent":"inventory","FixedAssetCategory":"fixed-assets","FixedAsset":"fixed-assets","FixedAssetSchedule":"fixed-assets","FixedAssetWorkflow":"fixed-assets","FixedAssetEvent":"fixed-assets","ExpenseRevenueClass":"expenses-revenue","ExpenseRevenueDocument":"expenses-revenue","ExpenseRevenueSchedule":"expenses-revenue","ExpenseRevenueWorkflow":"expenses-revenue","ExpenseRevenueSettlementClaim":"expenses-revenue","ExpenseRevenueEvent":"expenses-revenue","TaxCurrencySettings":"tax-currencies","CurrencyDefinition":"tax-currencies","ExchangeRate":"tax-currencies","TaxCode":"tax-currencies","TaxRate":"tax-currencies","TaxCurrencyDocument":"tax-currencies","TaxCurrencyWorkflow":"tax-currencies","TaxCurrencySettlementClaim":"tax-currencies","TaxCurrencyEvent":"tax-currencies","FinancialStatementSettings":"financial-statements","FinancialCashClassification":"financial-statements","FinancialPeriodClose":"financial-statements","FinancialStatementEvent":"financial-statements","AccountingControlPolicy":"controls","AccountingJournalApproval":"controls","AccountingPeriodReopen":"controls","AccountingReversalRequest":"controls","User":"controls"}'::jsonb->>t $$;
CREATE UNIQUE INDEX ac_live_approval ON "AccountingJournalApproval"("journalId","contentHash",kind) WHERE status='approved';
CREATE FUNCTION ac_active() RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM "AccountingControlPolicy" WHERE status='active') $$;
CREATE FUNCTION ac_permitted(actor_id TEXT,permission TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM "User" u WHERE u.id=actor_id AND u.status='Active' AND ac_registry()->permission ? u.role::text AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce((SELECT denials FROM "AccountingControlPolicy" WHERE status='active' ORDER BY sequence DESC LIMIT 1),'[]'::jsonb)) d WHERE d->>'role'=u.role::text AND d->>'permission'=permission))
$$;
CREATE FUNCTION ac_require(actor_id TEXT,permission TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF NOT ac_permitted(actor_id,permission) THEN RAISE EXCEPTION 'Accounting control permission denied: %',permission USING ERRCODE='42501';END IF;END $$;
CREATE FUNCTION ac_ticket() RETURNS "AccountingControlContext" LANGUAGE sql STABLE AS $$
 SELECT c FROM "AccountingControlContext" c WHERE c.id=current_setting('alnawaa.accounting_ticket',true) AND c."transactionId"=txid_current()::text AND c."backendPid"=pg_backend_pid()
$$;
CREATE FUNCTION ac_context(actor_id TEXT,module_name TEXT,action_name TEXT,reason_text TEXT,meta JSONB,operation_id TEXT DEFAULT NULL) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE u "User";c "AccountingControlContext";ticket_id TEXT:=gen_random_uuid()::text;old "AccountingControlContext";
BEGIN
 IF module_name<>'operational' OR coalesce(meta->>'path','') ~ '^/api/users(/|$)' THEN PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';END IF;SELECT * INTO u FROM "User" WHERE id=actor_id;old:=ac_ticket();
 IF old.id IS NOT NULL AND old."actorId"<>actor_id THEN RAISE EXCEPTION 'Accounting control permission denied: Actor changed inside transaction' USING ERRCODE='42501';END IF;
 IF ac_active() OR module_name='controls' THEN
  IF module_name='operational' THEN IF u.status IS DISTINCT FROM 'Active' THEN RAISE EXCEPTION 'Accounting control permission denied: Active actor required' USING ERRCODE='42501';END IF;
  ELSE PERFORM ac_require(actor_id,module_name||'.'||action_name);END IF;
  IF meta->>'rootPermission' IS NOT NULL THEN PERFORM ac_require(actor_id,meta->>'rootPermission');END IF;
 END IF;
 INSERT INTO "AccountingControlContext"(id,"transactionId","backendPid","actorId","actorName","actorVerified","actorRole","policySequence",module,action,reason,"rootPermission","operationId","requestMethod","requestPath","requestHash","keyHash") VALUES(ticket_id,txid_current()::text,pg_backend_pid(),actor_id,coalesce(u.name,meta->>'actorName','Unverified actor'),coalesce(u.status='Active',false),u.role::text,coalesce((SELECT max(sequence) FROM "AccountingControlPolicy" WHERE status='active'),0),module_name,action_name,left(coalesce(nullif(btrim(reason_text),''),'Accounting operation: '||module_name||'.'||action_name),2000),meta->>'rootPermission',operation_id,meta->>'method',meta->>'path',meta->>'requestHash',meta->>'keyHash');
 PERFORM set_config('alnawaa.accounting_ticket',ticket_id,true);RETURN ticket_id;
END $$;
CREATE FUNCTION ac_request(actor_id TEXT,meta JSONB) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";
BEGIN c:=ac_ticket();IF c.id IS NOT NULL THEN IF c."actorId"<>actor_id THEN RAISE EXCEPTION 'Accounting control permission denied: Request actor mismatch' USING ERRCODE='42501';END IF;RETURN c.id;END IF;
 RETURN ac_context(actor_id,'operational','write','Authenticated application request',meta);
END $$;
CREATE FUNCTION ac_access(actor_id TEXT,permission TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT NOT ac_active() OR ac_permitted(actor_id,permission) $$;
CREATE FUNCTION ac_audit_capture() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE before_row JSONB;after_row JSONB;r JSONB;ctx "AccountingControlContext";actor_id TEXT;actor_name TEXT;verified BOOLEAN;entity_id TEXT;refs JSONB;module_name TEXT;why TEXT;
BEGIN
 IF TG_TABLE_SCHEMA IS DISTINCT FROM current_schema() OR ac_table_module(TG_TABLE_NAME) IS NULL THEN RAISE EXCEPTION 'Accounting control: Untrusted audit source relation' USING ERRCODE='42501';END IF;
 before_row:=CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END;after_row:=CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END;r:=coalesce(after_row,before_row);ctx:=ac_ticket();module_name:=ac_table_module(TG_TABLE_NAME);
 IF TG_TABLE_NAME='User' THEN
  IF NOT ac_active() OR (TG_OP='UPDATE' AND before_row->'role'=after_row->'role' AND before_row->'status'=after_row->'status') THEN RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;END IF;
  SELECT jsonb_object_agg(k,before_row->k) INTO before_row FROM unnest(ARRAY['id','name','role','status']) k WHERE before_row IS NOT NULL;
  SELECT jsonb_object_agg(k,after_row->k) INTO after_row FROM unnest(ARRAY['id','name','role','status']) k WHERE after_row IS NOT NULL;
 END IF;
 actor_id:=coalesce(ctx."actorId",r->>'updatedById',r->>'actorId',r->>'createdById',r->>'authorId',r->>'configuredById',r->>'approvedById',r->>'allocatedById',r->>'matchedById');actor_name:=coalesce(ctx."actorName",r->>'updatedByName',r->>'actorName',r->>'createdByName',r->>'authorName',r->>'configuredByName',r->>'approvedByName',r->>'allocatedByName',r->>'matchedByName');
 verified:=ctx.id IS NOT NULL AND ctx."actorVerified";
 entity_id:=coalesce(r->>'id',r->>'companyId',r->>'fiscalYearId',r->>'reference',r->>'code',md5(r::text));
 why:=coalesce(ctx.reason,r->>'reversalReason',r->>'voidReason',r->>'approvalReason',r->>'lockReason',r->>'changeReason',r->>'reason',r->>'evidence',r->>'description','Database-recorded accounting change');
 SELECT coalesce(jsonb_object_agg(k,r->k),'{}'::jsonb) INTO refs FROM unnest(ARRAY['journalEntryId','journalId','originalJournalId','reversalJournalId','documentId','workflowId','accountId','periodId','fiscalYearId','mappingId','originalMovementId','sourceReference']) k WHERE r->k IS NOT NULL;
 refs:=refs||jsonb_build_object('contextId',ctx.id,'rootPermission',ctx."rootPermission",'operationId',ctx."operationId",'actorRole',ctx."actorRole",'policySequence',ctx."policySequence");
 INSERT INTO "AccountingAuditEvent"(id,"transactionId",module,permission,"entityType","entityId",action,"actorId","actorName","actorVerified",reason,"sourceType","sourceId","references","beforeData","afterData","beforeHash","afterHash","requestMethod","requestPath","requestHash","keyHash","approvalId") VALUES(gen_random_uuid()::text,txid_current()::text,module_name,CASE WHEN ctx.id IS NOT NULL THEN ctx.module||'.'||ctx.action END,TG_TABLE_NAME,entity_id,lower(TG_OP),actor_id,actor_name,verified,left(why,2000),r->>'sourceType',r->>'sourceId',refs,before_row,after_row,encode(sha256(convert_to(coalesce(before_row::text,'null'),'UTF8')),'hex'),encode(sha256(convert_to(coalesce(after_row::text,'null'),'UTF8')),'hex'),ctx."requestMethod",ctx."requestPath",ctx."requestHash",ctx."keyHash",ctx."approvalId");
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE FUNCTION ac_audit_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF pg_trigger_depth()<2 OR current_user IS DISTINCT FROM (SELECT pg_catalog.pg_get_userbyid(relowner) FROM pg_catalog.pg_class WHERE oid=TG_RELID) THEN RAISE EXCEPTION 'Accounting control: Only database audit capture may append audit events' USING ERRCODE='42501';END IF;RETURN NEW;END $$;
CREATE TRIGGER ac_audit_insert BEFORE INSERT ON "AccountingAuditEvent" FOR EACH ROW EXECUTE FUNCTION ac_audit_insert();
CREATE TRIGGER ac_audit_immutable BEFORE UPDATE OR DELETE ON "AccountingAuditEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER ac_context_immutable BEFORE UPDATE OR DELETE ON "AccountingControlContext" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER ac_state_no_delete BEFORE DELETE ON "AccountingControlState" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
DO $$ DECLARE t TEXT;BEGIN
 FOR t IN SELECT jsonb_object_keys((SELECT jsonb_object_agg(x,ac_table_module(x)) FROM unnest(ARRAY['AccountingSettings','AccountingFiscalYear','AccountingPeriod','AccountingPolicyVersion','AccountingSettingsChange','LedgerAccount','LedgerAccountReference','LedgerAccountHistory','JournalEntry','JournalLine','JournalNumberCounter','JournalSourceClaim','JournalEvent','ReceivableControl','ReceivableDocument','ReceivableAllocation','ReceivableWorkflow','ReceivableWorkflowEvent','ReceivableAllocationBatch','ReceivableAllocationEvent','PayableControl','PayableDocument','PayableWorkflow','PayableWorkflowEvent','PayableAllocationBatch','PayableAllocationEvent','CashBankMapping','CashMovement','CashMovementEvent','BankReconciliation','BankStatementLine','BankReconciliationMatch','BankReconciliationEvent','SalesAccountingSettings','SalesAccountingWorkflow','SalesAccountingEvent','PurchaseAccountingSettings','PurchaseAccountingWorkflow','PurchaseAccountingEvent','InventoryAccountingSettings','InventoryAccountingWorkflow','InventoryMovement','InventoryAccountingEvent','InventoryStockEvent','InventorySourceEvent','FixedAssetCategory','FixedAsset','FixedAssetSchedule','FixedAssetWorkflow','FixedAssetEvent','ExpenseRevenueClass','ExpenseRevenueDocument','ExpenseRevenueSchedule','ExpenseRevenueWorkflow','ExpenseRevenueSettlementClaim','ExpenseRevenueEvent','TaxCurrencySettings','CurrencyDefinition','ExchangeRate','TaxCode','TaxRate','TaxCurrencyDocument','TaxCurrencyWorkflow','TaxCurrencySettlementClaim','TaxCurrencyEvent','FinancialStatementSettings','FinancialCashClassification','FinancialPeriodClose','FinancialStatementEvent','AccountingControlPolicy','AccountingJournalApproval','AccountingPeriodReopen','AccountingReversalRequest','User']) x)) LOOP
 EXECUTE format('CREATE TRIGGER zz_ac_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION ac_audit_capture()',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['AccountingAuditEvent','AccountingControlContext','AccountingControlState','AccountingControlPolicy','AccountingJournalApproval','AccountingPeriodReopen','AccountingReversalRequest'] LOOP EXECUTE format('CREATE TRIGGER ac_no_truncate BEFORE TRUNCATE ON %I EXECUTE FUNCTION accounting_immutable()',t);END LOOP;
END $$;
REVOKE ALL ON "AccountingControlContext" FROM PUBLIC;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON "AccountingAuditEvent" FROM PUBLIC;
DO $$ DECLARE f RECORD;namespace TEXT:=current_schema();BEGIN
 FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=namespace AND p.proname IN ('ac_ticket','ac_context','ac_request','ac_audit_capture','ac_audit_insert','ac_permitted','ac_require','ac_access') LOOP EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER SET search_path TO %I,pg_catalog,pg_temp',f.signature,namespace);END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION ac_ticket(),ac_context(TEXT,TEXT,TEXT,TEXT,JSONB,TEXT),ac_request(TEXT,JSONB) FROM PUBLIC;
CREATE FUNCTION ac_state_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='UPDATE' AND (NEW."companyId"<>OLD."companyId" OR NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'Accounting control: Invalid security revision' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
CREATE TRIGGER ac_state_guard BEFORE UPDATE ON "AccountingControlState" FOR EACH ROW EXECUTE FUNCTION ac_state_guard();
CREATE FUNCTION ac_journal_snapshot(journal_id TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('journal',to_jsonb(j),'lines',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'lineNumber',l."lineNumber",'accountId',l."accountId",'debit',l.debit::text,'credit',l.credit::text,'narration',l.narration,'account',jsonb_build_object('code',a.code,'name',a.name,'type',a.type,'active',a.active,'isPosting',a."isPosting",'revision',a.revision)) ORDER BY l."lineNumber",l.id),'[]'::jsonb) FROM "JournalLine" l JOIN "LedgerAccount" a ON a.id=l."accountId" WHERE l."journalEntryId"=j.id),'period',(SELECT jsonb_build_object('id',p.id,'status',p.status,'reopenCycle',(SELECT count(*) FROM "AccountingPeriodReopen" r WHERE r."periodId"=p.id AND status='applied')) FROM "AccountingPeriod" p WHERE j."postingDate" BETWEEN p."startDate" AND p."endDate"),'policySequence',coalesce((SELECT max(sequence) FROM "AccountingControlPolicy" WHERE status='active'),0)) FROM "JournalEntry" j WHERE j.id=journal_id
$$;
CREATE FUNCTION ac_is_opening(journal_id TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM "JournalEntry" WHERE id=journal_id AND "sourceType" IN ('opening-balance','accounting-opening')) OR EXISTS(SELECT 1 FROM "AccountingJournalApproval" WHERE "journalId"=journal_id AND kind='opening')
$$;
CREATE FUNCTION ac_owner(journal_id TEXT) RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM "InventoryAccountingWorkflow" WHERE status='posted' AND "journalEntryId"=journal_id) OR EXISTS(SELECT 1 FROM "InventoryMovement" WHERE "journalEntryId"=journal_id) THEN RETURN 'inventory';END IF;
 IF EXISTS(SELECT 1 FROM "FixedAssetWorkflow" WHERE status='posted' AND journal_id IN ("journalEntryId","reversalJournalId")) THEN RETURN 'fixed-assets';END IF;
 IF EXISTS(SELECT 1 FROM "ExpenseRevenueWorkflow" WHERE status='posted' AND kind<>'adopt' AND journal_id IN ("journalEntryId","reversalJournalId")) THEN RETURN 'expenses-revenue';END IF;
 IF EXISTS(SELECT 1 FROM "TaxCurrencyWorkflow" WHERE status='posted' AND journal_id IN ("journalEntryId","reversalJournalId")) THEN RETURN 'tax-currencies';END IF;
 IF EXISTS(SELECT 1 FROM "SalesAccountingWorkflow" WHERE status='posted' AND journal_id IN ("journalEntryId","discountJournalEntryId")) THEN RETURN 'sales';END IF;
 IF EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE status='posted' AND journal_id IN ("journalEntryId","discountJournalEntryId")) THEN RETURN 'purchases';END IF;
 IF EXISTS(SELECT 1 FROM "ReceivableDocument" WHERE "journalEntryId"=journal_id) THEN RETURN 'receivables';END IF;
 IF EXISTS(SELECT 1 FROM "PayableDocument" WHERE "journalEntryId"=journal_id) THEN RETURN 'payables';END IF;
 IF EXISTS(SELECT 1 FROM "CashMovement" WHERE status='posted' AND "journalEntryId"=journal_id) THEN RETURN 'cash-bank';END IF;
 RETURN NULL;
END $$;
CREATE FUNCTION ac_control_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ctx "AccountingControlContext";current_policy "AccountingControlPolicy";r JSONB;oldrow JSONB;newrow JSONB;header "JournalEntry";snap JSONB;expected_hash TEXT;count_admins INTEGER;
BEGIN
 PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';ctx:=ac_ticket();
 IF ctx.id IS NULL OR ctx.module<>'controls' THEN RAISE EXCEPTION 'Accounting control permission denied: Trusted control context required' USING ERRCODE='42501';END IF;
 PERFORM ac_require(ctx."actorId",'controls.'||ctx.action);newrow:=to_jsonb(NEW);
 IF TG_TABLE_NAME='AccountingControlPolicy' THEN
  IF TG_OP='INSERT' THEN
   PERFORM ac_require(ctx."actorId",'controls.configure');
   IF NEW.status<>'draft' OR NEW.sequence IS NOT NULL OR NEW."createdById"<>ctx."actorId" OR NEW."updatedById"<>ctx."actorId" OR NEW."createdByName"<>ctx."actorName" OR NEW."updatedByName"<>ctx."actorName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: New unapproved policy draft required' USING ERRCODE='23514';END IF;
   INSERT INTO "AccountingControlState"("companyId",revision) VALUES('default',0) ON CONFLICT DO NOTHING;
   IF jsonb_typeof(NEW.denials) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.denials)>500 THEN RAISE EXCEPTION 'Accounting control: Explicit bounded denial array required' USING ERRCODE='23514';END IF;
   FOR r IN SELECT * FROM jsonb_array_elements(NEW.denials) LOOP
    IF r-ARRAY['role','permission']<>'{}'::jsonb OR r->>'role' IS NULL OR r->>'role' NOT IN ('Admin','Accountant','Manager','Pharmacist','Sales') OR r->>'permission' IS NULL OR NOT(ac_registry() ? (r->>'permission')) OR (r->>'role'='Admin' AND r->>'permission' LIKE 'controls.%') THEN RAISE EXCEPTION 'Accounting control: Invalid policy or protected control administration' USING ERRCODE='23514';END IF;
   END LOOP;
   IF (SELECT count(DISTINCT x::text) FROM jsonb_array_elements(NEW.denials) x)<>jsonb_array_length(NEW.denials) THEN RAISE EXCEPTION 'Accounting control: Duplicate denial' USING ERRCODE='23514';END IF;
  ELSE
   IF to_jsonb(NEW)-ARRAY['status','sequence','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','sequence','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','voidReason'] OR OLD.status<>'draft' OR NEW."updatedById"<>ctx."actorId" OR NEW."updatedByName"<>ctx."actorName" THEN RAISE EXCEPTION 'Accounting control: Policy history is immutable' USING ERRCODE='23514';END IF;
   IF NEW.status='active' THEN
    PERFORM ac_require(ctx."actorId",'controls.approve');PERFORM ac_require(OLD."createdById",'controls.configure');
    SELECT count(*) INTO count_admins FROM "User" WHERE role='Admin' AND status='Active';
    IF count_admins<2 OR ctx."actorId"=OLD."createdById" OR NEW."approvedById" IS DISTINCT FROM ctx."actorId" OR NEW."approvedByName" IS DISTINCT FROM ctx."actorName" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Independent active Admin activation and reason required' USING ERRCODE='23514';END IF;
    SELECT coalesce(max(sequence),0)+1 INTO NEW.sequence FROM "AccountingControlPolicy" WHERE status='active';NEW."approvedAt":=CURRENT_TIMESTAMP;
   ELSIF NEW.status='voided' THEN
    IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 OR NEW.sequence IS NOT NULL OR ROW(NEW."approvedById",NEW."approvedByName",NEW."approvedAt",NEW."approvalReason") IS DISTINCT FROM ROW(OLD."approvedById",OLD."approvedByName",OLD."approvedAt",OLD."approvalReason") THEN RAISE EXCEPTION 'Accounting control: Void only unactivated proposals with reason' USING ERRCODE='23514';END IF;
   ELSE RAISE EXCEPTION 'Accounting control: Invalid policy transition' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
  END IF;
  IF NEW."companyId"<>'default' OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Accounting control: Valid company policy evidence required' USING ERRCODE='23514';END IF;
  NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
 ELSIF TG_TABLE_NAME='AccountingJournalApproval' THEN
  SELECT * INTO header FROM "JournalEntry" WHERE id=NEW."journalId" FOR UPDATE;
  IF header.id IS NULL OR header.status<>'draft' THEN RAISE EXCEPTION 'Accounting control: Approve or void approval only for a draft journal' USING ERRCODE='23514';END IF;
  IF TG_OP='INSERT' THEN
   PERFORM ac_require(ctx."actorId",'journals.approve');IF NEW.kind='opening' THEN PERFORM ac_require(ctx."actorId",'journals.opening');END IF;
   PERFORM accounting_assert_posting_date(header."postingDate");PERFORM accounting_lock_chart();PERFORM accounting_check_journal_balance(header.id);
   snap:=ac_journal_snapshot(header.id);expected_hash:=encode(sha256(convert_to(snap::text,'UTF8')),'hex');
   IF NEW.kind NOT IN ('manual','opening') OR (ac_is_opening(header.id) AND NEW.kind<>'opening') OR NEW.status<>'approved' OR NEW.snapshot IS DISTINCT FROM snap OR NEW."contentHash"<>expected_hash OR NEW."createdById"<>ctx."actorId" OR NEW."createdByName"<>ctx."actorName" OR ctx."actorId" IN (header."createdById",header."updatedById") OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 OR NEW."voidedAt" IS NOT NULL OR NEW."voidedById" IS NOT NULL OR NEW."voidedByName" IS NOT NULL OR NEW."voidReason" IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Independent exact draft approval required' USING ERRCODE='23514';END IF;
  ELSE
   PERFORM ac_require(ctx."actorId",'journals.approve');
   IF to_jsonb(NEW)-ARRAY['status','voidedById','voidedByName','voidedAt','voidReason'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','voidedById','voidedByName','voidedAt','voidReason'] OR OLD.status<>'approved' OR NEW.status<>'voided' OR NEW."voidedById" IS DISTINCT FROM ctx."actorId" OR NEW."voidedByName" IS DISTINCT FROM ctx."actorName" OR length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Accounting control: Approval history immutable except controlled unposted void' USING ERRCODE='23514';END IF;NEW."voidedAt":=CURRENT_TIMESTAMP;
  END IF;RETURN NEW;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER ac_policy_guard BEFORE INSERT OR UPDATE ON "AccountingControlPolicy" FOR EACH ROW EXECUTE FUNCTION ac_control_guard();
CREATE TRIGGER ac_approval_guard BEFORE INSERT OR UPDATE ON "AccountingJournalApproval" FOR EACH ROW EXECUTE FUNCTION ac_control_guard();
CREATE TRIGGER ac_policy_no_delete BEFORE DELETE ON "AccountingControlPolicy" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER ac_approval_no_delete BEFORE DELETE ON "AccountingJournalApproval" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

-- Additional checks apply after independently approved activation. Existing domain
-- invariants remain authoritative both before and after activation.
CREATE FUNCTION ac_write_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";r JSONB:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;o JSONB:=CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) ELSE '{}'::jsonb END;m TEXT:=ac_table_module(TG_TABLE_NAME);cap TEXT;state TEXT:=r->>'status';j "JournalEntry";owner_module TEXT;linked_journal TEXT;
BEGIN
 IF NOT ac_active() THEN RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;END IF;
 IF TG_TABLE_NAME='User' AND TG_OP='UPDATE' AND (r->>'role',r->>'status') IS NOT DISTINCT FROM (o->>'role',o->>'status') THEN RETURN NEW;END IF;
 c:=ac_ticket();IF c.id IS NULL THEN RAISE EXCEPTION 'Accounting control permission denied: Trusted transaction context required' USING ERRCODE='42501';END IF;
 IF c.module<>'operational' THEN PERFORM ac_require(c."actorId",c.module||'.'||c.action);END IF;IF c."rootPermission" IS NOT NULL THEN PERFORM ac_require(c."actorId",c."rootPermission");END IF;
 IF TG_TABLE_NAME='User' THEN
  IF TG_OP='UPDATE' AND (r->>'role',r->>'status') IS NOT DISTINCT FROM (o->>'role',o->>'status') THEN RETURN NEW;END IF;
  IF c.module<>'operational' OR coalesce(c."requestPath",'') !~ '^/api/users(/|$)' OR NOT EXISTS(SELECT 1 FROM "User" WHERE id=c."actorId" AND role='Admin' AND status='Active') THEN RAISE EXCEPTION 'Accounting control permission denied: Role changes require authenticated administrator' USING ERRCODE='42501';END IF;
  PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';
  IF TG_OP<>'INSERT' AND o->>'role'='Admin' AND o->>'status'='Active' AND (TG_OP='DELETE' OR r->>'role'<>'Admin' OR r->>'status'<>'Active') AND (SELECT count(*) FROM "User" WHERE role='Admin' AND status='Active' AND id<>o->>'id')<2 THEN RAISE EXCEPTION 'Accounting control: Maintain two active administrators for independent approvals' USING ERRCODE='23514';END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
 END IF;
 IF TG_TABLE_NAME IN ('JournalEntry','JournalLine') THEN
  IF TG_TABLE_NAME='JournalLine' THEN SELECT * INTO j FROM "JournalEntry" WHERE id=r->>'journalEntryId';ELSE j:=jsonb_populate_record(NULL::"JournalEntry",r);END IF;
  IF c."postingJournalId"=j.id THEN
   IF TG_TABLE_NAME='JournalLine' AND (TG_OP<>'UPDATE' OR r-ARRAY['accountSnapshot'] IS DISTINCT FROM o-ARRAY['accountSnapshot']) THEN RAISE EXCEPTION 'Accounting control: Posting may only refresh account snapshots' USING ERRCODE='23514';END IF;
   IF TG_TABLE_NAME='JournalEntry' AND TG_OP='UPDATE' AND r-ARRAY['revision','updatedAt','updatedById','updatedByName','status','postedById','postedByName','postedAt','periodId','fiscalYearId','policyVersionId','sequence','journalNumber','sourceType','sourceId','sourceSnapshot'] IS DISTINCT FROM o-ARRAY['revision','updatedAt','updatedById','updatedByName','status','postedById','postedByName','postedAt','periodId','fiscalYearId','policyVersionId','sequence','journalNumber','sourceType','sourceId','sourceSnapshot'] THEN RAISE EXCEPTION 'Accounting control: Approved journal content changed' USING ERRCODE='23514';END IF;
  ELSE
   IF TG_TABLE_NAME='JournalEntry' THEN NEW."updatedById":=c."actorId";NEW."updatedByName":=c."actorName";IF TG_OP='INSERT' AND (NEW."createdById"<>c."actorId" OR NEW."createdByName"<>c."actorName") THEN RAISE EXCEPTION 'Accounting control: Journal author must match actor' USING ERRCODE='23514';END IF;END IF;
   IF TG_TABLE_NAME='JournalEntry' AND state='posted' THEN RAISE EXCEPTION 'Accounting control: Use controlled journal posting service' USING ERRCODE='23514';END IF;
   IF c.module='journals' THEN
    PERFORM ac_require(c."actorId",'journals.'||CASE WHEN TG_OP='INSERT' THEN 'draft' ELSE 'edit' END);
    IF j."originalJournalId" IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Manual reversals require approved request' USING ERRCODE='23514';END IF;
    IF ac_owner(j.id) IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Managed journals require their source workflow' USING ERRCODE='23514';END IF;
   ELSIF c.module='controls' THEN
    IF c.action<>'reverse' OR c."operationId" IS NULL OR j."originalJournalId" IS NULL THEN RAISE EXCEPTION 'Accounting control: Invalid correction context' USING ERRCODE='23514';END IF;
   ELSIF c.action NOT IN ('post','reverse','void') OR (c.action='void' AND j."originalJournalId" IS NULL) THEN RAISE EXCEPTION 'Accounting control permission denied: Source journal requires posting workflow' USING ERRCODE='42501';END IF;
   IF ac_is_opening(j.id) THEN PERFORM ac_require(c."actorId",'journals.opening');END IF;
  END IF;
 ELSIF m<>c.module THEN
  -- Domain triggers create dependent journal references, events and subledger
  -- links. Direct cross-module mutations have no such trigger nesting.
  IF pg_trigger_depth()=1 THEN
   IF NOT ((m='receivables' AND c.module='sales') OR (m='payables' AND c.module='purchases')) OR c.action NOT IN ('post','reverse') OR c."operationId" IS NULL THEN RAISE EXCEPTION 'Accounting control permission denied: Wrong module context' USING ERRCODE='42501';END IF;
   PERFORM ac_require(c."actorId",m||'.'||c.action);
   IF TG_TABLE_NAME IN ('ReceivableDocument','PayableDocument') THEN linked_journal:=r->>'journalEntryId';
   ELSIF TG_TABLE_NAME IN ('ReceivableAllocationBatch','PayableAllocationBatch','ReceivableAllocationEvent','PayableAllocationEvent') THEN
    PERFORM ac_require(c."actorId",m||'.allocate');
    IF m='receivables' THEN SELECT "journalEntryId" INTO linked_journal FROM "ReceivableDocument" WHERE id=r->>'creditId';ELSE SELECT "journalEntryId" INTO linked_journal FROM "PayableDocument" WHERE id=r->>'creditId';END IF;
   ELSIF TG_TABLE_NAME IN ('ReceivableControl','PayableControl') AND TG_OP='UPDATE' AND r-ARRAY['revision'] IS NOT DISTINCT FROM o-ARRAY['revision'] THEN
    PERFORM ac_require(c."actorId",m||'.allocate');
    IF m='receivables' THEN IF NOT EXISTS(SELECT 1 FROM "SalesAccountingWorkflow" WHERE id=c."operationId" AND status IN ('approved','posted')) THEN RAISE EXCEPTION 'Accounting control: Source workflow required' USING ERRCODE='23514';END IF;
    ELSE IF NOT EXISTS(SELECT 1 FROM "PurchaseAccountingWorkflow" WHERE id=c."operationId" AND status IN ('approved','posted')) THEN RAISE EXCEPTION 'Accounting control: Source workflow required' USING ERRCODE='23514';END IF;END IF;
   ELSE RAISE EXCEPTION 'Accounting control permission denied: Unsupported cross-module mutation' USING ERRCODE='42501';END IF;
   IF linked_journal IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "JournalEntry" WHERE id=linked_journal AND status='posted' AND "sourceSnapshot"->>CASE WHEN m='receivables' THEN 'salesWorkflowId' ELSE 'purchaseWorkflowId' END=c."operationId") THEN RAISE EXCEPTION 'Accounting control: Matching source workflow journal required' USING ERRCODE='23514';END IF;
  END IF;
 ELSE
  cap:=CASE
   WHEN TG_TABLE_NAME IN ('AccountingSettings','AccountingFiscalYear','AccountingPolicyVersion','LedgerAccount','ReceivableControl','PayableControl','CashBankMapping','SalesAccountingSettings','PurchaseAccountingSettings','InventoryAccountingSettings','FixedAssetCategory','ExpenseRevenueClass','TaxCurrencySettings','CurrencyDefinition','ExchangeRate','TaxCode','TaxRate','FinancialStatementSettings') THEN 'configure'
   WHEN TG_TABLE_NAME='AccountingPeriod' THEN CASE WHEN TG_OP='INSERT' THEN 'configure' WHEN state='locked' THEN 'lock' ELSE 'reopen' END
   WHEN TG_TABLE_NAME IN ('ReceivableAllocation','ReceivableAllocationBatch','ReceivableAllocationEvent','PayableAllocationBatch','PayableAllocationEvent') THEN 'allocate'
   WHEN TG_TABLE_NAME='BankReconciliation' THEN 'reconcile'
   WHEN TG_TABLE_NAME LIKE '%Workflow' OR TG_TABLE_NAME IN ('CashMovement','FinancialCashClassification','FinancialPeriodClose') THEN CASE WHEN TG_OP='INSERT' THEN 'draft' WHEN state='approved' AND o->>'status'='draft' THEN 'approve' WHEN state IN ('posted','sealed') AND state IS DISTINCT FROM o->>'status' THEN CASE WHEN state='sealed' THEN 'lock' ELSE 'post' END WHEN state='voided' THEN 'void' WHEN state='reversed' THEN 'reverse' ELSE c.action END
   ELSE c.action END;
  IF TG_OP='UPDATE' AND r-ARRAY['revision','lockVersion'] IS NOT DISTINCT FROM o-ARRAY['revision','lockVersion'] THEN cap:=c.action;END IF;
  PERFORM ac_require(c."actorId",m||'.'||cap);
  IF r ? 'updatedById' AND r->>'updatedById' IS DISTINCT FROM c."actorId" THEN RAISE EXCEPTION 'Accounting control: Update actor must match authenticated actor' USING ERRCODE='23514';END IF;
  IF TG_OP='INSERT' AND r ? 'createdById' AND r->>'createdById' IS DISTINCT FROM c."actorId" THEN RAISE EXCEPTION 'Accounting control: Create actor must match authenticated actor' USING ERRCODE='23514';END IF;
  IF cap='approve' AND r ? 'approvedById' AND (c."actorId" IN (r->>'createdById',o->>'updatedById') OR r->>'approvedById' IS DISTINCT FROM c."actorId") THEN RAISE EXCEPTION 'Accounting control: Independent approval required' USING ERRCODE='23514';END IF;
  IF cap IN ('post','lock') AND r->>'approvedById'=c."actorId" THEN RAISE EXCEPTION 'Accounting control: Approver cannot execute own approval' USING ERRCODE='23514';END IF;
  IF TG_TABLE_NAME IN ('ReceivableWorkflow','PayableWorkflow') AND r->>'kind'='payment' AND EXISTS(SELECT 1 FROM "CashBankMapping" WHERE "ledgerAccountId"=r->>'counterAccountId') THEN PERFORM ac_require(c."actorId",'cash-bank.'||c.action);END IF;
  IF m='inventory' AND r->>'kind'='opening' THEN PERFORM ac_require(c."actorId",'inventory.opening');END IF;
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
DO $$DECLARE t TEXT;BEGIN FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relkind='r' AND ac_table_module(c.relname) IS NOT NULL AND c.relname NOT IN ('AccountingControlPolicy','AccountingJournalApproval','AccountingReversalRequest','AccountingPeriodReopen') LOOP EXECUTE format('CREATE TRIGGER z_ac_write BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION ac_write_guard()',t);END LOOP;END $$;

ALTER FUNCTION accounting_post_journal(TEXT,INTEGER,TEXT,TEXT) RENAME TO accounting_post_journal_ac03;
REVOKE EXECUTE ON FUNCTION accounting_post_journal_ac03(TEXT,INTEGER,TEXT,TEXT) FROM PUBLIC;
CREATE FUNCTION accounting_post_journal(journal_id TEXT,expected_revision INTEGER,actor_id TEXT,actor_name TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE j "JournalEntry";c "AccountingControlContext";permit "AccountingControlContext";a "AccountingJournalApproval";req "AccountingReversalRequest";h TEXT;result TEXT;owner_module TEXT;
BEGIN
 IF NOT ac_active() THEN RETURN accounting_post_journal_ac03(journal_id,expected_revision,actor_id,actor_name);END IF;
 PERFORM er_lock();c:=ac_ticket();IF c.id IS NULL OR c."actorId"<>actor_id OR c."actorName"<>actor_name THEN RAISE EXCEPTION 'Accounting control permission denied: Posting actor context required' USING ERRCODE='42501';END IF;
 PERFORM ac_require(actor_id,c.module||'.'||c.action);IF c."rootPermission" IS NOT NULL THEN PERFORM ac_require(actor_id,c."rootPermission");END IF;
 SELECT * INTO j FROM "JournalEntry" WHERE id=journal_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "JournalLine" l JOIN "CashBankMapping" m ON m."ledgerAccountId"=l."accountId" WHERE l."journalEntryId"=j.id) THEN PERFORM ac_require(actor_id,'cash-bank.'||CASE WHEN j."originalJournalId" IS NULL THEN 'post' ELSE 'reverse' END);IF c.action='void' THEN PERFORM ac_require(actor_id,'cash-bank.void');END IF;END IF;
 PERFORM accounting_assert_posting_date(j."postingDate");PERFORM accounting_lock_chart();
 IF c.module='journals' THEN
  PERFORM ac_require(actor_id,'journals.post');IF j."originalJournalId" IS NOT NULL OR ac_owner(j.id) IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Use managed reversal or source workflow' USING ERRCODE='23514';END IF;
  h:=encode(sha256(convert_to(ac_journal_snapshot(j.id)::text,'UTF8')),'hex');SELECT * INTO a FROM "AccountingJournalApproval" WHERE "journalId"=j.id AND status='approved' AND "contentHash"=h AND kind=CASE WHEN ac_is_opening(j.id) THEN 'opening' ELSE 'manual' END;
  IF a.id IS NULL OR a."createdById"=actor_id OR NOT ac_permitted(a."createdById",'journals.approve') THEN RAISE EXCEPTION 'Accounting control: Independent current exact draft approval required' USING ERRCODE='23514';END IF;
  IF ac_is_opening(j.id) THEN PERFORM ac_require(actor_id,'journals.opening');END IF;
 ELSIF j."originalJournalId" IS NOT NULL THEN
  owner_module:=ac_owner(j."originalJournalId");
  IF owner_module IS NOT NULL THEN PERFORM ac_require(actor_id,owner_module||'.reverse');END IF;
  IF owner_module IS NULL THEN
   SELECT * INTO req FROM "AccountingReversalRequest" WHERE id=c."operationId" FOR UPDATE;
   IF c.module<>'controls' OR c.action<>'reverse' OR req.status IS DISTINCT FROM 'approved' OR req."originalJournalId"<>j."originalJournalId" OR req."postingDate"<>j."postingDate" OR req.reason<>j."reversalReason" OR req."approvedById"=actor_id OR NOT ac_permitted(req."approvedById",'controls.approve') THEN RAISE EXCEPTION 'Accounting control: Approved manual reversal request required' USING ERRCODE='23514';END IF;
   PERFORM ac_require(actor_id,'journals.reverse');IF ac_is_opening(j."originalJournalId") THEN PERFORM ac_require(actor_id,'journals.opening');END IF;
  ELSIF owner_module<>c.module OR c.action NOT IN ('reverse','void') THEN RAISE EXCEPTION 'Accounting control: Reversal must use actual owning source workflow' USING ERRCODE='23514';END IF;
 ELSE
  IF c.action<>'post' THEN RAISE EXCEPTION 'Accounting control permission denied: Posting permission required' USING ERRCODE='42501';END IF;
 END IF;
 permit:=c;permit.id:=gen_random_uuid()::text;permit."postingJournalId":=j.id;permit."approvedHash":=h;permit."approvalId":=coalesce(a.id,req.id);
 INSERT INTO "AccountingControlContext" SELECT permit.*;PERFORM set_config('alnawaa.accounting_ticket',permit.id,true);
 result:=accounting_post_journal_ac03(journal_id,expected_revision,actor_id,actor_name);PERFORM set_config('alnawaa.accounting_ticket',c.id,true);RETURN result;
END $$;
-- A source workflow must actually claim every posted managed journal before commit.
CREATE FUNCTION ac_posted_owner_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";j "JournalEntry";owner_module TEXT;r "AccountingReversalRequest";
BEGIN
 IF NOT ac_active() OR NEW.status<>'posted' THEN RETURN NULL;END IF;SELECT * INTO j FROM "JournalEntry" WHERE id=NEW.id;c:=ac_ticket();
 IF c.module='journals' THEN RETURN NULL;END IF;
 IF j."originalJournalId" IS NOT NULL THEN
  owner_module:=ac_owner(j."originalJournalId");
  IF owner_module IS NULL THEN SELECT * INTO r FROM "AccountingReversalRequest" WHERE "reversalJournalId"=j.id AND status='applied';IF r.id IS NULL THEN RAISE EXCEPTION 'Accounting control: Reversal request not completed atomically' USING ERRCODE='23514';END IF;RETURN NULL;END IF;
 ELSE owner_module:=ac_owner(j.id);END IF;
 IF owner_module IS DISTINCT FROM c.module THEN RAISE EXCEPTION 'Accounting control: Posted journal requires matching owning workflow' USING ERRCODE='23514';END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ac_posted_owner AFTER UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status='posted' AND OLD.status='draft') EXECUTE FUNCTION ac_posted_owner_guard();

CREATE FUNCTION ac_period_snapshot(pid TEXT) RETURNS JSONB LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('period',to_jsonb(p),'cycle',(SELECT count(*) FROM "AccountingPeriodReopen" WHERE "periodId"=pid AND status='applied')) FROM "AccountingPeriod" p WHERE p.id=pid $$;
CREATE FUNCTION ac_reversal_snapshot(jid TEXT,posting_date DATE) RETURNS JSONB LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('original',ac_journal_snapshot(jid),'postingPeriod',ac_period_snapshot(p.id)) FROM "AccountingPeriod" p WHERE posting_date BETWEEN p."startDate" AND p."endDate" $$;
CREATE FUNCTION ac_workflow_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE c "AccountingControlContext";snap JSONB;p "AccountingPeriod";j "JournalEntry";
BEGIN
 PERFORM er_lock();UPDATE "AccountingControlState" SET revision=revision+1 WHERE "companyId"='default';c:=ac_ticket();IF c.id IS NULL OR c.module<>'controls' THEN RAISE EXCEPTION 'Accounting control permission denied: Controlled request context required' USING ERRCODE='42501';END IF;PERFORM ac_require(c."actorId",'controls.'||c.action);
 IF NOT (TG_OP='UPDATE' AND OLD.status IN ('draft','approved') AND NEW.status='voided') THEN
 IF TG_TABLE_NAME='AccountingPeriodReopen' THEN
  SELECT * INTO p FROM "AccountingPeriod" WHERE id=NEW."periodId" FOR UPDATE;snap:=ac_period_snapshot(p.id);
  IF p.id IS NULL OR p.status<>'locked' OR EXISTS(SELECT 1 FROM "FinancialPeriodClose" f JOIN "AccountingPeriod" q ON q.id=f."periodId" WHERE f.status='sealed' AND p."startDate"<=q."endDate") THEN RAISE EXCEPTION 'Accounting control: Only unsealed locked periods can reopen' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO j FROM "JournalEntry" WHERE id=NEW."originalJournalId" FOR UPDATE;snap:=ac_reversal_snapshot(j.id,NEW."postingDate");
  IF j.status IS DISTINCT FROM 'posted' OR j."originalJournalId" IS NOT NULL OR ac_owner(j.id) IS NOT NULL OR EXISTS(SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=j.id AND id IS DISTINCT FROM CASE WHEN NEW.status='applied' THEN NEW."reversalJournalId" END) OR NEW."postingDate"<j."postingDate" THEN RAISE EXCEPTION 'Accounting control: Unreversed manual original required; managed corrections use source workflow' USING ERRCODE='23514';END IF;PERFORM accounting_assert_posting_date(NEW."postingDate");
 END IF;
 IF NEW.snapshot IS DISTINCT FROM snap OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Accounting control: Stale or incomplete request evidence' USING ERRCODE='23514';END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  PERFORM ac_require(c."actorId",'controls.configure');
  IF NEW.status<>'draft' OR NEW."createdById"<>c."actorId" OR NEW."updatedById"<>c."actorId" OR NEW."createdByName"<>c."actorName" OR NEW."updatedByName"<>c."actorName" OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvalReason" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."appliedAt" IS NOT NULL OR NEW."voidReason" IS NOT NULL OR (TG_TABLE_NAME='AccountingReversalRequest' AND to_jsonb(NEW)->>'reversalJournalId' IS NOT NULL) THEN RAISE EXCEPTION 'Accounting control: Start request as clean draft' USING ERRCODE='23514';END IF;NEW.revision:=1;
 ELSE
  IF to_jsonb(NEW)-ARRAY['status','revision','updatedAt','updatedById','updatedByName','approvedById','approvedByName','approvalReason','approvedAt','appliedAt','voidReason','reversalJournalId'] IS DISTINCT FROM to_jsonb(OLD)-ARRAY['status','revision','updatedAt','updatedById','updatedByName','approvedById','approvedByName','approvalReason','approvedAt','appliedAt','voidReason','reversalJournalId'] OR NEW."updatedById"<>c."actorId" OR NEW."updatedByName"<>c."actorName" THEN RAISE EXCEPTION 'Accounting control: Immutable request identity and evidence' USING ERRCODE='23514';END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
   PERFORM ac_require(c."actorId",'controls.approve');IF c."actorId" IN (NEW."createdById",OLD."updatedById") OR NEW."approvedById" IS DISTINCT FROM c."actorId" OR NEW."approvedByName" IS DISTINCT FROM c."actorName" OR length(btrim(coalesce(NEW."approvalReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Accounting control: Independent request approval required' USING ERRCODE='23514';END IF;NEW."approvedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status='approved' AND NEW.status='applied' THEN
   IF NOT ac_active() OR c."actorId"=OLD."approvedById" OR NOT ac_permitted(OLD."approvedById",'controls.approve') OR c."operationId" IS DISTINCT FROM NEW.id THEN RAISE EXCEPTION 'Accounting control: Independent execution under active policy required' USING ERRCODE='23514';END IF;
   IF TG_TABLE_NAME='AccountingPeriodReopen' THEN
    PERFORM ac_require(c."actorId",'controls.reopen');PERFORM ac_require(c."actorId",'settings.reopen');
    PERFORM set_config('alnawaa.reopen_request',NEW.id,true);UPDATE "AccountingPeriod" SET status='open',"lockedById"=NULL,"lockedByName"=NULL,"lockedAt"=NULL,"lockReason"=NULL WHERE id=NEW."periodId";PERFORM set_config('alnawaa.reopen_request','',true);
   ELSE
    PERFORM ac_require(c."actorId",'controls.reverse');PERFORM ac_require(c."actorId",'journals.reverse');
    IF NOT EXISTS(SELECT 1 FROM "JournalEntry" r WHERE r.id=NEW."reversalJournalId" AND r.status='posted' AND r."originalJournalId"=j.id AND r."postingDate"=NEW."postingDate" AND r."reversalReason"=NEW.reason) THEN RAISE EXCEPTION 'Accounting control: Matching posted reversal required' USING ERRCODE='23514';END IF;
   END IF;NEW."appliedAt":=CURRENT_TIMESTAMP;
  ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
   PERFORM ac_require(c."actorId",'controls.void');IF length(btrim(coalesce(NEW."voidReason",''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Accounting control: Void reason required' USING ERRCODE='23514';END IF;
  ELSE RAISE EXCEPTION 'Accounting control: Invalid request transition' USING ERRCODE='23514';END IF;
  IF NEW.status<>'approved' AND (NEW."approvedById",NEW."approvedByName",NEW."approvalReason",NEW."approvedAt") IS DISTINCT FROM (OLD."approvedById",OLD."approvedByName",OLD."approvalReason",OLD."approvedAt") THEN RAISE EXCEPTION 'Accounting control: Immutable approval evidence' USING ERRCODE='23514';END IF;
  IF NEW.status<>'applied' AND (NEW."appliedAt" IS DISTINCT FROM OLD."appliedAt" OR to_jsonb(NEW)->>'reversalJournalId' IS DISTINCT FROM to_jsonb(OLD)->>'reversalJournalId') THEN RAISE EXCEPTION 'Accounting control: Invalid completion metadata' USING ERRCODE='23514';END IF;
  IF NEW.status<>'voided' AND NEW."voidReason" IS DISTINCT FROM OLD."voidReason" THEN RAISE EXCEPTION 'Accounting control: Invalid void metadata' USING ERRCODE='23514';END IF;NEW.revision:=OLD.revision+1;
 END IF;NEW."updatedAt":=CURRENT_TIMESTAMP;RETURN NEW;
END $$;
CREATE TRIGGER ac_reopen_guard BEFORE INSERT OR UPDATE ON "AccountingPeriodReopen" FOR EACH ROW EXECUTE FUNCTION ac_workflow_guard();
CREATE TRIGGER ac_reversal_guard BEFORE INSERT OR UPDATE ON "AccountingReversalRequest" FOR EACH ROW EXECUTE FUNCTION ac_workflow_guard();
CREATE TRIGGER ac_reopen_no_delete BEFORE DELETE ON "AccountingPeriodReopen" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER ac_reversal_no_delete BEFORE DELETE ON "AccountingReversalRequest" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE OR REPLACE FUNCTION accounting_period_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE year_start DATE;year_end DATE;c "AccountingControlContext";r "AccountingPeriodReopen";
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Accounting periods cannot be removed' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' THEN
  IF (to_jsonb(NEW)-ARRAY['status','lockedById','lockedByName','lockedAt','lockReason']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','lockedById','lockedByName','lockedAt','lockReason']) THEN RAISE EXCEPTION 'Accounting period structural edits forbidden' USING ERRCODE='23514';END IF;
  IF OLD.status='locked' THEN
   c:=ac_ticket();SELECT * INTO r FROM "AccountingPeriodReopen" WHERE id=current_setting('alnawaa.reopen_request',true);
   IF NOT ac_active() OR pg_trigger_depth()<2 OR c.module IS DISTINCT FROM 'controls' OR c.action IS DISTINCT FROM 'reopen' OR c."operationId" IS DISTINCT FROM r.id OR r.id IS NULL OR r.status<>'approved' OR r."periodId"<>OLD.id OR r.snapshot IS DISTINCT FROM ac_period_snapshot(OLD.id) OR r."approvedById"=c."actorId" OR NEW.status<>'open' OR NEW."lockedAt" IS NOT NULL OR NEW."lockedById" IS NOT NULL OR NEW."lockedByName" IS NOT NULL OR NEW."lockReason" IS NOT NULL THEN RAISE EXCEPTION 'Accounting control: Only approved controlled reopening permitted' USING ERRCODE='23514';END IF;
  ELSIF NEW.status='locked' THEN NEW."lockedAt":=CURRENT_TIMESTAMP;END IF;
 ELSIF NEW.status<>'open' THEN RAISE EXCEPTION 'Create periods open, then lock them' USING ERRCODE='23514';END IF;
 SELECT "startDate","endDate" INTO year_start,year_end FROM "AccountingFiscalYear" WHERE id=NEW."fiscalYearId";
 IF NOT FOUND OR NEW."startDate"<year_start OR NEW."endDate">year_end THEN RAISE EXCEPTION 'Period must lie inside its fiscal year' USING ERRCODE='23514';END IF;RETURN NEW;
END $$;

-- Trusted schema is captured at deployment. No caller-controlled schema is used.
DO $$DECLARE f RECORD;BEGIN FOR f IN SELECT p.oid::regprocedure AS name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND (p.proname LIKE 'ac\_%' ESCAPE '\' OR p.proname IN ('accounting_post_journal','accounting_period_guard')) AND p.proname NOT IN ('ac_registry','ac_table_module') LOOP EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER SET search_path TO %I, pg_catalog, pg_temp',f.name,current_schema());END LOOP;END $$;
REVOKE EXECUTE ON FUNCTION ac_ticket(),ac_context(TEXT,TEXT,TEXT,TEXT,JSONB,TEXT),ac_request(TEXT,JSONB) FROM PUBLIC;

DO $$DECLARE f RECORD;BEGIN FOR f IN SELECT p.oid::regprocedure AS name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() AND (p.proname LIKE 'ac\_%' ESCAPE '\' OR p.proname IN ('accounting_post_journal','accounting_period_guard')) LOOP EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',f.name);END LOOP;END $$;

-- Preserve caller identity at the final INSERT boundary: only a nested call
-- from the trusted definer can append. Depth alone is forgeable by temp triggers.
ALTER FUNCTION ac_audit_insert() SECURITY INVOKER;
CREATE FUNCTION ac_private_insert_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN IF current_user IS DISTINCT FROM (SELECT pg_catalog.pg_get_userbyid(relowner) FROM pg_catalog.pg_class WHERE oid=TG_RELID) THEN RAISE EXCEPTION 'Accounting control: Private context issuer required' USING ERRCODE='42501';END IF;RETURN NEW;END $$;
CREATE TRIGGER ac_private_context BEFORE INSERT ON "AccountingControlContext" FOR EACH ROW EXECUTE FUNCTION ac_private_insert_guard();
REVOKE EXECUTE ON FUNCTION ac_private_insert_guard() FROM PUBLIC;

COMMIT;
