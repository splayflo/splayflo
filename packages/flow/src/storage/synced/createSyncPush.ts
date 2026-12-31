import {
  isHistoryDocKind,
  LIST_DOC_ID,
  mergeSharedCanvasOrigins,
  parseDocId,
  type SharedCanvasWriteOrigin,
  updateMessage,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import { SyncRemoteError } from "@/storage/errors";
import { withCanvasLockIfAvailable } from "@/storage/local/canvases/withCanvasLockIfAvailable";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_META_STORE,
  SYNC_OWED_LOCK_PREFIX,
  SYNC_PUSH_DELAY_MS,
  SYNC_ROWS_STORE,
} from "./constants";
import { isDocCounters } from "./isDocCounters";
import { isWithinRequestBody } from "./isWithinRequestBody";
import { parseRowKey } from "./parseRowKey";
import { planSyncRequests } from "./planSyncRequests";
import { readCopiesOwed } from "./readCopiesOwed";
import { readDocRows } from "./readDocRows";
import { readOfflineChanged } from "./readOfflineChanged";
import { readSharedCanvasListing } from "./readSharedCanvasListing";
import { sendOwedCopies } from "./sendOwedCopies";
import { storeUpdateReplies } from "./storeUpdateReplies";
import type { SyncPush, SyncPushDeps } from "./types";
import { updateSendOrder } from "./updateSendOrder";

/**
 * One document's part of a push: its unacked `l:` rows, and the Update that
 * carries them: their merge, or, marked (`offline`), the document's whole
 * state.
 */
type DocPush = {
  docId: string;
  rowKeys: string[];
  update: Uint8Array;
  offline: boolean;
  sharedOrigin?: SharedCanvasWriteOrigin;
};

function isHistory(docId: string): boolean {
  return isHistoryDocKind(parseDocId(docId)?.kind);
}

/** The canvas a canvas or history document belongs to; null for the list. */
function canvasOf(docId: string): string | null {
  const parsed = parseDocId(docId);
  return parsed === null || parsed.kind === "list" ? null : parsed.canvasId;
}

/**
 * The Update one document's unacked rows go in (versions spec §2, "The two
 * senders"): its whole state, marked, when `readOfflineChanged` answers one
 * that `isWithinRequestBody` takes; a whole state too large, or one that
 * cannot be loaded, is demoted at once, and the document goes as today, its
 * rows merged, unmarked.
 */
async function updateFor(
  deps: SyncPushDeps,
  tx: IDBTransaction,
  docId: string,
  unacked: readonly { row: { bytes: Uint8Array } }[],
  read: { now: number; owedCanvases: ReadonlySet<string> }
): Promise<{ update: Uint8Array; offline: boolean }> {
  let changed: { whole: Uint8Array } | null = null;
  try {
    changed = await readOfflineChanged(tx, docId, {
      ...read,
      demoted: deps.offline.isDemoted,
    });
  } catch (error) {
    // A row no load can read (an undecodable acked, `x:` or `f` row) would
    // fail every push past 60 s, and the rebuild never repairs a document
    // with unacked rows: demoted, it goes as today, and later reads skip
    // the load.
    deps.offline.demote(docId, "its whole state could not be loaded");
    console.warn(
      `flow: the whole state of ${docId} could not be loaded`,
      error
    );
  }
  if (changed !== null) {
    if (
      isWithinRequestBody(
        { docId, message: updateMessage(changed.whole) },
        deps.maxBodyBytes
      )
    ) {
      return { update: changed.whole, offline: true };
    }
    deps.offline.demote(
      docId,
      "its whole state is larger than one request may carry"
    );
  }
  return {
    update: Y.mergeUpdates(unacked.map(({ row }) => row.bytes)),
    offline: false,
  };
}

