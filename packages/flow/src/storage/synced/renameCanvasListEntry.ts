import { LIST_CANVASES, LIST_ENTRY_NAME_KEY } from "@splayflo/sync";
import * as Y from "yjs";

/**
 * Sets a canvas's `name` in the list document (sync spec §7, `rename`), in
 * one local transaction, inside the entry's own map: a concurrent `editedAt`
 * write merges with it, and a concurrent removal wins. An id the list does
 * not hold writes nothing.
 */
export function renameCanvasListEntry(
  doc: Y.Doc,
  id: string,
  name: string
): void {
  doc.transact(() => {
    const entry = doc.getMap<unknown>(LIST_CANVASES).get(id);
    if (entry instanceof Y.Map) {
      entry.set(LIST_ENTRY_NAME_KEY, name);
    }
  });
}
