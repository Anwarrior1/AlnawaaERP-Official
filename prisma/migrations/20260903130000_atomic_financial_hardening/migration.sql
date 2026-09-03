-- Atomic financial/session hardening. This migration is additive and never
-- resets or rewrites production data. NOT VALID constraints protect every
-- new/changed row while allowing historical anomalies to be reconciled safely.

ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 9;

ALTER TABLE "IdempotencyKey"
  ADD COLUMN IF NOT EXISTS "uncertainAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "IdempotencyKey_status_createdAt_idx"
  ON "IdempotencyKey"("status", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SalaryPayment_components_nonnegative') THEN
    ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_components_nonnegative"
      CHECK (
        "baseSalary" >= 0 AND "deductions" >= 0 AND "bonuses" >= 0 AND "advances" >= 0
      ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SalaryPayment_net_paid_authoritative') THEN
    ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_net_paid_authoritative"
      CHECK ("netPaidAmount" = "baseSalary" + "bonuses" - "deductions" - "advances" AND "netPaidAmount" > 0)
      NOT VALID;
  END IF;
END $$;
