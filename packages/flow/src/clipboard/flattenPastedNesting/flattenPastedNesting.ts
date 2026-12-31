import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { getNodeKind } from "@/utils/getNodeKind";

export function flattenPastedNesting(nodes: readonly Node[]): Node[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const resolve = (node: Node, path: ReadonlySet<string>): Node => {
    if (node.parentId === undefined || path.has(node.id)) {
      if (path.has(node.id)) {
        const { parentId: _parentId, ...rest } = node;
        return rest;
      }
      return node;
    }

    const parent = nodesById.get(node.parentId);
    if (parent === undefined) {
      const { parentId: _parentId, ...rest } = node;
      return rest;
    }

    const flattenedParent = resolve(parent, new Set([...path, node.id]));
    if (
      getNodeKind(node) !== GROUP_KIND &&
      getNodeKind(flattenedParent) === GROUP_KIND &&
      flattenedParent.parentId === undefined
    ) {
      return node;
    }

    return detachNodeFromFrame(node, flattenedParent);
  };

  return nodes.map((node) => resolve(node, new Set<string>()));
}
