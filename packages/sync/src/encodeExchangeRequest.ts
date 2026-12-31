import * as encoding from "lib0/encoding";
import type { ExchangeMessage } from "./types";

/** An exchange request's body: a count, then per message its document id and its y-protocols message. */
export function encodeExchangeRequest(
  messages: readonly ExchangeMessage[]
): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, messages.length);
  for (const { docId, message } of messages) {
    encoding.writeVarString(encoder, docId);
    encoding.writeVarUint8Array(encoder, message);
  }
  return encoding.toUint8Array(encoder);
}
