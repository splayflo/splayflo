import type { Edge, Node } from "@xyflow/react";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { setFlowCascadeBlock } from "@/stores/flowCascadeBlock";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { includedCascadeEdgeIds } from "@/utils/includedCascadeEdgeIds/includedCascadeEdgeIds";
import { runCascade } from "@/utils/runCascade/runCascade";

function titleFor(nodes: readonly Node[], nodeId: string): string {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  return node ? getSourceLabel(node) : nodeId;
}

export function useCascadeRun(
  nodeId: string,
  notify: (message: string) => void
): () => Promise<void> {
  const reactFlow = useReactFlow();
  const { requiredInputHandles, definitions } = useFlowRegistry();

  return React.useCallback(async () => {
    const nodes = reactFlow.getNodes();
    const allEdges = reactFlow.getEdges();
    const includedEdgeIds = includedCascadeEdgeIds(
      nodes,
      allEdges,
      definitions
    );
    const result = await runCascade({
      includedEdgeIds,
      targetNodeId: nodeId,
      nodes: nodes.map((node: Node) => ({
        id: node.id,
        kind: node.type ?? "",
      })),
      edges: allEdges.map((edge: Edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        targetHandle: edge.targetHandle ?? null,
      })),
      requiredInputHandles,
    });

    if (result.status === "blocked") {
      // `<CascadeBlockNotice />` turns this into rings and a toast. Nothing
      // else here clears it: a run elsewhere finishing says nothing about
      // whether this block still stands, and the notice prunes it once it
      // does not.
      setFlowCascadeBlock({
        targetNodeId: nodeId,
        nodeIds: result.blockerIds,
        edgeIds: result.blockedEdgeIds,
      });
      return;
    }

    switch (result.status) {
      case "completed":
        return;
      case "busy":
        notify("A run is already in progress");
        return;
      case "cycle": {
        const titles = result.nodeIds
          .map((cycleNodeId) => titleFor(nodes, cycleNodeId))
          .join(", ");
        notify(`Unsupported loop upstream of this node: ${titles}`);
        return;
      }
      case "failed": {
        if (result.error === ABORTED_ERROR) {
          return;
        }
        const title = titleFor(nodes, result.nodeId);
        notify(
          result.error === undefined
            ? `${title} failed`
            : `${title} failed: ${result.error}`
        );
        return;
      }
      default:
        return;
    }
  }, [definitions, nodeId, notify, reactFlow, requiredInputHandles]);
}
