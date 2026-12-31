import { mergeWires } from "@/nodes/merge/mergeWires";
import { resolveSceneDepth } from "@/nodes/parallaxScene/resolveSceneDepth";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import { planDepthLightRender } from "./planDepthLightRender";
import { readDepthLightData } from "./readDepthLightData";
import type { DepthLightNodeConfig, DepthLightPlan } from "./types";

/**
 * The plan read from the canvas as it is now. The runner needs this: a
 * cascade runs nodes back to back before React re-renders, so the props it
 * would read can be one step old.
 */
export function depthLightPlanFromCanvas({
  nodes,
  edges,
  nodeId,
  config,
  runs,
  completions,
}: {
  nodes: readonly { id: string; type?: string; data: unknown }[];
  edges: readonly (FaninEdge & { data?: unknown })[];
  nodeId: string;
  config: DepthLightNodeConfig;
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
}): { stored: ReturnType<typeof readDepthLightData>; plan: DepthLightPlan } {
  const live = new Set(nodes.map((node) => node.id));
  const isLive = (id: string) => live.has(id);
  const self = nodes.find((node) => node.id === nodeId);
  const stored = readDepthLightData(
    self && isRecord(self.data) ? self.data : {}
  );
  const shared = {
    sources: nodes.flatMap((node) =>
      isRecord(node.data)
        ? [{ id: node.id, type: node.type, data: node.data }]
        : []
    ),
    runs,
    completions,
    resolveSourcePayload: config.resolveSourcePayload,
    resolveDatatype: config.resolveDatatype,
    handleDatatypes: config.handleDatatypes,
  };
  const input = (handle: string) =>
    resolveSceneDepth({
      ...shared,
      wire: mergeWires(edges, nodeId, handle, isLive)[0] ?? null,
    });
  return {
    stored,
    plan: planDepthLightRender({
      picture: input(config.pictureHandle),
      depth: input(config.depthHandle),
      convention: stored.depthConvention,
      lighting: stored.lighting,
    }),
  };
}
