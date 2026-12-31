import { parseRowKey } from "./parseRowKey";
import type { CounterChanges, DocCounters, StoredRow } from "./types";

/** What a row adds to its document's counters (sync spec §6, `docs`). */
function countsOf(kind: string, row: StoredRow | null): DocCounters {
  return {
    rowCount: row === null ? 0 : 1,
    unsent: row !== null && kind === "l" && !row.acked ? 1 : 0,
    held: row !== null && kind === "q" ? 1 : 0,
  };
}

/**
 * Notes that a row went from `before` to `after` (null: not there): its
 * document's change grows by what `after` counts less what `before` counted,
 * so a row that ends as it began changes nothing.
 */
export function noteRowChange(
  changes: CounterChanges,
  docId: string,
  rowKey: string,
  before: StoredRow | null,
  after: StoredRow | null
): void {
  const parsed = parseRowKey(rowKey);
  if (parsed === null) {
    throw new Error(`Not a row key: ${rowKey}`);
  }
  const was = countsOf(parsed.kind, before);
  const now = countsOf(parsed.kind, after);
  const sofar = changes.get(docId) ?? { rowCount: 0, unsent: 0, held: 0 };
  changes.set(docId, {
    rowCount: sofar.rowCount + now.rowCount - was.rowCount,
    unsent: sofar.unsent + now.unsent - was.unsent,
    held: sofar.held + now.held - was.held,
  });
}
