-- Add free-text expense descriptions while preserving legacy category data.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 4;
UPDATE "CompanySettings" SET "schemaVersion" = 4 WHERE "schemaVersion" < 4;

ALTER TABLE "Expense" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';

UPDATE "Expense"
SET "description" = "categoryName"
WHERE "description" = '';
