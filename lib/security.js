const crypto = require("node:crypto");

const MAX_JSON_DEPTH = 32;
const MAX_COLLECTION_LENGTH = 5_000;
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,127}$/;
const SAFE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISALLOWED_PASSWORD_DIGESTS = new Set([
  // SHA-256 of a legacy default password. Keeping only a digest prevents it
  // from becoming a reusable credential in source code.
  "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
]);

/** @param {string} message */
function securityError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** @param {unknown} value */
function assertPlainObject(value, message = "A JSON object is required") {
  if (!isPlainObject(value)) throw securityError(message);
  return value;
}

/** @param {unknown} value @returns {asserts value is import("./backend-contracts").JsonValue} */
function assertSafeJson(value, depth = 0) {
  if (depth > MAX_JSON_DEPTH) throw securityError("JSON nesting is too deep");
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) return;
  if (Array.isArray(value)) {
    if (value.length > MAX_COLLECTION_LENGTH) throw securityError("JSON collection is too large");
    for (const item of value) assertSafeJson(item, depth + 1);
    return;
  }
  if (!isPlainObject(value)) throw securityError("Invalid JSON value");
  const keys = Object.keys(value);
  if (keys.length > MAX_COLLECTION_LENGTH) throw securityError("JSON object is too large");
  for (const key of keys) {
    if (["__proto__", "prototype", "constructor"].includes(key)) {
      throw securityError("Unsafe JSON property");
    }
    assertSafeJson(value[key], depth + 1);
  }
}

/** @param {unknown} value */
function assertRecordId(value, label = "Record id") {
  if (typeof value !== "string" || !SAFE_ID.test(value)) {
    throw securityError(`${label} is invalid`);
  }
  return value;
}

/** @param {string} value */
function decodeRecordId(value, label = "Record id") {
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    throw securityError(`${label} is invalid`);
  }
  return assertRecordId(decoded, label);
}

/** @param {unknown} value */
function assertEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (email.length > 240 || !SAFE_EMAIL.test(email)) throw securityError("Enter a valid email address");
  return email;
}

/** @param {unknown} password @param {{email?: string}} [options] */
function assertPassword(password, options = {}) {
  const value = String(password || "");
  if (value.length < 12 || value.length > 256) {
    throw securityError("Password must be 12 to 256 characters");
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value)) {
    throw securityError("Password must include upper-case, lower-case, and numeric characters");
  }
  if (options.email && value.toLowerCase().includes(String(options.email).split("@")[0].toLowerCase())) {
    throw securityError("Password must not contain the email name");
  }
  if (isDisallowedPassword(value)) throw securityError("Choose a different password");
  return value;
}

/** @param {unknown} password */
function isDisallowedPassword(password) {
  const digest = crypto.createHash("sha256").update(String(password)).digest("hex");
  return DISALLOWED_PASSWORD_DIGESTS.has(digest);
}

/** @param {unknown} left @param {unknown} right */
function timingSafeTextEqual(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** @param {unknown} value */
function redactSensitiveText(value) {
  return String(value || "")
    .replace(/(postgres(?:ql)?:\/\/[^:\s/@]+:)[^@\s/]+@/gi, "$1[REDACTED]@")
    .replace(/(\b(?:password|token|secret|authorization|cookie|database_url)\b\s*(?:=|:)\s*)[^,\s]+/gi, "$1[REDACTED]")
    .replace(/(\bbearer\s+)[^,\s]+/gi, "$1[REDACTED]");
}

/** @param {unknown} data @param {string} key */
function signBackup(data, key) {
  return crypto.createHmac("sha256", key).update(JSON.stringify(data)).digest("hex");
}

/** @template T @param {T} data @param {string} key */
function createSignedBackup(data, key) {
  if (!key || String(key).length < 32) {
    throw securityError("Backup signing is not configured", 503);
  }
  const payload = {
    format: "alnawaa-backup-v2",
    exportedAt: new Date().toISOString(),
    data,
  };
  return { ...payload, signature: signBackup(payload, key) };
}

/** @param {unknown} input @param {string} key */
function verifySignedBackup(input, key) {
  const envelope = assertPlainObject(input, "Backup envelope is invalid");
  if (!key || String(key).length < 32) {
    throw securityError("Backup signing is not configured", 503);
  }
  if (envelope.format !== "alnawaa-backup-v2" || typeof envelope.exportedAt !== "string" || !isPlainObject(envelope.data)) {
    throw securityError("Backup format is invalid");
  }
  if (!/^[a-f0-9]{64}$/i.test(String(envelope.signature || ""))) {
    throw securityError("Backup signature is invalid");
  }
  const expected = signBackup({ format: envelope.format, exportedAt: envelope.exportedAt, data: envelope.data }, key);
  if (!timingSafeTextEqual(expected, envelope.signature)) throw securityError("Backup signature is invalid", 403);
  const data = envelope.data;
  assertSafeJson(data);
  return data;
}

/** @param {{windowMs: number, max: number, maxKeys?: number}} options */
function createRateLimiter({ windowMs, max, maxKeys = 10_000 }) {
  /** @type {Map<string, {count: number, resetAt: number}>} */
  const entries = new Map();
  return {
    /** @param {string} key */
    consume(key) {
      const now = Date.now();
      const current = entries.get(key);
      if (!current || current.resetAt <= now) {
        if (entries.size >= maxKeys) cleanupRateLimiter(entries, now);
        entries.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      current.count += 1;
      return {
        allowed: current.count <= max,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    },
    /** @param {string} key */
    reset(key) {
      entries.delete(key);
    },
    cleanup() {
      cleanupRateLimiter(entries, Date.now());
    },
  };
}

/** @param {Map<string, {count: number, resetAt: number}>} entries @param {number} now */
function cleanupRateLimiter(entries, now) {
  for (const [key, entry] of entries) {
    if (entry.resetAt <= now || entries.size > 8_000) entries.delete(key);
  }
}

module.exports = {
  MAX_COLLECTION_LENGTH,
  securityError,
  isPlainObject,
  assertPlainObject,
  assertSafeJson,
  assertRecordId,
  decodeRecordId,
  assertEmail,
  assertPassword,
  isDisallowedPassword,
  timingSafeTextEqual,
  redactSensitiveText,
  createSignedBackup,
  verifySignedBackup,
  createRateLimiter,
};
