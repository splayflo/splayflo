import type { Node } from "@xyflow/react";
import type { GroupRefusal } from "@/utils/canGroupSelection/canGroupSelection";
import { groupNodesByIds } from "@/utils/groupNodesByIds/groupNodesByIds";

type GroupResult<TNodes extends Node[] | readonly Node[]> = {
  nodes: TNodes;
  refusal: GroupRefusal | null;
};

export function groupSelectedNodes(
  nodes: Node[],
  frameId: string
): GroupResult<Node[]>;
export function groupSelectedNodes(
  nodes: readonly Node[],
  frameId: string
): GroupResult<readonly Node[]>;
export function groupSelectedNodes(
  nodes: readonly Node[],
  frameId: string
): GroupResult<Node[] | readonly Node[]> {
  const selectedIds = nodes
    .filter((node) => node.selected === true)
    .map((node) => node.id);
  const result = groupNodesByIds(nodes, frameId, selectedIds);
  // On refusal, hand back the original `nodes` reference (not `result.nodes`,
  // which groupNodesByIds copies) so callers that pin identity on an
  // unchanged selection keep seeing the exact array they passed in.
  return result.refusal === null ? result : { nodes, refusal: result.refusal };
}
