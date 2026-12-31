"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { salesAnalyticsResponse } = require("../lib/sales-analytics-http");

const filters = "from=2026-01-01&to=2026-01-31&view=product";
function client(role) {
  const source = { reads: 0 };
  source.$transaction = async (work, options) => {
    assert.equal(options.isolationLevel, "RepeatableRead");
    return work({
      $executeRaw: async strings => assert.match(strings.join(" "), /READ ONLY/),
      session: { findUnique: async () => ({ userId: "user", expiresAt: new Date("2100-01-01") }) },
      user: { findUnique: async () => ({ role, status: "Active" }) },
      hiddenFeature: { findMany: async () => [] },
      $queryRaw: async strings => {
        if (strings.join(" ").includes("ac_access")) return [{ allowed: true }];
        if (strings.join(" ").includes("AS configured")) return [{ configured: false }];
        source.reads++;
        return [{ id: "entry", kind: "invoice", gross: "1.005", discount: "0", returns: "0", adjustments: "0",
          lines: [{ productId: "product", productName: "Synthetic", amount: "1.005" }] }];
      },
    });
  };
  return source;
}

test("report and download scope share the authorized read and denied downloads select no financial rows", async () => {
  const manager = client("Manager");
  const get = (prisma, query, exporting = false) => salesAnalyticsResponse(prisma, new URLSearchParams(query),
    { userId: "user", tokenHash: "test", exporting });
  const report = await get(manager, filters);
  assert.equal(report.body.rows[0].gross, "1.005");
  const download = filters + "&format=xlsx&locale=ar&reportVersion=" + report.body.reportVersion;
  await assert.rejects(get(manager, download, true), { statusCode: 403 });
  assert.equal(manager.reads, 1);
  const admin = client("Admin");
  const xlsx = await get(admin, download, true);
  assert.match(xlsx.contentType, /spreadsheetml/);
  assert.match(xlsx.body.toString(), /1\.005/);
  assert.equal(admin.reads, 1);
  await assert.rejects(get(admin, filters + "&view=client"), { statusCode: 400 });
  await assert.rejects(get(admin, filters + "&format=xlsx"), { statusCode: 400 });
  await assert.rejects(get(admin, filters + "&format=csv&locale=en", true), { statusCode: 400 });
  assert.equal(admin.reads, 1);
});
