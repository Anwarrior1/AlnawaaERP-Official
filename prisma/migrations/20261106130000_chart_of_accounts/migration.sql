-- AC-02 only. Additive, with no seed or operational record writes.
CREATE TABLE "LedgerChartState" (
  "companyId" TEXT PRIMARY KEY DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
CREATE TABLE "LedgerAccount" (
  id TEXT PRIMARY KEY,
  "companyId" TEXT NOT NULL DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_.-]{0,39}$'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200 AND name = btrim(name) AND name !~ '[[:cntrl:]]' AND name ~ '[^[:space:]]'),
  type TEXT NOT NULL CHECK (type IN ('asset','liability','equity','income','expense')),
  "parentId" TEXT REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
  active BOOLEAN NOT NULL DEFAULT true,
  "isPosting" BOOLEAN NOT NULL DEFAULT true,
  "usedAt" TIMESTAMP(3),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" TEXT NOT NULL CHECK ("updatedById" ~ '[^[:space:]]'),
  "updatedByName" TEXT NOT NULL CHECK ("updatedByName" ~ '[^[:space:]]'),
  "changeReason" TEXT NOT NULL CHECK ("changeReason" ~ '[^[:space:]]'),
  CHECK (id <> "parentId")
);
CREATE INDEX "LedgerAccount_parentId_idx" ON "LedgerAccount"("parentId");
CREATE TABLE "LedgerAccountReference" (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('journal','mapping')),
  "sourceType" TEXT NOT NULL CHECK ("sourceType" ~ '^[a-z][a-z0-9-]{0,39}$'),
  "sourceId" TEXT NOT NULL CHECK (length("sourceId") BETWEEN 1 AND 160 AND "sourceId" ~ '[^[:space:]]'),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL CHECK ("createdById" ~ '[^[:space:]]'),
  "createdByName" TEXT NOT NULL CHECK ("createdByName" ~ '[^[:space:]]'),
  UNIQUE (kind, "sourceType", "sourceId", "accountId")
);
CREATE INDEX "LedgerAccountReference_accountId_idx" ON "LedgerAccountReference"("accountId");
CREATE TABLE "LedgerAccountHistory" (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create','update','delete')),
  before JSONB,
  after JSONB,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  reason TEXT NOT NULL,
  at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "LedgerAccountHistory_accountId_at_idx" ON "LedgerAccountHistory"("accountId", at);

-- An updated singleton serializes chart changes even under REPEATABLE READ.
-- A lock without an UPDATE would allow an old snapshot to miss a new cycle.
CREATE FUNCTION accounting_lock_chart() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "LedgerChartState" ("companyId") VALUES ('default') ON CONFLICT DO NOTHING;
  UPDATE "LedgerChartState" SET revision = revision + 1 WHERE "companyId" = 'default';
END $$;

CREATE FUNCTION accounting_ledger_account_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_row "LedgerAccount"; has_cycle BOOLEAN;
BEGIN
  PERFORM accounting_lock_chart();
  IF TG_OP = 'DELETE' THEN
    IF OLD."usedAt" IS NOT NULL OR EXISTS (SELECT 1 FROM "LedgerAccountReference" WHERE "accountId" = OLD.id)
      OR EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "parentId" = OLD.id) THEN
      RAISE EXCEPTION 'Used, referenced or parent ledger accounts cannot be deleted' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  NEW.code := upper(btrim(NEW.code));
  NEW.name := btrim(NEW.name);
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW."companyId" IS DISTINCT FROM OLD."companyId"
      OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
      OR (OLD."usedAt" IS NOT NULL AND (NEW."usedAt" IS DISTINCT FROM OLD."usedAt"
        OR NEW.code IS DISTINCT FROM OLD.code OR NEW.type IS DISTINCT FROM OLD.type
        OR NEW."parentId" IS DISTINCT FROM OLD."parentId" OR NEW."isPosting" IS DISTINCT FROM OLD."isPosting")) THEN
      RAISE EXCEPTION 'Used ledger account classification and identity are immutable' USING ERRCODE = '23514';
    END IF;
    NEW.revision := OLD.revision + 1;
  ELSE
    NEW.revision := 1;
  END IF;
  IF NEW."parentId" IS NOT NULL THEN
    IF NEW."parentId" = NEW.id THEN
      RAISE EXCEPTION 'Ledger account cannot be its own parent' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO parent_row FROM "LedgerAccount" WHERE id = NEW."parentId";
    IF NOT FOUND OR parent_row."isPosting" OR parent_row.type <> NEW.type OR parent_row."companyId" <> NEW."companyId" THEN
      RAISE EXCEPTION 'Parent must exist, be non-posting and have the same account type' USING ERRCODE = '23514';
    END IF;
    WITH RECURSIVE ancestors AS (
      SELECT id, "parentId" FROM "LedgerAccount" WHERE id = NEW."parentId"
      UNION SELECT a.id, a."parentId" FROM "LedgerAccount" a JOIN ancestors p ON a.id = p."parentId"
    ) SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = NEW.id) INTO has_cycle;
    IF has_cycle THEN
      RAISE EXCEPTION 'Ledger hierarchy cannot contain cycles' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "parentId" = NEW.id AND (NEW."isPosting" OR type <> NEW.type)) THEN
    RAISE EXCEPTION 'An account with children must remain non-posting and share their type' USING ERRCODE = '23514';
  END IF;
  NEW."updatedAt" := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_ledger_account_guard BEFORE INSERT OR UPDATE OR DELETE ON "LedgerAccount"
  FOR EACH ROW EXECUTE FUNCTION accounting_ledger_account_guard();

