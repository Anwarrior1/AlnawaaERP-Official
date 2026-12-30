BEGIN;

CREATE TABLE "SalesAnalyticsWarehouse" (
  id text PRIMARY KEY CHECK (id ~ '^wh-[A-Za-z0-9_-]{1,124}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE "SalesAnalyticsReturnCapture" (
  "workflowId" text PRIMARY KEY REFERENCES "InventoryAccountingWorkflow"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  "actorId" text NOT NULL,
  "representativeId" text,
  "representativeName" text,
  lines jsonb NOT NULL,
  "recordedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("representativeId" IS NULL) = ("representativeName" IS NULL)),
  CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) <= 100)
);

CREATE TRIGGER sales_analytics_return_capture_immutable BEFORE UPDATE OR DELETE ON "SalesAnalyticsReturnCapture"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER sales_analytics_return_capture_no_truncate BEFORE TRUNCATE ON "SalesAnalyticsReturnCapture"
  FOR EACH STATEMENT EXECUTE FUNCTION accounting_immutable();

CREATE TABLE "SalesAnalyticsCapture" (
  "saleId" text NOT NULL,
  revision integer NOT NULL,
  "representativeId" text,
  "representativeName" text,
  "actorId" text NOT NULL,
  lines jsonb NOT NULL,
  "recordedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("saleId", revision),
  CHECK (("representativeId" IS NULL) = ("representativeName" IS NULL)),
  CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 200)
);

CREATE TABLE "SalesAnalyticsCaptureHead" (
  "saleId" text PRIMARY KEY REFERENCES "Sale"(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  revision integer NOT NULL,
  UNIQUE ("saleId", revision),
  FOREIGN KEY ("saleId", revision) REFERENCES "SalesAnalyticsCapture"("saleId", revision) ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE TABLE "SalesAnalyticsPosting" (
  "journalEntryId" text PRIMARY KEY REFERENCES "JournalSourceClaim"("journalEntryId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "saleId" text NOT NULL,
  revision integer NOT NULL,
  FOREIGN KEY ("saleId", revision) REFERENCES "SalesAnalyticsCapture"("saleId", revision) ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE FUNCTION sales_analytics_invalidate_head() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'Sale' THEN
    DELETE FROM "SalesAnalyticsCaptureHead" WHERE "saleId" = OLD.id;
  ELSIF TG_OP = 'INSERT' THEN
    DELETE FROM "SalesAnalyticsCaptureHead" WHERE "saleId" = NEW."saleId";
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM "SalesAnalyticsCaptureHead" WHERE "saleId" = OLD."saleId";
  ELSIF OLD IS DISTINCT FROM NEW THEN
    DELETE FROM "SalesAnalyticsCaptureHead" WHERE "saleId" IN (OLD."saleId", NEW."saleId");
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER sales_analytics_sale_changed AFTER UPDATE ON "Sale" FOR EACH ROW
  WHEN ((OLD."customerId", OLD.date, OLD.total) IS DISTINCT FROM (NEW."customerId", NEW.date, NEW.total))
  EXECUTE FUNCTION sales_analytics_invalidate_head();
CREATE TRIGGER sales_analytics_sale_item_changed AFTER INSERT OR UPDATE OR DELETE ON "SaleItem" FOR EACH ROW
  EXECUTE FUNCTION sales_analytics_invalidate_head();

CREATE FUNCTION sales_analytics_freeze_posting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "SalesAnalyticsPosting" ("journalEntryId", "saleId", revision)
  SELECT NEW."journalEntryId", h."saleId", h.revision
  FROM "SalesAnalyticsCaptureHead" h WHERE h."saleId" = NEW."sourceId";
  RETURN NULL;
END $$;
CREATE TRIGGER sales_analytics_freeze_posting AFTER INSERT ON "JournalSourceClaim" FOR EACH ROW
  WHEN (NEW."sourceType" = 'sale') EXECUTE FUNCTION sales_analytics_freeze_posting();

CREATE TRIGGER sales_analytics_capture_immutable BEFORE UPDATE OR DELETE ON "SalesAnalyticsCapture"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER sales_analytics_posting_immutable BEFORE UPDATE OR DELETE ON "SalesAnalyticsPosting"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER sales_analytics_capture_no_truncate BEFORE TRUNCATE ON "SalesAnalyticsCapture"
  FOR EACH STATEMENT EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER sales_analytics_posting_no_truncate BEFORE TRUNCATE ON "SalesAnalyticsPosting"
  FOR EACH STATEMENT EXECUTE FUNCTION accounting_immutable();

COMMIT;
