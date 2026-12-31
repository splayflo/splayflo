import { promptFragmentToMarkdown } from "@splayflo/uikit/canvas-domain";
import type { Edge, Node } from "@xyflow/react";
import * as Y from "yjs";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { DATA_KEY, EDGES_MAP, NODES_MAP, RANK_KEY } from "./canvasDocLayout";
import { rebuildRestoredEdge } from "./rebuildRestoredEdge";
import { rebuildRestoredNode } from "./rebuildRestoredNode";
import { sortByRank } from "./sortByRank";
import type { FieldClassifier, FlowLists } from "./types";
import { withField } from "./withField";

/** A node with each prompt fragment as the markdown it derives; one that cannot be derived leaves its key out. */
function withPromptStrings(
  node: Node,
  read?: (fragment: Y.XmlFragment) => string
): Node {
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node.data)) {
    if (!(value instanceof Y.XmlFragment)) {
      data[key] = value;
      continue;
    }
    if (read) {
      data[key] = read(value);
      continue;
    }
    try {
      data[key] = promptFragmentToMarkdown(value);
    } catch (error) {
      console.error(
        `Canvas document: could not derive ${key} of ${node.id}`,
        error
      );
    }
  }
  return withField(node, DATA_KEY, data);
}

/**
 * The nodes and edges a canvas document holds, as the synced kind's `load`
 * answers them before the overlay (sync spec §7, "`load(id)`"). Each element
 * is read as the bridge rebuilds an element this device never held (Yjs
 * editor model spec §2, "Rebuilding an added element", with no last local
 * copy); each prompt fragment reads as the markdown it derives (sync spec §9,
 * "Prompts of a received node"); a dangling `parentId` and a wire with a
 * missing endpoint are left out. Nodes and edges come in read order (spec §2,
 * "Order"): by rank, ties broken by id, then each parent before its members.
 * Reading never writes to the document: the repairs are the server's (§4).
 */
export function readCanvasSnapshot(
  doc: Y.Doc,
  classifier: FieldClassifier,
  read?: (fragment: Y.XmlFragment) => string
): FlowLists {
  const nodeMaps = doc.getMap<Y.Map<unknown>>(NODES_MAP);
  const edgeMaps = doc.getMap<Y.Map<unknown>>(EDGES_MAP);
  const hasNode = (id: string): boolean => nodeMaps.has(id);
  const rankIn =
    (maps: Y.Map<Y.Map<unknown>>) =>
    (id: string): string | undefined => {
      const rank = maps.get(id)?.get(RANK_KEY);
      return typeof rank === "string" ? rank : undefined;
    };
  const nodes = [...nodeMaps.entries()].map(([id, map]) =>
    withPromptStrings(
      rebuildRestoredNode(id, map, undefined, classifier, hasNode, false)
        .element,
      read
    )
  );
  const edges = [...edgeMaps.entries()].flatMap(([id, map]): Edge[] => {
    const { element } = rebuildRestoredEdge(
      id,
      map,
      undefined,
      classifier,
      hasNode,
      false
    );
    return element === null ? [] : [element];
  });
  return {
    nodes: orderParentsFirst(sortByRank(nodes, rankIn(nodeMaps))),
    edges: sortByRank(edges, rankIn(edgeMaps)),
  };
}
