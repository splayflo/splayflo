import { promisifyRequest } from "idb-keyval";
import { SYNC_ROWS_STORE } from "./constants";
import { noteRowChange } from "./noteRowChange";
import { parseRowKey } from "./parseRowKey";
import { readStoredRow } from "./readStoredRow";
import { refusedRowKey } from "./refusedRowKey";
import { saveCounterChanges } from "./saveCounterChanges";
import type { CounterChanges } from "./types";

/**
 * Turns unacknowledged `l:` rows of one document into `q:` rows holding the
 * same bytes, in the caller's transaction: the server refused them (§8).
 * They move from `unsent` to `held`. An acked row, an absent one and a row
 * that is not an `l:` row are left alone.
 */
export async function refuseRows(
  tx: IDBTransaction,
  docId: string,
  rowKeys: readonly string[]
): Promise<void> {
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const changes: CounterChanges = new Map();
  for (const rowKey of rowKeys) {
    if (parseRowKey(rowKey)?.kind !== "l") {
      continue;
    }
    const before = await readStoredRow(store, docId, rowKey);
    if (before === null || before.acked) {
      continue;
    }
    const refusedKey = refusedRowKey(crypto.randomUUID());
    const refused = { bytes: before.bytes, acked: false };
    await promisifyRequest(store.delete([docId, rowKey]));
    await promisifyRequest(store.put(refused, [docId, refusedKey]));
    noteRowChange(changes, docId, rowKey, before, null);
    noteRowChange(changes, docId, refusedKey, null, refused);
  }
  await saveCounterChanges(tx, changes);
}
