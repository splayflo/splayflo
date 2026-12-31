import {
  EXCHANGE_ROW_PREFIX,
  FOLDED_ROW_KEY,
  LOCAL_ROW_PREFIX,
  LOCAL_ROW_TIME_DIGITS,
  REFUSED_ROW_PREFIX,
  STREAM_ROW_PREFIX,
} from "./constants";
import type { ParsedRowKey } from "./types";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LOCAL_ROW = new RegExp(
  `^${LOCAL_ROW_PREFIX}[0-9a-z]{${LOCAL_ROW_TIME_DIGITS}}-${UUID}$`
);
const EXCHANGE_ROW = new RegExp(`^${EXCHANGE_ROW_PREFIX}${UUID}$`);
const REFUSED_ROW = new RegExp(`^${REFUSED_ROW_PREFIX}${UUID}$`);
const SEQ = /^(?:0|[1-9][0-9]*)$/;

function parseStreamRow(key: string): ParsedRowKey | null {
  const rest = key.slice(STREAM_ROW_PREFIX.length);
  // The seq is what follows the last colon, so a storeId may hold colons.
  const colon = rest.lastIndexOf(":");
  const storeId = rest.slice(0, colon);
  const seq = rest.slice(colon + 1);
  if (colon < 1 || !SEQ.test(seq) || !Number.isSafeInteger(Number(seq))) {
    return null;
  }
  return { kind: "r", storeId, seq: Number(seq) };
}

/**
 * The kind of a row key (and a stream row's `storeId` and `seq`), or null for
 * any other shape. Strict: a key that is not exactly one a builder makes is
 * not read as a row.
 */
export function parseRowKey(key: string): ParsedRowKey | null {
  if (key === FOLDED_ROW_KEY) {
    return { kind: "f" };
  }
  if (LOCAL_ROW.test(key)) {
    return { kind: "l" };
  }
  if (EXCHANGE_ROW.test(key)) {
    return { kind: "x" };
  }
  if (REFUSED_ROW.test(key)) {
    return { kind: "q" };
  }
  return key.startsWith(STREAM_ROW_PREFIX) ? parseStreamRow(key) : null;
}
