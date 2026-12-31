import { parseRowKey } from "./parseRowKey";
import { rowWaitingSince } from "./rowWaitingSince";
import type { StoredRow } from "./types";

/**
 * A document's waiting time (versions spec §2): the smallest
 * `rowWaitingSince` of its unacked `l:` rows, null when it has none. An acked
 * row, and a row of any other kind, never counts.
 */
export function unackedWaitingSince(
  rows: readonly { rowKey: string; row: StoredRow }[]
): number | null {
  const waiting = rows
    .filter(
      ({ rowKey, row }) => parseRowKey(rowKey)?.kind === "l" && !row.acked
    )
    .map(({ rowKey, row }) => rowWaitingSince(rowKey, row))
    .filter((time) => time !== null);
  return waiting.length > 0 ? Math.min(...waiting) : null;
}
