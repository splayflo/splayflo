import {
  canvasDocId,
  LIST_CANVASES,
  LIST_DOC_ID,
  parseDocId,
} from "@splayflo/sync";
import { atom } from "nanostores";
import type * as Y from "yjs";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import { SyncOfflineError, SyncRemoteError } from "@/storage/errors";
import { applyExchangeRows } from "./applyExchangeRows";
import { applyStreamRows } from "./applyStreamRows";
import { confirmSavedEmptyCanvas } from "./confirmSavedEmptyCanvas";
import {
  INITIAL_SYNC_STATUS,
  LOCAL_WORLD_PREFIX,
  SYNC_META_STORE,
  SYNC_OPEN_WAIT_MS,
  SYNC_PENDING_PUSH_MS,
  SYNC_ROWS_STORE,
} from "./constants";
import { createDeletionHandler } from "./createDeletionHandler";
import { createOfflineState } from "./createOfflineState";
import { createRemovalHandler } from "./createRemovalHandler";
import { createSyncOpen } from "./createSyncOpen";
import { createSyncPush } from "./createSyncPush";
import { createSyncRequestQueue } from "./createSyncRequestQueue";
import { createVersionNotes } from "./createVersionNotes";
import { createVersionsSavedListeners } from "./createVersionsSavedListeners";
import { exchangeDocs } from "./exchangeDocs";
import { handleSyncEvent } from "./handleSyncEvent";
import { hasOfflineChangedDocs } from "./hasOfflineChangedDocs";
import { inRowsTransaction } from "./inRowsTransaction";
import { loadDocFromRows } from "./loadDocFromRows";
import { parseRowKey } from "./parseRowKey";
import { probeSyncCanvas } from "./probeSyncCanvas";
import { readCanvasList } from "./readCanvasList";
import { readCopiesOwed } from "./readCopiesOwed";
import { readServerCopy } from "./readServerCopy";
import { readSyncMeta } from "./readSyncMeta";
import { recordListKnown } from "./recordListKnown";
import { restoreAsNewInTab } from "./restoreAsNewInTab";
import { restoreVersionInTab } from "./restoreVersionInTab";
import { sendCanvasChanges } from "./sendCanvasChanges";
import type {
  CommittedRows,
  ExchangeDocsDeps,
  SyncClient,
  SyncClientDeps,
  SyncDocEvent,
  SyncOpenReport,
  SyncPush,
  SyncRemoteErrorKind,
  SyncRequestQueue,
  SyncStatus,
  SyncStreamEvent,
} from "./types";
import { writeSyncMeta } from "./writeSyncMeta";

/** A `whenCanvasCurrent` or `whenListCurrent` still waiting. */
type PendingWait = {
  docId: string;
  /** Answers `current` or `copy` when the wait's conditions hold now. */
  check: () => void;
  finish: (answer: "current" | "copy") => void;
};

type OpenEvent = Extract<SyncStreamEvent, { type: "open" }>;

/** Calls every listener; one that throws is logged and the others still run. */
function emit<T>(listeners: ReadonlySet<(value: T) => void>, value: T): void {
  for (const listener of [...listeners]) {
    try {
      listener(value);
    } catch (error) {
      console.warn("flow: a sync listener threw", error);
    }
  }
}

function subscribe<T>(listeners: Set<T>, listener: T): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The canvas a canvas or history document belongs to; null for the list. */
function canvasOf(docId: string): string | null {
  const parsed = parseDocId(docId);
  return parsed === null || parsed.kind === "list" ? null : parsed.canvasId;
}

/** A row's own bytes: a view into a larger buffer is copied, so a relay never clones the whole buffer. */
function ownBytes(bytes: Uint8Array): Uint8Array {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes
    : bytes.slice();
}

/** Logs a failure the caller does not expect: a request the server called invalid (a bug of ours), or no `SyncRemoteError` at all. */
function logUnexpected(what: string, error: unknown): void {
  if (!(error instanceof SyncRemoteError) || error.kind === "invalid") {
    console.warn(
      `flow: ${what} failed (${error instanceof SyncRemoteError ? "invalid request" : String(error)})`
    );
  }
}

