#!/usr/bin/env node
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { getPrisma, disconnectPrisma } = require("../lib/prisma");
const { normalizeDatabase, countJsonRecords } = require("../lib/json-normalize");
const {
  initializeEmptyPostgresDatabase,
  markPostgresImportValidated,
} = require("../lib/postgres-store");
const {
  initialImportMetadata,
  validatePostgresSnapshot,
  summarizeValidation,
  validateReferences,
  findDuplicateTopLevelIds,
} = require("../lib/import-validation");
const { redactSensitiveText } = require("../lib/security");
const { preparePostgresHistoricalImport } = require("../lib/historical-import");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const ACTIVE_JSON = path.join(DATA_DIR, "database.json");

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
  const activeDb = normalizeDatabase(preparePostgresHistoricalImport(activeRaw).snapshot);
  const activeSha = sha256(activeRawText);
  const referenceErrors = validateReferences(activeDb);
  const duplicateIds = findDuplicateTopLevelIds(activeDb);
  if (referenceErrors.length || duplicateIds.length) {
    throw new Error(`JSON import source is invalid (${referenceErrors.length} invalid references, ${duplicateIds.length} duplicate IDs).`);
  }

  const recordCounts = countJsonRecords(activeDb);
  let usersMissingCredentialsCount = 0;
  await initializeEmptyPostgresDatabase(prisma, activeRaw, async (tx) => {
    await tx.importBatch.create({
      data: {
        sourceFile: path.relative(ROOT, ACTIVE_JSON),
        sha256: activeSha,
        recordCounts,
        rawJson: initialImportMetadata(activeRaw),
        notes: `Metadata for a one-time initial JSON import at ${startedAt}; only unsupported field metadata was retained.`,
      },
    });
    const validation = await validatePostgresSnapshot(tx, preparePostgresHistoricalImport(activeRaw).snapshot, activeSha);
    if (!validation.ok) {
      throw new Error(`JSON import validation failed: ${JSON.stringify(summarizeValidation(validation))}`);
    }

    usersMissingCredentialsCount = validation.usersMissingCredentials.length;
    await markPostgresImportValidated(tx, {
      status: "validated",
      sourceFile: path.relative(ROOT, ACTIVE_JSON),
      sha256: activeSha,
      recordCounts,
      usersMissingCredentialsCount: validation.usersMissingCredentials.length,
      validatedAt: new Date().toISOString(),
    });
  });

  console.log("PostgreSQL import completed and validated.");
  console.log(JSON.stringify({
    sourceFile: path.relative(ROOT, ACTIVE_JSON),
    sha256: activeSha,
    recordCounts,
    usersMissingCredentialsCount,
  }, null, 2));
}

/** @param {string} text */
function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ level: "error", event: "initial_json_import_failed", message: redactSensitiveText(error?.message || "Import failed") }));
    process.exitCode = 1;
  })
  .finally(disconnectPrisma);
