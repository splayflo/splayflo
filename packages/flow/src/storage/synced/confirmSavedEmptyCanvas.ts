import { canvasDocId, LIST_CANVASES, LIST_DOC_ID } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { isRecord } from "@/utils/isRecord";
import {
  SYNC_DELETED_STORE,
  SYNC_META_CONFIRMED_EMPTY_CANVAS_KEY,
  SYNC_META_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { docRowsRange } from "./docRowsRange";
import { inSyncTransaction } from "./inSyncTransaction";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import { readCanvasListEntry } from "./readCanvasListEntry";
import { readCopiesOwed } from "./readCopiesOwed";
import { readSyncMeta } from "./readSyncMeta";

/** Persist an authenticated exchange's evidence only beside the matching committed empty copy. */
export async function confirmSavedEmptyCanvas({
  db,
  canvasId,
  scope,
  signal,
  exchange,
}: {
  db: IDBDatabase;
  canvasId: string;
  scope: { world: string; storeId: string };
  signal: AbortSignal;
  exchange: () => Promise<boolean>;
}): Promise<void> {
  const key = [SYNC_META_CONFIRMED_EMPTY_CANVAS_KEY, canvasId];
  const saved: unknown = await promisifyRequest(
    db.transaction(SYNC_META_STORE).objectStore(SYNC_META_STORE).get(key)
  );
  if (
    isRecord(saved) &&
    saved.world === scope.world &&
    saved.storeId === scope.storeId
  ) {
    return;
  }
  signal.throwIfAborted();
  if (!(await exchange())) {
    return;
  }
  signal.throwIfAborted();
  await inSyncTransaction(
    db,
    [SYNC_META_STORE, SYNC_ROWS_STORE, SYNC_DELETED_STORE],
    async (tx) => {
      const meta = await readSyncMeta(tx);
      if (
        meta.world !== scope.world ||
        meta.storeId !== scope.storeId ||
        (await isCanvasDeleted(tx, canvasId))
      ) {
        return;
      }
      if ((await readCopiesOwed(tx, { strict: true })).has(canvasId)) {
        return;
      }
      const rows = tx.objectStore(SYNC_ROWS_STORE);
      if (
        await promisifyRequest(rows.count(docRowsRange(canvasDocId(canvasId))))
      ) {
        return;
      }
      const { doc } = await loadDocFromRows(tx, LIST_DOC_ID, { held: true });
      try {
        const entry = readCanvasListEntry(
          canvasId,
          doc.getMap(LIST_CANVASES).get(canvasId)
        );
        signal.throwIfAborted();
        if ("entry" in entry && entry.entry.nodeCount === 0) {
          await promisifyRequest(
            tx.objectStore(SYNC_META_STORE).put(scope, key)
          );
        }
      } finally {
        doc.destroy();
      }
    }
  );
}
