import type { FieldClassifier, FlowLists } from "@/canvasDoc/types";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import type { CanvasOverlay } from "./types";

/**
 * The nodes and edges read from a canvas document (`readCanvasSnapshot`)
 * with this device's overlay laid over them (sync spec §7, "`load(id)`"):
 * each node's `localDataKeys` values come from the overlay only, by
 * `fields()` (a local key the document holds, from a build that synced it,
 * is dropped; an overlay key this build syncs is ignored), and the viewport
 * is the overlay's, `null` without one. An entry for a node the document
 * lacks adds nothing. Returns new node objects; `lists` and `overlay` are
 * left as they are.
 */
export function withCanvasOverlay(
  lists: FlowLists,
  overlay: CanvasOverlay | null,
  classifier: FieldClassifier
): FlowCanvasSnapshot {
  const nodes = lists.nodes.map((node) => {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node.data)) {
      if (!classifier.isLocalDataKey(node, key)) {
        data[key] = value;
      }
    }
    for (const [key, value] of Object.entries(overlay?.nodes[node.id] ?? {})) {
      if (classifier.isLocalDataKey(node, key)) {
        data[key] = value;
      }
    }
    return { ...node, data };
  });
  return { nodes, edges: lists.edges, viewport: overlay?.viewport ?? null };
}