-- Future posting/mapping must validate inside its own transaction, keeping
-- the chart lock until commit. This function does not create any posting.
CREATE FUNCTION accounting_assert_ledger_account(account_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE leaf "LedgerAccount";
BEGIN
  PERFORM accounting_lock_chart();
  SELECT * INTO leaf FROM "LedgerAccount" WHERE id = account_id;
  IF NOT FOUND OR NOT leaf.active OR NOT leaf."isPosting"
    OR EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "parentId" = account_id) THEN
    RAISE EXCEPTION 'Ledger account must be an active posting leaf' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    WITH RECURSIVE ancestors AS (
      SELECT id, "parentId", active FROM "LedgerAccount" WHERE id = leaf."parentId"
      UNION SELECT a.id, a."parentId", a.active FROM "LedgerAccount" a JOIN ancestors p ON a.id = p."parentId"
    ) SELECT 1 FROM ancestors WHERE NOT active
  ) THEN
    RAISE EXCEPTION 'Ledger account has an inactive ancestor' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION accounting_ledger_reference_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM accounting_assert_ledger_account(NEW."accountId");
  WITH RECURSIVE used_accounts AS (
    SELECT id, "parentId" FROM "LedgerAccount" WHERE id = NEW."accountId"
    UNION SELECT a.id, a."parentId" FROM "LedgerAccount" a JOIN used_accounts p ON a.id = p."parentId"
  ) UPDATE "LedgerAccount" SET "usedAt" = CURRENT_TIMESTAMP,
      "updatedById" = NEW."createdById", "updatedByName" = NEW."createdByName", "changeReason" = 'First accounting reference'
    WHERE id IN (SELECT id FROM used_accounts) AND "usedAt" IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_ledger_reference_guard BEFORE INSERT ON "LedgerAccountReference"
  FOR EACH ROW EXECUTE FUNCTION accounting_ledger_reference_guard();
CREATE TRIGGER accounting_ledger_reference_immutable BEFORE UPDATE OR DELETE ON "LedgerAccountReference"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();

CREATE FUNCTION accounting_ledger_account_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_value JSONB; new_value JSONB; actor_id TEXT; actor_name TEXT; change_reason TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN old_value := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN
    new_value := to_jsonb(NEW);
    actor_id := NEW."updatedById"; actor_name := NEW."updatedByName"; change_reason := NEW."changeReason";
  ELSE
    actor_id := coalesce(nullif(current_setting('alnawaa.ledger_actor_id', true), ''), current_user);
    actor_name := coalesce(nullif(current_setting('alnawaa.ledger_actor_name', true), ''), current_user);
    change_reason := coalesce(nullif(current_setting('alnawaa.ledger_reason', true), ''), 'Direct database deletion');
  END IF;
  INSERT INTO "LedgerAccountHistory" (id, "accountId", action, before, after, "actorId", "actorName", reason)
    VALUES (md5(random()::text || clock_timestamp()::text), coalesce(NEW.id, OLD.id), CASE WHEN TG_OP = 'INSERT' THEN 'create' ELSE lower(TG_OP) END, old_value, new_value, actor_id, actor_name, change_reason);
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER accounting_ledger_account_history AFTER INSERT OR UPDATE OR DELETE ON "LedgerAccount"
  FOR EACH ROW EXECUTE FUNCTION accounting_ledger_account_history();
CREATE TRIGGER accounting_ledger_history_immutable BEFORE UPDATE OR DELETE ON "LedgerAccountHistory"
  FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_chart_state_no_delete BEFORE DELETE ON "LedgerChartState" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_chart_state_no_truncate BEFORE TRUNCATE ON "LedgerChartState" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ledger_no_truncate BEFORE TRUNCATE ON "LedgerAccount" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ledger_reference_no_truncate BEFORE TRUNCATE ON "LedgerAccountReference" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_ledger_history_no_truncate BEFORE TRUNCATE ON "LedgerAccountHistory" EXECUTE FUNCTION accounting_immutable();
