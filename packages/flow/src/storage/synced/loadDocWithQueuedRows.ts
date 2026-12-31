import { REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import { SYNC_ROWS_STORE } from "./constants";
import { loadDocFromUsableRows } from "./loadDocFromUsableRows";
import type { RowQueue } from "./types";

/**
 * A scratch copy of a document as a live copy would open it (sync spec §6, "A
 * live copy that opens"): every row, `q:` rows included (the list without a
 * row it cannot read that the server holds: `loadDocFromUsableRows`, so a
 * move still adopts into an unreadable list), then the rows of it
 * still in the write queue, read in the same task as the load's reads
 * answered, so no batch committing meanwhile is missed or applied twice. For
 * reading a document this tab has no live copy of (`remove`'s media check,
 * `readForExport`'s histories); the caller destroys it. Writes nothing.
 */
export async function loadDocWithQueuedRows(
  db: IDBDatabase,
  queue: Pick<RowQueue, "queuedRowsFor">,
  docId: string
): Promise<Y.Doc> {
  const { doc } = await loadDocFromUsableRows(
    db.transaction(SYNC_ROWS_STORE),
    docId,
    { held: true }
  );
  for (const row of queue.queuedRowsFor(docId)) {
    Y.applyUpdate(doc, row.bytes, REMOTE_ORIGIN);
  }
  return doc;
}
