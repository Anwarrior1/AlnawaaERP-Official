-- Add profit-sharing partners linked to existing medicines.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 6;
UPDATE "CompanySettings" SET "schemaVersion" = 6 WHERE "schemaVersion" < 6;

CREATE TABLE "Partner" (
  "id" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PartnerProductLink" (
  "id" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "partnerId" TEXT NOT NULL,
  "medicineId" TEXT NOT NULL,
  "percentage" DECIMAL(5,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PartnerProductLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Partner_name_idx" ON "Partner"("name");
CREATE INDEX "PartnerProductLink_partnerId_idx" ON "PartnerProductLink"("partnerId");
CREATE INDEX "PartnerProductLink_medicineId_idx" ON "PartnerProductLink"("medicineId");
CREATE UNIQUE INDEX "PartnerProductLink_partnerId_medicineId_key" ON "PartnerProductLink"("partnerId", "medicineId");

ALTER TABLE "PartnerProductLink" ADD CONSTRAINT "PartnerProductLink_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PartnerProductLink" ADD CONSTRAINT "PartnerProductLink_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
