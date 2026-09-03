-- Production hardening migration.
-- This migration does not delete, rewrite, or reset ERP operational records.
-- It does erase only redundant raw JSON import payload copies because they can
-- contain credential hashes and duplicate sensitive business data. Take and
-- verify a PostgreSQL backup before deployment.

ALTER TABLE "CompanySettings"
  ADD COLUMN IF NOT EXISTS "storageRevision" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "CompanySettings"
  ADD COLUMN IF NOT EXISTS "bootstrapAdminConfiguredAt" TIMESTAMP(3);
ALTER TABLE "CompanySettings"
  ALTER COLUMN "schemaVersion" SET DEFAULT 9;
UPDATE "CompanySettings" SET "schemaVersion" = 9 WHERE "schemaVersion" < 9;

-- Metadata records no longer retain a second copy of a credential-bearing
-- source database. Preserve the import hash/count metadata but redact any
-- pre-existing raw payload after the operator has verified the backup.
ALTER TABLE "ImportBatch"
  ALTER COLUMN "rawJson" DROP NOT NULL;
UPDATE "ImportBatch" SET "rawJson" = NULL WHERE "rawJson" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "FinancialVoid" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "documentNumber" TEXT,
  "reason" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "voidedById" TEXT,
  "voidedByName" TEXT,
  "voidedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "FinancialVoid_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinancialVoid_entityType_entityId_key"
  ON "FinancialVoid"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "FinancialVoid_voidedAt_idx"
  ON "FinancialVoid"("voidedAt");
CREATE INDEX IF NOT EXISTS "FinancialVoid_voidedById_idx"
  ON "FinancialVoid"("voidedById");

CREATE TABLE IF NOT EXISTS "IdempotencyKey" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'processing',
  "responseCode" INTEGER,
  "responseBody" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),

  CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IdempotencyKey_userId_method_path_key_key"
  ON "IdempotencyKey"("userId", "method", "path", "key");
CREATE INDEX IF NOT EXISTS "IdempotencyKey_createdAt_idx"
  ON "IdempotencyKey"("createdAt");

CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX IF NOT EXISTS "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");

-- A source document may create at most one account movement per account. This
-- blocks duplicate payment/expense/transfer writes below the application.
CREATE UNIQUE INDEX IF NOT EXISTS "AccountTransaction_source_sourceId_accountId_key"
  ON "AccountTransaction"("source", "sourceId", "accountId");

-- A supplier's non-blank source invoice is a business document, not a value
-- that may be entered twice. Blank legacy/manual invoice fields remain valid.
CREATE UNIQUE INDEX IF NOT EXISTS "Purchase_supplierId_invoiceNumber_ci_key"
  ON "Purchase"("supplierId", lower("invoiceNumber"))
  WHERE "invoiceNumber" IS NOT NULL AND btrim("invoiceNumber") <> '';

-- Payroll corrections use the void flow. A second payment for the same
-- employee/month is rejected even if requests arrive at the same time.
CREATE UNIQUE INDEX IF NOT EXISTS "SalaryPayment_employeeName_month_ci_key"
  ON "SalaryPayment"(lower("employeeName"), "month");

-- These constraints are added NOT VALID so existing historical data is never
-- rewritten by this release. PostgreSQL enforces them for every new or changed
-- record, while any legacy anomaly can be reconciled separately and safely.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerPayment_amount_positive') THEN
    ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_amount_positive" CHECK ("amount" > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SupplierPayment_amount_positive') THEN
    ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_amount_positive" CHECK ("amount" > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Expense_amount_positive') THEN
    ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_positive" CHECK ("amount" > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Withdrawal_amount_positive') THEN
    ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_amount_positive" CHECK ("amount" > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InternalTransfer_amount_positive') THEN
    ALTER TABLE "InternalTransfer" ADD CONSTRAINT "InternalTransfer_amount_positive" CHECK ("amount" > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountTransaction_amount_nonzero') THEN
    ALTER TABLE "AccountTransaction" ADD CONSTRAINT "AccountTransaction_amount_nonzero" CHECK ("amount" <> 0) NOT VALID;
  END IF;
END $$;
