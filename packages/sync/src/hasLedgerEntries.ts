import { isRecord } from "./isRecord";

function isNonEmptyString(value: unknown): boolean {
  return typeof value === "string" && value.length > 0;
}

function holdsEntries(ledger: unknown): boolean {
  return (
    isRecord(ledger) &&
    Array.isArray(ledger.entries) &&
    ledger.entries.length > 0
  );
}

/**
 * True when node data carries a media job ledger entry, image, video or 3D model. The
 * server's copy of flow's `hasMediaLedgerEntries` (this package cannot import
 * flow); an agreement test in flow keeps the two equal. The video ledger is
 * read as flow's `readVideoBatch` reads it: `videoBatch` when present, else
 * `jobIds` when that is an array (`jobId` is then never read), else `jobId`.
 * It errs toward true on a malformed entry flow's normalizer would drop: the
 * restore it guards is then refused, never a running job's card deleted.
 * Server-owned generation evidence needs its domain's protocol validator.
 */
export function hasLedgerEntries(
  data: Record<string, unknown>,
  protectsGeneration?: (projection: unknown) => boolean
): boolean {
  if (protectsGeneration?.(data.generation) ?? data.generation !== undefined) {
    return true;
  }
  if (
    isRecord(data.sceneRun) &&
    data.sceneRun.status === "running" &&
    Array.isArray(data.sceneRun.calls) &&
    data.sceneRun.calls.length > 0
  ) {
    return true;
  }
  if (holdsEntries(data.imageBatch)) {
    return true;
  }
  // Flow's LEDGER_DATA_KEYS.model; this package cannot import flow.
  if (holdsEntries(data.modelBatch) || holdsEntries(data.audioBatch)) {
    return true;
  }
  if (data.videoBatch !== undefined) {
    return holdsEntries(data.videoBatch);
  }
  if (Array.isArray(data.jobIds)) {
    return data.jobIds.some(isNonEmptyString);
  }
  return isNonEmptyString(data.jobId);
}
