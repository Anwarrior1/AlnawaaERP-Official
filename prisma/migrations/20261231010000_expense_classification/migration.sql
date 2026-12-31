-- Presentation metadata is separate from immutable operational/accounting sources.
CREATE TABLE IF NOT EXISTS "ExpenseClassification" (
  "expenseId" TEXT PRIMARY KEY REFERENCES "Expense"(id) ON DELETE RESTRICT,
  expense_type TEXT,
  route TEXT NOT NULL,
  category TEXT,
  "sourceHash" TEXT NOT NULL,
  reason TEXT NOT NULL,
  CHECK (expense_type IN ('FIXED','VARIABLE')),
  CHECK ((route='OPERATING' AND expense_type IS NOT NULL) OR
         (route IN ('PAYROLL','ASSET_PENDING') AND expense_type IS NULL))
);
CREATE TABLE IF NOT EXISTS "ExpenseClassificationEvent" (
  id TEXT PRIMARY KEY,
  "expenseId" TEXT NOT NULL REFERENCES "Expense"(id) ON DELETE RESTRICT,
  snapshot JSONB NOT NULL,
  reason TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION expense_classification_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Expense classification audit history is immutable'; END $$;
DROP TRIGGER IF EXISTS expense_classification_event_immutable ON "ExpenseClassificationEvent";
CREATE TRIGGER expense_classification_event_immutable BEFORE UPDATE OR DELETE OR TRUNCATE
ON "ExpenseClassificationEvent" FOR EACH STATEMENT EXECUTE FUNCTION expense_classification_event_immutable();
-- Copy the existing explicit expense-table access, without granting PUBLIC access.
DO $$ DECLARE r RECORD; BEGIN
 FOR r IN SELECT grantee,privilege_type FROM information_schema.role_table_grants
   WHERE table_schema=current_schema() AND table_name='Expense'
     AND grantee<>'PUBLIC' AND privilege_type IN ('SELECT','INSERT','UPDATE') LOOP
  EXECUTE format('GRANT %s ON "ExpenseClassification" TO %I',r.privilege_type,r.grantee);
  IF r.privilege_type IN ('SELECT','INSERT') THEN
   EXECUTE format('GRANT %s ON "ExpenseClassificationEvent" TO %I',r.privilege_type,r.grantee);
  END IF;
 END LOOP;
END $$;
