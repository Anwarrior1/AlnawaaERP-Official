#!/usr/bin/env node
require("dotenv").config();

const { getPrisma, disconnectPrisma } = require("../lib/prisma");
const { redactSensitiveText } = require("../lib/security");

// Read-only report for legacy/interrupted idempotency rows. Operators must
// reconcile each record against the underlying financial documents before any
// manual remediation. The application deliberately refuses to replay them.
async function main() {
  const prisma = getPrisma();
  const records = await prisma.idempotencyKey.findMany({
    where: { status: { in: ["processing", "uncertain"] } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      userId: true,
      method: true,
      path: true,
      key: true,
      requestHash: true,
      status: true,
      createdAt: true,
      uncertainAt: true,
    },
  });
  console.log(JSON.stringify({
    ok: records.length === 0,
    unresolvedCount: records.length,
    records,
    instruction: records.length
      ? "Do not retry or delete these requests. Reconcile each key against financial/audit records, then record an operator-approved resolution."
      : "No unresolved idempotency records.",
  }, null, 2));
  if (records.length) process.exitCode = 2;
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ level: "error", event: "idempotency_reconciliation_report_failed", message: redactSensitiveText(error?.message || "Report failed") }));
    process.exitCode = 1;
  })
  .finally(disconnectPrisma);
