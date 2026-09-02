-- Additive receivables fields. Existing customer rows receive a 0.000 credit limit,
-- which the application treats as no configured limit.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 3;
UPDATE "CompanySettings" SET "schemaVersion" = 3 WHERE "schemaVersion" < 3;

ALTER TABLE "Customer" ADD COLUMN "creditLimit" DECIMAL(14,3) NOT NULL DEFAULT 0;

ALTER TABLE "Sale" ADD COLUMN "dueDate" DATE;
ALTER TABLE "Sale" ADD COLUMN "paymentMethod" TEXT;

UPDATE "Sale"
SET "dueDate" = "date"
WHERE "dueDate" IS NULL;

UPDATE "Sale"
SET "paymentMethod" = CASE
  WHEN "remainingBalance" > 0 THEN 'Credit / On Account'
  ELSE 'Cash'
END
WHERE "paymentMethod" IS NULL OR "paymentMethod" = '';
