import {
  type ExchangeMessage,
  encodeExchangeRequest,
  parseSyncMessage,
  SYNC_MAX_MESSAGES,
  SYNC_REQUEST_MAX_BYTES,
} from "@splayflo/sync";
import { SYNC_MAX_STEP1 } from "./constants";
import type { SendMessage } from "./types";

/** A message that is no y-protocols message is no SyncStep1 here: the server refuses it with a 400, whatever request it travels in. */
function isStep1(message: ExchangeMessage): boolean {
  try {
    return parseSyncMessage(message.message).type === "step1";
  } catch {
    return false;
  }
}

/** The bytes a message adds to a body: the body of just that message, less its one-byte count. */
function bytesOf(message: ExchangeMessage): number {
  return encodeExchangeRequest([message]).length - 1;
}

/** The body's count is a varuint: one byte below 128, two up to `SYNC_MAX_MESSAGES`. */
function countBytes(count: number): number {
  return count < 128 ? 1 : 2;
}

/**
 * Splits an ordered list of messages into the requests that carry them (sync
 * spec §8, "Request limits"): at most `SYNC_MAX_MESSAGES` messages, of which
 * at most `SYNC_MAX_STEP1` SyncStep1s, and a body of at most
 * `SYNC_REQUEST_MAX_BYTES`. A request never mixes marked and unmarked
 * messages (versions spec §2): a change of mark starts a new request. The
 * order is kept: concatenating the requests gives the list. A single message
 * larger than the body limit goes alone.
 */
export function planSyncRequests(
  messages: readonly SendMessage[]
): SendMessage[][] {
  const requests: SendMessage[][] = [];
  let current: SendMessage[] = [];
  let step1Count = 0;
  let messageBytes = 0;
  for (const message of messages) {
    const size = bytesOf(message);
    const step1 = isStep1(message) ? 1 : 0;
    const sameMark =
      current.length === 0 ||
      (current[0]?.offline === true) === (message.offline === true);
    const fits =
      sameMark &&
      current.length < SYNC_MAX_MESSAGES &&
      step1Count + step1 <= SYNC_MAX_STEP1 &&
      countBytes(current.length + 1) + messageBytes + size <=
        SYNC_REQUEST_MAX_BYTES;
    if (!fits && current.length > 0) {
      requests.push(current);
      current = [];
      step1Count = 0;
      messageBytes = 0;
    }
    current.push(message);
    step1Count += step1;
    messageBytes += size;
  }
  if (current.length > 0) {
    requests.push(current);
  }
  return requests;
}
