import { promisifyRequest } from "idb-keyval";
import { SYNC_DOCS_STORE } from "./constants";
import { countDocRows } from "./countDocRows";
import { isDocCounters } from "./isDocCounters";
import type { CounterChanges } from "./types";

/**
 * Adds each document's changes to its `docs` entry, which starts from zeros
 * when there is none. A document whose changes are all zero is not written.
 * An entry that is not counters, or a count that would fall below zero,
 * means the entry and the rows disagree: the document is counted again from
 * its rows (`countDocRows`, which sees what this transaction wrote), the
 * count is written and it is logged, so the batch still commits rather than
 * failing at the head of the queue for good. A stored row that is not a row
 * still throws, and the caller's transaction aborts.
 */
export async function saveCounterChanges(
  tx: IDBTransaction,
  changes: CounterChanges
): Promise<void> {
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  for (const [docId, change] of changes) {
    if (change.rowCount === 0 && change.unsent === 0 && change.held === 0) {
      continue;
    }
    const stored: unknown = await promisifyRequest(docs.get(docId));
    const current = stored ?? { rowCount: 0, unsent: 0, held: 0 };
    const next = isDocCounters(current)
      ? {
          rowCount: current.rowCount + change.rowCount,
          unsent: current.unsent + change.unsent,
          held: current.held + change.held,
        }
      : null;
    if (
      next === null ||
      next.rowCount < 0 ||
      next.unsent < 0 ||
      next.held < 0
    ) {
      console.warn(
        `The counters of ${docId} disagreed with its rows; counted again`
      );
      await promisifyRequest(docs.put(await countDocRows(tx, docId), docId));
      continue;
    }
    await promisifyRequest(docs.put(next, docId));
  }
}
