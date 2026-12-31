import {
  changedListCanvasIds,
  LIST_CANVASES,
  LIST_DOC_ID,
  loadDoc,
  sharedCanvasRevision,
} from "@splayflo/sync";
import * as Y from "yjs";
import { SYNC_ROWS_STORE } from "./constants";
import { parseRowKey } from "./parseRowKey";
import { readDocRows } from "./readDocRows";

type Listing =
  | { kind: "acknowledged"; revision: string }
  | { kind: "awaiting" }
  | { kind: "unconfirmed" };

function hasPending(doc: Y.Doc): boolean {
  return doc.store.pendingStructs !== null || doc.store.pendingDs !== null;
}

/** Replays sendable and refused rows separately to identify their affected entries. */
export async function readSharedCanvasListing(
  tx: IDBTransaction,
  canvasId: string,
  scope: "canvas" | "account"
): Promise<Listing> {
  const committed: Uint8Array[] = [];
  const waiting: Uint8Array[] = [];
  const refused: Uint8Array[] = [];
  for (const { rowKey, row } of await readDocRows(
    tx.objectStore(SYNC_ROWS_STORE),
    LIST_DOC_ID
  )) {
    const key = parseRowKey(rowKey);
    if (key === null) {
      return { kind: "unconfirmed" };
    }
    if (key.kind === "q") {
      refused.push(row.bytes);
    } else if (row.acked) {
      committed.push(row.bytes);
    } else if (key.kind === "l") {
      waiting.push(row.bytes);
    } else {
      return { kind: "unconfirmed" };
    }
  }
  if (scope === "account" && waiting.length + refused.length > 0) {
    return { kind: "unconfirmed" };
  }
  const doc = loadDoc("list", committed);
  try {
    if (hasPending(doc)) {
      return { kind: "unconfirmed" };
    }
    const entries = doc.getMap(LIST_CANVASES);
    const entry = entries.get(canvasId);
    const revision =
      entry instanceof Y.Map ? sharedCanvasRevision(entry.toJSON()) : null;
    const changedEntries = (updates: Uint8Array[]) =>
      doc.transact((change) => {
        for (const bytes of updates) {
          Y.applyUpdate(doc, bytes);
        }
        return changedListCanvasIds(entries, change.changed);
      });
    const waitingEntries = changedEntries(waiting);
    const waitingIsIncomplete = hasPending(doc);
    const refusedEntries = new Set(changedEntries(refused));
    if (refusedEntries.has(canvasId) || hasPending(doc)) {
      return { kind: "unconfirmed" };
    }
    if (waitingEntries.includes(canvasId)) {
      return waitingIsIncomplete ||
        waitingEntries.some((id) => refusedEntries.has(id))
        ? { kind: "unconfirmed" }
        : { kind: "awaiting" };
    }
    return revision === null
      ? { kind: "unconfirmed" }
      : { kind: "acknowledged", revision };
  } finally {
    doc.destroy();
  }
}
