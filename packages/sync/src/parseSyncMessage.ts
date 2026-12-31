import * as decoding from "lib0/decoding";
import {
  messageYjsSyncStep1,
  messageYjsSyncStep2,
  messageYjsUpdate,
} from "y-protocols/sync";
import * as Y from "yjs";
import { readFrameBytes } from "./readFrameBytes";
import type { SyncMessage } from "./types";

/**
 * Reads one y-protocols message without applying it: its type, then its one
 * byte run, and nothing after. A SyncStep1's state vector is decoded here, so
 * a malformed one is refused with the request instead of failing the server
 * mid-exchange. An update's content is judged only when it is applied.
 */
export function parseSyncMessage(message: Uint8Array): SyncMessage {
  const decoder = decoding.createDecoder(message);
  const type = decoding.readVarUint(decoder);
  const payload = readFrameBytes(decoder);
  if (decoder.pos !== message.length) {
    throw new Error("sync message: bytes after its payload");
  }
  if (type === messageYjsSyncStep1) {
    Y.decodeStateVector(payload);
    return { type: "step1", stateVector: payload };
  }
  if (type === messageYjsSyncStep2 || type === messageYjsUpdate) {
    return { type: "update", update: payload };
  }
  throw new Error(`sync message: unknown type ${type}`);
}
