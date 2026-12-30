"use strict";

async function authorizeSalesAnalytics(tx, { userId, tokenHash, exporting }, filters = {}) {
  const session = await tx.session.findUnique({ where: { tokenHash }, select: { userId: true, revokedAt: true, expiresAt: true } });
  if (!session || session.userId !== userId || session.revokedAt || session.expiresAt.getTime() <= Date.now()) return false;
  const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true, status: true } });
  // Only these roles have both the Sales/report feature ceilings and organization-wide record authority.
  if (!user || user.status !== "Active" || !["Admin", "Manager"].includes(user.role) || (exporting && user.role !== "Admin")) return false;
  if (user.role !== "Admin") {
    const features = ["sales", "reports", "accounting"];
    if (filters.detail === "returns") features.push("inventory");
    const hidden = await tx.hiddenFeature.findMany({ where: { role: user.role, featureKey: { in: features } }, select: { featureKey: true } });
    if (hidden.length) return false;
  }
  const [access] = await tx.$queryRaw`SELECT ac_access(${userId}, 'sales.read') AND ac_access(${userId}, 'reports.read')
    AND (NOT ${filters.detail === "returns"} OR ac_access(${userId}, 'inventory.read')) AS allowed`;
  return access?.allowed === true;
}

module.exports = { authorizeSalesAnalytics };
