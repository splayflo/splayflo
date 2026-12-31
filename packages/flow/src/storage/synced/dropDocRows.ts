import { promisifyRequest } from "idb-keyval";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";

/** Deletes one document's rows and its `docs` entry, in the caller's transaction. */
export async function dropDocRows(
  tx: IDBTransaction,
  docId: string
): Promise<void> {
  await promisifyRequest(
    tx.objectStore(SYNC_ROWS_STORE).delete(docRowsRange(docId))
  );
  await promisifyRequest(tx.objectStore(SYNC_DOCS_STORE).delete(docId));
}
