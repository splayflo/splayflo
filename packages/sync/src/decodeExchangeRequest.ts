import * as decoding from "lib0/decoding";
import { SYNC_MAX_MESSAGES } from "./constants";
import { parseDocId } from "./parseDocId";
import { parseSyncMessage } from "./parseSyncMessage";
import { readFrameBytes } from "./readFrameBytes";
import { readFrameString } from "./readFrameString";
import type { ExchangeMessage } from "./types";

/**
 * Reads an exchange request's body, and throws unless all of it is well
 * formed: at most `SYNC_MAX_MESSAGES` messages, each a document id
 * `parseDocId` reads and one y-protocols message `parseSyncMessage` reads,
 * and nothing after the last. The server reads the whole body before it
 * applies anything, so a malformed one changes nothing.
 */
export function decodeExchangeRequest(body: Uint8Array): ExchangeMessage[] {
  const decoder = decoding.createDecoder(body);
  const count = decoding.readVarUint(decoder);
  if (count > SYNC_MAX_MESSAGES) {
    throw new Error(
      `exchange request: ${count} messages, more than ${SYNC_MAX_MESSAGES}`
    );
  }
  const messages: ExchangeMessage[] = [];
  for (let index = 0; index < count; index++) {
    const docId = readFrameString(decoder);
    if (parseDocId(docId) === null) {
      throw new Error("exchange request: a malformed document id");
    }
    const message = readFrameBytes(decoder);
    parseSyncMessage(message);
    messages.push({ docId, message });
  }
  if (decoder.pos !== body.length) {
    throw new Error("exchange request: bytes after the last message");
  }
  return messages;
}
