import * as encoding from "lib0/encoding";
import { writeSyncStep1 } from "y-protocols/sync";
import type * as Y from "yjs";

/** A SyncStep1 carrying the document's state vector. */
export function syncStep1Message(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  writeSyncStep1(encoder, doc);
  return encoding.toUint8Array(encoder);
}
