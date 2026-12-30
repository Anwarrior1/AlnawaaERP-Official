-- AC-05 read-only reporting foundation. No operational data writes or backfill.
CREATE TABLE "ReceivableControl" (
  "companyId" TEXT PRIMARY KEY DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "accountId" TEXT NOT NULL UNIQUE REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  "configuredById" TEXT NOT NULL,
  "configuredByName" TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
  "configuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "ReceivableDocument" (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('invoice','payment','credit-note','debit-adjustment','credit-adjustment')),
  "customerId" TEXT NOT NULL CHECK (length("customerId") BETWEEN 1 AND 160),
  "customerName" TEXT NOT NULL CHECK ("customerName" ~ '[^[:space:]]'),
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
CREATE INDEX "ReceivableDocument_customerId_date_idx" ON "ReceivableDocument"("customerId",date);
CREATE TABLE "ReceivableAllocation" (
  id TEXT PRIMARY KEY,
  "creditId" TEXT NOT NULL REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
  "debitId" TEXT NOT NULL REFERENCES "ReceivableDocument"(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  amount NUMERIC(14,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  "allocatedById" TEXT NOT NULL,
  "allocatedByName" TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("creditId","debitId"),
  CHECK ("creditId" <> "debitId")
);
CREATE INDEX "ReceivableAllocation_date_idx" ON "ReceivableAllocation"(date);

CREATE FUNCTION accounting_receivable_control_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'revision') IS DISTINCT FROM (to_jsonb(OLD) - 'revision') OR NEW.revision <> OLD.revision + 1 THEN
      RAISE EXCEPTION 'AR control mapping is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."configuredById" AND name = NEW."configuredByName" AND role = 'Admin' AND status = 'Active') THEN
    RAISE EXCEPTION 'AR control mapping requires an active Admin review' USING ERRCODE = '23514';
  END IF;
  PERFORM accounting_assert_ledger_account(NEW."accountId");
  IF NOT EXISTS (SELECT 1 FROM "LedgerAccount" WHERE id = NEW."accountId" AND type = 'asset') THEN
    RAISE EXCEPTION 'AR control must be an asset posting account' USING ERRCODE = '23514';
  END IF;
  INSERT INTO "LedgerAccountReference" (id,"accountId",kind,"sourceType","sourceId","createdById","createdByName")
    VALUES (md5(random()::text || clock_timestamp()::text),NEW."accountId",'mapping','ar-control',NEW."companyId",NEW."configuredById",NEW."configuredByName");
  NEW.revision := 0; NEW."configuredAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_receivable_control_guard BEFORE INSERT OR UPDATE ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION accounting_receivable_control_guard();
CREATE TRIGGER accounting_receivable_control_no_delete BEFORE DELETE ON "ReceivableControl" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION accounting_receivable_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry"; control_id TEXT; debit_total NUMERIC; credit_total NUMERIC; source_customer TEXT; invoice_source TEXT; source_amount NUMERIC;
BEGIN
  UPDATE "ReceivableControl" SET revision = revision + 1 WHERE "companyId" = 'default' RETURNING "accountId" INTO control_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'AR control account is not configured' USING ERRCODE = '23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."approvedById" AND name = NEW."approvedByName" AND role = 'Admin' AND status = 'Active') THEN
    RAISE EXCEPTION 'AR references require an active Admin approval' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO header FROM "JournalEntry" WHERE id = NEW."journalEntryId";
  IF NOT FOUND OR header.status <> 'posted' OR header."originalJournalId" IS NOT NULL THEN
    RAISE EXCEPTION 'AR reference requires a posted original journal' USING ERRCODE = '23514';
  END IF;
  IF NEW."sourceType" IS DISTINCT FROM header."sourceType" OR NEW."sourceId" IS DISTINCT FROM header."sourceId"
    OR NEW."customerId" IS DISTINCT FROM (header."sourceSnapshot"->>'customerId')
    OR coalesce(header."sourceSnapshot"->>'amount','') !~ '^[0-9]{1,11}(\.[0-9]{1,3})?$'
    OR NEW.amount IS DISTINCT FROM (header."sourceSnapshot"->>'amount')::numeric THEN
    RAISE EXCEPTION 'AR reference must match its immutable journal source snapshot' USING ERRCODE = '23514';
  END IF;
  IF (NEW.kind = 'invoice' AND NEW."sourceType" <> 'sale') OR
    (NEW.kind = 'payment' AND NEW."sourceType" NOT IN ('customer-payment','ar-receipt')) OR
    (NEW.kind = 'credit-note' AND NEW."sourceType" <> 'ar-credit-note') OR
    (NEW.kind IN ('debit-adjustment','credit-adjustment') AND (NEW."sourceType" <> 'ar-adjustment' OR header."sourceSnapshot"->>'kind' IS DISTINCT FROM NEW.kind)) THEN
    RAISE EXCEPTION 'Invalid canonical AR source type' USING ERRCODE = '23514';
  END IF;
  IF NEW."sourceType" = 'ar-receipt' AND (EXISTS (SELECT 1 FROM "CustomerPayment" WHERE id = NEW."sourceId")
    OR EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType" = 'customer-payment' AND "entityId" = NEW."sourceId")) THEN
    RAISE EXCEPTION 'Existing receipts require their canonical customer-payment identity' USING ERRCODE = '23514';
  END IF;
  IF NEW."sourceType" = 'sale' THEN
    SELECT "customerId" INTO source_customer FROM "Sale" WHERE id = NEW."sourceId";
    IF NOT FOUND THEN SELECT snapshot->>'customerId' INTO source_customer FROM "FinancialVoid" WHERE "entityType" = 'sale' AND "entityId" = NEW."sourceId"; END IF;
  ELSIF NEW."sourceType" = 'customer-payment' THEN
    SELECT "customerId","saleId",amount INTO source_customer,invoice_source,source_amount FROM "CustomerPayment" WHERE id = NEW."sourceId";
    IF NOT FOUND THEN SELECT snapshot->>'customerId',snapshot->>'saleId',(snapshot->>'amount')::numeric INTO source_customer,invoice_source,source_amount
      FROM "FinancialVoid" WHERE "entityType" = 'customer-payment' AND "entityId" = NEW."sourceId"; END IF;
    IF source_amount IS DISTINCT FROM NEW.amount THEN RAISE EXCEPTION 'Legacy receipt amount must match its source' USING ERRCODE = '23514'; END IF;
    IF NOT EXISTS (SELECT 1 FROM "Sale" WHERE id = invoice_source AND "customerId" = NEW."customerId")
      AND NOT EXISTS (SELECT 1 FROM "FinancialVoid" WHERE "entityType" = 'sale' AND "entityId" = invoice_source AND snapshot->>'customerId' = NEW."customerId") THEN
      RAISE EXCEPTION 'Legacy receipt invoice/customer relationship is invalid' USING ERRCODE = '23514';
    END IF;
  ELSE
    SELECT id INTO source_customer FROM "Customer" WHERE id = NEW."customerId";
  END IF;
  IF source_customer IS DISTINCT FROM NEW."customerId" THEN
    RAISE EXCEPTION 'AR source customer is missing or mismatched' USING ERRCODE = '23514';
  END IF;
  SELECT coalesce(sum(debit),0),coalesce(sum(credit),0) INTO debit_total,credit_total FROM "JournalLine" WHERE "journalEntryId" = header.id AND "accountId" = control_id;
  IF (NEW.kind IN ('invoice','debit-adjustment') AND (debit_total <> NEW.amount OR credit_total <> 0)) OR
    (NEW.kind IN ('payment','credit-note','credit-adjustment') AND (credit_total <> NEW.amount OR debit_total <> 0)) THEN
    RAISE EXCEPTION 'AR reference must equal the one-sided control-account movement' USING ERRCODE = '23514';
  END IF;
  NEW."invoiceSourceId" := invoice_source;
  NEW.date := header."postingDate";
  NEW."customerName" := header."sourceSnapshot"->>'customerName';
  IF header."sourceSnapshot"->>'dueDate' IS NOT NULL THEN
    IF header."sourceSnapshot"->>'dueDate' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Invalid AR due date' USING ERRCODE = '23514'; END IF;
    NEW."dueDate" := (header."sourceSnapshot"->>'dueDate')::date;
  ELSE NEW."dueDate" := NULL; END IF;
  NEW."approvedAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_receivable_document_guard BEFORE INSERT ON "ReceivableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_receivable_document_guard();

CREATE FUNCTION accounting_receivable_allocation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE credit_doc "ReceivableDocument"; debit_doc "ReceivableDocument";
BEGIN
  PERFORM accounting_assert_posting_date(NEW.date);
  UPDATE "ReceivableControl" SET revision = revision + 1 WHERE "companyId" = 'default';
  SELECT * INTO credit_doc FROM "ReceivableDocument" WHERE id = NEW."creditId";
  SELECT * INTO debit_doc FROM "ReceivableDocument" WHERE id = NEW."debitId";
  IF credit_doc.kind NOT IN ('payment','credit-note','credit-adjustment') OR debit_doc.kind NOT IN ('invoice','debit-adjustment')
    OR credit_doc.id IS NULL OR debit_doc.id IS NULL OR credit_doc."customerId" <> debit_doc."customerId"
    OR NEW.date < credit_doc.date OR NEW.date < debit_doc.date THEN
    RAISE EXCEPTION 'Invalid AR allocation direction, customer or date' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE id = NEW."allocatedById" AND name = NEW."allocatedByName" AND role IN ('Admin','Accountant') AND status = 'Active') THEN
    RAISE EXCEPTION 'AR allocation requires accounting authority' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId" IN (credit_doc."journalEntryId",debit_doc."journalEntryId") AND status = 'posted' AND "postingDate" <= NEW.date) THEN
    RAISE EXCEPTION 'Cannot allocate a reversed AR document' USING ERRCODE = '23514';
  END IF;
  IF credit_doc."sourceType" = 'customer-payment' THEN
    RAISE EXCEPTION 'Legacy receipts use their existing invoice relationship; do not duplicate allocations' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_receivable_allocation_guard BEFORE INSERT ON "ReceivableAllocation" FOR EACH ROW EXECUTE FUNCTION accounting_receivable_allocation_guard();

-- Check all allocation-date cut points, including future/backdated entries.
-- The control revision above serializes these cross-row checks.
CREATE FUNCTION accounting_ar_check_capacity(document_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE doc "ReceivableDocument"; cut DATE; used NUMERIC;
BEGIN
  SELECT * INTO doc FROM "ReceivableDocument" WHERE id = document_id;
  FOR cut IN
    SELECT doc.date UNION SELECT date FROM "ReceivableAllocation" WHERE "creditId" = doc.id OR "debitId" = doc.id
    UNION SELECT date FROM "ReceivableDocument" WHERE "sourceType" = 'customer-payment' AND "invoiceSourceId" = doc."sourceId" AND doc.kind = 'invoice'
  LOOP
    IF cut < doc.date OR EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId" = doc."journalEntryId" AND status = 'posted' AND "postingDate" <= cut) THEN CONTINUE; END IF;
    SELECT coalesce(sum(a.amount),0) INTO used FROM "ReceivableAllocation" a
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
CREATE FUNCTION accounting_ar_capacity_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'ReceivableAllocation' THEN
    PERFORM accounting_ar_check_capacity(NEW."creditId"); PERFORM accounting_ar_check_capacity(NEW."debitId");
  ELSE
    PERFORM accounting_ar_check_capacity(NEW.id);
    IF NEW."sourceType" = 'customer-payment' THEN
      FOR target_id IN SELECT id FROM "ReceivableDocument" WHERE "sourceType" = 'sale' AND "sourceId" = NEW."invoiceSourceId" LOOP
        PERFORM accounting_ar_check_capacity(target_id);
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_ar_capacity_document AFTER INSERT ON "ReceivableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_ar_capacity_trigger();
CREATE TRIGGER accounting_ar_capacity_allocation AFTER INSERT ON "ReceivableAllocation" FOR EACH ROW EXECUTE FUNCTION accounting_ar_capacity_trigger();
CREATE TRIGGER accounting_receivable_document_immutable BEFORE UPDATE OR DELETE ON "ReceivableDocument" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_receivable_allocation_immutable BEFORE UPDATE OR DELETE ON "ReceivableAllocation" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_receivable_control_no_truncate BEFORE TRUNCATE ON "ReceivableControl" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_receivable_document_no_truncate BEFORE TRUNCATE ON "ReceivableDocument" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_receivable_allocation_no_truncate BEFORE TRUNCATE ON "ReceivableAllocation" EXECUTE FUNCTION accounting_immutable();
