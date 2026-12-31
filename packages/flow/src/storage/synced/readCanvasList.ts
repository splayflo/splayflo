import { LIST_CANVASES } from "@splayflo/sync";
import type * as Y from "yjs";
import type { CanvasListEntry } from "@/storage/types";
import { readCanvasListEntry } from "./readCanvasListEntry";

/** Creation order, the same on every device: by `createdAt`, ties broken by id. */
function byCreation(a: CanvasListEntry, b: CanvasListEntry): number {
  if (a.createdAt !== b.createdAt) {
    return a.createdAt - b.createdAt;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

/**
 * The canvases the list document holds (sync spec §2, §7 "The canvas list"),
 * each as `list()` answers it: `{ id, name, createdAt, updatedAt: createdAt,
 * editedAt, nodeCount }`. They come in creation order, as the local kind
 * lists them: by `createdAt`, ties broken by id, so every device reads one
 * order whatever order its copy received the entries in. An entry that is not
 * a map, or lacks a field or holds one of the wrong type (another build's, or
 * a damaged one), is left out and logged with `console.warn`. Reading never
 * writes to the document.
 */
export function readCanvasList(
  doc: Y.Doc,
  options?: { strict?: boolean }
): CanvasListEntry[] {
  const entries: CanvasListEntry[] = [];
  for (const [id, value] of doc.getMap<unknown>(LIST_CANVASES).entries()) {
    const read = readCanvasListEntry(id, value);
    if ("entry" in read) {
      entries.push(read.entry);
    } else if (options?.strict) {
      throw new Error(
        `The canvas list entry for ${id} is unreadable: ${read.reason}`
      );
    } else {
      console.warn(
        `Canvas list: the entry of ${id} is left out: ${read.reason}`
      );
    }
  }
  return entries.sort(byCreation);
}
