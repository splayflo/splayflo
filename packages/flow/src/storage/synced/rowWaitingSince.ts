import { localRowTime } from "./localRowTime";
import type { StoredRow } from "./types";

/**
 * When the change an `l:` row holds started waiting (versions spec §2): its
 * `since` when a fold set one, else the time its key carries. Null for a key
 * that is not `l:`.
 */
export function rowWaitingSince(rowKey: string, row: StoredRow): number | null {
  const keyTime = localRowTime(rowKey);
  if (keyTime === null) {
    return null;
  }
  return row.since ?? keyTime;
}
