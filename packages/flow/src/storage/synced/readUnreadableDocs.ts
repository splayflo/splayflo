import { parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";
import { isSentRow } from "./isSentRow";
import { loadDocFromRows } from "./loadDocFromRows";
import type { UnreadableDoc } from "./types";

/**
 * The documents of a person's database whose rows a live copy cannot load
 * (sync step 2's later-parts note for part H: "the device's pass should find
 * unreadable documents"), read in one readonly transaction over `docs` and
 * `rows`: each document the `docs` store names is loaded as a live copy
 * loads it (`loadDocFromRows`, `q:` rows included) and destroyed; one whose
 * load throws is logged and answered with every row key it holds, in key
 * order, and whether every row of it is sent (`UnreadableDoc`). A `docs`
 * key that names no document is left out, logged. Writes nothing.
 */
export async function readUnreadableDocs(
  db: IDBDatabase
): Promise<UnreadableDoc[]> {
  const tx = db.transaction([SYNC_DOCS_STORE, SYNC_ROWS_STORE]);
  const docIds = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).getAllKeys()
  );
  const unreadable: UnreadableDoc[] = [];
  for (const docId of docIds) {
    if (typeof docId !== "string" || parseDocId(docId) === null) {
      console.warn(
        `flow: the docs store names ${String(docId)}, which is no document; it is not judged`
      );
      continue;
    }
    try {
      (await loadDocFromRows(tx, docId, { held: true })).doc.destroy();
      continue;
    } catch (error) {
      console.warn(`flow: the rows of ${docId} could not be read`, error);
    }
    const rows = tx.objectStore(SYNC_ROWS_STORE);
    const [keys, values] = await Promise.all([
      promisifyRequest(rows.getAllKeys(docRowsRange(docId))),
      promisifyRequest<unknown[]>(rows.getAll(docRowsRange(docId))),
    ]);
    const rowKeys = keys.map((key) => (Array.isArray(key) ? key[1] : key));
    unreadable.push({
      docId,
      rowKeys: rowKeys.flatMap((rowKey) =>
        typeof rowKey === "string" ? [rowKey] : []
      ),
      sent: rowKeys.every((rowKey, index) => isSentRow(rowKey, values[index])),
    });
  }
  return unreadable;
}
