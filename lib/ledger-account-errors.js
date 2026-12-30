'use strict';
// Account diagnostics are additive. Keep legacy human messages/statuses intact,
// and never return database constraint names, values, source IDs or SQL details.
const CONFLICT_MESSAGE = 'Ledger account conflicts with an existing code, hierarchy, reference or immutable classification. Reload and verify the request.';
const CODES = new Set([
  'ACCOUNT_REVISION_CONFLICT', 'ACCOUNT_NOT_FOUND', 'ACCOUNT_VALIDATION_FAILED',
  'ACCOUNT_CODE_DUPLICATE', 'ACCOUNT_CLASSIFICATION_PROTECTED', 'ACCOUNT_HIERARCHY_CONFLICT',
  'ACCOUNT_DELETE_BLOCKED', 'ACCOUNT_CONCURRENT_MODIFICATION', 'ACCOUNT_WRITE_CONFLICT',
  'ACCOUNT_IDEMPOTENCY_CONFLICT', 'ACCOUNT_REQUEST_IN_PROGRESS', 'ACCOUNT_IDEMPOTENCY_UNRESOLVED',
  'ACCOUNT_IDEMPOTENCY_KEY_REQUIRED',
]);
const TRANSPORT_ERRORS = new Map([
  ['This request key cannot be reused for a different operation.', 'ACCOUNT_IDEMPOTENCY_CONFLICT'],
  ['This request is already being processed. Please wait before retrying.', 'ACCOUNT_REQUEST_IN_PROGRESS'],
  ['This request has an unresolved processing record and must be reconciled before it can be retried.', 'ACCOUNT_IDEMPOTENCY_UNRESOLVED'],
]);
/**
 * The classifier consumes structural application/driver errors, not just Error
 * instances. Metadata values remain unknown until existing equality/array checks.
 * @typedef {object} AccountMutationErrorEnvelope
 * @property {string} message
 * @property {string} [name]
 * @property {string} [code]
 * @property {unknown} [statusCode]
 * @property {unknown} [accountCode]
 * @property {{modelName?: unknown, target?: unknown, code?: unknown, message?: unknown}} [meta]
 */
/**
 * @param {{accountCode?: unknown, statusCode?: unknown, message?: unknown}} error
 * @returns {string|undefined}
 */
function accountErrorCode(error) {
  if (typeof error.accountCode === 'string' && CODES.has(error.accountCode)) return error.accountCode;
  if (error.statusCode === 409 && typeof error.message === 'string') return TRANSPORT_ERRORS.get(error.message);
  if (error.statusCode === 428 && error.message === 'A valid Idempotency-Key is required for this operation') return 'ACCOUNT_IDEMPOTENCY_KEY_REQUIRED';
}
/** @param {string} accountCode */
function conflict(accountCode) {
  return Object.assign(new Error(CONFLICT_MESSAGE), {statusCode: 409, accountCode});
}
/** @param {Pick<AccountMutationErrorEnvelope, 'name'|'message'>} error */
function postgresDiagnostic(error) {
  // Match ONLY Prisma's terminal PostgreSQL diagnostic, never its invocation /
  // payload echo. Unknown driver representations keep the generic conflict.
  if (error.name !== 'PrismaClientUnknownRequestError') return undefined;
  const quoted = '"(?:[^"\\\\\\r\\n]|\\\\.)*"';
  const optional = `(?:None|Some\\(${quoted}\\))`;
  const envelope = new RegExp(`\\nError occurred during query execution:\\nConnectorError\\(ConnectorError \\{ user_facing_error: None, kind: QueryError\\(PostgresError \\{ code: "([0-9A-Z]{5})", message: (${quoted}), severity: "ERROR", detail: ${optional}, column: ${optional}, hint: ${optional} \\}\\), transient: false \\}\\)\\s*$`);
  const match = error.message?.match(envelope);
  return match ? {state: match[1], message: match[2].slice(1, -1)} : undefined;
}
/**
 * Preserve the caller's envelope and identity on pass-through paths.
 * @template {AccountMutationErrorEnvelope} T
 * @param {T} error
 * @param {string} action
 * @returns {(T & AccountMutationErrorEnvelope) | (Error & {statusCode: number, accountCode: string})}
 */
function accountMutationError(error, action) {
  if (error.statusCode) {
    const code = accountErrorCode(error)
      || (error.statusCode === 409 && ['Ledger account changed; reload before editing', 'Ledger account changed; reload before deleting'].includes(error.message) ? 'ACCOUNT_REVISION_CONFLICT' : undefined)
      || (error.statusCode === 404 && error.message === 'Ledger account not found' ? 'ACCOUNT_NOT_FOUND' : undefined)
      || (error.statusCode === 400 ? 'ACCOUNT_VALIDATION_FAILED' : undefined);
    if (code) error.accountCode = code;
    return error;
  }
  if (error.code === 'P2002' && error.meta?.modelName === 'LedgerAccount'
      && Array.isArray(error.meta.target) && error.meta.target.length === 1 && error.meta.target[0] === 'code') {
    return conflict('ACCOUNT_CODE_DUPLICATE');
  }
  if (error.code === 'P2003' && error.meta?.modelName === 'LedgerAccount' && action === 'delete') {
    return conflict('ACCOUNT_DELETE_BLOCKED');
  }
  if (error.code === 'P2034') return conflict('ACCOUNT_CONCURRENT_MODIFICATION');
  // ac_context takes the expense/revenue lock before ledger writes. Prisma
  // reports a refused raw-SQL lock attempt using PostgreSQL metadata.
  if (error.code === 'P2010' && error.meta?.code === '23514'
      && error.meta.message === 'ERROR: Expense/revenue constraint: Accounting source is busy; retry transaction safely') {
    return conflict('ACCOUNT_CONCURRENT_MODIFICATION');
  }
  const databaseError = postgresDiagnostic(error);
  if (action === 'delete' && databaseError !== undefined && ['23001', '23503'].includes(databaseError.state)) return conflict('ACCOUNT_DELETE_BLOCKED');
  const diagnostic = databaseError?.state === '23514' ? databaseError.message : undefined;
  if (action === 'update' && diagnostic === 'Used ledger account classification and identity are immutable') return conflict('ACCOUNT_CLASSIFICATION_PROTECTED');
  if (action === 'delete' && diagnostic === 'Used, referenced or parent ledger accounts cannot be deleted') return conflict('ACCOUNT_DELETE_BLOCKED');
  if (['create', 'update'].includes(action) && diagnostic !== undefined && [
    'Ledger account cannot be its own parent',
    'Parent must exist, be non-posting and have the same account type',
    'Ledger hierarchy cannot contain cycles',
    'An account with children must remain non-posting and share their type',
  ].includes(diagnostic)) return conflict('ACCOUNT_HIERARCHY_CONFLICT');
  // Preserve the exact former broad conflict/status coverage. No guesses about
  // which field or source caused an unrecognized constraint or serialization.
  if ((typeof error.code === 'string' && ['P2002', 'P2003', 'P2004', 'P2010', 'P2025', 'P2034'].includes(error.code))
      || /23514|23P01|constraint|Ledger account|ledger hierarchy|used ledger/i.test(error.message)) return conflict('ACCOUNT_WRITE_CONFLICT');
  return error;
}
module.exports = {accountMutationError, accountErrorCode};
