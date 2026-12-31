import type { Node } from "@xyflow/react";
import { EDGE_PER_DEVICE_DATA_KEYS } from "./canvasDocLayout";
import type { ElementKind, FieldClassifier } from "./types";

/** A data key the element's data map holds. `node` is null for an edge. */
export function isSyncedDataKey(
  kind: ElementKind,
  node: Node | null,
  key: string,
  classifier: FieldClassifier
): boolean {
  if (kind === "edge" || node === null) {
    return !EDGE_PER_DEVICE_DATA_KEYS.has(key);
  }
  return !classifier.isLocalDataKey(node, key);
}
