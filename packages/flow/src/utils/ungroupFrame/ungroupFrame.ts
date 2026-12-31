import type { Edge, Node, ReactFlowInstance } from "@xyflow/react";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";

export function ungroupNodes(
  nodes: Node[],
  frameIds: readonly string[]
): Node[];
export function ungroupNodes(
  nodes: readonly Node[],
  frameIds: readonly string[]
): readonly Node[];
export function ungroupNodes(
  nodes: readonly Node[],
  frameIds: readonly string[]
): Node[] | readonly Node[] {
  const targets = new Set(frameIds);
  if (targets.size === 0) {
    return nodes;
  }

  const frames = new Map<string, Node>();
  for (const node of nodes) {
    if (targets.has(node.id)) {
      frames.set(node.id, node);
    }
  }
  if (frames.size === 0) {
    return nodes;
  }

  const out: Node[] = [];
  for (const node of nodes) {
    if (targets.has(node.id)) {
      continue;
    }
    const frame =
      node.parentId === undefined ? undefined : frames.get(node.parentId);
    out.push(frame === undefined ? node : detachNodeFromFrame(node, frame));
  }
  return orderParentsFirst(out);
}

/** Store-facing wrapper used by the frame's Ungroup button. */
export function ungroupFrame(
  reactFlow: ReactFlowInstance<Node, Edge>,
  frameId: string
): void {
  reactFlow.setNodes((nodes) => ungroupNodes(nodes, [frameId]));
}
