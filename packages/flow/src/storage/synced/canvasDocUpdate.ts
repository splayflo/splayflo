import * as Y from "yjs";
import { buildCanvasDoc } from "@/canvasDoc/buildCanvasDoc";
import type { FieldClassifier } from "@/canvasDoc/types";
import type { FlowCanvasSnapshot } from "@/canvases/types";

/**
 * The update that writes the snapshot's nodes and edges into an empty canvas
 * document (`buildCanvasDoc` with the classifier, on a scratch document), for
 * a canvas written with no lease: `create({ snapshot })` and an adoption
 * (sync spec §7). Null when the snapshot holds neither a node nor an edge:
 * such a canvas has no document until its first edit, and its overlay marks
 * it as this device's.
 */
export function canvasDocUpdate(
  snapshot: FlowCanvasSnapshot,
  classifier: FieldClassifier
): Uint8Array | null {
  if (snapshot.nodes.length === 0 && snapshot.edges.length === 0) {
    return null;
  }
  const scratch = new Y.Doc();
  buildCanvasDoc(scratch, snapshot, classifier);
  const update = Y.encodeStateAsUpdate(scratch);
  scratch.destroy();
  return update;
}
