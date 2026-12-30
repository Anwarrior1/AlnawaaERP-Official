BEGIN;

CREATE FUNCTION historical_payment_balance_only(before_row jsonb, after_row jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT before_row - ARRAY['totalPaid','remainingBalance','paymentStatus'] =
         after_row - ARRAY['totalPaid','remainingBalance','paymentStatus']
    AND (after_row->>'totalPaid')::numeric > (before_row->>'totalPaid')::numeric
$$;

-- Reconcile the narrow balance-only exception against the receipt and deposit
-- in the same transaction. Historic costs never supply payment amounts.
CREATE FUNCTION historical_payment_reconcile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE invoice "Sale"%ROWTYPE; receipt "CustomerPayment"%ROWTYPE;
  sale_id text; paid numeric; new_paid numeric; current_xid numeric;
BEGIN
  IF TG_TABLE_NAME = 'Sale' THEN
    IF NOT historical_payment_balance_only(to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NULL; END IF;
    sale_id := NEW.id;
  ELSE
    sale_id := NEW."saleId";
  END IF;

  -- The ordinary complete-source path keeps its existing workflows.
  IF NOT historical_invoice_has_issue('sale', sale_id, NULL, true) THEN RETURN NULL; END IF;
  PERFORM historical_invoice_assert_profile('sale', sale_id, NULL, false);
  SELECT * INTO STRICT invoice FROM "Sale" WHERE id = sale_id FOR NO KEY UPDATE;
  current_xid := mod(pg_current_xact_id()::text::numeric, 4294967296);
  SELECT coalesce(sum(amount), 0),
         coalesce(sum(amount) FILTER (WHERE xmin::text::numeric = current_xid), 0)
    INTO paid, new_paid FROM "CustomerPayment" WHERE "saleId" = sale_id;

  IF new_paid <= 0 OR paid > invoice.total OR invoice."totalPaid" IS DISTINCT FROM paid
    OR invoice."remainingBalance" IS DISTINCT FROM invoice.total - paid
    OR invoice."paymentStatus"::text IS DISTINCT FROM (CASE WHEN paid = invoice.total THEN 'Paid' ELSE 'Partially Paid' END)
    OR (TG_TABLE_NAME = 'Sale' AND ((to_jsonb(OLD)->>'totalPaid')::numeric <> paid - new_paid
       OR (to_jsonb(OLD)->>'remainingBalance')::numeric <> invoice.total - paid + new_paid
       OR (to_jsonb(NEW)->>'totalPaid')::numeric <> paid)) THEN
    RAISE EXCEPTION 'Historical invoice evidence requires review: payment balance mismatch' USING ERRCODE = '23514';
  END IF;

  FOR receipt IN SELECT * FROM "CustomerPayment" WHERE "saleId" = sale_id ORDER BY id FOR SHARE LOOP
    PERFORM historical_invoice_assert_profile('customer-payment', receipt.id, sale_id, false);
    IF receipt."customerId" IS DISTINCT FROM invoice."customerId"
      OR receipt."invoiceNumber" IS DISTINCT FROM invoice."invoiceNumber"
      OR receipt."invoiceTotal" IS DISTINCT FROM invoice.total
      OR receipt.amount <= 0
      OR NOT EXISTS (SELECT 1 FROM "AccountTransaction" m WHERE m.id = receipt."accountTransactionId"
        AND m."sourceId" = receipt.id AND m.source = 'customer_payment' AND m."accountId" = receipt."bankAccountId"
        AND m.date = receipt.date AND m.amount = receipt.amount AND m.type = 'deposit' AND NOT m.reversed FOR SHARE) THEN
      RAISE EXCEPTION 'Historical invoice evidence requires review: payment source mismatch' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE FUNCTION historical_payment_assert_recognized(receipt_id text, posting_date date)
RETURNS void LANGUAGE plpgsql VOLATILE AS $$
DECLARE receipt "CustomerPayment"%ROWTYPE; original_id text;
BEGIN
  PERFORM historical_invoice_assert_profile('customer-payment', receipt_id, NULL, false);
  SELECT * INTO receipt FROM "CustomerPayment" WHERE id = receipt_id FOR SHARE;
  IF FOUND THEN
    SELECT j.id INTO original_id
    FROM "ReceivableDocument" d JOIN "JournalEntry" j ON j.id = d."journalEntryId"
    JOIN "Sale" s ON s.id = d."sourceId" AND s."customerId" = receipt."customerId"
    WHERE d."sourceType" = 'sale' AND d."sourceId" = receipt."saleId" AND d.kind = 'invoice'
      AND d."customerId" = receipt."customerId" AND j.status = 'posted' AND d.date <= posting_date
      AND s."invoiceNumber" = receipt."invoiceNumber" AND s.total = receipt."invoiceTotal"
    FOR SHARE OF j, s;
  END IF;
  -- Recheck after the original journal lock, including for READ COMMITTED SQL.
  IF original_id IS NULL OR EXISTS (
    SELECT 1 FROM "JournalEntry" reversal WHERE reversal."originalJournalId" = original_id AND reversal.status = 'posted'
  ) THEN
    RAISE EXCEPTION 'Historical invoice evidence requires review: recognized invoice required for settlement' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION historical_payment_journal_guard(source_type text, source_id text, journal_snapshot jsonb, posting_date date)
RETURNS void LANGUAGE plpgsql VOLATILE AS $$
DECLARE workflow "ReceivableWorkflow"%ROWTYPE;
BEGIN
  IF source_type = 'customer-payment' THEN
    PERFORM historical_payment_assert_recognized(source_id, posting_date);
    RETURN;
  END IF;
  IF source_type = 'sale' AND journal_snapshot ? 'arWorkflowId' THEN
    SELECT * INTO workflow FROM "ReceivableWorkflow" WHERE id = journal_snapshot->>'arWorkflowId'
      AND kind = 'invoice' AND "sourceType" = source_type AND "sourceId" = source_id AND status = 'approved';
    IF FOUND THEN
      PERFORM historical_invoice_assert_profile(source_type, source_id, NULL, false);
      RETURN;
    END IF;
  END IF;
  PERFORM historical_invoice_assert(source_type, source_id);
END $$;
CREATE OR REPLACE FUNCTION historical_invoice_write_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE source_type TEXT; entry JSONB; document RECORD; require_line_amounts BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'Sale' AND TG_OP = 'UPDATE' THEN
    IF historical_payment_balance_only(to_jsonb(OLD), to_jsonb(NEW)) THEN
      PERFORM historical_invoice_assert_profile('sale', NEW.id, NULL, false);
      RETURN NEW;
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'AutomaticPostingPlan' THEN
    IF NEW."originalPlanId" IS NULL AND NEW.status IN ('draft', 'approved', 'posted') THEN
      SELECT "sourceType", "sourceId" INTO document FROM "AutomaticOperation" WHERE id = NEW."operationId";
      IF FOUND THEN
        PERFORM historical_invoice_assert_profile(document."sourceType", document."sourceId", NULL, document."sourceType" = 'sale');
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME IN ('ReceivableAllocation', 'ReceivableAllocationEvent') THEN
    FOR document IN SELECT "sourceType", "sourceId" FROM "ReceivableDocument" WHERE id IN (NEW."creditId", NEW."debitId")
    LOOP PERFORM historical_invoice_assert_profile(document."sourceType", document."sourceId", NULL, false); END LOOP;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'JournalEntry' THEN
    IF NEW.status = 'posted' AND NEW."originalJournalId" IS NULL THEN
      PERFORM historical_payment_journal_guard(NEW."sourceType", NEW."sourceId", NEW."sourceSnapshot", NEW."postingDate");
    END IF;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME IN ('JournalSourceClaim', 'ReceivableDocument', 'CashMovement', 'SalesAccountingWorkflow', 'ReceivableWorkflow') THEN
    IF TG_TABLE_NAME = 'JournalSourceClaim' THEN
      PERFORM historical_payment_journal_guard(NEW."sourceType", NEW."sourceId",
        (SELECT "sourceSnapshot" FROM "JournalEntry" WHERE id = NEW."journalEntryId"),
        (SELECT "postingDate" FROM "JournalEntry" WHERE id = NEW."journalEntryId"));
      RETURN NEW;
    END IF;
    IF TG_TABLE_NAME IN ('ReceivableDocument', 'ReceivableWorkflow') AND NEW."sourceType" = 'customer-payment' THEN
      IF TG_TABLE_NAME = 'ReceivableDocument' THEN
        PERFORM historical_payment_assert_recognized(NEW."sourceId", NEW.date);
      ELSIF NEW.status <> 'voided' THEN
        PERFORM historical_payment_assert_recognized(NEW."sourceId", NEW."postingDate");
      END IF;
    END IF;
    require_line_amounts := TG_TABLE_NAME = 'SalesAccountingWorkflow';
    PERFORM historical_invoice_assert_profile(NEW."sourceType", NEW."sourceId", NULL, require_line_amounts);
    RETURN NEW;
  END IF;
  source_type := CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' WHEN 'SaleItem' THEN 'sale-item'
    WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'DeliveryReceipt' THEN 'delivery-receipt'
    WHEN 'AccountTransaction' THEN 'account-transaction' END;
  IF TG_OP <> 'INSERT' AND source_type = 'customer-payment' THEN
    IF TG_OP = 'DELETE' OR to_jsonb(OLD) - 'sortOrder' IS DISTINCT FROM to_jsonb(NEW) - 'sortOrder' THEN
      PERFORM historical_invoice_assert('sale', OLD."saleId");
    END IF;
  ELSIF TG_OP <> 'INSERT' AND source_type = 'account-transaction' THEN
    IF TG_OP = 'DELETE' OR to_jsonb(OLD) - 'sortOrder' IS DISTINCT FROM to_jsonb(NEW) - 'sortOrder' THEN
      SELECT "saleId" INTO document FROM "CustomerPayment" WHERE "accountTransactionId" = OLD.id;
      IF FOUND THEN PERFORM historical_invoice_assert('sale', document."saleId"); END IF;
    END IF;
  END IF;
  -- Admin edits/voids require line evidence. A payment or delivery document
  -- does not use invoice line prices or costs to establish its own amount.
  require_line_amounts := source_type IN ('sale', 'sale-item');
  IF TG_OP <> 'INSERT' THEN
    entry := to_jsonb(OLD);
    PERFORM historical_invoice_assert_profile(source_type, entry->>'id', entry->>'saleId', require_line_amounts);
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  entry := to_jsonb(NEW);
  PERFORM historical_invoice_assert_profile(source_type, entry->>'id', entry->>'saleId', require_line_amounts);
  IF source_type = 'customer-payment' THEN
    IF TG_OP = 'INSERT' AND historical_invoice_has_issue('sale', NEW."saleId", NULL, true) THEN
      PERFORM id FROM "Sale" WHERE id = NEW."saleId" FOR NO KEY UPDATE;
    END IF;
    PERFORM historical_invoice_assert_profile('account-transaction', entry->>'accountTransactionId', NULL, false);
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE routine text;
BEGIN
  FOREACH routine IN ARRAY ARRAY['historical_payment_balance_only(jsonb,jsonb)', 'historical_payment_reconcile()',
      'historical_payment_assert_recognized(text,date)', 'historical_payment_journal_guard(text,text,jsonb,date)'] LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path TO pg_catalog, %I, pg_temp', routine, current_schema());
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', routine);
  END LOOP;
END $$;
CREATE CONSTRAINT TRIGGER historical_payment_sale_reconcile AFTER UPDATE ON "Sale"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION historical_payment_reconcile();
CREATE CONSTRAINT TRIGGER historical_payment_receipt_reconcile AFTER INSERT ON "CustomerPayment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION historical_payment_reconcile();
COMMIT;
