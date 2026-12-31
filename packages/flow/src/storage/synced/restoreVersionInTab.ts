import { base64ToBytes, bytesToBase64, canvasDocId } from "@splayflo/sync";
import * as Y from "yjs";
import { SyncRemoteError } from "@/storage/errors";
import { bringLiveCopyUpToRows } from "./bringLiveCopyUpToRows";
import { SYNC_DELETED_STORE, SYNC_ROWS_STORE } from "./constants";
import { exchangeRowKey } from "./exchangeRowKey";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import type { RestoreVersionDeps, RestoreVersionRequest } from "./types";
import { whenRowsCommitted } from "./whenRowsCommitted";

export type RestoreVersionSettlement =
  | "unsent"
  | "refused"
  | "committed"
  | "uncertain";

/** Reserves the local targets before HTTP and reconciles them after the request. */
export type ProtectVersionRestore = (
  request: RestoreVersionRequest,
  session: { world: string; signal: AbortSignal }
) => Promise<((settlement: RestoreVersionSettlement) => Promise<void>) | null>;

function isRestoreRefusal(error: unknown): boolean {
  if (!(error instanceof SyncRemoteError)) {
    return false;
  }
  return (
    error.kind === "signed-out" ||
    error.kind === "world-mismatch" ||
    error.kind === "invalid" ||
    error.kind === "not-found" ||
    (error.kind === "conflict" &&
      (error.code === "deleted" ||
        error.code === "audience_changed" ||
        error.code === "runs_in_progress" ||
        error.code === "store_reset")) ||
    (error.status === 403 && error.code === "forbidden") ||
    (error.status === 426 && error.code === "client_upgrade_required") ||
    (error.status === 422 &&
      (error.code === "invalid_state_vector" ||
        error.code === "invalid_canvas_id"))
  );
}

/**
 * One tab's restore of a version (versions spec §7, `restoreVersion`). In
 * one readonly transaction over `rows` it brings the canvas's live copy, if
 * one is open, up to its rows (as an exchange does first) and reads the
 * canvas document's state vector from its rows, `q:` rows left out; it sends
 * that, base64, with the device's label. An answer with a `canvasUpdate` is
 * stored as it is, as an acknowledged `x:` row, and it resolves once that
 * row committed: the client's `committed` applies it to the live copy in
 * the commit's own turn, so the canvas history has seen the remote
 * `restoredAt` by then, whether or not the stream's update came first. It
 * rejects at once when the write queue reports a failing batch or closes
 * (`whenRowsCommitted`); and since the batch drops a deleted canvas's rows
 * silently, it then reads the `deleted` store and rejects as `conflict` of
 * code `deleted` when the canvas is in it (versions plan, settlement 7). A
 * restore of histories alone (no `canvasUpdate`) resolves on the answer.
 */
export async function restoreVersionInTab(
  deps: RestoreVersionDeps,
  request: RestoreVersionRequest,
  protect?: ProtectVersionRestore
): Promise<{ restoredAt: number | null }> {
  const settle = await protect?.(request, {
    world: deps.world,
    signal: deps.signal,
  });
  let settlement: RestoreVersionSettlement = "unsent";
  const { canvasId, versionId, side, audienceRevision } = request;
  try {
    const docId = canvasDocId(canvasId);
    const tx = deps.db.transaction(SYNC_ROWS_STORE);
    const live = deps.live.get(docId);
    if (live !== null) {
      await bringLiveCopyUpToRows(tx, docId, live);
    }
    const { doc } = await loadDocFromRows(tx, docId, { held: false });
    const stateVector = Y.encodeStateVector(doc);
    doc.destroy();
    const body = {
      canvasId,
      versionId,
      side,
      device: deps.mark().device,
      stateVector: bytesToBase64(stateVector),
      ...(audienceRevision === undefined ? {} : { audienceRevision }),
    };
    deps.signal.throwIfAborted();
    settlement = "uncertain";
    const answer = await deps.remote
      .restoreVersion(deps.world, body, deps.signal)
      .catch((error: unknown) => {
        if (isRestoreRefusal(error)) {
          settlement = "refused";
        }
        throw error;
      });
    if (answer.canvasUpdate !== null) {
      await whenRowsCommitted(
        deps.queue,
        [
          {
            docId,
            rowKey: exchangeRowKey(crypto.randomUUID()),
            bytes: base64ToBytes(answer.canvasUpdate),
            acked: true,
          },
        ],
        deps.signal
      );
      if (
        await isCanvasDeleted(deps.db.transaction(SYNC_DELETED_STORE), canvasId)
      ) {
        throw new SyncRemoteError(
          "conflict",
          `the canvas ${canvasId} was deleted before its restore was stored`,
          null,
          { code: "deleted" }
        );
      }
    }
    settlement = "committed";
    return { restoredAt: answer.restoredAt };
  } finally {
    await settle?.(settlement).catch((error: unknown) =>
      console.warn("flow: the protected restore could not be reconciled", error)
    );
  }
}
