BEGIN;

-- Shared locks permit independent financial writes to coexist. Appending
-- evidence advances the row version, so a serializable financial transaction
-- with an older snapshot cannot acquire the lock and use an older decision.
CREATE TABLE "HistoricalInvoiceIntegrityEpoch" (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  revision BIGINT NOT NULL DEFAULT 0
);
INSERT INTO "HistoricalInvoiceIntegrityEpoch" DEFAULT VALUES;
REVOKE ALL ON "HistoricalInvoiceIntegrityEpoch" FROM PUBLIC;

CREATE FUNCTION historical_invoice_source_row(source_type TEXT, source_id TEXT) RETURNS JSONB
LANGUAGE plpgsql STABLE AS $$
BEGIN
  CASE source_type
    WHEN 'sale' THEN RETURN (SELECT to_jsonb(x) FROM "Sale" x WHERE id = source_id);
    WHEN 'sale-item' THEN RETURN (SELECT to_jsonb(x) FROM "SaleItem" x WHERE id = source_id);
    WHEN 'customer-payment' THEN RETURN (SELECT to_jsonb(x) FROM "CustomerPayment" x WHERE id = source_id);
    WHEN 'delivery-receipt' THEN RETURN (SELECT to_jsonb(x) FROM "DeliveryReceipt" x WHERE id = source_id);
    WHEN 'account-transaction' THEN RETURN (SELECT to_jsonb(x) FROM "AccountTransaction" x WHERE id = source_id);
    ELSE RETURN NULL;
  END CASE;
END $$;

-- This stage admits observations of unresolved evidence by the schema owner
-- only. There is no application routine to certify or correct a historical fact.
CREATE FUNCTION historical_invoice_evidence_epoch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('verified-recorded', 'derived-verified') THEN
    RAISE EXCEPTION 'Historical invoice evidence verification is unavailable' USING ERRCODE = '42501';
  END IF;
  UPDATE "HistoricalInvoiceIntegrityEpoch" SET revision = revision + 1 WHERE id;
  IF NOT FOUND OR historical_invoice_source_row(NEW."sourceType", NEW."sourceId") IS NULL THEN
    RAISE EXCEPTION 'Historical invoice evidence source is unavailable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER a_historical_invoice_evidence_epoch
  BEFORE INSERT ON "HistoricalInvoiceEvidence" FOR EACH ROW
  EXECUTE FUNCTION historical_invoice_evidence_epoch();

CREATE FUNCTION historical_invoice_assert(source_type TEXT, source_id TEXT, source_sale_id TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql VOLATILE AS $$
DECLARE source JSONB; sale_id TEXT; payment_id TEXT; bank_id TEXT;
BEGIN
  IF source_id IS NULL OR source_type IS NULL OR source_type NOT IN
    ('sale', 'sale-item', 'customer-payment', 'delivery-receipt', 'account-transaction') THEN RETURN; END IF;
  PERFORM revision FROM "HistoricalInvoiceIntegrityEpoch" WHERE id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Historical invoice integrity state is unavailable' USING ERRCODE = '23514'; END IF;
  source := historical_invoice_source_row(source_type, source_id);
  sale_id := CASE WHEN source_type = 'sale' THEN source_id
    ELSE coalesce(source_sale_id, source->>'saleId') END;
  IF source_type = 'account-transaction' THEN
    SELECT id, "saleId" INTO payment_id, sale_id FROM "CustomerPayment" WHERE "accountTransactionId" = source_id;
  ELSIF source_type = 'customer-payment' THEN
    payment_id := source_id;
    bank_id := source->>'accountTransactionId';
  END IF;
  IF EXISTS (
    SELECT 1 FROM (
      SELECT DISTINCT ON (e."sourceType", e."sourceId", e."fieldPath") e.*
      FROM "HistoricalInvoiceEvidence" e
      WHERE (e."sourceType" = source_type AND e."sourceId" = source_id)
        OR (e."sourceType" = 'sale' AND e."sourceId" = sale_id)
        OR (e."sourceType" = 'sale-item' AND EXISTS (
          SELECT 1 FROM "SaleItem" i WHERE i.id = e."sourceId" AND i."saleId" = sale_id))
        OR (e."sourceType" = 'customer-payment' AND e."sourceId" = payment_id)
        OR (e."sourceType" = 'account-transaction' AND e."sourceId" = bank_id)
      ORDER BY e."sourceType", e."sourceId", e."fieldPath", e."revision" DESC
    ) latest
    WHERE latest.status IN ('missing', 'invalid', 'unverified-legacy-fallback')
      OR (historical_invoice_source_row(latest."sourceType", latest."sourceId")->latest."fieldPath")
        IS DISTINCT FROM latest."effectiveValue"
  ) THEN
    RAISE EXCEPTION 'Historical invoice evidence requires review' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION historical_invoice_write_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE source_type TEXT; entry JSONB; document RECORD;
BEGIN
  IF TG_TABLE_NAME IN ('ReceivableAllocation', 'ReceivableAllocationEvent') THEN
    FOR document IN SELECT "sourceType", "sourceId" FROM "ReceivableDocument" WHERE id IN (NEW."creditId", NEW."debitId")
    LOOP PERFORM historical_invoice_assert(document."sourceType", document."sourceId"); END LOOP;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'JournalEntry' THEN
    IF NEW.status = 'posted' AND NEW."originalJournalId" IS NULL THEN
      PERFORM historical_invoice_assert(NEW."sourceType", NEW."sourceId");
    END IF;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME IN ('JournalSourceClaim', 'ReceivableDocument', 'CashMovement', 'SalesAccountingWorkflow', 'ReceivableWorkflow') THEN
    PERFORM historical_invoice_assert(NEW."sourceType", NEW."sourceId");
    RETURN NEW;
  END IF;
  source_type := CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' WHEN 'SaleItem' THEN 'sale-item'
    WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'DeliveryReceipt' THEN 'delivery-receipt'
    WHEN 'AccountTransaction' THEN 'account-transaction' END;
  IF TG_OP <> 'INSERT' THEN
    entry := to_jsonb(OLD);
    PERFORM historical_invoice_assert(source_type, entry->>'id', entry->>'saleId');
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  entry := to_jsonb(NEW);
  PERFORM historical_invoice_assert(source_type, entry->>'id', entry->>'saleId');
  IF source_type = 'customer-payment' THEN
    PERFORM historical_invoice_assert('account-transaction', entry->>'accountTransactionId');
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE routine TEXT; tab TEXT;
BEGIN
  FOREACH routine IN ARRAY ARRAY[
    'historical_invoice_source_row(text,text)', 'historical_invoice_evidence_epoch()',
    'historical_invoice_assert(text,text,text)', 'historical_invoice_write_guard()'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path TO pg_catalog, %I, pg_temp', routine, current_schema());
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', routine);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['Sale','SaleItem','CustomerPayment','DeliveryReceipt','AccountTransaction'] LOOP
    EXECUTE format('CREATE TRIGGER z_historical_invoice_write BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION historical_invoice_write_guard()', tab);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['JournalSourceClaim','ReceivableDocument','ReceivableAllocation','ReceivableAllocationEvent','CashMovement','SalesAccountingWorkflow','ReceivableWorkflow'] LOOP
    EXECUTE format('CREATE TRIGGER z_historical_invoice_write BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION historical_invoice_write_guard()', tab);
  END LOOP;
END $$;

CREATE TRIGGER z_historical_invoice_post BEFORE INSERT OR UPDATE OF status ON "JournalEntry"
  FOR EACH ROW EXECUTE FUNCTION historical_invoice_write_guard();
COMMIT;
