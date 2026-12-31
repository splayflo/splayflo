import { LIST_CANVASES } from "@splayflo/sync";
import type * as Y from "yjs";

/**
 * Deletes a canvas's entry from the list document (sync spec §7, `remove`),
 * in one local transaction. An id the list does not hold writes nothing.
 */
export function removeCanvasListEntry(doc: Y.Doc, id: string): void {
  doc.transact(() => {
    doc.getMap<unknown>(LIST_CANVASES).delete(id);
  });
}
