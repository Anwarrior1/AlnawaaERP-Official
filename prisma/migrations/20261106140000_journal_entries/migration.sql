-- AC-03 only: no operational updates, seeds, backfills or automatic posting.
CREATE TABLE "JournalEntry" (
  id TEXT PRIMARY KEY,
  "companyId" TEXT NOT NULL DEFAULT 'default' REFERENCES "AccountingSettings"("companyId") ON DELETE RESTRICT,
  "postingDate" DATE NOT NULL CHECK ("postingDate" BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 2000 AND description ~ '[^[:space:]]'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  "journalNumber" TEXT UNIQUE,
  sequence INTEGER CHECK (sequence > 0),
  "fiscalYearId" TEXT REFERENCES "AccountingFiscalYear"(id) ON DELETE RESTRICT,
  "periodId" TEXT REFERENCES "AccountingPeriod"(id) ON DELETE RESTRICT,
  "policyVersionId" TEXT REFERENCES "AccountingPolicyVersion"(id) ON DELETE RESTRICT,
  "sourceType" TEXT CHECK ("sourceType" ~ '^[a-z][a-z0-9-]{0,39}$'),
  "sourceId" TEXT CHECK (length("sourceId") BETWEEN 1 AND 160 AND "sourceId" = btrim("sourceId") AND "sourceId" ~ '[^[:space:]]'),
  "sourceSnapshot" JSONB,
  "originalJournalId" TEXT UNIQUE REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  "reversalReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL CHECK ("createdById" ~ '[^[:space:]]'),
  "createdByName" TEXT NOT NULL CHECK ("createdByName" ~ '[^[:space:]]'),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" TEXT NOT NULL CHECK ("updatedById" ~ '[^[:space:]]'),
  "updatedByName" TEXT NOT NULL CHECK ("updatedByName" ~ '[^[:space:]]'),
  "postedAt" TIMESTAMP(3), "postedById" TEXT, "postedByName" TEXT,
  UNIQUE ("fiscalYearId", sequence),
  CHECK (("sourceType" IS NULL AND "sourceId" IS NULL AND "sourceSnapshot" IS NULL)
    OR ("sourceType" IS NOT NULL AND "sourceId" IS NOT NULL AND "sourceSnapshot" IS NOT NULL AND jsonb_typeof("sourceSnapshot") = 'object')),
  CHECK (("originalJournalId" IS NULL AND "reversalReason" IS NULL)
    OR ("originalJournalId" IS NOT NULL AND "originalJournalId" <> id AND "reversalReason" IS NOT NULL
      AND length("reversalReason") BETWEEN 1 AND 2000 AND "reversalReason" ~ '[^[:space:]]')),
  CHECK ((status = 'draft' AND "journalNumber" IS NULL AND sequence IS NULL AND "fiscalYearId" IS NULL AND "periodId" IS NULL
      AND "policyVersionId" IS NULL AND "postedAt" IS NULL AND "postedById" IS NULL AND "postedByName" IS NULL)
    OR (status = 'posted' AND "journalNumber" IS NOT NULL AND sequence IS NOT NULL AND "fiscalYearId" IS NOT NULL
      AND "periodId" IS NOT NULL AND "policyVersionId" IS NOT NULL AND "postedAt" IS NOT NULL
      AND "postedById" IS NOT NULL AND "postedById" ~ '[^[:space:]]' AND "postedByName" IS NOT NULL AND "postedByName" ~ '[^[:space:]]'))
);
CREATE INDEX "JournalEntry_postingDate_idx" ON "JournalEntry"("postingDate");
CREATE TABLE "JournalLine" (
  id TEXT PRIMARY KEY,
  "journalEntryId" TEXT NOT NULL REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  "lineNumber" INTEGER NOT NULL CHECK ("lineNumber" > 0),
  "accountId" TEXT NOT NULL REFERENCES "LedgerAccount"(id) ON DELETE RESTRICT,
  debit NUMERIC(14,3) NOT NULL CHECK (debit >= 0),
  credit NUMERIC(14,3) NOT NULL CHECK (credit >= 0),
  narration TEXT NOT NULL DEFAULT '' CHECK (length(narration) <= 2000),
  "accountSnapshot" JSONB NOT NULL,
  UNIQUE ("journalEntryId", "lineNumber"),
  CHECK (debit = 0 OR credit = 0)
);
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");
CREATE TABLE "JournalNumberCounter" (
  "fiscalYearId" TEXT PRIMARY KEY REFERENCES "AccountingFiscalYear"(id) ON DELETE RESTRICT,
  "nextValue" INTEGER NOT NULL DEFAULT 1 CHECK ("nextValue" > 0)
);
CREATE TABLE "JournalSourceClaim" (
  "journalEntryId" TEXT PRIMARY KEY REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("sourceType", "sourceId")
);
CREATE TABLE "JournalEvent" (
  id TEXT PRIMARY KEY, "journalEntryId" TEXT NOT NULL, action TEXT NOT NULL,
  "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL, snapshot JSONB NOT NULL,
  at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "JournalEvent_journalEntryId_at_idx" ON "JournalEvent"("journalEntryId", at);

CREATE FUNCTION accounting_check_journal_balance(journal_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE line_count INTEGER; debit_total NUMERIC; credit_total NUMERIC; zero_lines INTEGER;
BEGIN
  SELECT count(*), coalesce(sum(debit),0), coalesce(sum(credit),0), count(*) FILTER (WHERE debit = 0 AND credit = 0)
    INTO line_count, debit_total, credit_total, zero_lines FROM "JournalLine" WHERE "journalEntryId" = journal_id;
  IF line_count < 2 OR debit_total <= 0 OR debit_total <> credit_total OR zero_lines > 0 THEN
    RAISE EXCEPTION 'Journal requires at least two non-zero balanced debit and credit lines' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION accounting_journal_header_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE period_row "AccountingPeriod"; year_code TEXT; seq INTEGER; original_row "JournalEntry"; line_row RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Posted journals are immutable' USING ERRCODE = '23514'; END IF;
    RETURN OLD;
  END IF;
  NEW."sourceType" := lower(btrim(NEW."sourceType"));
  NEW."sourceId" := btrim(NEW."sourceId");
  NEW."updatedAt" := CURRENT_TIMESTAMP;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN RAISE EXCEPTION 'Journal must start as draft' USING ERRCODE = '23514'; END IF;
    NEW.revision := 1;
    RETURN NEW;
  END IF;
  IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Posted journals are immutable' USING ERRCODE = '23514'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW."companyId" IS DISTINCT FROM OLD."companyId"
    OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" OR NEW."createdById" IS DISTINCT FROM OLD."createdById"
    OR NEW."createdByName" IS DISTINCT FROM OLD."createdByName" OR NEW."originalJournalId" IS DISTINCT FROM OLD."originalJournalId"
    OR NEW."reversalReason" IS DISTINCT FROM OLD."reversalReason" THEN
    RAISE EXCEPTION 'Journal identity is immutable' USING ERRCODE = '23514';
  END IF;
  NEW.revision := OLD.revision + 1;
  IF NEW.status = 'draft' THEN RETURN NEW; END IF;
  IF NEW.status <> 'posted' THEN RAISE EXCEPTION 'Invalid journal state' USING ERRCODE = '23514'; END IF;
  PERFORM accounting_check_journal_balance(NEW.id);
  SELECT * INTO period_row FROM "AccountingPeriod" WHERE id = accounting_assert_posting_date(NEW."postingDate");
  NEW."periodId" := period_row.id;
  NEW."fiscalYearId" := period_row."fiscalYearId";
  SELECT id INTO NEW."policyVersionId" FROM "AccountingPolicyVersion"
    WHERE "effectiveDate" <= NEW."postingDate" ORDER BY "effectiveDate" DESC LIMIT 1;
  -- Lock the whole chart before checking eligibility and frozen line snapshots.
  PERFORM accounting_lock_chart();
  FOR line_row IN SELECT l.*, a.code, a.name, a.type FROM "JournalLine" l JOIN "LedgerAccount" a ON a.id = l."accountId"
    WHERE l."journalEntryId" = NEW.id ORDER BY l."lineNumber" LOOP
    PERFORM accounting_assert_ledger_account(line_row."accountId");
    IF line_row."accountSnapshot" IS DISTINCT FROM jsonb_build_object('id',line_row."accountId",'code',line_row.code,'name',line_row.name,'type',line_row.type) THEN
      RAISE EXCEPTION 'Refresh draft account snapshots before posting' USING ERRCODE = '23514';
    END IF;
    INSERT INTO "LedgerAccountReference" (id, "accountId", kind, "sourceType", "sourceId", "createdById", "createdByName")
      VALUES (md5(random()::text || clock_timestamp()::text), line_row."accountId", 'journal', 'journal-entry', NEW.id, NEW."postedById", NEW."postedByName")
      ON CONFLICT (kind,"sourceType","sourceId","accountId") DO NOTHING;
  END LOOP;
  IF NEW."originalJournalId" IS NOT NULL THEN
    SELECT * INTO original_row FROM "JournalEntry" WHERE id = NEW."originalJournalId" FOR UPDATE;
    IF NOT FOUND OR original_row.status <> 'posted' OR original_row."originalJournalId" IS NOT NULL OR NEW."postingDate" < original_row."postingDate" THEN
      RAISE EXCEPTION 'Reversal requires a posted original journal' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      (SELECT "lineNumber", "accountId", debit, credit, narration FROM "JournalLine" WHERE "journalEntryId" = NEW.id
       EXCEPT SELECT "lineNumber", "accountId", credit, debit, narration FROM "JournalLine" WHERE "journalEntryId" = original_row.id)
      UNION ALL
      (SELECT "lineNumber", "accountId", credit, debit, narration FROM "JournalLine" WHERE "journalEntryId" = original_row.id
       EXCEPT SELECT "lineNumber", "accountId", debit, credit, narration FROM "JournalLine" WHERE "journalEntryId" = NEW.id)
    ) THEN RAISE EXCEPTION 'Reversal lines must exactly invert the original' USING ERRCODE = '23514'; END IF;
    NEW."sourceType" := 'journal-reversal'; NEW."sourceId" := original_row.id;
    NEW."sourceSnapshot" := jsonb_build_object('originalJournal',to_jsonb(original_row),'reason',NEW."reversalReason");
  ELSIF NEW."sourceType" IS NOT NULL THEN
    IF NEW."sourceType" = 'journal-reversal' THEN RAISE EXCEPTION 'Reserved source type' USING ERRCODE = '23514'; END IF;
    INSERT INTO "JournalSourceClaim" ("journalEntryId","sourceType","sourceId") VALUES (NEW.id,NEW."sourceType",NEW."sourceId");
  END IF;
  INSERT INTO "JournalNumberCounter" ("fiscalYearId") VALUES (NEW."fiscalYearId") ON CONFLICT DO NOTHING;
  UPDATE "JournalNumberCounter" SET "nextValue" = "nextValue" + 1 WHERE "fiscalYearId" = NEW."fiscalYearId" RETURNING "nextValue" - 1 INTO seq;
  SELECT code INTO year_code FROM "AccountingFiscalYear" WHERE id = NEW."fiscalYearId";
  NEW.sequence := seq; NEW."journalNumber" := year_code || '-J' || lpad(seq::text, greatest(6,length(seq::text)), '0');
  NEW."postedAt" := CURRENT_TIMESTAMP;
  UPDATE "AccountingSettings" SET "postingStartedAt" = CURRENT_TIMESTAMP, "updatedById" = NEW."postedById",
    "updatedByName" = NEW."postedByName", "changeReason" = 'First journal posting'
    WHERE "companyId" = NEW."companyId" AND "postingStartedAt" IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_journal_header_guard BEFORE INSERT OR UPDATE OR DELETE ON "JournalEntry"
  FOR EACH ROW EXECUTE FUNCTION accounting_journal_header_guard();

CREATE FUNCTION accounting_journal_line_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry"; account_row "LedgerAccount"; journal_id TEXT;
BEGIN
  journal_id := CASE WHEN TG_OP = 'DELETE' THEN OLD."journalEntryId" ELSE NEW."journalEntryId" END;
  SELECT * INTO header FROM "JournalEntry" WHERE id = journal_id FOR UPDATE;
  IF NOT FOUND OR header.status <> 'draft' THEN RAISE EXCEPTION 'Posted journal lines are immutable' USING ERRCODE = '23514'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW."journalEntryId" IS DISTINCT FROM OLD."journalEntryId") THEN
    RAISE EXCEPTION 'Journal line identity is immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM accounting_lock_chart();
    SELECT * INTO account_row FROM "LedgerAccount" WHERE id = NEW."accountId";
    IF NOT FOUND THEN RAISE EXCEPTION 'Journal account does not exist' USING ERRCODE = '23514'; END IF;
    NEW."accountSnapshot" := jsonb_build_object('id',account_row.id,'code',account_row.code,'name',account_row.name,'type',account_row.type);
  END IF;
  UPDATE "JournalEntry" SET revision = revision + 1 WHERE id = journal_id;
  INSERT INTO "JournalEvent" (id,"journalEntryId",action,"actorId","actorName",snapshot)
    VALUES (md5(random()::text || clock_timestamp()::text), journal_id, 'line-' || lower(TG_OP), header."updatedById",header."updatedByName",
      jsonb_build_object('before',CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,'after',CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END));
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER accounting_journal_line_guard BEFORE INSERT OR UPDATE OR DELETE ON "JournalLine"
  FOR EACH ROW EXECUTE FUNCTION accounting_journal_line_guard();

-- A single database posting operation used by the server. The header guard also
-- protects direct UPDATE attempts, so the service is not the sole boundary.
CREATE FUNCTION accounting_post_journal(journal_id TEXT, expected_revision INTEGER, actor_id TEXT, actor_name TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry";
BEGIN
  SELECT * INTO header FROM "JournalEntry" WHERE id = journal_id FOR UPDATE;
  IF NOT FOUND OR header.status <> 'draft' OR header.revision <> expected_revision THEN
    RAISE EXCEPTION 'Journal is missing, posted or changed; reload before posting' USING ERRCODE = '23514';
  END IF;
  PERFORM accounting_assert_posting_date(header."postingDate");
  PERFORM accounting_lock_chart();
  UPDATE "JournalEntry" SET "updatedById" = actor_id, "updatedByName" = actor_name WHERE id = journal_id;
  UPDATE "JournalLine" SET narration = narration WHERE "journalEntryId" = journal_id;
  UPDATE "JournalEntry" SET status = 'posted', "postedById" = actor_id, "postedByName" = actor_name WHERE id = journal_id;
  RETURN journal_id;
END $$;

CREATE FUNCTION accounting_journal_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE row_value "JournalEntry";
BEGIN
  row_value := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  INSERT INTO "JournalEvent" (id,"journalEntryId",action,"actorId","actorName",snapshot)
    VALUES (md5(random()::text || clock_timestamp()::text), row_value.id,
      CASE WHEN TG_OP = 'INSERT' THEN 'draft-create' WHEN TG_OP = 'DELETE' THEN 'draft-delete'
        WHEN NEW.status = 'posted' THEN CASE WHEN NEW."originalJournalId" IS NULL THEN 'post' ELSE 'reverse' END ELSE 'draft-edit' END,
      row_value."updatedById",row_value."updatedByName",to_jsonb(row_value));
  RETURN row_value;
END $$;
CREATE TRIGGER accounting_journal_event AFTER INSERT OR UPDATE OR DELETE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION accounting_journal_event();

CREATE FUNCTION accounting_journal_commit_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header "JournalEntry";
BEGIN
  SELECT * INTO header FROM "JournalEntry" WHERE id = NEW.id;
  IF header."originalJournalId" IS NOT NULL AND header.status <> 'posted' THEN
    RAISE EXCEPTION 'Reversal must be posted atomically' USING ERRCODE = '23514';
  END IF;
  IF header.status = 'posted' THEN
    PERFORM accounting_check_journal_balance(header.id);
    IF header."originalJournalId" IS NULL AND header."sourceType" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "JournalSourceClaim" WHERE "journalEntryId" = header.id AND "sourceType" = header."sourceType" AND "sourceId" = header."sourceId") THEN
      RAISE EXCEPTION 'Posted source journal requires a matching source claim' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_journal_commit_check AFTER INSERT OR UPDATE ON "JournalEntry"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_journal_commit_check();
CREATE FUNCTION accounting_journal_claim_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "JournalEntry" WHERE id = NEW."journalEntryId" AND status = 'posted'
    AND "originalJournalId" IS NULL AND "sourceType" = NEW."sourceType" AND "sourceId" = NEW."sourceId") THEN
    RAISE EXCEPTION 'Source claims require their posted original journal' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER accounting_journal_claim_check AFTER INSERT ON "JournalSourceClaim"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_journal_claim_check();
