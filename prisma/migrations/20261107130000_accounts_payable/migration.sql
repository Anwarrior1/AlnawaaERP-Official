-- Additive AC-06. No seeds, backfill, or changes to operational/AR records.
CREATE TABLE "PayableControl" (
  "companyId" TEXT PRIMARY KEY DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "accountId" TEXT NOT NULL UNIQUE REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  "configuredById" TEXT NOT NULL,
  "configuredByName" TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
  "configuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "PayableDocument" (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('invoice','payment','debit-note','credit-adjustment','debit-adjustment')),
  "supplierId" TEXT NOT NULL CHECK (length("supplierId") BETWEEN 1 AND 160),
  "supplierName" TEXT NOT NULL CHECK ("supplierName" ~ '[^[:space:]]'),
  "invoiceSourceId" TEXT,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "journalEntryId" TEXT NOT NULL UNIQUE REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  "dueDate" DATE,
  amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  "approvedById" TEXT NOT NULL,
  "approvedByName" TEXT NOT NULL,
  "approvalReason" TEXT NOT NULL CHECK ("approvalReason" ~ '[^[:space:]]'),
  "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("sourceType","sourceId")
);
CREATE INDEX "PayableDocument_supplierId_date_idx" ON "PayableDocument"("supplierId",date);
CREATE TABLE "PayableWorkflow" (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('invoice','payment','debit-note','credit-adjustment','debit-adjustment')),
 "sourceType" TEXT NOT NULL, "sourceId" TEXT NOT NULL,
 "supplierId" TEXT NOT NULL, "supplierName" TEXT NOT NULL CHECK ("supplierName" ~ '[^[:space:]]'),
 "postingDate" DATE NOT NULL CHECK ("postingDate" BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'), "dueDate" DATE,
 amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "counterAccountId" TEXT NOT NULL REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
 description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 2000 AND description ~ '[^[:space:]]'),
 snapshot JSONB NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'), allocations JSONB NOT NULL CHECK (jsonb_typeof(allocations) = 'array' AND jsonb_array_length(allocations) <= 100),
 status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','posted','voided')), revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
 "createdById" TEXT NOT NULL, "createdByName" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedById" TEXT NOT NULL, "updatedByName" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "approvedById" TEXT, "approvedByName" TEXT, "approvedAt" TIMESTAMP(3), "approvalReason" TEXT,
 "postedDocumentId" TEXT UNIQUE REFERENCES "PayableDocument"(id) ON DELETE RESTRICT,
 "voidedById" TEXT, "voidedByName" TEXT, "voidedAt" TIMESTAMP(3), "voidReason" TEXT,
 CHECK ((status IN ('approved','posted') AND "approvedById" IS NOT NULL AND "approvedByName" IS NOT NULL AND "approvedAt" IS NOT NULL AND "approvalReason" IS NOT NULL AND "approvalReason" ~ '[^[:space:]]') OR status IN ('draft','voided')),
 CHECK ((status = 'posted' AND "postedDocumentId" IS NOT NULL) OR (status <> 'posted' AND "postedDocumentId" IS NULL)),
 CHECK ((status = 'voided' AND "voidedById" IS NOT NULL AND "voidedByName" IS NOT NULL AND "voidedAt" IS NOT NULL AND "voidReason" IS NOT NULL AND "voidReason" ~ '[^[:space:]]')
   OR (status <> 'voided' AND "voidedById" IS NULL AND "voidedByName" IS NULL AND "voidedAt" IS NULL AND "voidReason" IS NULL))
);
CREATE INDEX "PayableWorkflow_sourceType_sourceId_idx" ON "PayableWorkflow"("sourceType","sourceId");
-- Voided, never-posted drafts release the business key; posted/reversed sources
-- remain permanently protected by both this index and AC-03 source claims.
CREATE UNIQUE INDEX "PayableWorkflow_live_source_key" ON "PayableWorkflow"("sourceType","sourceId") WHERE status <> 'voided';
CREATE TABLE "PayableWorkflowEvent" (
 id TEXT PRIMARY KEY, "workflowId" TEXT REFERENCES "PayableWorkflow"(id) ON DELETE RESTRICT,
 "documentId" TEXT, action TEXT NOT NULL, "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL, reason TEXT NOT NULL,
 snapshot JSONB NOT NULL, at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PayableWorkflowEvent_workflowId_at_idx" ON "PayableWorkflowEvent"("workflowId",at);
CREATE TABLE "PayableAllocationBatch" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE CHECK (reference ~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$'),
 "paymentId" TEXT NOT NULL REFERENCES "PayableDocument"(id) ON DELETE RESTRICT,
 date DATE NOT NULL, amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "allocatedById" TEXT NOT NULL, "allocatedByName" TEXT NOT NULL, reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "PayableAllocationEvent" (
 id TEXT PRIMARY KEY, "batchId" TEXT NOT NULL REFERENCES "PayableAllocationBatch"(id) ON DELETE RESTRICT,
 "paymentId" TEXT NOT NULL REFERENCES "PayableDocument"(id) ON DELETE RESTRICT,
 "invoiceId" TEXT NOT NULL REFERENCES "PayableDocument"(id) ON DELETE RESTRICT,
 date DATE NOT NULL, amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
 "allocatedById" TEXT NOT NULL, "allocatedByName" TEXT NOT NULL, reason TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE ("batchId","invoiceId"), CHECK ("paymentId" <> "invoiceId")
);
CREATE INDEX "PayableAllocationEvent_paymentId_date_idx" ON "PayableAllocationEvent"("paymentId",date);
CREATE INDEX "PayableAllocationEvent_invoiceId_date_idx" ON "PayableAllocationEvent"("invoiceId",date);
CREATE FUNCTION accounting_payable_control_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'revision') IS DISTINCT FROM (to_jsonb(OLD) - 'revision') OR NEW.revision <> OLD.revision + 1 THEN
      RAISE EXCEPTION 'AP control mapping is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."configuredById" AND name = NEW."configuredByName" AND role = 'Admin' AND status = 'Active') THEN
    RAISE EXCEPTION 'AP control mapping requires an active Admin review' USING ERRCODE = '23514';
  END IF;
  PERFORM accounting_assert_ledger_account(NEW."accountId");
  IF NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id = NEW."accountId" AND type = 'liability') THEN
    RAISE EXCEPTION 'AP control must be a liability posting account' USING ERRCODE = '23514';
  END IF;
  INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName")
    VALUES (md5(random()::text || clock_timestamp()::text),NEW."accountId",'mapping','ap-control',NEW."companyId",NEW."configuredById",NEW."configuredByName");
  NEW.revision := 0; NEW."configuredAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_payable_control_guard BEFORE INSERT OR UPDATE ON "PayableControl" FOR EACH ROW EXECUTE FUNCTION accounting_payable_control_guard();