/**
 * One tab's sync client (sync spec §8), assembled from the request queue,
 * the exchange, the push, the stream's events, the deletion and removal
 * handlers and the open sequence:
 * - **Requests** go through one queue per world, only under the world the
 *   last `open` matched; while stopped, and once closed, they are refused
 *   without leaving, and a halt, a `lost` or `close()` aborts the sends
 *   already queued or out (a `lost`'s as a failed request, which each sender
 *   tries again: the push after its backoff, a wait's exchange at the next
 *   `open`, a judgment and a `changed` exchange through that open's
 *   catch-up).
 *   A `changed` event's exchange and the removal handler's carry the
 *   client's lifetime signal.
 * - **Rejections:** `signed-out` stops the client until the next `open` (no
 *   event applies, the push closes, nothing is sent); `world-mismatch` (a 409,
 *   or a listing page) does the same and sets the world `mismatch`, with the
 *   server's world the error carries; `invalid` is logged and treated as a
 *   failed request (the sender tries again after its backoff).
 * - **Currency:** a document is current when this tab exchanged it since the
 *   stream last opened (an exchange of the wanted documents, a wait's, a
 *   `changed` event's; a canvas's with its histories), or when `caughtUp`; a
 *   `lost` ends it until the next `open`. A document whose `changed` exchange
 *   failed is not current, even while caught up, until a retry (2.5's
 *   backoff) succeeds. A `removed` or `deleted` event whose handling failed
 *   is retried on the same backoff, until the next `open`.
 * - **The waits** answer `current` at once if so; else `copy` at once while
 *   offline (checked again on `connectivityChanged()`), under a mismatch or
 *   after two `lost` without an `open`; else
 *   they exchange the document at once (a loader's priority) when the stream
 *   is open, or when it opens unless the open's wanted exchange holds it, and
 *   answer `current` once its answer is stored, or `copy` after
 *   `SYNC_OPEN_WAIT_MS`. A page waits once: after a wait ran out while the
 *   stream was not open, every wait answers `copy` at once until the next
 *   `open`. The list answers `unknown` instead of `copy` while
 *   `listKnown` is false and the list holds no entry here. A `copy` answer
 *   sets `copyOnly` until `caughtUp`, or, while caught up, until no failed
 *   `changed` exchange is left.
 * - **Owed copies** (versions spec §2): a canvas the deletion handler
 *   records as owed has its documents undemoted, and the push is scheduled;
 *   the push sends the copy under the owed copies' lock and calls the
 *   handler's `dropOwed` once its last document is answered. Every `open`
 *   that matches schedules the push when a copy is owed, so a copy an
 *   earlier page left goes out without waiting for the catch-up.
 * - **Sent out and the note** (versions spec §2): when `caughtUp` turns true,
 *   after each sender's answers are stored and when a canvas turns owed, the
 *   client reads whether a document is left that a sender would send marked
 *   now (`readOfflineChangedDocs`, `hasOfflineChangedDocs` by default); when
 *   none is and "sent out" has not stopped holding since the read began, it
 *   calls `offline.noteSentOut()` and the note's `sentOut()`. Every `lost`
 *   and `caughtUp` turning false end it (`notes.notSentOut()`). Every marked
 *   request answered 200 goes to `notes.markedAnswered`, every matched
 *   `open` to `notes.opened()`, and the push counts its owed sends through
 *   `notes.owedSending`, from the moment a canvas turns owed (or is found
 *   owed at an open: `scheduleOwed()`) until the push that sends it ends.
 *   The note's answers reach `onVersionsSaved`; one no listener took is
 *   kept for the first.
 * - **`committed`** (the queue's `onCommitted`) applies `x:` and `r:` rows to
 *   the live copies, relays `x:` and `l:` rows, schedules the push after `l:`
 *   rows, and calls `onListChange` listeners for the list's `x:` and `r:`
 *   rows.
 * - **`pushNow()`** (`account.pending()`, §7) is the push's `now()`, waited
 *   for at most `SYNC_PENDING_PUSH_MS`: what is not answered by then stays
 *   unacked, and the push goes on. It is what the push would send now: while
 *   the stream is down (from a `lost` until the next catch-up has read its
 *   listing) no history. Before any `open` matched (a page whose stream is
 *   still opening) it waits for one within the same bound and pushes then,
 *   so a page whose first use is a sign-out still pushes what the last page
 *   left. It gives up at once, sending nothing, where the waits give up
 *   (offline, two `lost` in a row, a mismatch), before the first open and
 *   after it alike, and when the client stops or closes. While stopped and
 *   once closed there is no push, so it answers at once and sends nothing.
 * - **`exchangeList()`** (the cleanup pass's recovered canvases, §11) is a
 *   fresh exchange of the list, current or not, while the stream is open;
 *   it answers whether the list's answer was stored (`ok` or `pulled`), by
 *   which time the live copy holds it, and false otherwise, sending nothing
 *   while the stream is not open.
 * - **`serverCopy(docId)`** (the daily pass's rebuild of a document whose
 *   rows cannot be read, §11) reads the server's whole copy of one document
 *   (`readServerCopy`) and stores nothing; a `deleted` answer goes to the
 *   deletion handler first, as an exchange's does. It answers null, sending
 *   nothing, while the stream is not open and for a history the removal
 *   handler owns (it owns it until it settles), and when the request fails.
 */
