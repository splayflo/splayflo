import { isRecord, type SyncChangesAnswer } from "@splayflo/flow";
import type { DocStatus } from "@splayflo/sync";

/** The standings a listed document can have. */
const DOC_STATUSES: ReadonlySet<string> = new Set([
  "live",
  "deleted",
  "removed",
] satisfies DocStatus[]);

function isNonEmptyString(value: unknown): boolean {
  return typeof value === "string" && value !== "";
}

/** A sequence number: a whole number from 0. */
function isSeq(value: unknown): boolean {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isChangedDoc(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value.docId) &&
    isSeq(value.lastSeq) &&
    typeof value.status === "string" &&
    DOC_STATUSES.has(value.status)
  );
}

/**
 * One listing page as `POST /api/muse/sync/changes` answers 200: the world,
 * the store's id, its head, `reset`, the documents changed (each with its
 * last seq and standing) and `more`.
 */
export function isSyncChangesAnswer(
  payload: unknown
): payload is SyncChangesAnswer {
  return (
    isRecord(payload) &&
    isNonEmptyString(payload.world) &&
    isNonEmptyString(payload.storeId) &&
    isSeq(payload.headSeq) &&
    typeof payload.reset === "boolean" &&
    Array.isArray(payload.docs) &&
    payload.docs.every(isChangedDoc) &&
    typeof payload.more === "boolean"
  );
}