/**
 * Reads, in one readonly transaction over `rows`, `docs`, `deleted` and
 * `meta` opened before anything is awaited, every document the `unsent`
 * index finds, less one with `q:` rows, a history waiting for the removal
 * handler, every history while the catch-up has not read its listing, and
 * every document of a canvas owed to the server (`copiesOwed`, read once:
 * the owed copy sends those); and of each, its unacked `l:`
 * rows and the Update that carries them (`updateFor`: its whole state,
 * marked, for an offline-changed document; else the rows merged, on the
 * wire only: the rows stay as they are). A document whose rows cannot be
 * read, merged or loaded (a stored value that is not a row, a malformed row)
 * is logged and left out, so it stops nothing else. Canvases come first,
 * then histories, then the list. `owing` says whether `copiesOwed` named a
 * canvas.
 */
async function readPushes(
  deps: SyncPushDeps,
  sharing: ReadonlySet<string>
): Promise<{ pushes: DocPush[]; owing: boolean }> {
  const tx = deps.db.transaction([
    SYNC_ROWS_STORE,
    SYNC_DOCS_STORE,
    SYNC_DELETED_STORE,
    SYNC_META_STORE,
  ]);
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const docIds = await promisifyRequest(
    docs.index(SYNC_DOCS_UNSENT_INDEX).getAllKeys(IDBKeyRange.lowerBound(1))
  );
  const owedCanvases: ReadonlySet<string> = new Set(
    (await readCopiesOwed(tx)).keys()
  );
  const read = { now: deps.now(), owedCanvases };
  const listingRead = deps.listingRead();
  const pushes: DocPush[] = [];
  for (const docId of docIds) {
    if (
      typeof docId !== "string" ||
      deps.awaitingRemoval(docId) ||
      (isHistory(docId) && !listingRead)
    ) {
      continue;
    }
    const canvasId = canvasOf(docId);
    if (canvasId !== null && owedCanvases.has(canvasId)) {
      continue;
    }
    const counters: unknown = await promisifyRequest(docs.get(docId));
    if (!isDocCounters(counters)) {
      continue;
    }
    try {
      if (counters.held > 0) {
        // A sharing barrier may send list edits proven independent of the
        // refused rows. Only the ordinary unacknowledged rows are sent below.
        let canSend = false;
        if (docId === LIST_DOC_ID) {
          for (const id of sharing) {
            if (
              (await readSharedCanvasListing(tx, id, "canvas")).kind ===
              "awaiting"
            ) {
              canSend = true;
              break;
            }
          }
        }
        if (!canSend) {
          continue;
        }
      }
      const unacked = (
        await readDocRows(tx.objectStore(SYNC_ROWS_STORE), docId)
      ).filter(
        ({ rowKey, row }) => parseRowKey(rowKey)?.kind === "l" && !row.acked
      );
      if (unacked.length > 0) {
        pushes.push({
          docId,
          rowKeys: unacked.map(({ rowKey }) => rowKey),
          sharedOrigin: mergeSharedCanvasOrigins(unacked.map(({ row }) => row)),
          ...(await updateFor(deps, tx, docId, unacked, read)),
        });
      }
    } catch (error) {
      // One unreadable row (a stored value that is not a row, or bytes Yjs
      // cannot merge) stops only its own document.
      console.warn(
        `flow: the unsent rows of ${docId} could not be read; it is not pushed`,
        error
      );
    }
  }
  return {
    pushes: pushes.sort(
      (first, second) =>
        updateSendOrder(first.docId) - updateSendOrder(second.docId)
    ),
    owing: owedCanvases.size > 0,
  };
}

/**
 * Sends the pushes within the request limits, one request at a time, and
 * stores each request's replies before the next leaves, so a request that
 * fails leaves the ones answered before it acked. The request queue answers
 * every message of a request, in order, by its document id.
 */
