import { canvasDocId, parseDocId } from "@splayflo/sync";
import { CanvasDeletedError } from "@/storage/errors";
import {
  SYNC_BATCH_MAX_ROWS,
  SYNC_BATCH_RETRY_MAX_MS,
  SYNC_BATCH_RETRY_MS,
  SYNC_DELETED_STORE,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROW_BATCH_MS,
} from "./constants";
import type { CheckCanvasMaintenance } from "./createCanvasPresence";
import { foldDocRows } from "./foldDocRows";
import { generationCommandStores } from "./generationCommandStores";
import { inRowsTransaction } from "./inRowsTransaction";
import { parseRowKey } from "./parseRowKey";
import type {
  CanvasOverlay,
  DeviceRow,
  RowQueue,
  RowQueueOptions,
  WrittenRowBatch,
} from "./types";
import { writeRowBatch } from "./writeRowBatch";

/** A batch's stores besides `rows` and `docs`. */
const BATCH_STORES = [SYNC_OVERLAYS_STORE, SYNC_DELETED_STORE];
const ADOPTION_STORES = [...BATCH_STORES, SYNC_META_STORE];

type Waiter = { resolve: () => void; reject: (error: unknown) => void };

type Batch = {
  rows: DeviceRow[];
  overlays: Map<string, CanvasOverlay>;
  adoption: { movedFrom: string | null; beforeCommit?: () => void } | null;
  checkBeforeWrite?: CheckCanvasMaintenance;
  /** Settled when the batch commits (an adoption's also when it fails). */
  waiters: Waiter[];
  /** The saves whose overlay is in this batch, by canvas id. */
  saves: (Waiter & { canvasId: string })[];
  /** Tried at least once: it takes no more rows (an overlay it may still take, while not being written). */
  sealed: boolean;
  /** Its SYNC_ROW_BATCH_MS have passed, or `idle()` asked for it. */
  due: boolean;
  cancelTimer: () => void;
};

const closedError = () => new Error("The row queue is closed");

/** A rejection nobody has to handle (a caller that ignores an `enqueueRows` promise). */
function quiet(promise: Promise<void>): Promise<void> {
  promise.catch(() => undefined);
  return promise;
}

/** Refuses a row the batch's transaction would refuse, which would block the queue for good. */
function assertRows(rows: readonly DeviceRow[]): void {
  for (const { docId, rowKey } of rows) {
    if (parseRowKey(rowKey) === null) {
      throw new Error(`Not a row key: ${rowKey}`);
    }
    if (parseDocId(docId) === null) {
      throw new Error(`Not a document id: ${docId}`);
    }
  }
}

/**
 * A copy of an overlay for the batch, which refuses what the structured clone
 * refuses (a function, a symbol) when it is queued, not when `overlays.put`
 * clones it: written, it would fail its batch at the head for good. The copy
 * also keeps a caller's later change out of what is written.
 */
function copyOverlay(overlay: CanvasOverlay): CanvasOverlay {
  return structuredClone(overlay);
}

/**
 * One tab's ordered write queue (sync spec §6, "Writing rows"). Rows go into
 * batches of at most `SYNC_BATCH_MAX_ROWS` (a `save`'s overlay not counted),
 * each started `SYNC_ROW_BATCH_MS` after its first row on the injected
 * timers, or at once on `idle()`, and written in one transaction
 * (`writeRowBatch`) strictly one after another. A batch that fails stays at
 * the head and is tried again after 1 s, doubling to 30 s
 * (`SYNC_BATCH_RETRY_MS`, `SYNC_BATCH_RETRY_MAX_MS`); nothing behind it is
 * written or reaches `onCommitted` until it commits, every waiting save
 * rejects at once, as does a work `untilFailure` watches, and `idle()`
 * answers `{ failed: true }`. A `save`'s
 * overlay joins the batch holding the canvas's rows queued before it, never
 * a later one: a failing head still takes it, and is retried with it, while
 * the batch being written takes nothing more, so then the next. Rows join
 * only the last batch, until it is first tried; the rows of one call that
 * fit in one batch are never split (the open batch that cannot take them all
 * is left for the next). Once a batch commits, `onOverlaysCommitted` hears
 * the canvases whose newest queued overlay it held.
 * An adoption is one batch of any size, shared with nothing; failed, it
 * leaves the queue and rejects. After a batch commits, each document it
 * took to `SYNC_FOLD_ROWS` foldable rows (read back from `docs`: `rowCount`
 * less `held`, since `q:` rows are never folded) is folded
 * in a transaction of its own.
 */
