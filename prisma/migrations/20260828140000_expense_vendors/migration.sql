-- Add optional vendors for vendor-linked expense records.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 5;
UPDATE "CompanySettings" SET "schemaVersion" = 5 WHERE "schemaVersion" < 5;

CREATE TABLE "Vendor" (
  "id" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "type" TEXT,
  "notes" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Expense" ADD COLUMN "vendorId" TEXT;

CREATE INDEX "Vendor_active_idx" ON "Vendor"("active");
CREATE INDEX "Vendor_name_idx" ON "Vendor"("name");
CREATE INDEX "Expense_vendorId_idx" ON "Expense"("vendorId");

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