CREATE TRIGGER accounting_payable_control_no_delete BEFORE DELETE ON "PayableControl" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

-- Invoice numbers are not unique in historical Purchase rows. Do not guess
-- whether equal supplier invoice numbers represent lines or duplicated events.
CREATE FUNCTION accounting_ap_assert_purchase_identity(purchase_id TEXT, supplier_id TEXT, invoice_number TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF nullif(btrim(invoice_number),'') IS NOT NULL AND EXISTS (
   SELECT 1 FROM (
     SELECT id,"supplierId", "invoiceNumber" FROM "Purchase"
     UNION ALL SELECT "entityId",snapshot->>'supplierId',snapshot->>'invoiceNumber' FROM "FinancialVoid" WHERE "entityType"='purchase'
   ) sources WHERE id<>purchase_id AND "supplierId"=supplier_id AND upper(btrim("invoiceNumber"))=upper(btrim(invoice_number))
 ) THEN RAISE EXCEPTION 'Ambiguous supplier invoice number requires legacy review before recognition' USING ERRCODE='23514'; END IF;
END $$;
CREATE FUNCTION accounting_payable_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry"; control_id TEXT; debit_total NUMERIC; credit_total NUMERIC; source_supplier TEXT; invoice_source TEXT; source_amount NUMERIC; source_number TEXT;
BEGIN
  UPDATE "PayableControl" SET revision = revision + 1 WHERE "companyId" = 'default' RETURNING "accountId" INTO control_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'AP control account is not configured' USING ERRCODE = '23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."approvedById" AND name = NEW."approvedByName" AND role = 'Admin' AND status = 'Active') THEN
    RAISE EXCEPTION 'AP references require an active Admin approval' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO header FROM "JournalEntry" WHERE id = NEW."journalEntryId";
  IF NOT FOUND OR header.status <> 'posted' OR header."originalJournalId" IS NOT NULL THEN
    RAISE EXCEPTION 'AP reference requires a posted original journal' USING ERRCODE = '23514';
  END IF;
  IF NOT (header."sourceSnapshot" ? 'apWorkflowId') AND header."createdById"=NEW."approvedById" THEN
    RAISE EXCEPTION 'Historical AP attribution requires independent Admin approval' USING ERRCODE='23514';
  END IF;
  IF NEW."sourceType" IS DISTINCT FROM header."sourceType" OR NEW."sourceId" IS DISTINCT FROM header."sourceId"
    OR NEW."supplierId" IS DISTINCT FROM (header."sourceSnapshot"->>'supplierId')
    OR coalesce(header."sourceSnapshot"->>'amount','') !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$'
    OR NEW.amount IS DISTINCT FROM (header."sourceSnapshot"->>'amount')::numeric THEN
    RAISE EXCEPTION 'AP reference must match its immutable journal source snapshot' USING ERRCODE = '23514';
  END IF;
  IF (NEW.kind = 'invoice' AND NEW."sourceType" <> 'purchase') OR
    (NEW.kind = 'payment' AND NEW."sourceType" NOT IN ('supplier-payment','ap-payment')) OR
    (NEW.kind = 'debit-note' AND NEW."sourceType" <> 'ap-debit-note') OR
    (NEW.kind IN ('credit-adjustment','debit-adjustment') AND (NEW."sourceType" <> 'ap-adjustment' OR header."sourceSnapshot"->>'kind' IS DISTINCT FROM NEW.kind)) THEN
    RAISE EXCEPTION 'Invalid canonical AP source type' USING ERRCODE = '23514';
  END IF;
  IF NEW."sourceType" IN ('ap-payment','ap-debit-note','ap-adjustment') AND NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN
    RAISE EXCEPTION 'AP business source reference must be canonical' USING ERRCODE='23514';
  END IF;
  IF NEW."sourceType" = 'ap-payment' AND (EXISTS (SELECT 1 FROM "SupplierPayment" WHERE upper(id) = NEW."sourceId" OR upper("voucherNumber")=NEW."sourceId")
    OR EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType" = 'supplier-payment' AND (upper("entityId") = NEW."sourceId" OR upper(snapshot->>'voucherNumber')=NEW."sourceId"))) THEN
    RAISE EXCEPTION 'Existing payments require their canonical supplier-payment identity' USING ERRCODE = '23514';
  END IF;
  IF NEW."sourceType" = 'purchase' THEN
    SELECT "supplierId",total,"invoiceNumber" INTO source_supplier,source_amount,source_number FROM "Purchase" WHERE id = NEW."sourceId";
    IF NOT FOUND THEN SELECT snapshot->>'supplierId',(snapshot->>'total')::numeric,snapshot->>'invoiceNumber' INTO source_supplier,source_amount,source_number FROM "FinancialVoid" WHERE "entityType" = 'purchase' AND "entityId" = NEW."sourceId"; END IF;
    IF source_amount IS DISTINCT FROM NEW.amount THEN RAISE EXCEPTION 'Invoice recognition must equal its purchase source' USING ERRCODE='23514'; END IF;
    PERFORM accounting_ap_assert_purchase_identity(NEW."sourceId",source_supplier,source_number);
  ELSIF NEW."sourceType" = 'supplier-payment' THEN
    SELECT "supplierId","purchaseId",amount INTO source_supplier,invoice_source,source_amount FROM "SupplierPayment" WHERE id = NEW."sourceId";
    IF NOT FOUND THEN SELECT snapshot->>'supplierId',snapshot->>'purchaseId',(snapshot->>'amount')::numeric INTO source_supplier,invoice_source,source_amount
      FROM "FinancialVoid" WHERE "entityType" = 'supplier-payment' AND "entityId" = NEW."sourceId"; END IF;
    IF source_amount IS DISTINCT FROM NEW.amount THEN RAISE EXCEPTION 'Legacy payment amount must match its source' USING ERRCODE = '23514'; END IF;
    IF NOT EXISTS (SELECT 1 FROM "Purchase" WHERE id = invoice_source AND "supplierId" = NEW."supplierId")
      AND NOT EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType" = 'purchase' AND "entityId" = invoice_source AND snapshot->>'supplierId' = NEW."supplierId") THEN
      RAISE EXCEPTION 'Legacy payment invoice/supplier relationship is invalid' USING ERRCODE = '23514';
    END IF;
  ELSE
    SELECT id INTO source_supplier FROM "Supplier" WHERE id = NEW."supplierId";
  END IF;
  IF source_supplier IS DISTINCT FROM NEW."supplierId" THEN
    RAISE EXCEPTION 'AP source supplier is missing or mismatched' USING ERRCODE = '23514';
  END IF;
  SELECT coalesce(sum(debit),0),coalesce(sum(credit),0) INTO debit_total,credit_total FROM "JournalLine" WHERE "journalEntryId" = header.id AND "accountId" = control_id;
  IF (NEW.kind IN ('invoice','credit-adjustment') AND (credit_total <> NEW.amount OR debit_total <> 0)) OR
    (NEW.kind IN ('payment','debit-note','debit-adjustment') AND (debit_total <> NEW.amount OR credit_total <> 0)) THEN
    RAISE EXCEPTION 'AP reference must equal the one-sided control-account movement' USING ERRCODE = '23514';
  END IF;
  NEW."invoiceSourceId" := invoice_source;
  NEW.date := header."postingDate";
  NEW."supplierName" := header."sourceSnapshot"->>'supplierName';
  IF header."sourceSnapshot"->>'dueDate' IS NOT NULL THEN
    IF header."sourceSnapshot"->>'dueDate' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Invalid AP due date' USING ERRCODE = '23514'; END IF;
    NEW."dueDate" := (header."sourceSnapshot"->>'dueDate')::date;
  ELSE NEW."dueDate" := NULL; END IF;
  NEW."approvedAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_payable_document_guard BEFORE INSERT ON "PayableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_payable_document_guard();

CREATE FUNCTION accounting_payable_allocation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment_doc "PayableDocument"; invoice_doc "PayableDocument";
BEGIN
  PERFORM accounting_assert_posting_date(NEW.date);
  UPDATE "PayableControl" SET revision = revision + 1 WHERE "companyId" = 'default';
  SELECT * INTO payment_doc FROM "PayableDocument" WHERE id = NEW."paymentId";
  SELECT * INTO invoice_doc FROM "PayableDocument" WHERE id = NEW."invoiceId";
  IF payment_doc.kind NOT IN ('payment','debit-note','debit-adjustment') OR invoice_doc.kind NOT IN ('invoice','credit-adjustment')
    OR payment_doc.id IS NULL OR invoice_doc.id IS NULL OR payment_doc."supplierId" <> invoice_doc."supplierId"
    OR NEW.date < payment_doc.date OR NEW.date < invoice_doc.date THEN
    RAISE EXCEPTION 'Invalid AP allocation direction, supplier or date' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."allocatedById" AND name = NEW."allocatedByName" AND role IN ('Admin','Accountant') AND status = 'Active') THEN
    RAISE EXCEPTION 'AP allocation requires accounting authority' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId" IN (payment_doc."journalEntryId",invoice_doc."journalEntryId") AND status = 'posted' AND "postingDate" <= NEW.date) THEN
    RAISE EXCEPTION 'Cannot allocate a reversed AP document' USING ERRCODE = '23514';
  END IF;
  IF payment_doc."sourceType" = 'supplier-payment' THEN
    RAISE EXCEPTION 'Legacy payments use their existing invoice relationship; do not duplicate allocations' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE FUNCTION accounting_ap_check_capacity(document_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE doc "PayableDocument"; cut DATE; used NUMERIC;
BEGIN
  SELECT * INTO doc FROM "PayableDocument" WHERE id = document_id;
  FOR cut IN
    SELECT doc.date UNION SELECT date FROM "PayableAllocationEvent" WHERE "paymentId" = doc.id OR "invoiceId" = doc.id
    UNION SELECT date FROM "PayableDocument" WHERE "sourceType" = 'supplier-payment' AND "invoiceSourceId" = doc."sourceId" AND doc.kind = 'invoice'
  LOOP
    IF cut < doc.date OR EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId" = doc."journalEntryId" AND status = 'posted' AND "postingDate" <= cut) THEN CONTINUE; END IF;
    SELECT coalesce(sum(a.amount),0) INTO used FROM "PayableAllocationEvent" a
      JOIN "PayableDocument" other ON other.id = CASE WHEN a."paymentId" = doc.id THEN a."invoiceId" ELSE a."paymentId" END
      WHERE (a."paymentId" = doc.id OR a."invoiceId" = doc.id) AND a.date <= cut
        AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId" = other."journalEntryId" AND r.status = 'posted' AND r."postingDate" <= cut);
    IF doc.kind = 'invoice' THEN
      SELECT used + coalesce(sum(p.amount),0) INTO used FROM "PayableDocument" p
        WHERE p."sourceType" = 'supplier-payment' AND p."invoiceSourceId" = doc."sourceId" AND p."supplierId" = doc."supplierId" AND p.date <= cut
          AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId" = p."journalEntryId" AND r.status = 'posted' AND r."postingDate" <= cut);
    END IF;
    IF used > doc.amount THEN RAISE EXCEPTION 'AP allocation exceeds document balance' USING ERRCODE = '23514'; END IF;
  END LOOP;
END $$;
CREATE FUNCTION accounting_ap_capacity_document() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id TEXT;
BEGIN
 PERFORM accounting_ap_check_capacity(NEW.id);
 IF NEW."sourceType"='supplier-payment' THEN
   FOR target_id IN SELECT id FROM "PayableDocument" WHERE "sourceType"='purchase' AND "sourceId"=NEW."invoiceSourceId" LOOP
     PERFORM accounting_ap_check_capacity(target_id);
   END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_ap_capacity_document AFTER INSERT ON "PayableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_ap_capacity_document();
CREATE TRIGGER accounting_payable_document_immutable BEFORE UPDATE OR DELETE ON "PayableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_payable_control_no_truncate BEFORE TRUNCATE ON "PayableControl" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_payable_document_no_truncate BEFORE TRUNCATE ON "PayableDocument" EXECUTE FUNCTION accounting_immutable();
CREATE FUNCTION accounting_ap_batch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM accounting_assert_posting_date(NEW.date);
 UPDATE "PayableControl" SET revision=revision+1 WHERE "companyId"='default';
 IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM "User" WHERE id=NEW."allocatedById" AND name=NEW."allocatedByName" AND role IN ('Admin','Accountant') AND status='Active') THEN
   RAISE EXCEPTION 'Allocation batch requires accounting authority and AP configuration' USING ERRCODE='23514';
 END IF;
 IF NEW.reference LIKE 'POST:%' AND NOT EXISTS (
   SELECT 1 FROM "PayableDocument" d JOIN "JournalEntry" j ON j.id=d."journalEntryId"
   WHERE d.id=NEW."paymentId" AND NEW.reference='POST:'||upper(j."sourceSnapshot"->>'apWorkflowId')
 ) THEN RAISE EXCEPTION 'Internal allocation reference must belong to its journal workflow' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_ap_batch_guard BEFORE INSERT ON "PayableAllocationBatch" FOR EACH ROW EXECUTE FUNCTION accounting_ap_batch_guard();
CREATE FUNCTION accounting_ap_event_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE batch "PayableAllocationBatch";
BEGIN
 SELECT * INTO batch FROM "PayableAllocationBatch" WHERE id=NEW."batchId" FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Allocation batch missing' USING ERRCODE='23514'; END IF;
 NEW."paymentId":=batch."paymentId"; NEW.date:=batch.date; NEW."allocatedById":=batch."allocatedById"; NEW."allocatedByName":=batch."allocatedByName"; NEW.reason:=batch.reason;
 RETURN NEW;
END $$;
CREATE TRIGGER a_ap_event_context BEFORE INSERT ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_ap_event_context();
CREATE TRIGGER b_ap_event_guard BEFORE INSERT ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_payable_allocation_guard();
CREATE FUNCTION accounting_ap_event_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM accounting_ap_check_capacity(NEW."paymentId"); PERFORM accounting_ap_check_capacity(NEW."invoiceId"); RETURN NEW; END $$;
CREATE TRIGGER accounting_ap_event_capacity AFTER INSERT ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_ap_event_capacity();
CREATE FUNCTION accounting_ap_batch_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE batch "PayableAllocationBatch"; total NUMERIC; count_lines INTEGER;
BEGIN
 SELECT * INTO batch FROM "PayableAllocationBatch" WHERE id=NEW.id;
 SELECT sum(amount),count(*) INTO total,count_lines FROM "PayableAllocationEvent" WHERE "batchId"=batch.id;
 IF count_lines < 1 OR total IS DISTINCT FROM batch.amount THEN RAISE EXCEPTION 'Allocation batch total must equal all lines' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ap_batch_commit_check AFTER INSERT ON "PayableAllocationBatch" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ap_batch_commit_check();
CREATE FUNCTION accounting_ap_workflow_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor_role TEXT; control_id TEXT; doc "PayableDocument"; account_type TEXT; header "JournalEntry";
BEGIN
 SELECT role::text INTO actor_role FROM "User" WHERE id=NEW."updatedById" AND name=NEW."updatedByName" AND status='Active';
 IF actor_role IS NULL THEN RAISE EXCEPTION 'Active AP actor required' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.status<>'draft' OR actor_role NOT IN ('Admin','Accountant') OR NEW."createdById"<>NEW."updatedById" OR NEW."createdByName"<>NEW."updatedByName"
     OR NEW."approvedById" IS NOT NULL OR NEW."approvedByName" IS NOT NULL OR NEW."approvedAt" IS NOT NULL OR NEW."approvalReason" IS NOT NULL THEN
     RAISE EXCEPTION 'AP workflow must start as an unapproved accounting draft' USING ERRCODE='23514';
   END IF;
   IF EXISTS (SELECT 1 FROM "JournalSourceClaim" WHERE "sourceType"=NEW."sourceType" AND "sourceId"=NEW."sourceId") THEN
     RAISE EXCEPTION 'AP source already posted; use reviewed reference adoption' USING ERRCODE='23514';
   END IF;
   NEW.revision:=1; NEW."createdAt":=CURRENT_TIMESTAMP;
 ELSE
   IF (to_jsonb(NEW)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedDocumentId','voidedById','voidedByName','voidedAt','voidReason']) IS DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['status','revision','updatedById','updatedByName','updatedAt','approvedById','approvedByName','approvedAt','approvalReason','postedDocumentId','voidedById','voidedByName','voidedAt','voidReason']) THEN
     RAISE EXCEPTION 'AP request payload is immutable' USING ERRCODE='23514';
   END IF;
   IF OLD.status='draft' AND NEW.status='approved' THEN
     IF actor_role<>'Admin' OR NEW."approvedById" IS DISTINCT FROM NEW."updatedById" OR NEW."approvedByName" IS DISTINCT FROM NEW."updatedByName" OR NEW."createdById"=NEW."approvedById" THEN
       RAISE EXCEPTION 'Independent Admin approval is required' USING ERRCODE='23514';
     END IF;
     NEW."approvedAt":=CURRENT_TIMESTAMP;
   ELSIF OLD.status='approved' AND NEW.status='posted' THEN
     IF actor_role NOT IN ('Admin','Accountant') OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName"
       OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN
       RAISE EXCEPTION 'Frozen AP approval required for posting' USING ERRCODE='23514';
     END IF;
     SELECT * INTO doc FROM "PayableDocument" WHERE id=NEW."postedDocumentId";
     SELECT * INTO header FROM "JournalEntry" WHERE id=doc."journalEntryId";
     IF doc.id IS NULL OR doc.kind<>NEW.kind OR doc."sourceType"<>NEW."sourceType" OR doc."sourceId"<>NEW."sourceId" OR doc."supplierId"<>NEW."supplierId"
       OR doc.amount<>NEW.amount OR doc.date<>NEW."postingDate" OR doc."dueDate" IS DISTINCT FROM NEW."dueDate" OR doc."approvedById"<>NEW."approvedById"
       OR header."sourceSnapshot"->>'apWorkflowId' IS DISTINCT FROM NEW.id OR header."sourceSnapshot"->>'counterAccountId' IS DISTINCT FROM NEW."counterAccountId" THEN
       RAISE EXCEPTION 'Posted AP document must match approved workflow' USING ERRCODE='23514';
     END IF;
     IF (SELECT count(*) FROM "JournalLine" WHERE "journalEntryId"=header.id)<>2 OR
       EXISTS (SELECT 1 FROM "JournalLine" WHERE "journalEntryId"=header.id AND "accountId" NOT IN (NEW."counterAccountId",(SELECT "accountId" FROM "PayableControl" WHERE "companyId"='default'))) THEN
       RAISE EXCEPTION 'AP journal must use only its approved control and counter accounts' USING ERRCODE='23514';
     END IF;
   ELSIF OLD.status IN ('draft','approved') AND NEW.status='voided' THEN
     IF actor_role<>'Admin' OR NEW."voidedById" IS DISTINCT FROM NEW."updatedById" OR NEW."voidedByName" IS DISTINCT FROM NEW."updatedByName"
       OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById" OR NEW."approvedByName" IS DISTINCT FROM OLD."approvedByName"
       OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" OR NEW."approvalReason" IS DISTINCT FROM OLD."approvalReason" THEN
       RAISE EXCEPTION 'Admin must void the unchanged unposted request' USING ERRCODE='23514';
     END IF;
     NEW."voidedAt":=CURRENT_TIMESTAMP;
   ELSE RAISE EXCEPTION 'Invalid or immutable AP workflow transition' USING ERRCODE='23514'; END IF;
   NEW.revision:=OLD.revision+1;
 END IF;
 IF (NEW.kind='invoice' AND NEW."sourceType"<>'purchase') OR (NEW.kind='payment' AND NEW."sourceType" NOT IN ('ap-payment','supplier-payment')) OR
    (NEW.kind='debit-note' AND NEW."sourceType"<>'ap-debit-note') OR (NEW.kind IN ('credit-adjustment','debit-adjustment') AND NEW."sourceType"<>'ap-adjustment') THEN
   RAISE EXCEPTION 'Invalid AP workflow source type' USING ERRCODE='23514';
 END IF;
 IF NEW."sourceType" IN ('ap-payment','ap-debit-note','ap-adjustment') AND NEW."sourceId" !~ '^[A-Z0-9][A-Z0-9_.:/-]{0,119}$' THEN
   RAISE EXCEPTION 'AP business reference must be canonical' USING ERRCODE='23514';
 END IF;
 IF NEW."sourceType"='ap-payment' AND (EXISTS (SELECT 1 FROM "SupplierPayment" WHERE upper(id)=NEW."sourceId" OR upper("voucherNumber")=NEW."sourceId")
   OR EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType"='supplier-payment' AND (upper("entityId")=NEW."sourceId" OR upper(snapshot->>'voucherNumber')=NEW."sourceId"))) THEN
   RAISE EXCEPTION 'Use the canonical existing payment, not a duplicate AP payment' USING ERRCODE='23514';
 END IF;
 IF NEW.status<>'voided' THEN
   SELECT "accountId" INTO control_id FROM "PayableControl" WHERE "companyId"='default';
   IF NOT FOUND OR control_id=NEW."counterAccountId" THEN RAISE EXCEPTION 'Valid AP control/counter mapping required' USING ERRCODE='23514'; END IF;
   PERFORM accounting_assert_ledger_account(NEW."counterAccountId");
   SELECT type INTO account_type FROM "LedgerAccount" WHERE id=NEW."counterAccountId";
   IF (NEW.kind='payment' AND account_type<>'asset') OR (NEW.kind='invoice' AND account_type<>'expense') OR (NEW.kind='debit-note' AND account_type<>'expense') THEN
     RAISE EXCEPTION 'Invalid AP counter-account classification' USING ERRCODE='23514';
   END IF;
 END IF;
 IF NEW.snapshot->>'supplierId' IS DISTINCT FROM NEW."supplierId" OR NEW.snapshot->>'supplierName' IS DISTINCT FROM NEW."supplierName"
   OR NEW.snapshot->>'amount' IS DISTINCT FROM NEW.amount::text THEN
   RAISE EXCEPTION 'AP request snapshot must match its monetary payload' USING ERRCODE='23514';
 END IF;
 NEW."updatedAt":=CURRENT_TIMESTAMP; RETURN NEW;
END $$;
CREATE TRIGGER accounting_ap_workflow_guard BEFORE INSERT OR UPDATE ON "PayableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_ap_workflow_guard();
CREATE FUNCTION accounting_ap_workflow_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "PayableWorkflowEvent" (id,"workflowId","documentId",action,"actorId","actorName",reason,snapshot)
   VALUES (md5(random()::text||clock_timestamp()::text),NEW.id,NEW."postedDocumentId",CASE WHEN TG_OP='INSERT' THEN 'create' ELSE NEW.status END,
     NEW."updatedById",NEW."updatedByName",coalesce(NEW."voidReason",NEW."approvalReason",NEW.description),to_jsonb(NEW));
 RETURN NEW;
END $$;
CREATE TRIGGER accounting_ap_workflow_audit AFTER INSERT OR UPDATE ON "PayableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_ap_workflow_audit();
CREATE FUNCTION accounting_ap_managed_journal_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' AND NEW."sourceSnapshot" ? 'apWorkflowId' AND NOT EXISTS (
   SELECT 1 FROM "PayableWorkflow" w JOIN "PayableDocument" d ON d.id=w."postedDocumentId"
   WHERE w.id=NEW."sourceSnapshot"->>'apWorkflowId' AND w.status='posted' AND d."journalEntryId"=NEW.id
 ) THEN RAISE EXCEPTION 'Managed AP posting requires atomic workflow and document linkage' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ap_managed_journal_check AFTER INSERT OR UPDATE ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ap_managed_journal_check();
CREATE TRIGGER accounting_ap_workflow_no_delete BEFORE DELETE ON "PayableWorkflow" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_workflow_event_immutable BEFORE UPDATE OR DELETE ON "PayableWorkflowEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_batch_immutable BEFORE UPDATE OR DELETE ON "PayableAllocationBatch" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_allocation_event_immutable BEFORE UPDATE OR DELETE ON "PayableAllocationEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_workflow_no_truncate BEFORE TRUNCATE ON "PayableWorkflow" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_workflow_event_no_truncate BEFORE TRUNCATE ON "PayableWorkflowEvent" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_batch_no_truncate BEFORE TRUNCATE ON "PayableAllocationBatch" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ap_allocation_event_no_truncate BEFORE TRUNCATE ON "PayableAllocationEvent" EXECUTE FUNCTION accounting_immutable();
-- Recheck a batch on every event insert, including attempts to supplement an
-- already committed immutable batch.
CREATE FUNCTION accounting_ap_event_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected NUMERIC; actual NUMERIC;
BEGIN
 SELECT amount INTO expected FROM "PayableAllocationBatch" WHERE id=NEW."batchId";
 SELECT sum(amount) INTO actual FROM "PayableAllocationEvent" WHERE "batchId"=NEW."batchId";
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Allocation batch total must equal all lines' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ap_event_commit_check AFTER INSERT ON "PayableAllocationEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ap_event_commit_check();
CREATE FUNCTION accounting_ap_posted_plan_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment_document_id TEXT; batch_id TEXT;
BEGIN
 IF NEW.status<>'posted' THEN RETURN NULL; END IF;
 payment_document_id:=NEW."postedDocumentId";
 SELECT id INTO batch_id FROM "PayableAllocationBatch" WHERE reference='POST:'||upper(NEW.id) AND "paymentId"=payment_document_id;
 IF jsonb_array_length(NEW.allocations)>0 AND batch_id IS NULL THEN RAISE EXCEPTION 'Approved AP allocation plan must post atomically' USING ERRCODE='23514'; END IF;
 IF EXISTS (
   (SELECT value->>'invoiceId', (value->>'amount')::numeric FROM jsonb_array_elements(NEW.allocations)
    EXCEPT ALL SELECT "invoiceId", amount FROM "PayableAllocationEvent" WHERE "batchId"=batch_id)
   UNION ALL
   (SELECT "invoiceId", amount FROM "PayableAllocationEvent" WHERE "batchId"=batch_id
    EXCEPT ALL SELECT value->>'invoiceId', (value->>'amount')::numeric FROM jsonb_array_elements(NEW.allocations))
 ) THEN RAISE EXCEPTION 'Posted allocations must equal the approved plan' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_ap_posted_plan_check AFTER INSERT OR UPDATE ON "PayableWorkflow" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_ap_posted_plan_check();
