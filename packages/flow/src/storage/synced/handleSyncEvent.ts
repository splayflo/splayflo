import { exchangeDocs } from "./exchangeDocs";
import { streamRowKey } from "./streamRowKey";
import type { SyncDocEvent, SyncEventDeps } from "./types";

/**
 * One stream event that acts on a document (sync spec §8, "Stream events"),
 * resolving once it is handled:
 * A history waiting for the removal handler is left to it: an `update` or
 * `changed` for it writes and exchanges nothing.
 * - `update`: written as an acked `r:<storeId>:<seq>` row, `storeId` the one
 *   the current `open` named (every tab writes it; add-if-absent makes it one
 *   row); once it commits, the client's `committed` applies it to the live
 *   copy (`applyStreamRows`). Resolves when the row commits.
 * - `changed`: the document is exchanged, never sending a history waiting
 *   for the removal handler; `deps.signal` (the client's lifetime) stops it.
 * - `deleted`: the deletion handler (the exchange's `onDeleted`).
 * - `removed`: the removal handler, at once when caught up, else the history
 *   waits for it until the catch-up has finished.
 * The caller applies no event before the `open` that matched its world, and
 * handles `open` and `lost` itself.
 */
export async function handleSyncEvent(
  deps: SyncEventDeps,
  event: SyncDocEvent
): Promise<void> {
  if (
    (event.type === "update" || event.type === "changed") &&
    deps.removal.waiting.has(event.docId)
  ) {
    // The removal handler owns this history until it settles: its judgment
    // drops it or exchanges it whole, which takes in what this event carried.
    return;
  }
  switch (event.type) {
    case "update": {
      const storeId = deps.storeId();
      if (storeId === null) {
        throw new Error(
          `An update of ${event.docId} arrived before any open named its store`
        );
      }
      await deps.exchange.queue.enqueueRows([
        {
          docId: event.docId,
          rowKey: streamRowKey(storeId, event.seq),
          bytes: event.update,
          acked: true,
        },
      ]);
      return;
    }
    case "changed":
      await exchangeDocs(deps.exchange, [event.docId], {
        priority: "normal",
        signal: deps.signal,
        excluded: deps.removal.waiting,
      });
      return;
    case "deleted":
      await deps.exchange.onDeleted(event.docId);
      return;
    case "removed":
      if (deps.caughtUp()) {
        await deps.removal.judge(event.docId);
      } else {
        deps.removal.defer(event.docId);
      }
      return;
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}