export function createSyncClient(deps: SyncClientDeps): SyncClient {
  const { db } = deps.database;
  const $status = atom<SyncStatus>(INITIAL_SYNC_STATUS);
  const setStatus = (patch: Partial<SyncStatus>) => {
    const current = $status.get();
    const was = current.caughtUp;
    const { writesParked: _parked, ...unparked } = current;
    $status.set({
      ...(patch.caughtUp === false ? unparked : current),
      ...patch,
    });
    const caughtUpNow = $status.get().caughtUp;
    if (was && !caughtUpNow) {
      endSentOut();
    } else if (!was && caughtUpNow) {
      checkSentOut();
    }
  };
  const lifetime = new AbortController();
  const versionsSaved = createVersionsSavedListeners();
  /** The note after a reconnect (versions spec §2, "The note"). */
  const notes = createVersionNotes({
    remote: deps.remote,
    world: () => {
      const { world } = $status.get();
      return world.kind === "ok" ? world.name : null;
    },
    timers: deps.timers,
    signal: lifetime.signal,
    emit: versionsSaved.emit,
  });
  const listListeners = new Set<() => void>();
  const refusedListeners = new Set<(docId: string) => void>();
  const deletedListeners = new Set<(canvasId: string) => void>();
  const waits = new Set<PendingWait>();
  /** Documents whose exchange answered (a canvas's with its histories) since the stream last opened. */
  const currentIds = new Set<string>();
  /** Documents whose `changed` exchange failed, with the retry's cancel. */
  const changeRetries = new Map<string, () => void>();
  /** `removed` and `deleted` events whose handling failed, by type and document, with the retry's cancel. */
  const eventRetries = new Map<string, () => void>();
  /** The waits' own exchanges in flight, with the epoch they started in. */
  const waitExchanges = new Map<string, number>();
  let closed = false;
  let stopListening: (() => void) | null = null;
  /** Requests are refused with this kind until an `open` matches the world. */
  let blocked: SyncRemoteErrorKind | null = null;
  /** An `open` matched the world, and no `lost` or stop came since. */
  let streamUp = false;
  /** The last `open`, while no `lost` followed it: "Use this server" runs it again. */
  let lastOpen: OpenEvent | null = null;
  let lostInARow = 0;
  /**
   * A wait ran out while the stream was not open: the page waited once, so
   * every later wait answers `copy` at once until the next `open`, instead
   * of each arming its own `SYNC_OPEN_WAIT_MS` (final review, I1).
   */
  let waitedForStream = false;
  /** Moves on every `open`, `lost` and stop: an answer from an earlier one makes nothing current. */
  let epoch = 0;
  let push: SyncPush | null = null;
  let worldQueue: { world: string; queue: SyncRequestQueue } | null = null;
  /** Aborted by a halt, a `lost` and `close()`: every send queued or out then rejects. */
  let stopping = new AbortController();
  /** The reconnect id, the failure rule and the demoted set (versions spec §2), one per tab. */
  const offline = createOfflineState({ device: deps.device });

  /** The sends already queued are aborted with `reason`; later ones get a fresh signal. */
  const stopRequests = (reason: unknown) => {
    stopping.abort(reason);
    stopping = new AbortController();
  };

  const requests: SyncRequestQueue = {
    send: (messages, options, signal) => {
      if (closed) {
        return Promise.reject(
          new SyncRemoteError("failed", "the sync client is closed")
        );
      }
      if (blocked !== null) {
        return Promise.reject(
          new SyncRemoteError(
            blocked,
            `sync is stopped (${blocked}) until the next open`
          )
        );
      }
      const { world } = $status.get();
      if (world.kind !== "ok") {
        return Promise.reject(
          new SyncRemoteError(
            "failed",
            "no world yet: the stream has not opened"
          )
        );
      }
      if (worldQueue?.world !== world.name) {
        worldQueue = {
          world: world.name,
          queue: createSyncRequestQueue({
            remote: deps.remote,
            world: world.name,
            offlineMark: offline.mark,
            onSettled: (settled) => {
              offline.settled(settled, streamUp);
              if (
                settled.offline &&
                settled.status === 200 &&
                settled.reconnectId !== null
              ) {
                notes.markedAnswered(settled.reconnectId);
              }
            },
          }),
        };
      }
      const stop = stopping.signal;
      // A rejection that stops the client halts it here, before the queue
      // starts its next request, so the sends behind it never leave.
      return worldQueue.queue
        .send(
          messages,
          options,
          signal === undefined ? stop : AbortSignal.any([signal, stop])
        )
        .catch((error: unknown) => {
          rejected(error);
          throw error;
        });
    },
  };

  const deletion = createDeletionHandler({
    db,
    now: deps.now,
    sessions: deps.sessions,
    removedHere: deps.removedHere,
    canvasDeleted: (canvasId) => emit(deletedListeners, canvasId),
    // Documents of an owed canvas are never demoted (versions spec §2); the
    // push sends the owed copy.
    onOwed: (_canvasId, docIds) => {
      offline.undemote(docIds);
      // The note counts the copy in flight from now (versions spec §2).
      push?.scheduleOwed();
      // An owed canvas's documents no longer hold "sent out" false.
      checkSentOut();
    },
    timers: deps.timers,
  });
  const exchange: ExchangeDocsDeps = {
    db,
    queue: deps.queue,
    requests,
    live: deps.live,
    exchanged: new Set(),
    onDeleted: deletion.handle,
    onRefused: (docId) => emit(refusedListeners, docId),
    onAllAcked: offline.acked,
    onRepliesStored: () => checkSentOut(),
    now: deps.now,
    offline,
  };
  const removal = createRemovalHandler({
    exchange,
    closeLive: deps.live.close,
    schedulePush: () => push?.schedule(),
    signal: lifetime.signal,
    withMaintenance: deps.sessions.withMaintenance,
    timers: deps.timers,
  });

  const readOfflineChangedDocs =
    deps.readOfflineChangedDocs ?? hasOfflineChangedDocs;
  /** Moves whenever "sent out" stops holding: a check whose read began before then answers nothing. */
  let sentOutEpoch = 0;
  /** "Sent out" held since it last stopped holding, so no check needs to read. */
  let sentOutHolds = false;
  /** A check's read is in flight: one at a time. */
  let sentOutReading = false;
  /** A check was asked for while a read was in flight: it runs once that read answers. */
  let sentOutAgain = false;

  /** "Sent out" stops holding: every `lost`, and `caughtUp` turning false. */
  const endSentOut = () => {
    sentOutEpoch += 1;
    sentOutHolds = false;
    notes.notSentOut();
  };

  /**
   * The "sent out" check (versions spec §2), when `caughtUp` turns true and
   * after each sender's answers are stored: while caught up, it reads whether
   * a document is left that a sender would send marked now; when none is,
   * and "sent out" has not stopped holding since the read began (a `lost`
   * landing meanwhile), the next `lost` mints a new reconnect id and the note
   * hears that it holds. One read runs at a time: the checks asked for while
   * it runs are one more read once it answers, so the replies a reconnect
   * stores in a row cost at most two scans.
   */
  const checkSentOut = () => {
    const status = $status.get();
    if (closed || sentOutHolds || !status.caughtUp || status.writesParked) {
      return;
    }
    if (sentOutReading) {
      sentOutAgain = true;
      return;
    }
    sentOutReading = true;
    const at = sentOutEpoch;
    const answered = () => {
      sentOutReading = false;
      if (sentOutAgain) {
        sentOutAgain = false;
        checkSentOut();
      }
    };
    readOfflineChangedDocs({
      db,
      now: deps.now,
      offline,
      awaitingRemoval: removal.awaiting,
    }).then(
      (changed) => {
        if (!(changed || closed || at !== sentOutEpoch)) {
          sentOutHolds = true;
          offline.noteSentOut();
          notes.sentOut();
        }
        answered();
      },
      (error: unknown) => {
        if (!closed) {
          console.warn(
            "flow: the sent-out check could not read this device's documents",
            error
          );
        }
        answered();
      }
    );
  };

  /** A failing `changed` exchange of the document, or of one of its canvas's documents. */
  const changeFailing = (docId: string): boolean => {
    const canvasId = canvasOf(docId);
    for (const failing of changeRetries.keys()) {
      if (
        failing === docId ||
        (canvasId !== null && canvasOf(failing) === canvasId)
      ) {
        return true;
      }
    }
    return false;
  };

  const isCurrent = (docId: string): boolean =>
    streamUp &&
    !changeFailing(docId) &&
    ($status.get().caughtUp || currentIds.has(docId));

  const givesUp = (): boolean =>
    blocked === "world-mismatch" ||
    $status.get().world.kind === "mismatch" ||
    !deps.isOnline() ||
    lostInARow >= 2;

  /**
   * `pushNow` calls made before any `open` matched (a page whose stream is
   * still opening): each asks again whenever the waits do, and runs the push
   * once an `open` matched.
   */
  const firstOpenWaits = new Set<() => void>();

  const checkWaits = () => {
    for (const wait of [...waits]) {
      wait.check();
    }
    for (const check of [...firstOpenWaits]) {
      check();
    }
  };

  /**
   * A wait answered `copy`: copy-only, unless nothing is non-current by now
   * (caught up, no failed `changed` exchange left), as when the last retry
   * succeeded while the answer was on its way.
   */
  const answeredCopy = () => {
    if (!($status.get().caughtUp && changeRetries.size === 0)) {
      setStatus({ copyOnly: true });
    }
  };

  /**
   * Documents whose exchange answered: current, and a failed change of one is
   * over (the exchange brought it). Once caught up, the last failed change
   * over leaves nothing non-current, so `copyOnly` ends.
   */
  const markCurrent = (docIds: Iterable<string>, at: number) => {
    if (at !== epoch) {
      return;
    }
    let ended = false;
    for (const docId of docIds) {
      currentIds.add(docId);
      changeRetries.get(docId)?.();
      ended = changeRetries.delete(docId) || ended;
    }
    if (ended && $status.get().caughtUp && changeRetries.size === 0) {
      setStatus({ copyOnly: false });
    }
    checkWaits();
  };

  /** Nothing is current any more: a new `open`, a `lost`, or a stop. */
  const endStream = () => {
    streamUp = false;
    epoch += 1;
    currentIds.clear();
    for (const cancel of [
      ...changeRetries.values(),
      ...eventRetries.values(),
    ]) {
      cancel();
    }
    changeRetries.clear();
    eventRetries.clear();
  };

  /** Stops the client until the next `open` that matches: no event, no request. */
  const halt = (kind: SyncRemoteErrorKind) => {
    blocked = kind;
    stopRequests(
      new SyncRemoteError(kind, `sync is stopped (${kind}) until the next open`)
    );
    endStream();
    push?.close();
    push = null;
    open.stop();
    checkWaits();
  };

  /** The rejections that stop the client (sync spec §8, "Rejections"); the senders retry the rest. */
  const rejected = (error: unknown) => {
    if (closed || blocked !== null || !(error instanceof SyncRemoteError)) {
      return;
    }
    if (error.kind === "signed-out") {
      halt("signed-out");
    } else if (error.kind === "world-mismatch") {
      const { world } = $status.get();
      halt("world-mismatch");
      if (world.kind === "ok" && error.world !== null) {
        setStatus({
          world: { kind: "mismatch", copy: world.name, server: error.world },
        });
      } else {
        console.warn(
          "flow: the server refused this world without naming its own; sync stops until the next open"
        );
      }
      checkWaits();
    }
  };

  const failed = (what: string, error: unknown) => {
    if (closed) {
      return;
    }
    logUnexpected(what, error);
    rejected(error);
  };

  /** A wait's own exchange of its document, once per epoch. */
  const exchangeFor = (docId: string) => {
    if (waitExchanges.get(docId) === epoch) {
      return;
    }
    const at = epoch;
    waitExchanges.set(docId, at);
    exchangeDocs(exchange, [docId], {
      priority: "loader",
      signal: lifetime.signal,
      excluded: removal.waiting,
    })
      .then(async (outcomes) => {
        if (await recordListKnown(db, outcomes)) {
          setStatus({ listKnown: true });
        }
        markCurrent(outcomes.keys(), at);
      })
      .catch((error: unknown) => {
        failed("a sync request", error);
      })
      .finally(() => {
        if (waitExchanges.get(docId) === at) {
          waitExchanges.delete(docId);
        }
      });
  };

  const createPush = () =>
    createSyncPush({
      db,
      requests,
      timers: deps.timers,
      now: deps.now,
      offline,
      listingRead: () => open.listingRead(),
      awaitingRemoval: removal.awaiting,
      onDeleted: deletion.handle,
      onRefused: exchange.onRefused,
      onAllAcked: offline.acked,
      onRepliesStored: () => checkSentOut(),
      onFailed: rejected,
      locks: deps.locks,
      personId: deps.personId,
      dropOwed: deletion.dropOwed,
      deferOwedCleanup: deps.sessions.withMaintenance !== undefined,
      owedSending: notes.owedSending,
    });

  /** The `open` matched the world: requests may leave, and the waits the wanted exchange does not cover exchange their documents. */
  const matched = () => {
    blocked = null;
    streamUp = true;
    offline.opened();
    notes.opened();
    push ??= createPush();
    // A copy owed since an earlier page goes out now, not once the catch-up
    // has ended (versions spec §2: it never waits for the listing).
    Promise.resolve()
      .then(() => readCopiesOwed(db.transaction(SYNC_META_STORE)))
      .then(
        (owed) => {
          if (owed.size > 0) {
            push?.scheduleOwed();
          }
        },
        (error: unknown) => {
          console.warn(
            "flow: the copies owed could not be read at open",
            error
          );
        }
      );
    const wanted = new Set([LIST_DOC_ID, ...deps.live.openIds()]);
    for (const wait of waits) {
      if (!(wanted.has(wait.docId) || isCurrent(wait.docId))) {
        exchangeFor(wait.docId);
      }
    }
  };

  const report = (patch: SyncOpenReport) => {
    setStatus(patch.caughtUp === true ? { ...patch, copyOnly: false } : patch);
    if (patch.world?.kind === "ok") {
      matched();
    } else if (patch.world?.kind === "mismatch") {
      blocked = "world-mismatch";
      stopRequests(
        new SyncRemoteError(
          "world-mismatch",
          "sync is stopped (world-mismatch) until the next open"
        )
      );
      push?.close();
      push = null;
    }
    checkWaits();
  };

  const runEvent = (event: SyncDocEvent, failures: number) => {
    const at = epoch;
    const retryKey = `${event.type}:${event.docId}`;
    handleSyncEvent(
      {
        exchange,
        storeId: () => open.storeId(),
        caughtUp: () => $status.get().caughtUp && !$status.get().writesParked,
        removal,
        signal: lifetime.signal,
      },
      event
    ).then(
      () => {
        if (event.type === "changed") {
          markCurrent([event.docId], at);
        } else {
          eventRetries.delete(retryKey);
        }
      },
      (error: unknown) => {
        if (closed) {
          return;
        }
        if (event.type === "changed" && at === epoch) {
          // Not current until an exchange of it succeeds (the stream's
          // cursor does not cover it before the next open's catch-up).
          changeRetries.get(event.docId)?.();
          changeRetries.set(
            event.docId,
            deps.timers.start(
              () => runEvent(event, failures + 1),
              nextPollDelayMs(failures)
            )
          );
          checkWaits();
        } else if (
          (event.type === "removed" || event.type === "deleted") &&
          at === epoch
        ) {
          // Not listed again before the next open's catch-up: retry it.
          eventRetries.get(retryKey)?.();
          eventRetries.set(
            retryKey,
            deps.timers.start(
              () => runEvent(event, failures + 1),
              nextPollDelayMs(failures)
            )
          );
        }
        failed(`the stream's ${event.type} of ${event.docId}`, error);
      }
    );
  };

  const open = createSyncOpen({
    personId: deps.personId,
    remote: deps.remote,
    locks: deps.locks,
    timers: deps.timers,
    live: deps.live,
    exchange,
    removal,
    push: { schedule: () => push?.schedule() },
    report,
    wantedExchanged: (outcomes) => markCurrent(outcomes.keys(), epoch),
    onEvent: (event) => runEvent(event, 0),
    onFailed: rejected,
  });

  const receive = (event: SyncStreamEvent) => {
    if (closed) {
      return;
    }
    if (event.type === "open") {
      lastOpen = event;
      lostInARow = 0;
      waitedForStream = false;
      endStream();
    } else if (event.type === "lost") {
      lastOpen = null;
      lostInARow += 1;
      offline.lost();
      endSentOut();
      endStream();
      // A request out on a dead connection may never settle, and it holds
      // the tab's one request slot: every sender tries again (the push on
      // its backoff, a wait at the next open, the catch-up's lists).
      stopRequests(
        new SyncRemoteError("failed", "the sync stream was lost meanwhile")
      );
    }
    open.receive(event);
  };

  const waitFor = (docId: string) =>
    new Promise<"current" | "copy">((resolve) => {
      let cancelTimer: (() => void) | null = null;
      const wait: PendingWait = {
        docId,
        check: () => {
          if (isCurrent(docId)) {
            wait.finish("current");
          } else if (givesUp() || (waitedForStream && !streamUp)) {
            wait.finish("copy");
          }
        },
        finish: (answer) => {
          if (waits.delete(wait)) {
            cancelTimer?.();
            resolve(answer);
          }
        },
      };
      if (closed) {
        resolve("copy");
        return;
      }
      waits.add(wait);
      wait.check();
      if (!waits.has(wait)) {
        return;
      }
      cancelTimer = deps.timers.start(() => {
        wait.finish("copy");
        if (!streamUp) {
          waitedForStream = true;
          checkWaits();
        }
      }, SYNC_OPEN_WAIT_MS);
      if (streamUp) {
        exchangeFor(docId);
      }
    });

  /**
   * Reads the list as this tab holds it: its live copy, else a copy loaded
   * from its rows (`q:` rows included), destroyed once read.
   */
  const readListHere = async <T>(read: (list: Y.Doc) => T): Promise<T> => {
    const live = deps.live.get(LIST_DOC_ID);
    if (live !== null) {
      return read(live);
    }
    const { doc } = await loadDocFromRows(
      db.transaction(SYNC_ROWS_STORE),
      LIST_DOC_ID,
      { held: true }
    );
    try {
      return read(doc);
    } finally {
      doc.destroy();
    }
  };

  /** Whether the list was exchanged once on this device, or holds an entry here. */
  const listKnownHere = async (): Promise<boolean> => {
    if ((await readSyncMeta(db.transaction(SYNC_META_STORE))).listKnown) {
      return true;
    }
    return await readListHere((list) => list.getMap(LIST_CANVASES).size > 0);
  };

  const pushNow = (shareCanvasId?: string): Promise<void> => {
    if (closed || blocked !== null) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const ended = () => {
        firstOpenWaits.delete(check);
        cancel();
        resolve();
      };
      // Where the waits give up (closed, stopped, offline, two `lost` in
      // a row, a mismatch) it gives up at once, also once a push exists.
      const check = () => {
        if (closed || blocked !== null || givesUp()) {
          ended();
        } else if (push !== null) {
          firstOpenWaits.delete(check);
          push.now(shareCanvasId).then(ended);
        }
      };
      const cancel = deps.timers.start(ended, SYNC_PENDING_PUSH_MS);
      firstOpenWaits.add(check);
      check();
    });
  };

  const exchangeList = async (): Promise<boolean> => {
    if (closed || !streamUp) {
      return false;
    }
    const at = epoch;
    try {
      const outcomes = await exchangeDocs(exchange, [LIST_DOC_ID], {
        priority: "normal",
        signal: lifetime.signal,
        excluded: removal.waiting,
      });
      if (await recordListKnown(db, outcomes)) {
        setStatus({ listKnown: true });
      }
      markCurrent(outcomes.keys(), at);
      const outcome = outcomes.get(LIST_DOC_ID);
      return outcome === "ok" || outcome === "pulled";
    } catch (error) {
      failed("an exchange of the list", error);
      return false;
    }
  };

  const confirmingEmpty = new Set<string>();
  const confirmEmptyCanvas = (canvasId: string): void => {
    const storeId = open.storeId();
    const { world, caughtUp, writesParked } = $status.get();
    if (
      storeId === null ||
      world.kind !== "ok" ||
      !caughtUp ||
      writesParked ||
      !streamUp ||
      !deps.isOnline() ||
      confirmingEmpty.has(canvasId)
    ) {
      return;
    }
    const signal = AbortSignal.any([lifetime.signal, stopping.signal]);
    const docId = canvasDocId(canvasId);
    confirmingEmpty.add(canvasId);
    confirmSavedEmptyCanvas({
      db,
      canvasId,
      scope: { world: world.name, storeId },
      signal,
      exchange: async () => {
        const outcomes = await exchangeDocs(exchange, [docId], {
          priority: "loader",
          signal,
          excluded: removal.waiting,
        });
        const outcome = outcomes.get(docId);
        return outcome === "ok" || outcome === "pulled";
      },
    })
      .catch((error: unknown) => {
        if (!signal.aborted) {
          console.warn(
            `flow: the empty saved copy of ${canvasId} could not be confirmed`,
            error
          );
        }
      })
      .finally(() => confirmingEmpty.delete(canvasId));
  };

  /**
   * The world a version request goes under (versions spec §7, "The handle";
   * versions plan, settlement 6), refused at once, asking nothing: closed or
   * stopped as `requests.send` refuses; `world-mismatch` under a known
   * mismatch, first, since it lasts until the next open, offline or not;
   * `SyncOfflineError` while `isOnline()` is false or before the stream has
   * opened once (no world yet).
   */
  const versionWorld = (): string => {
    if (closed) {
      throw new SyncRemoteError("failed", "the sync client is closed");
    }
    const { world } = $status.get();
    // A mismatch lasts until the next open: it is refused as such, offline
    // or not.
    if (world.kind === "mismatch" || blocked === "world-mismatch") {
      throw new SyncRemoteError(
        "world-mismatch",
        "sync is stopped (world-mismatch) until the next open",
        world.kind === "mismatch" ? world.server : null
      );
    }
    if (!deps.isOnline()) {
      throw new SyncOfflineError("This device is offline");
    }
    if (world.kind !== "ok") {
      throw new SyncOfflineError("No world yet: the stream has not opened");
    }
    if (blocked !== null) {
      throw new SyncRemoteError(
        blocked,
        `sync is stopped (${blocked}) until the next open`
      );
    }
    return world.name;
  };

  /** A version request's rejection stops the client as a sync request's does (`signed-out`, `world-mismatch`). */
  const versionRequest = <T>(request: Promise<T>): Promise<T> =>
    request.catch((error: unknown) => {
      rejected(error);
      throw error;
    });

  readSyncMeta(db.transaction(SYNC_META_STORE)).then(
    (meta) => {
      if (meta.listKnown && !closed) {
        setStatus({ listKnown: true });
      }
    },
    (error: unknown) => {
      console.warn("flow: the sync meta could not be read", error);
    }
  );

  return {
    $status,
    awaitingRemoval: removal.awaiting,
    offline,
    confirmEmptyCanvas,
    whenCanvasCurrent: async (canvasId) => {
      const answer = await waitFor(canvasDocId(canvasId));
      if (answer === "copy" && !closed) {
        answeredCopy();
      }
      return answer;
    },
    whenListCurrent: async () => {
      const answer = await waitFor(LIST_DOC_ID);
      if (answer === "current" || closed) {
        return answer;
      }
      if (!(await listKnownHere())) {
        return "unknown";
      }
      answeredCopy();
      return "copy";
    },
    onListChange: (listener) => subscribe(listListeners, listener),
    onChangeRefused: (listener) => subscribe(refusedListeners, listener),
    onCanvasDeleted: (listener) => subscribe(deletedListeners, listener),
    onVersionsSaved: versionsSaved.subscribe,
    versions: async (canvasId) => {
      const world = versionWorld();
      const reply = await versionRequest(
        deps.remote.versions(world, { canvasId }, lifetime.signal)
      );
      return reply.versions;
    },
    deletedVersions: async () => {
      const world = versionWorld();
      const reply = await versionRequest(
        deps.remote.deletedVersions(world, {}, lifetime.signal)
      );
      return reply.canvases;
    },
    restoreVersion: async (request, protect) => {
      const world = versionWorld();
      return await versionRequest(
        restoreVersionInTab(
          {
            remote: deps.remote,
            world,
            signal: lifetime.signal,
            db,
            queue: deps.queue,
            live: deps.live,
            mark: offline.mark,
          },
          request,
          protect
        )
      );
    },
    restoreAsNew: async (request) => {
      const world = versionWorld();
      return await versionRequest(
        restoreAsNewInTab(
          {
            remote: deps.remote,
            world,
            signal: lifetime.signal,
            timers: deps.timers,
            onListChange: (listener) => subscribe(listListeners, listener),
            rebuildList: () => readListHere(readCanvasList),
            exchangeList,
          },
          request
        )
      );
    },
    sendCanvas: (canvasId, deadlineMs, options) =>
      sendCanvasChanges(
        {
          db,
          timers: deps.timers,
          pushNow,
          awaitingRemoval: removal.awaiting,
        },
        canvasId,
        deadlineMs,
        options
      ),
    probeCanvas: (canvasId) =>
      probeSyncCanvas(requests, canvasId, lifetime.signal).catch(
        (error: unknown) => {
          failed("a probe", error);
          throw error;
        }
      ),
    useServerWorld: async () => {
      const { world } = $status.get();
      if (
        world.kind !== "mismatch" ||
        !world.server.startsWith(LOCAL_WORLD_PREFIX)
      ) {
        throw new Error(
          `"Use this server" is only for a mismatch with a ${LOCAL_WORLD_PREFIX} world (sync spec §1)`
        );
      }
      await inRowsTransaction(
        db,
        (tx) =>
          writeSyncMeta(tx, { world: world.server, storeId: null, cursor: 0 }),
        [SYNC_META_STORE]
      );
      if (lastOpen?.world === world.server) {
        receive(lastOpen);
      }
    },
    committed: ({ rows }: CommittedRows) => {
      if (closed) {
        return;
      }
      try {
        applyExchangeRows(rows, { live: deps.live, relay: deps.relay });
        applyStreamRows(rows, { live: deps.live });
        const local = rows.filter(
          ({ rowKey }) => parseRowKey(rowKey)?.kind === "l"
        );
        if (local.length > 0) {
          push?.schedule();
        }
        if (
          rows.some(({ docId, rowKey }) => {
            const kind = parseRowKey(rowKey)?.kind;
            return docId === LIST_DOC_ID && (kind === "x" || kind === "r");
          })
        ) {
          emit(listListeners, undefined);
        }
        for (const { docId, bytes } of local) {
          deps.relay(docId, ownBytes(bytes));
        }
      } catch (error) {
        console.warn(
          "flow: a committed batch could not be applied or relayed",
          error
        );
      }
    },
    start: () => {
      if (closed || stopListening !== null) {
        return;
      }
      stopListening = deps.remote.listen(receive);
    },
    pushNow,
    exchangeList,
    serverCopy: async (docId, signal) => {
      if (
        closed ||
        !streamUp ||
        signal?.aborted ||
        removal.waiting.has(docId)
      ) {
        return null;
      }
      try {
        const copy = await readServerCopy(
          requests,
          docId,
          signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
        );
        if (copy === "deleted") {
          await deletion.handle(docId);
        }
        return copy;
      } catch (error) {
        if (!signal?.aborted) {
          failed(`a read of the server's copy of ${docId}`, error);
        }
        return null;
      }
    },
    connectivityChanged: () => {
      if (!closed) {
        checkWaits();
      }
    },
    close: () => {
      if (closed) {
        return;
      }
      closed = true;
      stopListening?.();
      stopListening = null;
      open.close();
      push?.close();
      push = null;
      deletion.close();
      notes.close();
      endStream();
      const reason = new DOMException(
        "The sync client was closed",
        "AbortError"
      );
      lifetime.abort(reason);
      stopRequests(reason);
      for (const wait of [...waits]) {
        wait.finish("copy");
      }
      for (const check of [...firstOpenWaits]) {
        check();
      }
    },
  };
}
