import { isStoredRow } from "./isStoredRow";
import { parseRowKey } from "./parseRowKey";

/**
 * Whether the server holds what a stored row holds (sync spec §6): an `f`,
 * `r:` or `x:` row (each came from the server, or from rows it acked), or an
 * `l:` row once acked. Never an unacked `l:` row, a `q:` row (refused; it is
 * tried again at the next page load), a stored value that is not a row, or
 * a key that is no row key: the device's rebuild never drops such a row.
 */
export function isSentRow(rowKey: unknown, value: unknown): boolean {
  const kind = typeof rowKey === "string" ? parseRowKey(rowKey)?.kind : null;
  if (!isStoredRow(value) || kind === null || kind === undefined) {
    return false;
  }
  return kind === "l" ? value.acked : kind !== "q";
}