async function sendPushes(
  deps: SyncPushDeps,
  pushes: readonly DocPush[],
  signal: AbortSignal
): Promise<void> {
  const rowKeysOf = new Map(
    pushes.map(({ docId, rowKeys }) => [docId, rowKeys])
  );
  const requests = planSyncRequests(
    pushes.map(({ docId, update, offline, sharedOrigin }) => ({
      docId,
      message: updateMessage(update),
      offline,
      sharedOrigin,
    }))
  );
  for (const messages of requests) {
    const replies = await deps.requests.send(
      messages,
      { priority: "normal" },
      signal
    );
    await storeUpdateReplies(
      deps,
      replies.map(({ docId, status }) => ({
        docId,
        rowKeys: rowKeysOf.get(docId) ?? [],
        status,
      }))
    );
  }
}

/**
 * One tab's push (sync spec §8, "The push."), one at a time. A push starts
 * `SYNC_PUSH_DELAY_MS` after `schedule()` (the client calls it when a batch
 * with `l:` rows commits and after every catch-up); a push already due stays
 * due, and a `schedule()` while one runs starts another once it ends, so rows
 * committed meanwhile go in the next. Each push reads the documents with
 * unsent rows from the committed rows (never a live copy), skips those with
 * `q:` rows, the histories `awaitingRemoval` names and, until `listingRead()`,
 * every history; merges each document's unacked `l:` rows into one Update (an
 * offline-changed document's whole state instead, marked, in requests of its
 * own: versions spec §2) and sends them within the request limits, canvases
 * first, then histories, then the list. `ok` acks exactly those rows (a
 * row a fold replaced meanwhile is gone, so the fold's combined row stays
 * unacked for the next push);
 * `refused` and `deleted` go as in the exchange (`storeUpdateReplies`). A push
 * that fails is logged when the server called the request invalid, reported
 * to `onFailed`, and runs again after 2.5's backoff (`nextPollDelayMs`: 0.7 s
 * doubling to 15 s, starting over after a push that succeeds); a `schedule()`
 * during the backoff does not hurry it. `now()` (`account.pending()`'s push,
 * §7) asks for a push that reads after the call, at once: with none running
 * it cancels the push due (or the backoff's retry) and starts one; while one
 * runs, the next starts as soon as it ends. It resolves once that push ended,
 * answered or failed (a failed one is retried after the backoff, as any).
 *
 * **Owed copies** (versions spec §2, "The owed copy"): once its usual
 * documents' replies are stored, a push that read a canvas in `copiesOwed`
 * sends the owed copies (`sendOwedCopies`) under the Web Lock
 * `SYNC_OWED_LOCK_PREFIX` + `personId`, taken if free (without Web Locks, or
 * when the request is refused, unlocked), so one tab sends them at a time.
 * A tab that finds the lock held skips them, logging nothing and calling no
 * `onFailed`, and sets a timer of its own at `nextPollDelayMs(skips)` that
 * does what `schedule()` does when it fires; a new skip replaces it, `now()`
 * and `close()` cancel it, and the skips count over when the lock is taken
 * or `copiesOwed` empties. So a copy whose sending tab closed is picked up.
 * A failure of the owed copies fails the push, which the backoff retries.
 *
 * **The note's count** (versions spec §2, "The note"): a push whose read
 * finds a canvas in `copiesOwed` holds one `owedSending()` from that read
 * until its owed step settles; `scheduleOwed()` (a copy turned owed, or is
 * owed at an open) takes one at once and does what `schedule()` does, and
 * the next push to start releases it when it ends, answered or failed. So
 * no ask falls between a copy turning owed and its first send. `close()`
 * drops the counts not yet released: the next `opened()` starts over.
 */
