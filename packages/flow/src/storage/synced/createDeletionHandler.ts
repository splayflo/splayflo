import { canvasDocId, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import {
  SYNC_BATCH_RETRY_MAX_MS,
  SYNC_BATCH_RETRY_MS,
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
} from "./constants";
import type { CheckCanvasMaintenance } from "./createCanvasPresence";
import { dropCanvasHistories } from "./dropCanvasHistories";
import { dropDocRows } from "./dropDocRows";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { inRowsTransaction } from "./inRowsTransaction";
import { isCopyOwed } from "./isCopyOwed";
import { markCanvasDeleted } from "./markCanvasDeleted";
import { readCopiesOwed } from "./readCopiesOwed";
import type { DeletionHandler, DeletionHandlerDeps } from "./types";
import { writeCopiesOwed } from "./writeCopiesOwed";

const CANVAS_STORES = [SYNC_OVERLAYS_STORE, SYNC_DELETED_STORE];
const DELETION_STORES = [...CANVAS_STORES, SYNC_META_STORE];

/** What one deletion did, decided in its transaction. */
type Handled =
  /** The canvas was owed already: nothing changed; `docIds` are those still owed. */
  | { kind: "owed-already"; docIds: string[] }
  /** The canvas is owed now: marked deleted and recorded, nothing dropped. */
  | { kind: "owed"; docIds: string[] }
  /** A history of a canvas that is not owed: dropped. */
  | { kind: "history" }
  /** A canvas that is not owed, as before owed copies: `held` when this device held rows or an overlay of it. */
  | { kind: "canvas"; held: boolean };

/** Drops a canvas's own copy: its rows, its `docs` entry and its overlay. */
async function dropCanvasCopy(
  tx: IDBTransaction,
  canvasId: string
): Promise<void> {
  await dropDocRows(tx, canvasDocId(canvasId));
  await promisifyRequest(tx.objectStore(SYNC_OVERLAYS_STORE).delete(canvasId));
}

/** Every document of the canvas this device holds: its canvas document (by its `docs` entry), then its histories. */
async function heldDocIds(
  tx: IDBTransaction,
  canvasId: string
): Promise<string[]> {
  const docId = canvasDocId(canvasId);
  const entries = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).count(docId)
  );
  return [
    ...(entries > 0 ? [docId] : []),
    ...(await heldCanvasHistoryDocIds(tx, canvasId)),
  ];
}

/**
 * The deletion handler (sync spec §8), for a `deleted` event, a `deleted`
 * answer to an exchange or a push, an entry listed `deleted` in the
 * catch-up and the server copy's `deleted` alike; it is the exchange's and
 * the push's `onDeleted`. One transaction over `rows`, `docs`, `overlays`,
 * `deleted` and `meta` decides, for a canvas or one of its histories
 * (versions spec §2, "A canvas deleted elsewhere"):
 * - **Owed already** (in `copiesOwed`): nothing changes;
 *   `onCanvasDeleted` fires as below, and `onOwed` is called with the
 *   documents still owed, so this tab's push sends the copy even when the
 *   tab that recorded it closed before its own push.
 * - **Owed now** (`isCopyOwed`: not in the `deleted` store, and a document of
 *   it holds a change 60 s offline): it goes into the `deleted` store, every
 *   document of it this device holds is recorded in `copiesOwed`, nothing is
 *   dropped, `onCanvasDeleted` fires, and `onOwed` is called (the client
 *   undemotes those documents and schedules the push).
 * - **Otherwise**, a history is dropped at once; a canvas goes into the
 *   `deleted` store (so no row for it or its histories is written again),
 *   its histories are dropped at once, and, unless it is open in this tab,
 *   its rows, `docs` entry and overlay too; open, those go once its session
 *   has closed (§12), and the handler does not wait for that.
 * A drop after a session that fails is logged and tried again on the row
 * queue's backoff until it lands; `close()` stops it. `onCanvasDeleted`
 * fires once per tab for a canvas this device held (rows or an overlay,
 * read before the drop; an owed canvas always) or that is open here, unless
 * this tab removed it itself; never for a history's deletion of a canvas
 * that is not owed. `dropOwed` drops an owed canvas's copy once its owed
 * documents are all answered (the push's call), after its session here
 * closed, on the same backoff. Resolves once its transaction has committed.
 */
