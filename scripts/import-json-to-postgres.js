#!/usr/bin/env node
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { getPrisma, disconnectPrisma } = require("../lib/prisma");
const { normalizeDatabase, cloneJson, countJsonRecords } = require("../lib/json-normalize");
const {
  initializeEmptyPostgresDatabase,
  markPostgresImportValidated,
  markPostgresImportInvalid,
} = require("../lib/postgres-store");
const {
  validatePostgresAgainstJson,
  validateReferences,
  findDuplicateTopLevelIds,
  summarizeValidation,
} = require("../lib/import-validation");
const { redactSensitiveText } = require("../lib/security");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const ACTIVE_JSON = path.join(DATA_DIR, "database.json");
let importMarkerSet = false;

async function main() {
  if (process.env.ALNAWAA_ALLOW_INITIAL_JSON_IMPORT !== "true") {
    throw new Error("Initial JSON import is disabled. Set ALNAWAA_ALLOW_INITIAL_JSON_IMPORT=true only for a verified one-time migration into an empty PostgreSQL database.");
  }
  const prisma = getPrisma();
  const startedAt = new Date().toISOString();

  if (!fs.existsSync(ACTIVE_JSON)) {
    throw new Error(`Active JSON database was not found at ${ACTIVE_JSON}`);
  }

  const activeRawText = fs.readFileSync(ACTIVE_JSON, "utf8");
  const activeRaw = JSON.parse(activeRawText);
  const activeDb = normalizeDatabase(cloneJson(activeRaw));
  const activeSha = sha256(activeRawText);
  const referenceErrors = validateReferences(activeDb);
  const duplicateIds = findDuplicateTopLevelIds(activeDb);
  if (referenceErrors.length || duplicateIds.length) {
    throw new Error(`JSON import source is invalid (${referenceErrors.length} invalid references, ${duplicateIds.length} duplicate IDs).`);
  }

  await assertPostgresIsEmpty(prisma);
  await markPostgresImportInvalid(prisma, { status: "import_started", startedAt });
  importMarkerSet = true;

  await initializeEmptyPostgresDatabase(prisma, activeDb);

  const recordCounts = countJsonRecords(activeDb);
  await prisma.importBatch.upsert({
    where: { sha256: activeSha },
    create: {
      sourceFile: path.relative(ROOT, ACTIVE_JSON),
      sha256: activeSha,
      recordCounts,
      rawJson: null,
      notes: `Metadata for a one-time initial JSON import at ${startedAt}; source payload was not retained in PostgreSQL.`,
    },
    update: {
      sourceFile: path.relative(ROOT, ACTIVE_JSON),
      recordCounts,
      rawJson: null,
      notes: `Metadata updated after one-time initial JSON import validation at ${startedAt}; source payload was not retained in PostgreSQL.`,
    },
  });

  const validation = await validatePostgresAgainstJson(prisma, ACTIVE_JSON);
  const ok = validation.ok;

  if (!ok) {
    await markPostgresImportInvalid(prisma, {
      status: "validation_failed",
      validation: summarizeValidation(validation),
      failedAt: new Date().toISOString(),
    });
    console.error("PostgreSQL import validation failed.");
    console.error(JSON.stringify({ validation: summarizeValidation(validation) }, null, 2));
    process.exitCode = 1;
    return;
  }

  await markPostgresImportValidated(prisma, {
    status: "validated",
    sourceFile: path.relative(ROOT, ACTIVE_JSON),
    sha256: activeSha,
    recordCounts,
    usersMissingCredentialsCount: validation.usersMissingCredentials.length,
    validatedAt: new Date().toISOString(),
  });

  console.log("PostgreSQL import completed and validated.");
  console.log(JSON.stringify({
    sourceFile: path.relative(ROOT, ACTIVE_JSON),
    sha256: activeSha,
    recordCounts,
    usersMissingCredentialsCount: validation.usersMissingCredentials.length,
  }, null, 2));
}

async function assertPostgresIsEmpty(prisma) {
  const checks = [
    prisma.companySettings.count(), prisma.numberSequence.count(), prisma.moduleSetting.count(), prisma.hiddenFeature.count(),
    prisma.expenseCategory.count(), prisma.vendor.count(), prisma.user.count(), prisma.supplier.count(), prisma.customer.count(),
    prisma.medicalRep.count(), prisma.partner.count(), prisma.partnerProductLink.count(), prisma.bankAccount.count(), prisma.medicine.count(),
    prisma.purchase.count(), prisma.sale.count(), prisma.saleItem.count(), prisma.accountTransaction.count(), prisma.customerPayment.count(),
    prisma.supplierPayment.count(), prisma.deliveryReceipt.count(), prisma.deliveryReceiptItem.count(), prisma.expense.count(),
    prisma.salaryPayment.count(), prisma.withdrawal.count(), prisma.internalTransfer.count(), prisma.auditLog.count(), prisma.financialVoid.count(),
    prisma.session.count(), prisma.idempotencyKey.count(),
  ];
  const counts = await Promise.all(checks);
  if (counts.some((count) => count > 0)) {
    throw new Error("PostgreSQL is not empty. Initial JSON import refuses to overwrite or merge into existing production data.");
  }
}

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

main()
  .catch(async (error) => {
    try {
      if (!importMarkerSet) throw error;
      const prisma = getPrisma();
      await markPostgresImportInvalid(prisma, {
        status: "import_error",
        message: redactSensitiveText(error?.message || "Import failed"),
        failedAt: new Date().toISOString(),
      });
    } catch (markerError) {
      // The original error is more useful than a secondary marker failure.
    }
    console.error(JSON.stringify({ level: "error", event: "initial_json_import_failed", message: redactSensitiveText(error?.message || "Import failed") }));
    process.exitCode = 1;
  })
  .finally(disconnectPrisma);