export function createSyncPush(deps: SyncPushDeps): SyncPush {
  let cancelTimer: (() => void) | null = null;
  /** The timer a skipped owed copy set, while it waits. */
  let cancelOwedTimer: (() => void) | null = null;
  /** The pushes in a row that found the owed copies' lock held. */
  let owedSkips = 0;
  let running: AbortController | null = null;
  let again = false;
  let failures = 0;
  let closed = false;
  /** `now()` callers waiting for the next push to start, resolved once it ends. */
  let waiting: { resolve: () => void; shareCanvasId?: string }[] = [];
  /** The note's counts of the copies `scheduleOwed()` named, for the next push to release once it ends. */
  let owedPending: (() => void)[] = [];

  const startIn = (ms: number) => {
    cancelTimer = deps.timers.start(() => {
      cancelTimer = null;
      run();
    }, ms);
  };

  const failed = (error: unknown) => {
    startIn(nextPollDelayMs(failures));
    failures += 1;
    if (!(error instanceof SyncRemoteError) || error.kind === "invalid") {
      console.warn(
        `flow: a push failed (${error instanceof SyncRemoteError ? "invalid request" : String(error)}); it is sent again after the backoff`
      );
    }
    deps.onFailed(error);
  };

  const stopOwedTimer = () => {
    cancelOwedTimer?.();
    cancelOwedTimer = null;
  };

  const schedule = () => {
    if (closed) {
      return;
    }
    if (running !== null) {
      again = true;
    } else if (cancelTimer === null) {
      startIn(SYNC_PUSH_DELAY_MS);
    }
  };

  /** The owed copies, under their lock; a lock held elsewhere sets the owed timer instead. */
  const sendOwed = async (owing: boolean, signal: AbortSignal) => {
    if (!owing) {
      owedSkips = 0;
      stopOwedTimer();
      return;
    }
    const outcome = await withCanvasLockIfAvailable(
      deps.locks,
      "owed copies",
      () => sendOwedCopies(deps, signal),
      `${SYNC_OWED_LOCK_PREFIX}${deps.personId}`
    );
    stopOwedTimer();
    if (outcome.ran) {
      owedSkips = 0;
      return;
    }
    if (closed) {
      return;
    }
    const wait = nextPollDelayMs(owedSkips);
    owedSkips += 1;
    cancelOwedTimer = deps.timers.start(() => {
      cancelOwedTimer = null;
      schedule();
    }, wait);
  };

  const run = () => {
    const controller = new AbortController();
    running = controller;
    again = false;
    const answered = waiting;
    waiting = [];
    const sharing = new Set(
      answered.flatMap(({ shareCanvasId }) =>
        shareCanvasId === undefined ? [] : [shareCanvasId]
      )
    );
    const owedNamed = owedPending;
    owedPending = [];
    readPushes(deps, sharing)
      .then(async ({ pushes, owing }) => {
        // A copy this read finds owed counts in flight for the note until
        // the owed step settles, so no ask falls between this read and the
        // copy's first send.
        const release = owing ? deps.owedSending() : null;
        try {
          await sendPushes(deps, pushes, controller.signal);
          await sendOwed(owing, controller.signal);
        } finally {
          release?.();
        }
      })
      .then(
        () => {
          running = null;
          failures = 0;
          if (again && !closed) {
            // A `now()` during this push wants the next one at once.
            if (waiting.length > 0) {
              run();
            } else {
              startIn(SYNC_PUSH_DELAY_MS);
            }
          }
        },
        (error: unknown) => {
          running = null;
          if (!closed) {
            failed(error);
          }
        }
      )
      .finally(() => {
        for (const release of owedNamed) {
          release();
        }
        for (const { resolve } of answered) {
          resolve();
        }
      });
  };

  return {
    schedule,
    scheduleOwed: () => {
      if (closed) {
        return;
      }
      owedPending.push(deps.owedSending());
      schedule();
    },
    now: (shareCanvasId) => {
      if (closed) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        waiting.push({ resolve, shareCanvasId });
        stopOwedTimer();
        if (running !== null) {
          again = true;
          return;
        }
        cancelTimer?.();
        cancelTimer = null;
        run();
      });
    },
    close: () => {
      closed = true;
      cancelTimer?.();
      cancelTimer = null;
      stopOwedTimer();
      // Nothing sends them now; the next `opened()` counts over from none.
      owedPending = [];
      running?.abort(new DOMException("The push was closed", "AbortError"));
      for (const { resolve } of waiting) {
        resolve();
      }
      waiting = [];
    },
  };
}
