import { SYNC_DOCS_STORE, SYNC_META_STORE, SYNC_ROWS_STORE } from "./constants";
import type { CheckCanvasMaintenance } from "./createCanvasPresence";
import { inSyncTransaction } from "./inSyncTransaction";

/**
 * Runs `work` in one readwrite transaction over `rows` and `docs` (and the
 * stores named in `alsoStores`: the write queue's batch spans `overlays`,
 * `deleted` and, for an adoption, `meta`) and answers
 * what it answers once the transaction has committed. `work` may wait only
 * on requests of this transaction: anything else lets it commit early. If
 * `work` throws the transaction aborts and the answer rejects with the
 * error, so nothing it wrote is kept; an abort from elsewhere rejects too.
 * Every function that writes rows takes this transaction and never opens its
 * own, so a caller can write a whole batch, or several steps, in one.
 */
export function inRowsTransaction<T>(
  db: IDBDatabase,
  work: (tx: IDBTransaction) => Promise<T>,
  alsoStores: readonly string[] = [],
  checkMaintenance?: CheckCanvasMaintenance
): Promise<T> {
  const stores = [SYNC_ROWS_STORE, SYNC_DOCS_STORE, ...alsoStores];
  if (checkMaintenance === undefined) {
    return inSyncTransaction(db, stores, work);
  }
  if (!stores.includes(SYNC_META_STORE)) {
    stores.push(SYNC_META_STORE);
  }
  return inSyncTransaction(db, stores, async (tx) => {
    await checkMaintenance(tx);
    return await work(tx);
  });
}
