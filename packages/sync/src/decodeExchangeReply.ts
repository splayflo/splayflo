import * as decoding from "lib0/decoding";
import { EXCHANGE_STATUSES } from "./constants";
import { readFrameBytes } from "./readFrameBytes";
import { readFrameString } from "./readFrameString";
import type { ExchangeReply } from "./types";

/** Reads an exchange reply's body (`encodeExchangeReply`); throws unless all of it is well formed. */
export function decodeExchangeReply(body: Uint8Array): ExchangeReply[] {
  const decoder = decoding.createDecoder(body);
  const count = decoding.readVarUint(decoder);
  const replies: ExchangeReply[] = [];
  for (let index = 0; index < count; index++) {
    const docId = readFrameString(decoder);
    const status = EXCHANGE_STATUSES[decoding.readVarUint(decoder)];
    if (status === undefined) {
      throw new Error("exchange reply: an unknown status");
    }
    const messageCount = decoding.readVarUint(decoder);
    const messages: Uint8Array[] = [];
    for (let message = 0; message < messageCount; message++) {
      messages.push(readFrameBytes(decoder));
    }
    replies.push({ docId, status, replies: messages });
  }
  if (decoder.pos !== body.length) {
    throw new Error("exchange reply: bytes after the last message");
  }
  return replies;
}
