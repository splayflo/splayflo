import { STREAM_ROW_PREFIX } from "./constants";

/**
 * The key of an update from the stream: `r:<storeId>:<seq>`, `storeId` the one
 * the stream's current `open` named. The same update always makes the same
 * key, so every tab writing it makes one row.
 */
export function streamRowKey(storeId: string, seq: number): string {
  if (storeId === "") {
    throw new RangeError("A stream row's storeId is empty");
  }
  if (!Number.isSafeInteger(seq) || seq < 0) {
    throw new RangeError(`A stream row's seq is out of range: ${seq}`);
  }
  return `${STREAM_ROW_PREFIX}${storeId}:${seq}`;
}
