BEGIN;

-- Creation facts have a different meaning from historical evidence. They
-- describe an insertion at a particular operational revision, even after edits.
CREATE TABLE "InvoiceCreationFact" (
  "sourceType" text NOT NULL,
  "sourceId" text NOT NULL,
  "fieldPath" text NOT NULL,
  "sourceRevision" integer NOT NULL CHECK ("sourceRevision" > 1),
  "evidenceRevision" integer NOT NULL CHECK ("evidenceRevision" = 1),
  "saleId" text NOT NULL,
  "value" jsonb NOT NULL CHECK ("value" <> 'null'::jsonb),
  PRIMARY KEY ("sourceType", "sourceId", "fieldPath", "evidenceRevision")
);
REVOKE ALL ON "InvoiceCreationFact" FROM PUBLIC;

CREATE FUNCTION invoice_capture_creation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE intent jsonb; source_kind text; sale_id text; revision integer; movement jsonb; invoice "Sale"%ROWTYPE;
BEGIN
  intent := nullif(current_setting('alnawaa.invoice_creation', true), '')::jsonb;
  source_kind := CASE TG_TABLE_NAME WHEN 'Sale' THEN 'sale' ELSE 'customer-payment' END;
  IF intent IS NULL OR NOT coalesce(intent->'sources' @> jsonb_build_array(jsonb_build_object('kind',source_kind,'id',NEW.id)), false) THEN
    RETURN NEW;
  END IF;
  SELECT "storageRevision" INTO STRICT revision FROM "CompanySettings" WHERE id = 'default';
  IF NOT EXISTS (SELECT 1 FROM "IdempotencyKey" k
       WHERE k.id = intent->>'requestId' AND k.status = 'completed'
         AND k.xmin::text::numeric = mod(pg_current_xact_id()::text::numeric, 4294967296)
         AND ((k.method = 'POST' AND k.path = '/api/sales' AND k."responseBody"->'sale'->>'id' = CASE WHEN source_kind = 'sale' THEN NEW.id ELSE to_jsonb(NEW)->>'saleId' END)
           OR (source_kind = 'customer-payment' AND k.method = 'POST'
               AND k.path = '/api/sales/' || (to_jsonb(NEW)->>'saleId') || '/payments' AND k."responseBody"->'payment'->>'id' = NEW.id)
           OR (source_kind = 'customer-payment' AND k.method = 'PATCH'
               AND k.path = '/api/sales/' || (to_jsonb(NEW)->>'saleId') || '/payment'
               AND k."responseBody"->'sale'->>'id' = to_jsonb(NEW)->>'saleId')))
    OR revision IS DISTINCT FROM (intent->>'revision')::integer
    OR EXISTS (SELECT 1 FROM "HistoricalInvoiceEvidence" WHERE "sourceType" = source_kind AND "sourceId" = NEW.id) THEN
    RAISE EXCEPTION 'Invoice creation provenance conflict' USING ERRCODE = '23514';
  END IF;

  IF source_kind = 'sale' THEN
    sale_id := NEW.id;
    IF NOT EXISTS (SELECT 1 FROM "SaleItem" WHERE "saleId" = sale_id AND "kind" = 'NORMAL')
      OR NEW.total IS DISTINCT FROM (SELECT sum("lineTotal") FROM "SaleItem" WHERE "saleId" = sale_id AND "kind" = 'NORMAL')
      OR EXISTS (SELECT 1 FROM "HistoricalInvoiceEvidence" e JOIN "SaleItem" i ON i.id = e."sourceId"
                 WHERE e."sourceType" = 'sale-item' AND i."saleId" = sale_id) THEN
      RAISE EXCEPTION 'Invoice creation provenance conflict' USING ERRCODE = '23514';
    END IF;
    INSERT INTO "InvoiceCreationFact"
      SELECT 'sale-item', i.id, f.key, revision, 1, sale_id, f.value
      FROM "SaleItem" i CROSS JOIN LATERAL jsonb_each(to_jsonb(i)) f
      WHERE i."saleId" = sale_id AND f.key IN ('unitPrice','unitCost','lineTotal');
  ELSE
    sale_id := NEW."saleId";
    SELECT * INTO STRICT invoice FROM "Sale" WHERE id = sale_id;
    SELECT to_jsonb(m) INTO movement FROM "AccountTransaction" m
      WHERE m.id = NEW."accountTransactionId" AND m."sourceId" = NEW.id AND m.source = 'customer_payment'
        AND m."accountId" = NEW."bankAccountId" AND m.date = NEW.date AND m.amount = NEW.amount
        AND m.type = 'deposit' AND NOT m.reversed
        AND m.xmin::text::numeric = mod(pg_current_xact_id()::text::numeric, 4294967296);
    IF movement IS NULL OR NEW.amount <= 0 OR NEW."customerId" IS DISTINCT FROM invoice."customerId"
      OR NEW."invoiceNumber" IS DISTINCT FROM invoice."invoiceNumber" OR NEW."invoiceTotal" IS DISTINCT FROM invoice.total
      OR EXISTS (SELECT 1 FROM "HistoricalInvoiceEvidence" WHERE "sourceType" = 'account-transaction'
                 AND "sourceId" = NEW."accountTransactionId") THEN
      RAISE EXCEPTION 'Invoice creation provenance conflict' USING ERRCODE = '23514';
    END IF;
    INSERT INTO "InvoiceCreationFact"
      SELECT 'account-transaction', NEW."accountTransactionId", f.key, revision, 1, sale_id, f.value
      FROM jsonb_each(movement) f WHERE f.key IN ('date','amount');
  END IF;

  INSERT INTO "InvoiceCreationFact"
    SELECT source_kind, NEW.id, f.key, revision, 1, sale_id, f.value
    FROM jsonb_each(to_jsonb(NEW)) f
    WHERE f.key = 'date' OR (source_kind = 'sale' AND f.key = 'total')
      OR (source_kind = 'customer-payment' AND f.key IN ('amount','invoiceTotal','accountTransactionId'));
  RETURN NEW;
END $$;
DO $$ BEGIN
  EXECUTE format('ALTER FUNCTION invoice_capture_creation() SET search_path TO pg_catalog, %I, pg_temp', current_schema());
END $$;
REVOKE EXECUTE ON FUNCTION invoice_capture_creation() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER invoice_capture_creation AFTER INSERT ON "Sale"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION invoice_capture_creation();
CREATE CONSTRAINT TRIGGER invoice_capture_creation AFTER INSERT ON "CustomerPayment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION invoice_capture_creation();
COMMIT;
