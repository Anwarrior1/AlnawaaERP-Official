-- Persist manual account-card financial edits without replacing operational transactions.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 7;
UPDATE "CompanySettings" SET "schemaVersion" = 7 WHERE "schemaVersion" < 7;

ALTER TABLE "BankAccount"
  ADD COLUMN "depositAdjustment" DECIMAL(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN "withdrawalAdjustment" DECIMAL(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN "balanceAdjustment" DECIMAL(14,3) NOT NULL DEFAULT 0;
