import { generateNKeysBetween } from "fractional-indexing";
import * as Y from "yjs";
import { EDGES_MAP, NODES_MAP, SEED_ORIGIN } from "./canvasDocLayout";
import { fillElementMap } from "./fillElementMap";
import type { FieldClassifier, FlowLists } from "./types";

/**
 * Seeds the document from React Flow's store, in one transaction with the
 * seed origin. Ranks follow array order (spec §2, "Attaching").
 */
export function buildCanvasDoc(
  doc: Y.Doc,
  lists: FlowLists,
  classifier: FieldClassifier
): void {
  doc.transact(() => {
    const nodes = doc.getMap<Y.Map<unknown>>(NODES_MAP);
    const nodeRanks = generateNKeysBetween(null, null, lists.nodes.length);
    lists.nodes.forEach((node, index) => {
      const map = new Y.Map<unknown>();
      nodes.set(node.id, map);
      fillElementMap(map, "node", node, nodeRanks[index] ?? null, classifier);
    });
    const edges = doc.getMap<Y.Map<unknown>>(EDGES_MAP);
    const edgeRanks = generateNKeysBetween(null, null, lists.edges.length);
    lists.edges.forEach((edge, index) => {
      const map = new Y.Map<unknown>();
      edges.set(edge.id, map);
      fillElementMap(map, "edge", edge, edgeRanks[index] ?? null, classifier);
    });
  }, SEED_ORIGIN);
}
