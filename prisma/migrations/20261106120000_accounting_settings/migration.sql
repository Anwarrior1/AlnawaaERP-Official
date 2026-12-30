-- Additive AC-01 foundation. No operational data updates or seed writes.
CREATE TABLE "AccountingSettings" (
  "companyId" TEXT PRIMARY KEY DEFAULT 'default' REFERENCES "CompanySettings"("id") ON DELETE RESTRICT,
  "baseCurrency" TEXT NOT NULL DEFAULT 'LYD' CHECK ("baseCurrency" = 'LYD'),
  "precision" INTEGER NOT NULL DEFAULT 3 CHECK ("precision" = 3),
  "cutoverDate" DATE NOT NULL CHECK ("cutoverDate" BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
  "postingStartedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" TEXT NOT NULL CHECK (length(trim("updatedById")) > 0),
  "updatedByName" TEXT NOT NULL CHECK (length(trim("updatedByName")) > 0),
  "changeReason" TEXT NOT NULL CHECK (length(trim("changeReason")) > 0),
  CONSTRAINT "AccountingSettings_single_company" CHECK ("companyId" = 'default')
);
CREATE TABLE "AccountingFiscalYear" (
  "id" TEXT PRIMARY KEY,
  "companyId" TEXT NOT NULL DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "code" TEXT NOT NULL UNIQUE CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'),
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL CHECK (length(trim("createdById")) > 0),
  CHECK ("startDate" <= "endDate" AND "startDate" >= DATE '0001-01-01' AND "endDate" <= DATE '9999-12-31'),
  EXCLUDE USING gist (daterange("startDate", "endDate", '[]') WITH &&)
);
CREATE TABLE "AccountingPeriod" (
  "id" TEXT PRIMARY KEY,
  "fiscalYearId" TEXT NOT NULL REFERENCES "AccountingFiscalYear"("id") ON DELETE RESTRICT,
  "code" TEXT NOT NULL UNIQUE CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'),
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'locked')),
  "lockedById" TEXT,
  "lockedByName" TEXT,
  "lockedAt" TIMESTAMP(3),
  "lockReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL CHECK (length(trim("createdById")) > 0),
  CHECK ("startDate" <= "endDate" AND "startDate" >= DATE '0001-01-01' AND "endDate" <= DATE '9999-12-31'),
  CHECK (("status" = 'open' AND "lockedById" IS NULL AND "lockedByName" IS NULL AND "lockedAt" IS NULL AND "lockReason" IS NULL)
    OR ("status" = 'locked' AND length(trim("lockedById")) > 0 AND "lockedById" IS NOT NULL
      AND length(trim("lockedByName")) > 0 AND "lockedByName" IS NOT NULL
      AND "lockedAt" IS NOT NULL AND "lockReason" IS NOT NULL AND length(trim("lockReason")) > 0)),
  EXCLUDE USING gist (daterange("startDate", "endDate", '[]') WITH &&)
);
CREATE TABLE "AccountingPolicyVersion" (
  "id" TEXT PRIMARY KEY,
  "companyId" TEXT NOT NULL DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "effectiveDate" DATE NOT NULL CHECK ("effectiveDate" BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
  "authorId" TEXT NOT NULL CHECK (length(trim("authorId")) > 0),
  "authorName" TEXT NOT NULL CHECK (length(trim("authorName")) > 0),
  "reason" TEXT NOT NULL CHECK (length(trim("reason")) > 0),
  "baseCurrency" TEXT NOT NULL DEFAULT 'LYD' CHECK ("baseCurrency" = 'LYD'),
  "precision" INTEGER NOT NULL DEFAULT 3 CHECK ("precision" = 3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("companyId", "effectiveDate")
);
CREATE TABLE "AccountingSettingsChange" (
  "id" TEXT PRIMARY KEY,
  "companyId" TEXT NOT NULL REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "cutoverDate" DATE NOT NULL,
  "authorId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE FUNCTION accounting_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Accounting history cannot be changed or removed' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER accounting_year_immutable BEFORE UPDATE OR DELETE ON "AccountingFiscalYear"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_policy_immutable BEFORE UPDATE OR DELETE ON "AccountingPolicyVersion"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_change_immutable BEFORE UPDATE OR DELETE ON "AccountingSettingsChange"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
-- TRUNCATE bypasses row guards, so protect it explicitly as well.
CREATE TRIGGER accounting_settings_no_truncate BEFORE TRUNCATE ON "AccountingSettings" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_year_no_truncate BEFORE TRUNCATE ON "AccountingFiscalYear" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_period_no_truncate BEFORE TRUNCATE ON "AccountingPeriod" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_policy_no_truncate BEFORE TRUNCATE ON "AccountingPolicyVersion" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_change_no_truncate BEFORE TRUNCATE ON "AccountingSettingsChange" EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION accounting_settings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE company_currency TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Accounting settings cannot be removed' USING ERRCODE = '23514';
  END IF;
  SELECT currency INTO company_currency FROM "CompanySettings" WHERE id = NEW."companyId" FOR UPDATE;
  IF company_currency IS DISTINCT FROM 'LYD' THEN
    RAISE EXCEPTION 'Company base currency must be LYD' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW."companyId" IS DISTINCT FROM OLD."companyId" OR
      (OLD."postingStartedAt" IS NOT NULL AND (NEW."postingStartedAt" IS DISTINCT FROM OLD."postingStartedAt"
        OR NEW."cutoverDate" IS DISTINCT FROM OLD."cutoverDate")) THEN
      RAISE EXCEPTION 'Accounting identity and posted cutover are immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM "AccountingPolicyVersion" WHERE "companyId" = NEW."companyId")
    AND NOT EXISTS (SELECT 1 FROM "AccountingPolicyVersion" WHERE "companyId" = NEW."companyId" AND "effectiveDate" <= NEW."cutoverDate") THEN
    RAISE EXCEPTION 'Cutover requires an effective accounting policy' USING ERRCODE = '23514';
  END IF;
  NEW."updatedAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_settings_guard BEFORE INSERT OR UPDATE OR DELETE ON "AccountingSettings"
  FOR EACH ROW EXECUTE FUNCTION accounting_settings_guard();

CREATE FUNCTION accounting_company_currency_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.currency IS DISTINCT FROM OLD.currency AND EXISTS (SELECT 1 FROM "AccountingSettings" WHERE "companyId" = OLD.id) THEN
    RAISE EXCEPTION 'Accounting base currency is fixed at LYD' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_company_currency_guard BEFORE UPDATE ON "CompanySettings"
  FOR EACH ROW EXECUTE FUNCTION accounting_company_currency_guard();

CREATE FUNCTION accounting_settings_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "AccountingSettingsChange" (id, "companyId", "cutoverDate", "authorId", "authorName", reason)
    VALUES (md5(random()::text || clock_timestamp()::text), NEW."companyId", NEW."cutoverDate", NEW."updatedById", NEW."updatedByName", NEW."changeReason");
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_settings_history AFTER INSERT OR UPDATE ON "AccountingSettings"
  FOR EACH ROW EXECUTE FUNCTION accounting_settings_history();

CREATE FUNCTION accounting_policy_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "AccountingSettings" WHERE "companyId" = NEW."companyId" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "AccountingPolicyVersion" WHERE "companyId" = NEW."companyId" AND "effectiveDate" >= NEW."effectiveDate") THEN
    RAISE EXCEPTION 'Policy effective dates must increase' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_policy_guard BEFORE INSERT ON "AccountingPolicyVersion"
  FOR EACH ROW EXECUTE FUNCTION accounting_policy_guard();

CREATE FUNCTION accounting_period_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE year_start DATE; year_end DATE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Accounting periods cannot be removed' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'locked' OR
      (to_jsonb(NEW) - ARRAY['status','lockedById','lockedByName','lockedAt','lockReason']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['status','lockedById','lockedByName','lockedAt','lockReason']) THEN
      RAISE EXCEPTION 'Only an open period can be locked; reopening and structural edits are forbidden' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'locked' THEN NEW."lockedAt" := CURRENT_TIMESTAMP; END IF;
  ELSIF NEW.status <> 'open' THEN
    RAISE EXCEPTION 'Create periods open, then lock them' USING ERRCODE = '23514';
  END IF;
  SELECT "startDate", "endDate" INTO year_start, year_end FROM "AccountingFiscalYear" WHERE id = NEW."fiscalYearId";
  IF NOT FOUND OR NEW."startDate" < year_start OR NEW."endDate" > year_end THEN
    RAISE EXCEPTION 'Period must lie inside its fiscal year' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_period_guard BEFORE INSERT OR UPDATE OR DELETE ON "AccountingPeriod"
  FOR EACH ROW EXECUTE FUNCTION accounting_period_guard();

-- Future posting must call this inside its write transaction, retaining locks
-- through commit. No journal table, posting endpoint, or operational hook exists.
CREATE FUNCTION accounting_assert_posting_date(posting_date DATE) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE cutover DATE; period_id TEXT;
BEGIN
  SELECT "cutoverDate" INTO cutover FROM "AccountingSettings" WHERE "companyId" = 'default' FOR UPDATE;
  IF NOT FOUND OR posting_date IS NULL OR posting_date < cutover THEN
    RAISE EXCEPTION 'Posting date is before cutover or settings are missing' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO period_id FROM "AccountingPeriod"
    WHERE posting_date BETWEEN "startDate" AND "endDate" AND status = 'open' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Posting date requires an open accounting period' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "AccountingPolicyVersion" WHERE "effectiveDate" <= posting_date) THEN
    RAISE EXCEPTION 'Posting date requires an effective accounting policy' USING ERRCODE = '23514';
  END IF;
  RETURN period_id;
END $$;
