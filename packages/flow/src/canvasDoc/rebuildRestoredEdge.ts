import type { Edge } from "@xyflow/react";
import type * as Y from "yjs";
import { cleanEdgeForHistory } from "@/canvasHistory/cleanEdgeForHistory";
import { DATA_KEY } from "./canvasDocLayout";
import { isSyncedDataKey } from "./isSyncedDataKey";
import { type RestoredFields, readRestoredFields } from "./readRestoredFields";
import type { FieldClassifier } from "./types";
import { withoutField } from "./withoutField";

/** `null` element: an endpoint is missing, so the wire stays out of the store and leaves the document. */
export type RestoredEdge = Omit<RestoredFields<Edge>, "element"> & {
  element: Edge | null;
};

const CANONICAL_OPTIONAL = ["sourceHandle", "targetHandle", "type"];

/**
 * A wire put back into the document, as the store gets it (Yjs editor model
 * spec §2, "The last local copy, and restoring an element"): from this
 * device's last copy when there is one, otherwise in `appendFlowEdge`'s
 * order. A wire whose source or target the document lacks is not restored,
 * as today's revert reinserts a wire only when both ends are present.
 */
export function rebuildRestoredEdge(
  id: string,
  map: Y.Map<unknown>,
  copy: Edge | undefined,
  classifier: FieldClassifier,
  hasNode: (id: string) => boolean,
  fillIn: boolean
): RestoredEdge {
  const cleaned = copy === undefined ? undefined : cleanEdgeForHistory(copy);
  let base: Edge = cleaned ?? {
    source: "",
    sourceHandle: undefined,
    target: "",
    targetHandle: undefined,
    data: {},
    type: undefined,
    id,
  };
  if (cleaned === undefined) {
    for (const field of CANONICAL_OPTIONAL) {
      if (!map.has(field)) {
        base = withoutField(base, field);
      }
    }
    if (!map.has(DATA_KEY)) {
      base = withoutField(base, DATA_KEY);
    }
  }
  const restored = readRestoredFields(
    "edge",
    base,
    cleaned,
    map,
    (key) => isSyncedDataKey("edge", null, key, classifier),
    fillIn
  );
  const { source, target } = restored.element;
  if (hasNode(source) && hasNode(target)) {
    return restored;
  }
  return { ...restored, element: null };
}
