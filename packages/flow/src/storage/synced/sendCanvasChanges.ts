import { parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import {
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_ROWS_STORE,
} from "./constants";
import { isDocCounters } from "./isDocCounters";
import { readSharedCanvasListing } from "./readSharedCanvasListing";
import type { SendCanvasDeps, SyncHandle } from "./types";

/**
 * Whether a document of the canvas that the push may send (no `q:` row, not
 * awaiting the removal handler) holds an unacknowledged `l:` row, read from
 * the `docs` store's counters in one readonly transaction.
 */
async function holdsUnsent(
  deps: SendCanvasDeps,
  canvasId: string,
  includeListing: boolean
): Promise<boolean> {
  const tx = deps.db.transaction(
    includeListing ? [SYNC_DOCS_STORE, SYNC_ROWS_STORE] : SYNC_DOCS_STORE
  );
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const unsent = await promisifyRequest(
    docs.index(SYNC_DOCS_UNSENT_INDEX).getAllKeys(IDBKeyRange.lowerBound(1))
  );
  for (const docId of unsent) {
    if (typeof docId !== "string" || deps.awaitingRemoval(docId)) {
      continue;
    }
    const parsed = parseDocId(docId);
    if (parsed === null) {
      continue;
    }
    if (parsed.kind === "list") {
      if (
        includeListing &&
        (await readSharedCanvasListing(tx, canvasId, "canvas")).kind ===
          "awaiting"
      ) {
        return true;
      }
      continue;
    }
    if (parsed.canvasId !== canvasId) {
      continue;
    }
    const counters: unknown = await promisifyRequest(docs.get(docId));
    if (!isDocCounters(counters) || counters.held === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Sends a canvas's changes before a restore (versions spec §7, `sendCanvas`;
 * row 16): it resolves true once no document of the canvas the push may
 * send holds an unacknowledged `l:` row, and false `deadlineMs` after the
 * call, on `timers`. Between reads it asks the push's `now()`; after a push
 * that left rows unsent (a failed request, a history the push holds back
 * for the listing, rows written meanwhile) it waits 2.5's backoff
 * (`nextPollDelayMs`) before the next, so a refusing server is not asked in
 * a loop. A history the push holds back for the listing counts as unsent.
 */
export function sendCanvasChanges(
  deps: SendCanvasDeps,
  canvasId: string,
  deadlineMs: number,
  options?: Parameters<SyncHandle["sendCanvas"]>[2]
): Promise<boolean> {
  return new Promise<boolean>((resolve, reject) => {
    let settled = false;
    let cancelPause: () => void = () => undefined;
    const finish = (settle: () => void) => {
      if (!settled) {
        settled = true;
        cancelDeadline();
        cancelPause();
        settle();
      }
    };
    const cancelDeadline = deps.timers.start(
      () => finish(() => resolve(false)),
      deadlineMs
    );
    const pause = (ms: number) =>
      new Promise<void>((done) => {
        cancelPause = deps.timers.start(done, ms);
      });
    const attempt = async (pushes: number): Promise<void> => {
      if (settled) {
        return;
      }
      if (
        !(await holdsUnsent(deps, canvasId, options?.includeListing === true))
      ) {
        finish(() => resolve(true));
        return;
      }
      if (pushes > 0) {
        await pause(nextPollDelayMs(pushes - 1));
        if (settled) {
          return;
        }
      }
      await deps.pushNow(options?.includeListing ? canvasId : undefined);
      await attempt(pushes + 1);
    };
    attempt(0).catch((error: unknown) => finish(() => reject(error)));
  });
}
