import { SYNC_ROWS_STORE } from "./constants";
import { parseRowKey } from "./parseRowKey";
import { readDocRows } from "./readDocRows";
import type { DocCounters } from "./types";

/**
 * A document's counters counted from its rows in the caller's transaction,
 * as they stand: what `saveCounterChanges` writes when the `docs` entry and
 * the rows disagree. A stored value that is not a row, or a key that is no
 * row key, throws.
 */
export async function countDocRows(
  tx: IDBTransaction,
  docId: string
): Promise<DocCounters> {
  const rows = await readDocRows(tx.objectStore(SYNC_ROWS_STORE), docId);
  const counters = { rowCount: rows.length, unsent: 0, held: 0 };
  for (const { rowKey, row } of rows) {
    const kind = parseRowKey(rowKey)?.kind;
    if (kind === undefined) {
      throw new Error(`Not a row key: ${rowKey} in ${docId}`);
    }
    counters.unsent += kind === "l" && !row.acked ? 1 : 0;
    counters.held += kind === "q" ? 1 : 0;
  }
  return counters;
}
