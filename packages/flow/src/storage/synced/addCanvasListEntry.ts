import {
  LIST_CANVASES,
  LIST_ENTRY_CREATED_AT_KEY,
  LIST_ENTRY_EDITED_AT_KEY,
  LIST_ENTRY_NAME_KEY,
  LIST_ENTRY_NODE_COUNT_KEY,
} from "@splayflo/sync";
import * as Y from "yjs";
import type { CanvasListDocEntry } from "./types";

/**
 * Adds a canvas's entry to the list document (sync spec §2, §7 "The canvas
 * list", `create`), in one local transaction: a new map under its id holding
 * `name`, `createdAt`, `editedAt` and `nodeCount`. Inside a caller's
 * transaction (a live document's `write`) it joins that one. An entry already
 * under the id is replaced by the new map; two devices adding under one id
 * keep one of the two maps whole (§2, "Entries two writers can create under
 * one key").
 */
export function addCanvasListEntry(
  doc: Y.Doc,
  entry: CanvasListDocEntry
): void {
  doc.transact(() => {
    const fields = new Y.Map<unknown>();
    doc.getMap<unknown>(LIST_CANVASES).set(entry.id, fields);
    fields.set(LIST_ENTRY_NAME_KEY, entry.name);
    fields.set(LIST_ENTRY_CREATED_AT_KEY, entry.createdAt);
    fields.set(LIST_ENTRY_EDITED_AT_KEY, entry.editedAt);
    fields.set(LIST_ENTRY_NODE_COUNT_KEY, entry.nodeCount);
  });
}
