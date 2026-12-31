import { canvasDocId, SYNC_OFFLINE_MIN_MS } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { isStoredRow } from "./isStoredRow";
import { parseRowKey } from "./parseRowKey";
import { rowWaitingSince } from "./rowWaitingSince";

/**
 * Whether one document holds a change offline long enough to be owed: no
 * `q:` row, and an unacked `l:` row that has waited `SYNC_OFFLINE_MIN_MS` or
 * more by `now`. Reads its keys and values over its key range; an `l:` row
 * whose value is not a row throws.
 */
async function holdsOfflineChange(
  store: IDBObjectStore,
  docId: string,
  now: number
): Promise<boolean> {
  const range = docRowsRange(docId);
  const [keys, values] = await Promise.all([
    promisifyRequest(store.getAllKeys(range)),
    promisifyRequest<unknown[]>(store.getAll(range)),
  ]);
  let offline = false;
  for (const [index, key] of keys.entries()) {
    const rowKey = Array.isArray(key) ? key[1] : null;
    const kind = typeof rowKey === "string" ? parseRowKey(rowKey)?.kind : null;
    if (kind === "q") {
      return false;
    }
    if (kind !== "l" || typeof rowKey !== "string") {
      continue;
    }
    const row = values[index];
    if (!isStoredRow(row)) {
      throw new Error(`The stored value of ${docId} ${rowKey} is not a row`);
    }
    const since = row.acked ? null : rowWaitingSince(rowKey, row);
    offline ||= since !== null && now - since >= SYNC_OFFLINE_MIN_MS;
  }
  return offline;
}

/**
 * Whether a canvas deleted elsewhere is owed to the server (versions spec
 * §2, "A canvas deleted elsewhere"; Decisions row 20), read through the
 * caller's transaction over `rows`, `docs` and `deleted`: it is not in the
 * `deleted` store (a canvas this device removed is never owed), and some
 * document of it this device holds (its canvas document and every history
 * `heldCanvasHistoryDocIds` finds) has no `q:` row and an unacked `l:` row
 * whose waiting time (`rowWaitingSince`) is `SYNC_OFFLINE_MIN_MS` or more
 * before `now`. The failure rule's demotion is ignored. Each document's rows
 * are read by key range, never through Yjs nor `readDocRows`: one whose rows
 * cannot be read is logged and skipped, so one bad row never fails the
 * caller's transaction.
 */
export async function isCopyOwed(
  tx: IDBTransaction,
  canvasId: string,
  now: number
): Promise<boolean> {
  if (await isCanvasDeleted(tx, canvasId)) {
    return false;
  }
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const docIds = [
    canvasDocId(canvasId),
    ...(await heldCanvasHistoryDocIds(tx, canvasId)),
  ];
  for (const docId of docIds) {
    try {
      if (await holdsOfflineChange(store, docId, now)) {
        return true;
      }
    } catch (error) {
      console.warn(
        `flow: the rows of ${docId} could not be read; they do not make its canvas owed`,
        error
      );
    }
  }
  return false;
}
