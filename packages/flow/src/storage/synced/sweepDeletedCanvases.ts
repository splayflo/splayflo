import { canvasDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
} from "./constants";
import { countDocRows } from "./countDocRows";
import type {
  CanvasMaintenance,
  CheckCanvasMaintenance,
} from "./createCanvasPresence";
import { dropCanvasHistories } from "./dropCanvasHistories";
import { dropDocRows } from "./dropDocRows";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { inRowsTransaction } from "./inRowsTransaction";
import { isDocCounters } from "./isDocCounters";
import { readCopiesOwed } from "./readCopiesOwed";
import { withWebLockIfFree } from "./withWebLockIfFree";

/** The deleted canvases this device still holds something of: its document's `docs` entry, its overlay, or a history. */
async function deletedWithLeftovers(db: IDBDatabase): Promise<string[]> {
  const tx = db.transaction([
    SYNC_DELETED_STORE,
    SYNC_DOCS_STORE,
    SYNC_OVERLAYS_STORE,
  ]);
  const ids = await promisifyRequest(
    tx.objectStore(SYNC_DELETED_STORE).getAllKeys()
  );
  const left: string[] = [];
  for (const canvasId of ids) {
    if (typeof canvasId !== "string") {
      continue;
    }
    const entries = await promisifyRequest(
      tx.objectStore(SYNC_DOCS_STORE).count(canvasDocId(canvasId))
    );
    const overlays = await promisifyRequest(
      tx.objectStore(SYNC_OVERLAYS_STORE).count(canvasId)
    );
    if (
      entries > 0 ||
      overlays > 0 ||
      (await heldCanvasHistoryDocIds(tx, canvasId)).length > 0
    ) {
      left.push(canvasId);
    }
  }
  return left;
}

/**
 * Whether the canvas document holds an unacked `l:` row: its `docs` entry's
 * `unsent`, or, when the entry is not counters (absent included), a count
 * of its rows. Rows that cannot be counted are taken to hold one (logged):
 * a row this device may not have sent is never dropped.
 */
async function holdsUnsent(
  tx: IDBTransaction,
  canvasId: string
): Promise<boolean> {
  const docId = canvasDocId(canvasId);
  const counters: unknown = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).get(docId)
  );
  if (isDocCounters(counters)) {
    return counters.unsent > 0;
  }
  try {
    return (await countDocRows(tx, docId)).unsent > 0;
  } catch (error) {
    console.warn(
      `flow: the rows of the deleted canvas ${canvasId} cannot be counted; they stay`,
      error
    );
    return true;
  }
}

/**
 * The device's sweep of the rows a deleted canvas left (sync step 2's
 * later-parts note for part H: a deferred drop that never landed, the tab
 * closed between a failed drop and its retry, leaves them until a reset),
 * over the person's database, in the tab that holds it. A canvas qualifies
 * by three facts: its id is in the `deleted` store; its canvas document has
 * no unacked `l:` row (its `docs` entry's `unsent` 0: the deletion flag
 * reached the server; `q:` rows under a deleted canvas can go); its lock
 * `lockName(canvasId)` is free, taken with `ifAvailable` (no tab has it
 * open, as owner or waiting reader). Then, under that lock, one transaction
 * reads `copiesOwed` (a canvas owed to the server stays: versions spec §2)
 * and its unsent rows again and drops the canvas document's rows and
 * `docs` entry, its overlay and every `llm:<id>:`, `text:<id>:` and
 * `chat:<id>:` history (`dropCanvasHistories`, which the deletion handler uses), and keeps the
 * `deleted` entry (no entry ever leaves that store, so it is read once).
 * Only canvases holding something are judged, so a deleted
 * id with nothing left asks for no lock. A canvas open in this tab
 * (`isOpenHere`: the deletion handler drops it once its session closes) is
 * left alone, and nothing is asked or written while the tab takes no edit
 * (`mayEdit`, asked before each canvas and again right before its write).
 * Without Web Locks nothing is swept (no tab can tell whether another has
 * the canvas open). A canvas whose sweep fails is logged and left for the
 * next pass; the others go on. Answers the canvases swept. A failed read of
 * the `deleted` store rejects.
 */
export async function sweepDeletedCanvases(input: {
  db: IDBDatabase;
  locks: LockManagerLike | null;
  /** The canvas's lock: `flow:canvas:<personId>:<id>`. */
  lockName: (canvasId: string) => string;
  withMaintenance?: CanvasMaintenance;
  /** Whether this tab has the canvas open (a session, or a copy `load` keeps). */
  isOpenHere: (canvasId: string) => boolean;
  /** Whether the tab takes edits: false while it is inert under a sign-out, or stopped. */
  mayEdit: () => boolean;
}): Promise<string[]> {
  const { db, locks, lockName, isOpenHere, mayEdit, withMaintenance } = input;
  if (!mayEdit()) {
    return [];
  }
  const swept: string[] = [];
  for (const canvasId of await deletedWithLeftovers(db)) {
    if (!mayEdit()) {
      break;
    }
    if (isOpenHere(canvasId)) {
      continue;
    }
    try {
      const sweep = async (check?: CheckCanvasMaintenance) => {
        const locked = await withWebLockIfFree(
          locks,
          lockName(canvasId),
          async () => {
            if (!mayEdit() || isOpenHere(canvasId)) {
              return false;
            }
            return await inRowsTransaction(
              db,
              async (tx) => {
                if (
                  (await readCopiesOwed(tx)).has(canvasId) ||
                  (await holdsUnsent(tx, canvasId))
                ) {
                  return false;
                }
                await dropDocRows(tx, canvasDocId(canvasId));
                await promisifyRequest(
                  tx.objectStore(SYNC_OVERLAYS_STORE).delete(canvasId)
                );
                await dropCanvasHistories(tx, canvasId);
                return true;
              },
              [SYNC_OVERLAYS_STORE, SYNC_META_STORE],
              check
            );
          }
        );
        return locked.ran && locked.value;
      };
      const outcome =
        withMaintenance === undefined
          ? await sweep()
          : await withMaintenance(canvasId, sweep).then(
              (guarded) => guarded.ran && guarded.value
            );
      if (outcome) {
        swept.push(canvasId);
      }
    } catch (error) {
      console.warn(
        `flow: the rows the deleted canvas ${canvasId} left could not be dropped; the next pass tries again`,
        error
      );
    }
  }
  return swept;
}
