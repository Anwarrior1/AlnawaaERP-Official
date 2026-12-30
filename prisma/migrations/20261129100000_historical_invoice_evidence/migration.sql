BEGIN;
CREATE TABLE "HistoricalInvoiceEvidence" (
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "fieldPath" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "originalPresent" BOOLEAN NOT NULL,
  "originalValue" JSONB,
  "effectiveValue" JSONB,
  "evidenceReference" TEXT NOT NULL,
  "evidenceHash" TEXT NOT NULL,
  "derivationRule" TEXT,
  "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "observerId" TEXT NOT NULL,
  CONSTRAINT "HistoricalInvoiceEvidence_pkey" PRIMARY KEY ("sourceType", "sourceId", "fieldPath", "revision"),
  CONSTRAINT "HistoricalInvoiceEvidence_source_field" CHECK (
    CASE "sourceType"
      WHEN 'sale' THEN "fieldPath" IN ('date', 'total')
      WHEN 'sale-item' THEN "fieldPath" IN ('unitPrice', 'unitCost', 'lineTotal')
      WHEN 'customer-payment' THEN "fieldPath" IN ('date', 'amount', 'invoiceTotal')
      WHEN 'delivery-receipt' THEN "fieldPath" IN ('date', 'total')
      WHEN 'account-transaction' THEN "fieldPath" IN ('date', 'amount')
      ELSE false
    END
  ),
  CONSTRAINT "HistoricalInvoiceEvidence_identity" CHECK (
    "revision" > 0 AND length(btrim("sourceId")) > 0 AND length(btrim("observerId")) > 0
    AND length(btrim("evidenceReference")) > 0 AND "evidenceHash" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "HistoricalInvoiceEvidence_original" CHECK (
    "originalPresent" = ("originalValue" IS NOT NULL)
  ),
  CONSTRAINT "HistoricalInvoiceEvidence_effective" CHECK (
    CASE "status"
      WHEN 'verified-recorded' THEN
        "originalPresent" AND "originalValue" <> 'null'::jsonb
        AND "effectiveValue" IS NOT NULL AND "effectiveValue" <> 'null'::jsonb AND "derivationRule" IS NULL
      WHEN 'derived-verified' THEN
        "effectiveValue" IS NOT NULL AND "effectiveValue" <> 'null'::jsonb
        AND "derivationRule" IS NOT NULL AND length(btrim("derivationRule")) > 0
      WHEN 'missing' THEN
        (NOT "originalPresent" OR "originalValue" = 'null'::jsonb)
        AND "effectiveValue" IS NULL AND "derivationRule" IS NULL
      WHEN 'invalid' THEN
        "originalPresent" AND "originalValue" <> 'null'::jsonb
        AND "effectiveValue" IS NULL AND "derivationRule" IS NULL
      WHEN 'unverified-legacy-fallback' THEN
        "originalPresent" AND "originalValue" <> 'null'::jsonb
        AND "effectiveValue" IS NULL AND "derivationRule" IS NULL
      ELSE false
    END
  )
);

-- Evidence can outlive its source. No cascading relationship may erase it.
REVOKE ALL ON "HistoricalInvoiceEvidence" FROM PUBLIC;

CREATE FUNCTION historical_invoice_evidence_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE prior_revision INTEGER;
BEGIN
  IF TG_OP <> 'INSERT' OR current_user <> pg_get_userbyid(
    (SELECT relowner FROM pg_class WHERE oid = TG_RELID)
  ) THEN
    RAISE EXCEPTION 'Historical invoice evidence is protected' USING ERRCODE = '42501';
  END IF;

  -- Serialize writers for a source field without blocking unrelated sources.
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_SCHEMA || '.HistoricalInvoiceEvidence'),
    hashtext(jsonb_build_array(NEW."sourceType", NEW."sourceId", NEW."fieldPath")::text));
  SELECT coalesce(max("revision"), 0) INTO prior_revision FROM "HistoricalInvoiceEvidence"
    WHERE "sourceType" = NEW."sourceType" AND "sourceId" = NEW."sourceId" AND "fieldPath" = NEW."fieldPath";
  IF NEW."revision" <> prior_revision + 1 THEN
    RAISE EXCEPTION 'Historical invoice evidence revision conflict' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
DO $$ BEGIN
  EXECUTE format('ALTER FUNCTION historical_invoice_evidence_guard() SET search_path TO pg_catalog, %I, pg_temp', current_schema());
END $$;
REVOKE EXECUTE ON FUNCTION historical_invoice_evidence_guard() FROM PUBLIC;

CREATE TRIGGER historical_invoice_evidence_write_guard
  BEFORE INSERT OR UPDATE OR DELETE ON "HistoricalInvoiceEvidence"
  FOR EACH ROW EXECUTE FUNCTION historical_invoice_evidence_guard();
CREATE TRIGGER historical_invoice_evidence_truncate_guard
  BEFORE TRUNCATE ON "HistoricalInvoiceEvidence"
  FOR EACH STATEMENT EXECUTE FUNCTION historical_invoice_evidence_guard();
COMMIT;
