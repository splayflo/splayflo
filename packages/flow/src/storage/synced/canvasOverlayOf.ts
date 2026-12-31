import type { FieldClassifier } from "@/canvasDoc/types";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import type { CanvasOverlay } from "./types";

/**
 * What a `save` writes to the `overlays` store (sync spec §6, §7 "`save`"):
 * the snapshot's viewport and each node's `localDataKeys` values, by
 * `fields()`. A node with no local value has no entry, and an undefined value
 * is left out. Synced keys are the document's, never the overlay's.
 */
export function canvasOverlayOf(
  snapshot: FlowCanvasSnapshot,
  classifier: FieldClassifier
): CanvasOverlay {
  const nodes: CanvasOverlay["nodes"] = {};
  for (const node of snapshot.nodes) {
    const own: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node.data)) {
      if (value !== undefined && classifier.isLocalDataKey(node, key)) {
        own[key] = value;
      }
    }
    if (Object.keys(own).length > 0) {
      nodes[node.id] = own;
    }
  }
  return { viewport: snapshot.viewport, nodes };
}