export function createRowQueue({
  db,
  timers,
  now,
  onCommitted,
  onOverlaysCommitted,
}: RowQueueOptions): RowQueue {
  const batches: Batch[] = [];
  let inFlight = false;
  let failure: { error: unknown } | null = null;
  let retriesInARow = 0;
  let cancelRetry: (() => void) | null = null;
  let closed = false;
  /** `close()` left batches unwritten: dropped, or being written and then failed. */
  let lostOnClose = false;
  const idlers: {
    after: Batch | null;
    throughRetries: boolean;
    answer: (answer: { failed: boolean }) => void;
  }[] = [];
  /** `untilFailure`'s works still unsettled: each rejects at the next failed batch that stays at the head. */
  const watchers = new Set<(error: unknown) => void>();

  const settleIdlers = () => {
    for (const idler of [...idlers]) {
      if (lostOnClose || (failure !== null && !idler.throughRetries)) {
        idler.answer({ failed: true });
      } else if (idler.after === null || !batches.includes(idler.after)) {
        idler.answer({ failed: false });
      } else {
        continue;
      }
      idlers.splice(idlers.indexOf(idler), 1);
    }
  };

  const fold = (docId: string) => {
    if (closed) {
      return;
    }
    inRowsTransaction(db, (tx) => foldDocRows(tx, docId, now())).catch(
      (error: unknown) => {
        console.warn(
          `flow: folding ${docId} failed; the next batch that writes it tries again`,
          error
        );
      }
    );
  };

  const committed = (batch: Batch, result: WrittenRowBatch) => {
    inFlight = false;
    batches.shift();
    failure = null;
    retriesInARow = 0;
    for (const docId of result.foldDue) {
      fold(docId);
    }
    pump();
    for (const waiter of batch.waiters) {
      waiter.resolve();
    }
    for (const save of batch.saves) {
      if (result.deletedCanvases.has(save.canvasId)) {
        save.reject(new CanvasDeletedError(save.canvasId));
      } else {
        save.resolve();
      }
    }
    settleIdlers();
    if (result.written.length > 0) {
      try {
        onCommitted({
          rows: result.written,
          adoption: batch.adoption !== null,
        });
      } catch (error) {
        const docIds = [...new Set(result.written.map((row) => row.docId))];
        console.warn(
          `flow: onCommitted threw for a batch of ${docIds.join(", ")}; the queue goes on, and that batch is not relayed or pushed`,
          error
        );
      }
    }
    // A canvas whose later overlay waits in a batch behind this one has not
    // had its newest overlay stored yet.
    const landed = [...batch.overlays.keys()].filter(
      (canvasId) => !batches.some((queued) => queued.overlays.has(canvasId))
    );
    if (landed.length > 0) {
      onOverlaysCommitted?.(landed);
    }
  };

  const failed = (batch: Batch, error: unknown) => {
    inFlight = false;
    if (batch.adoption !== null || batch.checkBeforeWrite !== undefined) {
      batches.shift();
      for (const waiter of batch.waiters) {
        waiter.reject(error);
      }
      pump();
      settleIdlers();
      return;
    }
    if (closed) {
      batches.shift();
      lostOnClose = true;
      for (const waiter of [...batch.waiters, ...batch.saves]) {
        waiter.reject(closedError());
      }
      settleIdlers();
      return;
    }
    failure = { error };
    for (const queued of batches) {
      for (const save of queued.saves) {
        save.reject(error);
      }
      queued.saves = [];
    }
    for (const watcher of [...watchers]) {
      watcher(error);
    }
    settleIdlers();
    const wait = Math.min(
      SYNC_BATCH_RETRY_MS * 2 ** retriesInARow,
      SYNC_BATCH_RETRY_MAX_MS
    );
    retriesInARow += 1;
    cancelRetry = timers.start(() => {
      cancelRetry = null;
      const head = batches[0];
      if (head !== undefined) {
        run(head);
      }
    }, wait);
  };

  const run = (batch: Batch) => {
    inFlight = true;
    batch.sealed = true;
    batch.cancelTimer();
    const content = {
      rows: batch.rows,
      overlays: batch.overlays,
      adoption: batch.adoption,
    };
    inRowsTransaction(
      db,
      async (tx) => {
        const result = await writeRowBatch(tx, content);
        batch.adoption?.beforeCommit?.();
        return result;
      },
      batch.checkBeforeWrite !== undefined
        ? [...BATCH_STORES, ...generationCommandStores(db)]
        : batch.adoption !== null ||
            batch.rows.some(({ promptDrafts }) => promptDrafts !== undefined)
          ? ADOPTION_STORES
          : BATCH_STORES,
      batch.checkBeforeWrite
    ).then(
      (result) => committed(batch, result),
      (error: unknown) => failed(batch, error)
    );
  };

  /** Starts the head batch when it is due and nothing is writing or failing (a failing head waits for its retry). */
  function pump(): void {
    const head = batches[0];
    if (closed || inFlight || failure !== null || head === undefined) {
      return;
    }
    if (head.due) {
      run(head);
    }
  }

  const newBatch = (adoption: Batch["adoption"]): Batch => {
    const batch: Batch = {
      rows: [],
      overlays: new Map(),
      adoption,
      waiters: [],
      saves: [],
      sealed: false,
      due: false,
      cancelTimer: () => undefined,
    };
    batch.cancelTimer = timers.start(() => {
      batch.due = true;
      pump();
    }, SYNC_ROW_BATCH_MS);
    batches.push(batch);
    return batch;
  };

  /** The last batch, while it can still take rows: not tried yet and no adoption's. */
  const openTail = (): Batch | null => {
    const tail = batches.at(-1);
    return tail !== undefined &&
      !tail.sealed &&
      tail.adoption === null &&
      tail.checkBeforeWrite === undefined
      ? tail
      : null;
  };

  /** The latest batch holding the canvas's rows or overlay, looking back no further than an adoption or the batch being written. */
  const batchOfCanvas = (canvasId: string): Batch | null => {
    const docId = canvasDocId(canvasId);
    for (let index = batches.length - 1; index >= 0; index -= 1) {
      const batch = batches[index];
      if (
        batch === undefined ||
        batch.adoption !== null ||
        batch.checkBeforeWrite !== undefined ||
        (inFlight && index === 0)
      ) {
        return null;
      }
      if (
        batch.overlays.has(canvasId) ||
        batch.rows.some((row) => row.docId === docId)
      ) {
        return batch;
      }
    }
    return null;
  };

  return {
    enqueueRows: (rows, checkMaintenance) => {
      assertRows(rows);
      if (closed) {
        return quiet(Promise.reject(closedError()));
      }
      if (checkMaintenance !== undefined) {
        const batch = newBatch(null);
        batch.checkBeforeWrite = checkMaintenance;
        batch.rows.push(...rows);
        return quiet(
          new Promise((resolve, reject) => {
            batch.waiters.push({ resolve, reject });
          })
        );
      }
      // A call's rows that fit in one batch stay together (`remove`'s flag and
      // list removal are one batch, sync spec §7): an open batch that cannot
      // take them all is left for the next.
      const tail = openTail();
      let last: Batch | null =
        tail !== null &&
        rows.length <= SYNC_BATCH_MAX_ROWS &&
        tail.rows.length + rows.length > SYNC_BATCH_MAX_ROWS
          ? newBatch(null)
          : null;
      for (const row of rows) {
        let batch: Batch | null = last ?? openTail();
        if (batch === null || batch.rows.length >= SYNC_BATCH_MAX_ROWS) {
          batch = newBatch(null);
        }
        batch.rows.push(row);
        last = batch;
      }
      if (last === null) {
        return Promise.resolve();
      }
      const { waiters } = last;
      return quiet(
        new Promise((resolve, reject) => {
          waiters.push({ resolve, reject });
        })
      );
    },

    enqueueOverlay: (canvasId, overlay) => {
      const copy = copyOverlay(overlay);
      if (closed) {
        return Promise.reject(closedError());
      }
      const batch = batchOfCanvas(canvasId) ?? openTail() ?? newBatch(null);
      batch.overlays.set(canvasId, copy);
      if (failure !== null) {
        return Promise.reject(failure.error);
      }
      return new Promise((resolve, reject) => {
        batch.saves.push({ canvasId, resolve, reject });
      });
    },

    enqueueAdoption: ({
      rows,
      overlay,
      movedFrom,
      beforeCommit,
      checkBeforeWrite,
    }) => {
      assertRows(rows);
      const copied =
        overlay === undefined
          ? null
          : {
              canvasId: overlay.canvasId,
              overlay: copyOverlay(overlay.overlay),
            };
      if (closed) {
        return Promise.reject(closedError());
      }
      const batch = newBatch({ movedFrom: movedFrom ?? null, beforeCommit });
      batch.checkBeforeWrite = checkBeforeWrite;
      batch.rows.push(...rows);
      if (copied !== null) {
        batch.overlays.set(copied.canvasId, copied.overlay);
      }
      return new Promise((resolve, reject) => {
        batch.waiters.push({ resolve, reject });
      });
    },

    queuedRowsFor: (docId) =>
      batches
        .filter(
          (batch) =>
            batch.adoption === null && batch.checkBeforeWrite === undefined
        )
        .flatMap((batch) => batch.rows.filter((row) => row.docId === docId)),

    untilFailure: (work) => {
      if (failure !== null) {
        // Left to settle unobserved, a work that rejects would be unhandled.
        work.catch(() => undefined);
        return Promise.reject(failure.error);
      }
      return new Promise((resolve, reject) => {
        const settled = () => {
          watchers.delete(rejectOnFailure);
        };
        const rejectOnFailure = (error: unknown) => {
          settled();
          reject(error);
        };
        watchers.add(rejectOnFailure);
        work.then(
          (value) => {
            settled();
            resolve(value);
          },
          (error: unknown) => {
            settled();
            reject(error);
          }
        );
      });
    },

    idle: ({ throughRetries = false } = {}) => {
      if (failure !== null && !throughRetries) {
        return Promise.resolve({ failed: true });
      }
      for (const batch of batches) {
        batch.due = true;
        batch.cancelTimer();
      }
      const answer = new Promise<{ failed: boolean }>((resolve) => {
        idlers.push({
          after: batches.at(-1) ?? null,
          throughRetries,
          answer: resolve,
        });
      });
      pump();
      settleIdlers();
      return answer;
    },

    close: () => {
      closed = true;
      cancelRetry?.();
      cancelRetry = null;
      const dropped = batches.splice(inFlight ? 1 : 0);
      lostOnClose ||= dropped.length > 0;
      for (const batch of dropped) {
        batch.cancelTimer();
        for (const waiter of [...batch.waiters, ...batch.saves]) {
          waiter.reject(closedError());
        }
      }
      settleIdlers();
    },
  };
}
