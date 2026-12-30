-- Additive AC-05 workflow. Existing receipts, allocations and operational rows
-- are not rewritten. New events permit incremental allocations without removing
-- the original allocation table's uniqueness/immutability constraints.
CREATE TABLE "ReceivableWorkflow" (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('invoice','payment','credit-note','debit-adjustment','credit-adjustment')),
 "sourceType" TEXT NOT NULL, "sourceId" TEXT NOT NULL,
 "customerId" TEXT NOT NULL, "customerName" TEXT NOT NULL CHECK ("customerName" ~ '[^[:space:]]'),
 "postingDate" DATE NOT NULL CHECK ("postingDate" BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'), "dueDate" DATE,
 amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "counterAccountId" TEXT NOT NULL REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
 description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 2000 AND description ~ '[^[:space:]]'),
 snapshot JSONB NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'), allocations JSONB NOT NULL CHECK (jsonb_typeof(allocations) = 'array' AND jsonb_array_length(allocations) <= 100),
 status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','posted','voided')), revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
 "createdById" TEXT NOT NULL, "createdByName" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedById" TEXT NOT NULL, "updatedByName" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "approvedById" TEXT, "approvedByName" TEXT, "approvedAt" TIMESTAMP(3), "approvalReason" TEXT,
 "postedDocumentId" TEXT UNIQUE REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
 "voidedById" TEXT, "voidedByName" TEXT, "voidedAt" TIMESTAMP(3), "voidReason" TEXT,
 CHECK ((status IN ('approved','posted') AND "approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND "approvalReason" IS NOT NULL AND "approvalReason" ~ '[^[:space:]]') OR status IN ('draft','voided')),
 CHECK ((status = 'posted' AND "postedDocumentId" IS NOT NULL) OR (status <> 'posted' AND "postedDocumentId" IS NULL)),
 CHECK ((status = 'voided' AND "voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND "voidReason" IS NOT NULL AND "voidReason" ~ '[^[:space:]]')
   OR (status <> 'voided' AND "voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL))
);
CREATE INDEX "ReceivableWorkflow_sourceType_sourceId_idx" ON "ReceivableWorkflow"("sourceType","sourceId");
-- Voided, never-posted drafts release the business key; posted/reversed sources
-- remain permanently protected by both this index and AC-03 source claims.
CREATE UNIQUE INDEX "ReceivableWorkflow_live_source_key" ON "ReceivableWorkflow"("sourceType","sourceId") WHERE status <> 'voided';
CREATE TABLE "ReceivableWorkflowEvent" (
 id TEXT PRIMARY KEY, "workflowId" TEXT REFERENCES "ReceivableWorkflow"(id) ON DELETE RESTRICT,
 "documentId" TEXT, action TEXT NOT NULL, "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL, reason TEXT NOT NULL,
 snapshot JSONB NOT NULL, at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ReceivableWorkflowEvent_workflowId_at_idx" ON "ReceivableWorkflowEvent"("workflowId",at);
CREATE TABLE "ReceivableAllocationBatch" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE CHECK (reference ~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$'),
 "creditId" TEXT NOT NULL REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
 date DATE NOT NULL, amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "allocatedById" TEXT NOT NULL, "allocatedByName" TEXT NOT NULL, reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "ReceivableAllocationEvent" (
 id TEXT PRIMARY KEY, "batchId" TEXT NOT NULL REFERENCES "ReceivableAllocationBatch"(id) ON DELETE RESTRICT,
 "creditId" TEXT NOT NULL REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
 "debitId" TEXT NOT NULL REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
 date DATE NOT NULL, amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "allocatedById" TEXT NOT NULL, "allocatedByName" TEXT NOT NULL, reason TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE ("batchId","debitId"), CHECK ("creditId" <> "debitId")
);
CREATE INDEX "ReceivableAllocationEvent_creditId_date_idx" ON "ReceivableAllocationEvent"("creditId",date);
CREATE INDEX "ReceivableAllocationEvent_debitId_date_idx" ON "ReceivableAllocationEvent"("debitId",date);
CREATE VIEW "ReceivableAllocationFact" AS
 SELECT id,"creditId","debitId",date,amount FROM "ReceivableAllocation"
 UNION ALL SELECT id,"creditId","debitId",date,amount FROM "ReceivableAllocationEvent";

CREATE OR REPLACE FUNCTION accounting_ar_check_capacity(document_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE doc "ReceivableDocument"; cut DATE; used NUMERIC;
BEGIN
  SELECT * INTO doc FROM "ReceivableDocument" WHERE id = document_id;
  FOR cut IN
    SELECT doc.date UNION SELECT date FROM "ReceivableAllocationFact" WHERE "creditId" = doc.id OR "debitId" = doc.id
    UNION SELECT date FROM "ReceivableDocument" WHERE "sourceType" = 'customer-payment' AND "invoiceSourceId" = doc."sourceId" AND doc.kind = 'invoice'
  LOOP
    IF cut < doc.date OR EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId" = doc."journalEntryId" AND status = 'posted' AND "postingDate" <= cut) THEN CONTINUE; END IF;
    SELECT coalesce(sum(a.amount),0) INTO used FROM "ReceivableAllocationFact" a
      JOIN "ReceivableDocument" other ON other.id = CASE WHEN a."creditId" = doc.id THEN a."debitId" ELSE a."creditId" END
      WHERE (a."creditId" = doc.id OR a."debitId" = doc.id) AND a.date <= cut
        AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId" = other."journalEntryId" AND r.status = 'posted' AND r."postingDate" <= cut);
    IF doc.kind = 'invoice' THEN
      SELECT used + coalesce(sum(p.amount),0) INTO used FROM "ReceivableDocument" p
        WHERE p."sourceType" = 'customer-payment' AND p."invoiceSourceId" = doc."sourceId" AND p."customerId" = doc."customerId" AND p.date <= cut
          AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId" = p."journalEntryId" AND r.status = 'posted' AND r."postingDate" <= cut);
    END IF;
    IF used > doc.amount THEN RAISE EXCEPTION 'AR allocation exceeds document balance' USING ERRCODE = '23514'; END IF;
  END LOOP;
END $$;
CREATE FUNCTION accounting_ar_batch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM accounting_assert_posting_date(NEW.date);
 UPDATE "ReceivableControl" SET revision=revision+1 WHERE "companyId"='default';
 IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM "User" WHERE id=NEW."allocatedById" AND name=NEW."allocatedByName" AND role IN ('Admin','Accountant') AND status='Active') THEN
   RAISE EXCEPTION 'Allocation batch requires accounting authority and AR configuration' USING ERRCODE='23514';
 END IF;
 IF NEW.reference LIKE 'POST:%' AND NOT EXISTS (
   SELECT 1 FROM "ReceivableDocument" d JOIN "JournalEntry" j ON j.id=d."journalEntryId"
   WHERE d.id=NEW."creditId" AND NEW.reference='POST:'||upper(j."sourceSnapshot"->>'arWorkflowId')
 ) THEN RAISE EXCEPTION 'Internal allocation reference must belong to its journal workflow' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_ar_batch_guard BEFORE INSERT ON "ReceivableAllocationBatch" FOR EACH ROW EXECUTE FUNCTION accounting_ar_batch_guard();
CREATE FUNCTION accounting_ar_event_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE batch "ReceivableAllocationBatch";
BEGIN
 SELECT * INTO batch FROM "ReceivableAllocationBatch" WHERE id=NEW."batchId" FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Allocation batch missing' USING ERRCODE='23514'; END IF;
 NEW."creditId":=batch."creditId"; NEW.date:=batch.date; NEW."allocatedById":=batch."allocatedById"; NEW."allocatedByName":=batch."allocatedByName"; NEW.reason:=batch.reason;
 RETURN NEW;
END $$;
CREATE TRIGGER a_ar_event_context BEFORE INSERT ON "ReceivableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_ar_event_context();
CREATE TRIGGER b_ar_event_guard BEFORE INSERT ON "ReceivableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_receivable_allocation_guard();
CREATE FUNCTION accounting_ar_event_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM accounting_ar_check_capacity(NEW."creditId"); PERFORM accounting_ar_check_capacity(NEW."debitId"); RETURN NEW; END $$;
CREATE TRIGGER accounting_ar_event_capacity AFTER INSERT ON "ReceivableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_ar_event_capacity();
CREATE FUNCTION accounting_ar_batch_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE batch "ReceivableAllocationBatch"; total NUMERIC; count_lines INTEGER;
BEGIN
 SELECT * INTO batch FROM "ReceivableAllocationBatch" WHERE id=NEW.id;
 SELECT sum(amount),count(*) INTO total,count_lines FROM "ReceivableAllocationEvent" WHERE "batchId"=batch.id;
 IF count_lines < 1 OR total IS DISTINCT FROM batch.amount THEN RAISE EXCEPTION 'Allocation batch total must equal all lines' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ar_batch_commit_check AFTER INSERT ON "ReceivableAllocationBatch" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ar_batch_commit_check();
CREATE FUNCTION accounting_ar_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor_role TEXT; control_id TEXT; doc "ReceivableDocument"; account_type TEXT; total NUMERIC; header "JournalEntry";
BEGIN
 SELECT role::text INTO actor_role FROM "User" WHERE id=NEW."updatedById" AND name=NEW."updatedByName" AND status='Active';
 IF actor_role IS NULL THEN RAISE EXCEPTION 'Active AR actor required' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.status<>'draft' OR actor_role NOT IN ('Admin','Accountant') OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName"
     OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL THEN
     RAISE EXCEPTION 'AR workflow must start as an unapproved accounting draft' USING ERRCODE='23514';
   END IF;
   IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"=NEW."sourceType" AND "sourceId"=NEW."sourceId") THEN
     RAISE EXCEPTION 'AR source already posted; use reviewed reference adoption' USING ERRCODE='23514';
   END IF;
   NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
   IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedDocumentId','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedDocumentId','voidedById','voidedByName','voidedAt','voidReason']) THEN
     RAISE EXCEPTION 'AR request payload is immutable' USING ERRCODE='23514';
   END IF;
   IF OLD.status='draft' AND NEW.status='approved' THEN
     IF actor_role<>'Admin' OR NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."createdById"=NEW."approvedById" THEN
       RAISE EXCEPTION 'Independent Admin approval is required' USING ERRCODE='23514';
     END IF;
     NEW."approvedAt":=CURRENT_TIMESTAMP;
   ELSIF OLD.status='approved' AND NEW.status='posted' THEN
     IF actor_role NOT IN ('Admin','Accountant') OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName"
       OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN
       RAISE EXCEPTION 'Frozen AR approval required for posting' USING ERRCODE='23514';
     END IF;
     SELECT * INTO doc FROM "ReceivableDocument" WHERE id=NEW."postedDocumentId";
     SELECT * INTO header FROM "JournalEntry" WHERE id=doc."journalEntryId";
     IF doc.id IS NULL OR doc.kind<>NEW.kind OR doc."sourceType"<>NEW."sourceType" OR doc."sourceId"<>NEW."sourceId" OR doc."customerId"<>NEW."customerId"
       OR doc.amount<>NEW.amount OR doc.date<>NEW."postingDate" OR doc."approvedById"<>NEW."approvedById"
       OR header."sourceSnapshot"->>'arWorkflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'counterAccountId' IS DISTINCT FROM NEW."counterAccountId" THEN
       RAISE EXCEPTION 'Posted AR document must match approved workflow' USING ERRCODE='23514';
     END IF;
     IF (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>2 OR
       EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId" NOT IN (NEW."counterAccountId",(SELECT "accountId" FROM "ReceivableControl" WHERE "companyId"='default'))) THEN
       RAISE EXCEPTION 'AR journal must use only its approved control and counter accounts' USING ERRCODE='23514';
     END IF;
   ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
     IF actor_role<>'Admin' OR NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName"
       OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName"
       OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN
       RAISE EXCEPTION 'Admin must void the unchanged unposted request' USING ERRCODE='23514';
     END IF;
     NEW."voidedAt":=CURRENT_TIMESTAMP;
   ELSE RAISE EXCEPTION 'Invalid or immutable AR workflow transition' USING ERRCODE='23514'; END IF;
   NEW.revision:=OLD.revision+1;
 END IF;
 IF (NEW.kind='invoice' AND NEW."sourceType"<>'sale') OR (NEW.kind='payment' AND NEW."sourceType" NOT IN ('ar-receipt','customer-payment')) OR
    (NEW.kind='credit-note' AND NEW."sourceType"<>'ar-credit-note') OR (NEW.kind IN ('debit-adjustment','credit-adjustment') AND NEW."sourceType"<>'ar-adjustment') THEN
   RAISE EXCEPTION 'Invalid AR workflow source type' USING ERRCODE='23514';
 END IF;
 IF NEW."sourceType" IN ('ar-receipt','ar-credit-note','ar-adjustment') AND NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN
   RAISE EXCEPTION 'AR business reference must be canonical' USING ERRCODE='23514';
 END IF;
 IF NEW."sourceType"='ar-receipt' AND (EXISTS (SELECT 1 FROM "CustomerPayment" WHERE upper(id)=NEW."sourceId" OR upper("receiptNumber")=NEW."sourceId")
   OR EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType"='customer-payment' AND (upper("entityId")=NEW."sourceId" OR upper(snapshot->>'receiptNumber')=NEW."sourceId"))) THEN
   RAISE EXCEPTION 'Use the canonical existing receipt, not a duplicate AR receipt' USING ERRCODE='23514';
 END IF;
 IF NEW.status<>'voided' THEN
   SELECT "accountId" INTO control_id FROM "ReceivableControl" WHERE "companyId"='default';
   IF NOT FOUND OR control_id=NEW."counterAccountId" THEN RAISE EXCEPTION 'Valid AR control/counter mapping required' USING ERRCODE='23514'; END IF;
   PERFORM accounting_assert_ledger_account(NEW."counterAccountId");
   SELECT type INTO account_type FROM "LedgerAccount" WHERE id=NEW."counterAccountId";
   IF (NEW.kind='payment' AND account_type<>'asset') OR (NEW.kind='invoice' AND account_type<>'income') OR (NEW.kind='credit-note' AND account_type NOT IN ('income','expense')) THEN
     RAISE EXCEPTION 'Invalid AR counter-account classification' USING ERRCODE='23514';
   END IF;
 END IF;
 IF NEW.snapshot->>'customerId' IS DISTINCT FROM NEW."customerId" OR NEW.snapshot->>'customerName' IS DISTINCT FROM NEW."customerName"
   OR NEW.snapshot->>'amount' IS DISTINCT FROM NEW.amount::text THEN
   RAISE EXCEPTION 'AR request snapshot must match its monetary payload' USING ERRCODE='23514';
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_ar_workflow_guard BEFORE INSERT OR UPDATE ON "ReceivableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_ar_workflow_guard();
CREATE FUNCTION accounting_ar_workflow_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "ReceivableWorkflowEvent" (id,"workflowId","documentId",action,"actorId","actorName",reason,snapshot)
   VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,NEW."postedDocumentId",CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,
     NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.description),to_jsonb(NEW));
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_ar_workflow_audit AFTER INSERT OR UPDATE ON "ReceivableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_ar_workflow_audit();
CREATE FUNCTION accounting_ar_managed_journal_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' AND NEW."sourceSnapshot" ? 'arWorkflowId' AND NOT EXISTS (
   SELECT 1 FROM "ReceivableWorkflow" w JOIN "ReceivableDocument" d ON d.id=w."postedDocumentId"
   WHERE w.id=NEW."sourceSnapshot"->>'arWorkflowId' AND w.status='posted' AND d."journalEntryId"=NEW.id
 ) THEN RAISE EXCEPTION 'Managed AR posting requires atomic workflow and document linkage' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ar_managed_journal_check AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ar_managed_journal_check();
CREATE TRIGGER accounting_ar_workflow_no_delete BEFORE DELETE ON "ReceivableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_workflow_event_immutable BEFORE UPDATE OR DELETE ON "ReceivableWorkflowEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_batch_immutable BEFORE UPDATE OR DELETE ON "ReceivableAllocationBatch" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_allocation_event_immutable BEFORE UPDATE OR DELETE ON "ReceivableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_workflow_no_truncate BEFORE TRUNCATE ON "ReceivableWorkflow" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_workflow_event_no_truncate BEFORE TRUNCATE ON "ReceivableWorkflowEvent" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_batch_no_truncate BEFORE TRUNCATE ON "ReceivableAllocationBatch" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ar_allocation_event_no_truncate BEFORE TRUNCATE ON "ReceivableAllocationEvent" EXECUTE FUNCTION accounting_immutable();
-- Recheck a batch on every event insert, including attempts to supplement an
-- already committed immutable batch.
CREATE FUNCTION accounting_ar_event_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected NUMERIC; actual NUMERIC;
BEGIN
 SELECT amount INTO expected FROM "ReceivableAllocationBatch" WHERE id=NEW."batchId";
 SELECT sum(amount) INTO actual FROM "ReceivableAllocationEvent" WHERE "batchId"=NEW."batchId";
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Allocation batch total must equal all lines' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ar_event_commit_check AFTER INSERT ON "ReceivableAllocationEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ar_event_commit_check();
CREATE FUNCTION accounting_ar_posted_plan_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE credit_document_id TEXT; batch_id TEXT;
BEGIN
 IF NEW.status<>'posted' THEN RETURN NULL; END IF;
 credit_document_id:=NEW."postedDocumentId";
 SELECT id INTO batch_id FROM "ReceivableAllocationBatch" WHERE reference='POST:'||upper(NEW.id) AND "creditId"=credit_document_id;
 IF jsonb_array_length(NEW.allocations)>0 AND batch_id IS NULL THEN RAISE EXCEPTION 'Approved AR allocation plan must post atomically' USING ERRCODE='23514'; END IF;
 IF EXISTS (
   (SELECT value->>'invoiceId', (value->>'amount')::numeric FROM jsonb_array_elements(NEW.allocations)
    EXCEPT ALL SELECT "debitId", amount FROM "ReceivableAllocationEvent" WHERE "batchId"=batch_id)
   UNION ALL
   (SELECT "debitId", amount FROM "ReceivableAllocationEvent" WHERE "batchId"=batch_id
    EXCEPT ALL SELECT value->>'invoiceId', (value->>'amount')::numeric FROM jsonb_array_elements(NEW.allocations))
 ) THEN RAISE EXCEPTION 'Posted allocations must equal the approved plan' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ar_posted_plan_check AFTER INSERT OR UPDATE ON "ReceivableWorkflow" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ar_posted_plan_check();
