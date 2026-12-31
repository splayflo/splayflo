import { useStore as useNanostore } from "@nanostores/react";
import type { FlowEdgeData, NodeState } from "@splayflo/uikit";
import type { Edge, Node } from "@xyflow/react";
import { useEdges, useReactFlow } from "@xyflow/react";
import * as React from "react";
import { $flowCascadeBlock } from "@/stores/flowCascadeBlock";
import { $flowInputRoutingErrors } from "@/stores/flowInputRoutingErrors";
import { $flowNodeStates } from "../../stores/flowNodeStates";
import { edgeStateForSource } from "../edgeStateForSource";

/**
 * Pure: given the current edges, the published node states and the wires a
 * blocked cascade names, return a new edge array with each edge's state — a
 * blocked wire reads `error`, any other follows its source — or `null` when
 * nothing would change (so the caller can skip setEdges and avoid churn).
 */
export function reconcileEdgeStates(
  edges: Edge<FlowEdgeData>[],
  nodeStates: Record<string, NodeState>,
  blockedEdgeIds: ReadonlySet<string> = new Set()
): Edge<FlowEdgeData>[] | null {
  let changed = false;
  const next = edges.map((edge) => {
    const desired = blockedEdgeIds.has(edge.id)
      ? "error"
      : edgeStateForSource(nodeStates[edge.source]);
    if (edge.data?.state === desired) {
      return edge;
    }
    changed = true;
    return { ...edge, data: { ...edge.data, state: desired } };
  });
  return changed ? next : null;
}

export function useFlowEdgeStates(): void {
  const nodeStates = useNanostore($flowNodeStates);
  const { setEdges } = useReactFlow<Node, Edge<FlowEdgeData>>();
  // Subscribe to React Flow's edge set so we re-run the reconciler whenever an
  // edge is added or removed, not only when a node republishes its state.
  // useEdges returns a stable-reference array that changes when ids/count change.
  const currentEdges = useEdges<Edge<FlowEdgeData>>();
  const edgeSignature = currentEdges.map((e) => e.id).join("|");
  const block = useNanostore($flowCascadeBlock);
  const routingErrors = useNanostore($flowInputRoutingErrors);
  const blockedEdgeIds = React.useMemo(
    () =>
      new Set([
        ...(block?.edgeIds ?? []),
        ...Object.values(routingErrors).flat(),
      ]),
    [block, routingErrors]
  );

  React.useEffect(() => {
    setEdges(
      (edges) => reconcileEdgeStates(edges, nodeStates, blockedEdgeIds) ?? edges
    );
  }, [nodeStates, edgeSignature, setEdges, blockedEdgeIds]);
}
