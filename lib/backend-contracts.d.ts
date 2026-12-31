import type { IncomingMessage } from "node:http";
import type { IdempotencyKey, Session } from "@prisma/client";

export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

export interface ApiRequest extends IncomingMessage {
  __alnawaaJsonBodyPromise?: Promise<JsonObject>;
  __alnawaaParsedBody?: JsonObject;
  __alnawaaBodyBytes?: number;
}

export interface ActiveSession {
  token: string;
  userId: string;
  csrfToken: string;
  createdAt: string;
  expiresAt: number;
}

export type SessionCreation = Pick<Session, "tokenHash" | "userId" | "expiresAt"> & {
  maxPerUser?: number;
};

export interface SessionChanges {
  createSession?: SessionCreation;
  localSession?: ActiveSession;
  revokeUserId?: string;
  revokeAllExceptTokenHash?: string;
}

export type IdempotentRequest = Pick<IdempotencyKey, "key" | "method" | "path" | "userId" | "requestHash">;

export type FinancialCoverage = "ready" | "unauthorized" | "incomplete" | "unavailable";

export interface AccountingActor {
  id: string;
  name?: string;
}

export type IdempotencyReservation =
  | { id: string; state: "new" }
  | { id: string; state: "completed"; responseCode: number; responseBody: import("@prisma/client").Prisma.JsonValue }
  | { id: string; state: "uncertain" };

export interface InvoiceCreationSource {
  kind: "sale" | "customer-payment";
  id: string;
}

/** Storage revision claimed by this transaction, before deferred creation facts are captured. */
export interface InvoiceCreationIntent {
  revision: number;
  requestId: string;
  sources: readonly InvoiceCreationSource[];
}

/** Immutable birth evidence. Compare current operational state independently. */
export interface InvoiceBirthFact {
  readonly sourceType: string;
  readonly sourceId: string;
  readonly fieldPath: string;
  readonly sourceRevision: number;
  readonly evidenceRevision: 1;
  readonly value: JsonValue;
}

export interface PersistenceOptions {
  invoiceCreationSources?: readonly InvoiceCreationSource[];
  salesAnalyticsAttribution?: { saleId: string; representativeId: string | null; actorId: string;
    warehouseLines: { kind: "NORMAL" | "BONUS"; lineNumber: number; allocations: { warehouseId: string; quantity: number }[] }[] };
  sessionChanges?: SessionChanges;
  allowDestructiveFinancialHistoryReplace?: boolean;
  idempotency?: IdempotentRequest & {
    responseCode: number;
    responseBody: JsonValue;
  };
}

export interface StagedWrite<State> {
  snapshot: JsonObject & { settings: JsonObject };
  nextDb: State;
  base: State;
  options: Omit<PersistenceOptions, "idempotency"> & { idempotency: IdempotentRequest };
}

export interface RequestContext<State> {
  request: ApiRequest;
  persistenceBase?: State;
  idempotency?: IdempotentRequest;
  replay?: IdempotencyKey | null;
  stagedWrite?: StagedWrite<State> | null;
  commitPromise?: Promise<void>;
}

export type PublicUser = Pick<import("@prisma/client").User, "id" | "name" | "email" | "role" | "status">;

export interface PasswordCredential {
  salt: string;
  passwordHash: string;
}

export type OperationalUser = PublicUser & Partial<PasswordCredential> & { createdAt?: string };

/** Date-only strings and exact decimal text are checked by the accounting services. */
export interface SettlementDocument {
  id: string;
  kind: string;
  date: string;
  amount: string;
  dueDate?: string | null;
  reversedOn?: string | null;
  journalEntryId?: string;
  originalJournalEntryId?: string;
  journalHref?: string;
  reversalJournalId?: string | null;
}

export interface ReceivableAllocation {
  id: string;
  creditId: string;
  debitId: string;
  date: string;
  amount: string;
}

export interface PayableAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  date: string;
  amount: string;
}

export interface PaymentInvoice {
  id: string;
  customerId: string;
  invoiceNumber: string;
  total: number;
  paymentReceiptIds: string[];
}
