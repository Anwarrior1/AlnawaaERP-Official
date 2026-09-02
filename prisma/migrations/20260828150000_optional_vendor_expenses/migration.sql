-- Reclassify legacy fallback vendor expenses as General Expenses.
ALTER TABLE "Expense" ALTER COLUMN "vendorId" DROP NOT NULL;

UPDATE "Expense"
SET "vendorId" = NULL
WHERE "vendorId" IN ('ven-unassigned', 'ven-payroll');

DELETE FROM "Vendor"
WHERE "id" IN ('ven-unassigned', 'ven-payroll')
  AND NOT EXISTS (
    SELECT 1
    FROM "Expense"
    WHERE "Expense"."vendorId" = "Vendor"."id"
  );
