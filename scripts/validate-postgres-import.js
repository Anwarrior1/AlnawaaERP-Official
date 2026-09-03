#!/usr/bin/env node
require("dotenv").config();

const path = require("node:path");
const { getPrisma, disconnectPrisma } = require("../lib/prisma");
const {
  validatePostgresAgainstJson,
  summarizeValidation,
} = require("../lib/import-validation");
const { redactSensitiveText } = require("../lib/security");

const ROOT = path.resolve(__dirname, "..");
const ACTIVE_JSON = path.join(ROOT, "data", "database.json");

async function main() {
  const prisma = getPrisma();
  const validation = await validatePostgresAgainstJson(prisma, ACTIVE_JSON);

  console.log(JSON.stringify({ validation: summarizeValidation(validation) }, null, 2));

  if (!validation.ok) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ level: "error", event: "postgres_validation_failed", message: redactSensitiveText(error?.message || "Validation failed") }));
    process.exitCode = 1;
  })
  .finally(disconnectPrisma);
