import {
  LIST_CANVASES,
  LIST_ENTRY_EDITED_AT_KEY,
  LIST_ENTRY_NODE_COUNT_KEY,
} from "@splayflo/sync";
import * as Y from "yjs";
import type { CanvasListDocEntry } from "./types";

/**
 * Sets a canvas's `editedAt` and `nodeCount` together in the list document
 * (sync spec §7, the owner's `save` when they are due), in one local
 * transaction, inside the entry's own map: a concurrent rename merges with
 * it, and a concurrent removal wins. An id the list does not hold writes
 * nothing; whether the write is due is the caller's to judge.
 */
export function writeCanvasListEdited(
  doc: Y.Doc,
  id: string,
  edited: Pick<CanvasListDocEntry, "editedAt" | "nodeCount">
): void {
  doc.transact(() => {
    const entry = doc.getMap<unknown>(LIST_CANVASES).get(id);
    if (entry instanceof Y.Map) {
      entry.set(LIST_ENTRY_EDITED_AT_KEY, edited.editedAt);
      entry.set(LIST_ENTRY_NODE_COUNT_KEY, edited.nodeCount);
    }
  });
}