CREATE FUNCTION accounting_journal_counter_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW."nextValue" <> 1) OR
    (TG_OP = 'UPDATE' AND (NEW."fiscalYearId" <> OLD."fiscalYearId" OR NEW."nextValue" <> OLD."nextValue" + 1)) THEN
    RAISE EXCEPTION 'Journal counters only advance by one' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER accounting_journal_counter_guard BEFORE INSERT OR UPDATE ON "JournalNumberCounter" FOR EACH ROW EXECUTE FUNCTION accounting_journal_counter_guard();
CREATE TRIGGER accounting_journal_counter_no_delete BEFORE DELETE ON "JournalNumberCounter" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_claim_immutable BEFORE UPDATE OR DELETE ON "JournalSourceClaim" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_event_immutable BEFORE UPDATE OR DELETE ON "JournalEvent" FOR EACH ROW EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_no_truncate BEFORE TRUNCATE ON "JournalEntry" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_line_no_truncate BEFORE TRUNCATE ON "JournalLine" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_counter_no_truncate BEFORE TRUNCATE ON "JournalNumberCounter" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_claim_no_truncate BEFORE TRUNCATE ON "JournalSourceClaim" EXECUTE FUNCTION accounting_immutable();
CREATE TRIGGER accounting_journal_event_no_truncate BEFORE TRUNCATE ON "JournalEvent" EXECUTE FUNCTION accounting_immutable();
