BEGIN;

CREATE TABLE "SalesAnalyticsReturnIntent" (
  "planId" text PRIMARY KEY REFERENCES "AutomaticPostingPlan"(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  fingerprint text NOT NULL,
  "actorId" text NOT NULL,
  "representativeId" text,
  lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 100)
);

CREATE FUNCTION sales_analytics_check_return_intent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "AutomaticPostingPlan" p WHERE p.id = NEW."planId" AND p.status = 'draft'
      AND p."originalPlanId" IS NULL AND p.fingerprint = NEW.fingerprint AND p."createdById" = NEW."actorId"
  ) THEN
    RAISE EXCEPTION 'Sales attribution must bind to the prepared plan' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER sales_analytics_return_intent_insert BEFORE INSERT ON "SalesAnalyticsReturnIntent"
  FOR EACH ROW EXECUTE FUNCTION sales_analytics_check_return_intent();
CREATE TRIGGER sales_analytics_return_intent_immutable BEFORE UPDATE OR DELETE ON "SalesAnalyticsReturnIntent"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER sales_analytics_return_intent_no_truncate BEFORE TRUNCATE ON "SalesAnalyticsReturnIntent"
  FOR EACH STATEMENT EXECUTE FUNCTION accounting_immutable();

ALTER TABLE "SalesAnalyticsReturnCapture" ADD COLUMN "automaticPlanId" text UNIQUE
  REFERENCES "SalesAnalyticsReturnIntent"("planId") ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE INDEX sales_analytics_physical_returns_date_idx ON "InventoryMovement" (date, id)
  WHERE kind = 'sales-return' AND "physicalQuantity" <> 0 AND "returnedMovementId" IS NOT NULL;

COMMIT;
