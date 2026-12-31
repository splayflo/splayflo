import * as encoding from "lib0/encoding";
import { EXCHANGE_STATUSES } from "./constants";
import type { ExchangeReply } from "./types";

/**
 * An exchange reply's body: a count, then per message its document id, its
 * status (0 `ok`, 1 `deleted`, 2 `refused`), a count of y-protocols replies
 * and each one.
 */
export function encodeExchangeReply(
  replies: readonly ExchangeReply[]
): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, replies.length);
  for (const reply of replies) {
    encoding.writeVarString(encoder, reply.docId);
    encoding.writeVarUint(encoder, EXCHANGE_STATUSES.indexOf(reply.status));
    encoding.writeVarUint(encoder, reply.replies.length);
    for (const message of reply.replies) {
      encoding.writeVarUint8Array(encoder, message);
    }
  }
  return encoding.toUint8Array(encoder);
}
