-- Add medical representatives and link each existing customer to at most one rep.
ALTER TABLE "CompanySettings" ALTER COLUMN "schemaVersion" SET DEFAULT 8;
UPDATE "CompanySettings" SET "schemaVersion" = 8 WHERE "schemaVersion" < 8;

CREATE TABLE "MedicalRep" (
  "id" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "territory" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "MedicalRep_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Customer" ADD COLUMN "medicalRepId" TEXT;

CREATE INDEX "MedicalRep_name_idx" ON "MedicalRep"("name");
CREATE INDEX "MedicalRep_territory_idx" ON "MedicalRep"("territory");
CREATE INDEX "Customer_medicalRepId_idx" ON "Customer"("medicalRepId");

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_medicalRepId_fkey"
  FOREIGN KEY ("medicalRepId") REFERENCES "MedicalRep"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
