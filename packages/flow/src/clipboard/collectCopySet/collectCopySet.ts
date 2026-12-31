import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { getNodeKind } from "@/utils/getNodeKind";

export function collectCopySet(nodes: readonly Node[]): Node[] {
  const selected = nodes.filter((node) => node.selected === true);
  const selectedFrameIds = new Set(
    selected
      .filter((node) => getNodeKind(node) === GROUP_KIND)
      .map((node) => node.id)
  );
  const copyIds = new Set<string>();
  const copySet: Node[] = [];

  const add = (node: Node): void => {
    if (copyIds.has(node.id)) {
      return;
    }
    copyIds.add(node.id);
    copySet.push(node);
  };

  for (const node of selected) {
    add(node);
  }
  for (const node of nodes) {
    if (node.parentId !== undefined && selectedFrameIds.has(node.parentId)) {
      add(node);
    }
  }

  return copySet.map((node) => {
    if (node.parentId === undefined || copyIds.has(node.parentId)) {
      return node;
    }
    const frame = nodes.find((candidate) => candidate.id === node.parentId);
    if (frame === undefined) {
      const { parentId: _parentId, ...rest } = node;
      return rest;
    }
    return detachNodeFromFrame(node, frame);
  });
}
