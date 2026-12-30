BEGIN;

-- The same predicate is used for the read-only planning hint and the locked
-- write decision. No evidence means no recorded blocker, never verification.
CREATE FUNCTION historical_invoice_has_issue(source_type TEXT, source_id TEXT, source_sale_id TEXT, require_line_amounts BOOLEAN)
RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE source JSONB; sale_id TEXT; payment_id TEXT; bank_id TEXT;
BEGIN
  IF source_id IS NULL OR source_type IS NULL OR source_type NOT IN
    ('sale', 'sale-item', 'customer-payment', 'delivery-receipt', 'account-transaction') THEN RETURN false; END IF;
  source := historical_invoice_source_row(source_type, source_id);
  sale_id := CASE WHEN source_type = 'sale' THEN source_id
    ELSE coalesce(source_sale_id, source->>'saleId') END;
  IF source_type = 'account-transaction' THEN
    SELECT id, "saleId" INTO payment_id, sale_id FROM "CustomerPayment" WHERE "accountTransactionId" = source_id;
  ELSIF source_type = 'customer-payment' THEN
    payment_id := source_id;
    bank_id := source->>'accountTransactionId';
  END IF;
  RETURN EXISTS (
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
    WHERE (require_line_amounts OR latest."sourceType" <> 'sale-item')
      AND (latest.status IN ('missing', 'invalid', 'unverified-legacy-fallback')
      OR (historical_invoice_source_row(latest."sourceType", latest."sourceId")->latest."fieldPath")
        IS DISTINCT FROM latest."effectiveValue")
  );
END $$;


CREATE FUNCTION historical_invoice_assert_profile(source_type TEXT, source_id TEXT, source_sale_id TEXT, require_line_amounts BOOLEAN)
RETURNS VOID LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  IF source_id IS NULL OR source_type IS NULL OR source_type NOT IN
    ('sale', 'sale-item', 'customer-payment', 'delivery-receipt', 'account-transaction') THEN RETURN; END IF;
  PERFORM revision FROM "HistoricalInvoiceIntegrityEpoch" WHERE id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Historical invoice integrity state is unavailable' USING ERRCODE = '23514'; END IF;
  IF historical_invoice_has_issue(source_type, source_id, source_sale_id, require_line_amounts) THEN
    RAISE EXCEPTION 'Historical invoice evidence requires review' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION historical_invoice_assert(source_type TEXT, source_id TEXT, source_sale_id TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  PERFORM historical_invoice_assert_profile(source_type, source_id, source_sale_id, true);
END $$;

CREATE OR REPLACE FUNCTION historical_invoice_write_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE source_type TEXT; entry JSONB; document RECORD; require_line_amounts BOOLEAN;
BEGIN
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
      PERFORM historical_invoice_assert(NEW."sourceType", NEW."sourceId");
    END IF;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME IN ('JournalSourceClaim', 'ReceivableDocument', 'CashMovement', 'SalesAccountingWorkflow', 'ReceivableWorkflow') THEN
    require_line_amounts := TG_TABLE_NAME IN ('JournalSourceClaim', 'SalesAccountingWorkflow');
    PERFORM historical_invoice_assert_profile(NEW."sourceType", NEW."sourceId", NULL, require_line_amounts);
    RETURN NEW;
  END IF;
  source_type := CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' WHEN 'SaleItem' THEN 'sale-item'
    WHEN 'CustomerPayment' THEN 'customer-payment' WHEN 'DeliveryReceipt' THEN 'delivery-receipt'
    WHEN 'AccountTransaction' THEN 'account-transaction' END;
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
    PERFORM historical_invoice_assert_profile('account-transaction', entry->>'accountTransactionId', NULL, false);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION auto_source(source_type TEXT,source_id TEXT,depth INTEGER DEFAULT 0) RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE t TEXT:=auto_workflow_table(source_type);r JSONB;why TEXT;
BEGIN
 IF t IS NULL THEN
   r := auto_source_raw(source_type, source_id, depth);
   IF r IS NOT NULL AND historical_invoice_has_issue(source_type, source_id, NULL, source_type = 'sale') THEN
     RETURN jsonb_set(r, '{review}', to_jsonb('Historical invoice evidence requires review'::text));
   END IF;
   RETURN r;
 END IF;r:=auto_row(t,source_id);IF r IS NULL THEN RETURN NULL;END IF;
 IF r->>'status'='voided' THEN why:='Accounting source draft was voided; never post stale evidence';END IF;
 RETURN jsonb_build_object('type',source_type,'id',source_id,'event','workflow','date',coalesce(r->>'postingDate',r->>'recognitionDate'),'row',auto_workflow_economics(t,r),'terminal',r->>'status'='voided','review',why,'aliases',jsonb_build_array(jsonb_build_object('type',source_type,'id',source_id,'event','workflow')));
END $$;
DO $$
DECLARE routine TEXT;
BEGIN
  FOREACH routine IN ARRAY ARRAY['historical_invoice_has_issue(text,text,text,boolean)',
    'historical_invoice_assert_profile(text,text,text,boolean)', 'historical_invoice_assert(text,text,text)',
    'historical_invoice_write_guard()', 'auto_source(text,text,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path TO pg_catalog, %I, pg_temp', routine, current_schema());
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', routine);
  END LOOP;
END $$;
CREATE TRIGGER z_historical_invoice_plan
  BEFORE INSERT OR UPDATE OF status ON "AutomaticPostingPlan"
  FOR EACH ROW EXECUTE FUNCTION historical_invoice_write_guard();
COMMIT;
