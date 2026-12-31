import { LOCAL_ROW_PREFIX, LOCAL_ROW_TIME_DIGITS } from "./constants";
import { parseRowKey } from "./parseRowKey";

/**
 * The time an `l:` row was made, read back from its key (`localRowKey`: the
 * injected clock's milliseconds, base 36, padded to `LOCAL_ROW_TIME_DIGITS`),
 * for the recovered-canvas pass's "newest own `l:` row" (sync spec §11).
 * Null for any other key: only an `l:` key carries a time.
 */
export function localRowTime(rowKey: string): number | null {
  if (parseRowKey(rowKey)?.kind !== "l") {
    return null;
  }
  return Number.parseInt(
    rowKey.slice(
      LOCAL_ROW_PREFIX.length,
      LOCAL_ROW_PREFIX.length + LOCAL_ROW_TIME_DIGITS
    ),
    36
  );
}
