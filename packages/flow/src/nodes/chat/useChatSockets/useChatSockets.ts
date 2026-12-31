import { useStore as useFlowStore, useNodesData } from "@xyflow/react";
import * as React from "react";
import { resolveChatSockets } from "@/nodes/chat/resolveChatSockets";
import type { ChatNodeConfig } from "@/nodes/chat/types";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { $flowRuns } from "@/stores/flowRuns";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import {
  type ResolverEdgeView,
  sameResolverEdges,
} from "@/utils/sameResolverEdges";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

/**
 * What the chat's sockets hold, live: it re-renders when a wire into the node,
 * a wired source's data or its run output changes, and for nothing else on the
 * canvas. A send reads its inputs again at the moment it goes.
 */
export function useChatSockets(nodeId: string, config: ChatNodeConfig<string>) {
  // The rank a wire shows is its place in the edges array.
  const edges = useFlowStore(
    (store) =>
      store.edges
        .filter((edge) => edge.target === nodeId)
        .map(
          (edge): ResolverEdgeView => ({
            id: edge.id,
            source: edge.source,
            sourceHandle: edge.sourceHandle ?? null,
            target: edge.target,
            targetHandle: edge.targetHandle ?? null,
          })
        ),
    sameResolverEdges
  );
  const sourceIds = React.useMemo(
    () => [...new Set(edges.map((edge) => edge.source))],
    [edges]
  );
  const sources = useNodesData(sourceIds);
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const completions = useStoreSlice(
    $flowLlmCompletions,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const { handles, handleDatatypes, resolveSourcePayload, resolveDatatype } =
    config;
  return React.useMemo(
    () => ({
      ...resolveChatSockets({
        nodeId,
        handles,
        nodes: sources.map((node) => ({
          id: node.id,
          type: node.type,
          data: node.data,
        })),
        edges,
        runs,
        completions,
        handleDatatypes,
        resolveSourcePayload,
        ...(resolveDatatype === undefined ? {} : { resolveDatatype }),
      }),
      inputCount: edges.filter((edge) => edge.targetHandle === handles.input)
        .length,
    }),
    [
      completions,
      edges,
      handleDatatypes,
      handles,
      nodeId,
      resolveDatatype,
      resolveSourcePayload,
      runs,
      sources,
    ]
  );
}
