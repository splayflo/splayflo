import {
  parseDocId,
  type SharedCanvasManifest,
  updateMessage,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { CanvasReplaceRefusedError } from "@/storage/errors";
import { SYNC_META_STORE } from "./constants";
import { readSharedCanvasManifest } from "./readSharedCanvasManifest";
import type { DeviceRow, SyncRemote } from "./types";

type Remote = NonNullable<SyncRemote["replaceSharedCanvas"]>;
type Attempt = Parameters<Remote["commit"]>[0] & {
  source: string;
  localRows: DeviceRow[];
};

function isManifest(value: unknown): value is SharedCanvasManifest {
  return (
    typeof value === "object" &&
    value !== null &&
    "graph" in value &&
    typeof value.graph === "string" &&
    "listing" in value &&
    typeof value.listing === "string" &&
    "histories" in value &&
    typeof value.histories === "object" &&
    value.histories !== null &&
    Object.values(value.histories).every(
      (digest: unknown) => typeof digest === "string"
    )
  );
}

function isAttempt(value: unknown): value is Attempt {
  return (
    typeof value === "object" &&
    value !== null &&
    "baseManifest" in value &&
    isManifest(value.baseManifest) &&
    (!("recoveryManifest" in value) ||
      value.recoveryManifest === undefined ||
      isManifest(value.recoveryManifest)) &&
    "source" in value &&
    typeof value.source === "string" &&
    "canvasId" in value &&
    typeof value.canvasId === "string" &&
    "world" in value &&
    typeof value.world === "string" &&
    "storeId" in value &&
    typeof value.storeId === "string" &&
    "replacementId" in value &&
    typeof value.replacementId === "string" &&
    "rows" in value &&
    Array.isArray(value.rows) &&
    value.rows.every(
      (row: unknown) =>
        typeof row === "object" &&
        row !== null &&
        "docId" in row &&
        typeof row.docId === "string" &&
        parseDocId(row.docId) !== null &&
        "message" in row &&
        row.message instanceof Uint8Array
    ) &&
    "localRows" in value &&
    Array.isArray(value.localRows) &&
    value.localRows.every(
      (row: unknown) =>
        typeof row === "object" &&
        row !== null &&
        "docId" in row &&
        typeof row.docId === "string" &&
        "rowKey" in row &&
        typeof row.rowKey === "string" &&
        "bytes" in row &&
        row.bytes instanceof Uint8Array &&
        "acked" in row &&
        typeof row.acked === "boolean"
    )
  );
}

/** Retains the exact private replacement rows and request ID over lost replies. */
export async function commitSharedCanvasReplacement(args: {
  db: IDBDatabase;
  remote: Remote;
  scope: { world: string; storeId: string };
  canvasId: string;
  signal: AbortSignal;
  source: string;
  recovery: boolean;
  prepare: () => Promise<{
    rows: DeviceRow[];
    recoveryManifest?: SharedCanvasManifest;
  }>;
}): Promise<{ rows: DeviceRow[]; release: () => Promise<void> } | null> {
  const { db, remote, scope, canvasId, signal, source } = args;
  const key = `sharedCanvasReplacement:${canvasId}`;
  const current: unknown = await promisifyRequest(
    db.transaction(SYNC_META_STORE).objectStore(SYNC_META_STORE).get(key)
  );
  const release = async (replacementId: string) => {
    const tx = db.transaction(SYNC_META_STORE, "readwrite");
    const done = promisifyRequest(tx);
    const meta = tx.objectStore(SYNC_META_STORE);
    const saved: unknown = await promisifyRequest(meta.get(key));
    if (isAttempt(saved) && saved.replacementId === replacementId) {
      await promisifyRequest(meta.delete(key));
    }
    await done;
  };
  let attempt = isAttempt(current) ? current : null;
  if (
    attempt !== null &&
    (attempt.storeId !== scope.storeId || attempt.world !== scope.world)
  ) {
    await release(attempt.replacementId);
    attempt = null;
  }
  if (
    attempt !== null &&
    (attempt.source !== source || attempt.canvasId !== canvasId)
  ) {
    const outcome = await remote.cancel(
      scope,
      canvasId,
      attempt.replacementId,
      signal
    );
    await release(attempt.replacementId);
    if (outcome === "committed") {
      throw new CanvasReplaceRefusedError(canvasId, "replacement-completed");
    }
    attempt = null;
  }
  const begin = async (): Promise<Attempt | null> => {
    if (!(await remote.available(scope, signal, args.recovery))) {
      if (args.recovery) {
        throw new CanvasReplaceRefusedError(canvasId, "baseline-mismatch");
      }
      return null;
    }
    const baseManifest = await readSharedCanvasManifest(db, canvasId);
    if (baseManifest === null) {
      throw new CanvasReplaceRefusedError(canvasId, "baseline-mismatch");
    }
    const { rows: localRows, recoveryManifest } = await args.prepare();
    const rows = localRows.map(({ docId, bytes }) => ({
      docId,
      message: updateMessage(bytes),
    }));
    const invalid = remote.preflight(canvasId, rows);
    if (invalid !== null) {
      throw new CanvasReplaceRefusedError(
        canvasId,
        invalid === "size_limit"
          ? "replacement-too-large"
          : "replacement-invalid"
      );
    }
    if (args.recovery && recoveryManifest === undefined) {
      throw new CanvasReplaceRefusedError(canvasId, "baseline-mismatch");
    }
    const next = {
      ...scope,
      source,
      canvasId,
      replacementId: crypto.randomUUID(),
      baseManifest,
      recoveryManifest,
      localRows,
      rows,
    };
    const tx = db.transaction(SYNC_META_STORE, "readwrite");
    const done = promisifyRequest(tx);
    await promisifyRequest(tx.objectStore(SYNC_META_STORE).put(next, key));
    await done;
    return next;
  };
  for (let retry = false; ; retry = true) {
    const pending = attempt ?? (await begin());
    if (pending === null) {
      return null;
    }
    const outcome = await remote.commit(pending, signal);
    const committed =
      outcome === "committed" ||
      (await remote.cancel(scope, canvasId, pending.replacementId, signal)) ===
        "committed";
    if (committed) {
      return {
        rows: pending.localRows.map((row) => ({ ...row, acked: true })),
        release: () => release(pending.replacementId),
      };
    }
    await release(pending.replacementId);
    if (outcome === "stale_replacement" && !retry) {
      attempt = null;
      continue;
    }
    throw new CanvasReplaceRefusedError(canvasId, refusalFor(outcome));
  }
}

function refusalFor(
  outcome: Awaited<ReturnType<Remote["commit"]>>
): Exclude<import("@/storage/types").ReplaceRefusal, "deleted"> {
  switch (outcome) {
    case "canvas_shared":
      return "shared";
    case "replacement_pending":
    case "stale_replacement":
      return "replacement-pending";
    case "generation-active":
      return "generation-active";
    case "size_limit":
      return "replacement-too-large";
    case "invalid_rows":
    case "request_reused":
    case "incomplete_replacement":
      return "replacement-invalid";
    default:
      return "baseline-mismatch";
  }
}
