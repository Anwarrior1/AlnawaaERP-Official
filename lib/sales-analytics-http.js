"use strict";
const { createHash } = require("node:crypto");
const { authorizeSalesAnalytics } = require("./sales-analytics-access");
const { exportSalesAnalytics } = require("./sales-analytics-export");
const { readSalesAnalytics } = require("./sales-analytics-report");

async function salesAnalyticsResponse(prisma, params, context) {
  for (const key of params.keys()) {
    if (params.getAll(key).length !== 1) throw Object.assign(new Error("Duplicate sales analytics filter"), { statusCode: 400 });
  }
  const filters = Object.fromEntries(params);
  const { format, locale, reportVersion } = filters;
  if (context.exporting) {
    if (!["xlsx", "pdf"].includes(format) || !["ar", "en"].includes(locale) || !/^[a-f0-9]{64}$/.test(reportVersion ?? "")) {
      throw Object.assign(new Error("Unsupported sales analytics export"), { statusCode: 400 });
    }
    delete filters.format;
    delete filters.locale;
    delete filters.reportVersion;
  }
  const report = await readSalesAnalytics(prisma, filters, (tx, scope) => authorizeSalesAnalytics(tx, context, scope));
  const version = createHash("sha256").update(JSON.stringify(report)).digest("hex");
  if (!context.exporting) return { body: { ...report, reportVersion: version } };
  if (reportVersion !== version) throw Object.assign(new Error("Sales analytics changed. Apply filters again before downloading"), { statusCode: 409 });
  return {
    contentType: format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `sales-analytics.${format}`,
    body: await exportSalesAnalytics(report, locale, format),
  };
}

module.exports = { salesAnalyticsResponse };
