import {
  LIST_ENTRY_CREATED_AT_KEY,
  LIST_ENTRY_EDITED_AT_KEY,
  LIST_ENTRY_NAME_KEY,
  LIST_ENTRY_NODE_COUNT_KEY,
} from "@splayflo/sync";
import * as Y from "yjs";
import type { CanvasListEntry } from "@/storage/types";

/**
 * One value of the list document's `canvases` map (sync spec §2), the entry
 * under `id`, as `list()` answers it, or why it cannot be read: it is not a
 * map, or a field is missing or of the wrong type. Never writes.
 */
export function readCanvasListEntry(
  id: string,
  value: unknown
): { entry: CanvasListEntry } | { reason: string } {
  if (!(value instanceof Y.Map)) {
    return { reason: "it is not a map" };
  }
  const name: unknown = value.get(LIST_ENTRY_NAME_KEY);
  const createdAt: unknown = value.get(LIST_ENTRY_CREATED_AT_KEY);
  const editedAt: unknown = value.get(LIST_ENTRY_EDITED_AT_KEY);
  const nodeCount: unknown = value.get(LIST_ENTRY_NODE_COUNT_KEY);
  if (typeof name !== "string") {
    return { reason: `its ${LIST_ENTRY_NAME_KEY} is not a string` };
  }
  if (typeof createdAt !== "number") {
    return { reason: `its ${LIST_ENTRY_CREATED_AT_KEY} is not a number` };
  }
  if (typeof editedAt !== "number") {
    return { reason: `its ${LIST_ENTRY_EDITED_AT_KEY} is not a number` };
  }
  if (typeof nodeCount !== "number") {
    return { reason: `its ${LIST_ENTRY_NODE_COUNT_KEY} is not a number` };
  }
  return {
    entry: { id, name, createdAt, updatedAt: createdAt, editedAt, nodeCount },
  };
}
