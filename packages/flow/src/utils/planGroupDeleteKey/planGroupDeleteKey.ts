import type { Edge, Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { getNodeKind } from "@/utils/getNodeKind";

export type GroupDeletePlan = {
  ungroupFrameIds: string[];
  deleteNodeIds: string[];
  deleteEdgeIds: string[];
};

/** Resolves a Backspace press while preserving React Flow's edge deletion path. */
export function planGroupDeleteKey(
  nodes: readonly Node[],
  edges: readonly Edge[],
  shift: boolean
): GroupDeletePlan {
  const selectedFrames = nodes.filter(
    (node) => node.selected === true && getNodeKind(node) === GROUP_KIND
  );
  const frameIds = new Set(selectedFrames.map((frame) => frame.id));

  const deleteNodeIds = nodes
    .filter(
      (node) =>
        node.selected === true &&
        !frameIds.has(node.id) &&
        !(node.parentId !== undefined && frameIds.has(node.parentId))
    )
    .map((node) => node.id);

  const deleteEdgeIds = edges
    .filter((edge) => edge.selected === true)
    .map((edge) => edge.id);

  return shift
    ? {
        ungroupFrameIds: [],
        deleteNodeIds: [...frameIds, ...deleteNodeIds],
        deleteEdgeIds,
      }
    : { ungroupFrameIds: [...frameIds], deleteNodeIds, deleteEdgeIds };
}