export function createDeletionHandler({
  db,
  now,
  sessions,
  removedHere,
  canvasDeleted,
  onOwed,
  timers,
}: DeletionHandlerDeps): DeletionHandler {
  const fired = new Set<string>();
  /** The retries waiting, by canvas id: what cancels each one. */
  const retries = new Map<string, () => void>();
  let closed = false;

  function retryDrop(canvasId: string, failures: number): void {
    if (closed) {
      return;
    }
    const wait = Math.min(
      SYNC_BATCH_RETRY_MS * 2 ** failures,
      SYNC_BATCH_RETRY_MAX_MS
    );
    retries.get(canvasId)?.();
    retries.set(
      canvasId,
      timers.start(() => {
        retries.delete(canvasId);
        dropAfterSession(canvasId, failures + 1);
      }, wait)
    );
  }

  /**
   * Drops a canvas's copy once its session has closed; a failed transaction is
   * logged and tried again on the row queue's backoff (1 s doubling to 30 s:
   * it is a local write failing, as a batch's is), until it lands or `close()`.
   */
  const dropAfterSession = (canvasId: string, failures: number): void => {
    if (closed) {
      return;
    }
    const drop = (check?: CheckCanvasMaintenance) =>
      inRowsTransaction(
        db,
        async (tx) => {
          if (sessions.withMaintenance !== undefined) {
            if ((await readCopiesOwed(tx)).has(canvasId)) {
              return;
            }
            await dropCanvasHistories(tx, canvasId);
          }
          await dropCanvasCopy(tx, canvasId);
        },
        sessions.withMaintenance === undefined
          ? [SYNC_OVERLAYS_STORE]
          : DELETION_STORES,
        check
      );
    const attempt =
      sessions.withMaintenance === undefined
        ? drop()
        : sessions.withMaintenance(canvasId, drop);
    attempt.then(
      (result) => {
        if (result !== undefined && !result.ran) {
          retryDrop(canvasId, failures);
        }
      },
      (error: unknown) => {
        console.warn(
          `flow: the rows of the deleted canvas ${canvasId} could not be dropped after its session closed; trying again`,
          error
        );
        retryDrop(canvasId, failures);
      }
    );
  };

  /** Drops the canvas's copy once its session in this tab has closed, at once when it is not open. */
  const dropWhenClosed = (canvasId: string): void => {
    if (!sessions.isOpen(canvasId)) {
      dropAfterSession(canvasId, 0);
      return;
    }
    sessions.whenClosed(canvasId).then(
      () => {
        dropAfterSession(canvasId, 0);
      },
      (error: unknown) => {
        console.warn(
          `flow: the session of the deleted canvas ${canvasId} did not close cleanly; its rows stay`,
          error
        );
      }
    );
  };

  /** `onCanvasDeleted`, once per tab, never for a canvas this tab removed. */
  const fire = (canvasId: string): void => {
    if (!(removedHere(canvasId) || fired.has(canvasId))) {
      fired.add(canvasId);
      canvasDeleted(canvasId);
    }
  };

  const handle = async (docId: string): Promise<void> => {
    const parsed = parseDocId(docId);
    if (parsed === null || parsed.kind === "list") {
      console.warn(
        `flow: a deletion of ${docId}, which is no canvas or history, is ignored`
      );
      return;
    }
    const { canvasId } = parsed;
    const guard = sessions.withMaintenance;
    // The server deletes history documents only as part of a canvas deletion.
    // In presence mode even a history-first notification protects the full copy.
    const isCanvas = parsed.kind === "canvas" || guard !== undefined;
    const open = sessions.isOpen(canvasId);
    const apply = (mayDrop: boolean, check?: CheckCanvasMaintenance) =>
      inRowsTransaction(
        db,
        async (tx): Promise<Handled> => {
          const owed = await readCopiesOwed(tx);
          const stillOwed = owed.get(canvasId);
          if (stillOwed !== undefined) {
            return { kind: "owed-already", docIds: stillOwed };
          }
          if (await isCopyOwed(tx, canvasId, now())) {
            const docIds = await heldDocIds(tx, canvasId);
            await markCanvasDeleted(tx, canvasId, now());
            owed.set(canvasId, docIds);
            await writeCopiesOwed(tx, owed);
            return { kind: "owed", docIds };
          }
          if (!isCanvas) {
            await dropDocRows(tx, docId);
            return { kind: "history" };
          }
          const rows = await promisifyRequest(
            tx.objectStore(SYNC_DOCS_STORE).count(docId)
          );
          const overlays = await promisifyRequest(
            tx.objectStore(SYNC_OVERLAYS_STORE).count(canvasId)
          );
          await markCanvasDeleted(tx, canvasId, now());
          if (mayDrop) {
            await dropCanvasHistories(tx, canvasId);
            if (!open) {
              await dropCanvasCopy(tx, canvasId);
            }
          }
          return { kind: "canvas", held: rows > 0 || overlays > 0 };
        },
        DELETION_STORES,
        check
      );
    // The authoritative deletion and owed-copy decision still land while an
    // editor is open. Physical row removal waits for maintenance.
    const outcome =
      guard === undefined
        ? ({ ran: true, value: await apply(true) } satisfies {
            ran: true;
            value: Handled;
          })
        : await guard(canvasId, (check) => apply(true, check));
    const handled = outcome.ran ? outcome.value : await apply(false);
    switch (handled.kind) {
      case "owed-already":
        fire(canvasId);
        // The tab that recorded it may have closed before its push.
        onOwed(canvasId, handled.docIds);
        return;
      case "owed":
        fire(canvasId);
        onOwed(canvasId, handled.docIds);
        return;
      case "history":
        return;
      case "canvas":
        if (handled.held || open) {
          fire(canvasId);
        }
        if (open || !outcome.ran) {
          dropWhenClosed(canvasId);
        }
        return;
      default: {
        const _exhaustive: never = handled;
        return _exhaustive;
      }
    }
  };

  return {
    handle,
    dropOwed: (canvasId) => {
      if (!closed) {
        dropWhenClosed(canvasId);
      }
    },
    close: () => {
      closed = true;
      for (const cancel of retries.values()) {
        cancel();
      }
      retries.clear();
    },
  };
}
