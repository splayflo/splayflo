import { promisifyRequest } from "idb-keyval";
import {
  SYNC_DOCS_HELD_INDEX,
  SYNC_DOCS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { localRowKey } from "./localRowKey";
import { noteRowChange } from "./noteRowChange";
import { parseRowKey } from "./parseRowKey";
import { readDocRows } from "./readDocRows";
import { saveCounterChanges } from "./saveCounterChanges";
import type { CounterChanges } from "./types";

/**
 * Re-keys every `q:` row of every document as a fresh unacknowledged `l:` row
 * (time `now`) in the caller's transaction, so one transaction does them all
 * (sync spec §6: at each page load, before any live copy loads). The
 * documents come from the `held` index.
 */
export async function rekeyHeldRows(
  tx: IDBTransaction,
  now: number
): Promise<void> {
  const rows = tx.objectStore(SYNC_ROWS_STORE);
  const docIds = await promisifyRequest(
    tx
      .objectStore(SYNC_DOCS_STORE)
      .index(SYNC_DOCS_HELD_INDEX)
      .getAllKeys(IDBKeyRange.lowerBound(1))
  );
  const changes: CounterChanges = new Map();
  for (const docId of docIds) {
    if (typeof docId !== "string") {
      throw new Error("The docs store holds a key that is not a document id");
    }
    for (const { rowKey, row } of await readDocRows(rows, docId)) {
      if (parseRowKey(rowKey)?.kind !== "q") {
        continue;
      }
      const freshKey = localRowKey(now, crypto.randomUUID());
      const fresh = { bytes: row.bytes, acked: false };
      await promisifyRequest(rows.delete([docId, rowKey]));
      await promisifyRequest(rows.put(fresh, [docId, freshKey]));
      noteRowChange(changes, docId, rowKey, row, null);
      noteRowChange(changes, docId, freshKey, null, fresh);
    }
  }
  await saveCounterChanges(tx, changes);
}
