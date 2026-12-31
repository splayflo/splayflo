import { promisifyRequest } from "idb-keyval";
import { SYNC_ROWS_STORE } from "./constants";
import { noteRowChange } from "./noteRowChange";
import { readStoredRow } from "./readStoredRow";
import { saveCounterChanges } from "./saveCounterChanges";
import type { CounterChanges } from "./types";

/**
 * Marks rows of one document acked, in the caller's transaction, as the
 * server answered that it stored them. A row already acked, or one a fold
 * replaced (absent), changes nothing, so two tabs acking the same rows lower
 * `unsent` once.
 */
export async function ackRows(
  tx: IDBTransaction,
  docId: string,
  rowKeys: readonly string[]
): Promise<void> {
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const changes: CounterChanges = new Map();
  for (const rowKey of rowKeys) {
    const before = await readStoredRow(store, docId, rowKey);
    if (before === null || before.acked) {
      continue;
    }
    const after = { bytes: before.bytes, acked: true };
    await promisifyRequest(store.put(after, [docId, rowKey]));
    noteRowChange(changes, docId, rowKey, before, after);
  }
  await saveCounterChanges(tx, changes);
}
