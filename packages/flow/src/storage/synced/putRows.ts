import { promisifyRequest } from "idb-keyval";
import { SYNC_ROWS_STORE } from "./constants";
import { noteRowChange } from "./noteRowChange";
import { parseRowKey } from "./parseRowKey";
import { readStoredRow } from "./readStoredRow";
import { saveCounterChanges } from "./saveCounterChanges";
import type { CounterChanges, DeviceRow } from "./types";

/**
 * The bytes on a buffer of their own. A view into a larger buffer (a frame
 * decoded out of a reply body) would be stored with that whole buffer.
 */
function ownBytes(bytes: Uint8Array): Uint8Array {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes
    : bytes.slice();
}

/**
 * Writes rows in the caller's transaction (`inRowsTransaction`) and corrects
 * each document's counters from what they changed (sync spec §6). An `r:`
 * row is add-if-absent, so the key makes it one row and a repeated seq never
 * replaces a different update; every other key is a put. A row that ends as
 * it was changes no counter. A row given as a view into a larger buffer is
 * stored as a copy of its own bytes. A key that is no row key throws.
 */
export async function putRows(
  tx: IDBTransaction,
  rows: readonly DeviceRow[]
): Promise<void> {
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const changes: CounterChanges = new Map();
  for (const { docId, rowKey, bytes, acked, sharedOrigin } of rows) {
    const parsed = parseRowKey(rowKey);
    if (parsed === null) {
      throw new Error(`Not a row key: ${rowKey}`);
    }
    const before = await readStoredRow(store, docId, rowKey);
    if (parsed.kind === "r" && before !== null) {
      continue;
    }
    const after = {
      bytes: ownBytes(bytes),
      acked,
      ...(sharedOrigin === undefined ? {} : { sharedOrigin }),
    };
    await promisifyRequest(store.put(after, [docId, rowKey]));
    noteRowChange(changes, docId, rowKey, before, after);
  }
  await saveCounterChanges(tx, changes);
}
