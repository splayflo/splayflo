import type { Node } from "@xyflow/react";
import type * as Y from "yjs";
import { cleanNodeForHistory } from "@/canvasHistory/cleanNodeForHistory";
import { fieldOf } from "./fieldOf";
import { isSyncedDataKey } from "./isSyncedDataKey";
import { type RestoredFields, readRestoredFields } from "./readRestoredFields";
import type { FieldClassifier } from "./types";
import { withoutField } from "./withoutField";

export type RestoredNode = RestoredFields<Node> & {
  /** The document's `parentId` names a node it no longer holds: delete it there. */
  dropParent: boolean;
};

/**
 * A node an undo, a redo or another writer put back into the document, as
 * the store gets it (Yjs editor model spec §2, "The last local copy, and
 * restoring an element"). From this device's last copy when there is one, in
 * its key order and without the per-device keys; otherwise in
 * `createFlowNode`'s order. A `parentId` naming a node the document lacks is
 * dropped, as the compare-and-revert history's `withoutDanglingParent` did.
 */
export function rebuildRestoredNode(
  id: string,
  map: Y.Map<unknown>,
  copy: Node | undefined,
  classifier: FieldClassifier,
  hasNode: (id: string) => boolean,
  fillIn: boolean
): RestoredNode {
  const cleaned = copy === undefined ? undefined : cleanNodeForHistory(copy);
  let base: Node = cleaned ?? {
    id,
    // Keeps the key's position; removed below when the map has no `type`.
    type: undefined,
    position: { x: 0, y: 0 },
    data: {},
  };
  if (cleaned === undefined && !map.has("type")) {
    base = withoutField(base, "type");
  }
  const restored = readRestoredFields(
    "node",
    base,
    cleaned,
    map,
    (key) => isSyncedDataKey("node", base, key, classifier),
    fillIn
  );
  const parentId = fieldOf(restored.element, "parentId");
  if (typeof parentId !== "string" || hasNode(parentId)) {
    return { ...restored, dropParent: false };
  }
  restored.fill.delete("parentId");
  return {
    ...restored,
    element: withoutField(restored.element, "parentId"),
    dropParent: map.has("parentId"),
  };
}
