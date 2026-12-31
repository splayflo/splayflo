import { mergeWires } from "@/nodes/merge/mergeWires";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import { planSceneRender } from "./planSceneRender";
import { readSceneData } from "./readSceneData";
import { resolveSceneDepth } from "./resolveSceneDepth";
import { resolveSceneInputs } from "./resolveSceneInputs";
import { sceneWires } from "./sceneWires";
import type {
  ParallaxSceneNodeConfig,
  SceneDepthInput,
  SceneInput,
  ScenePlan,
} from "./types";

/**
 * The plan read from the canvas as it is now. The runner needs this: a
 * cascade runs nodes back to back before React re-renders, so the props it
 * would read can be one step old.
 */
export function planFromCanvas({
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
  config: ParallaxSceneNodeConfig;
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
}): {
  stored: ReturnType<typeof readSceneData>;
  layers: SceneInput[];
  objects: SceneInput[];
  depth: SceneDepthInput | null;
  plan: ScenePlan;
} {
  const live = new Set(nodes.map((node) => node.id));
  const isLive = (id: string) => live.has(id);
  const self = nodes.find((node) => node.id === nodeId);
  const stored = readSceneData(self && isRecord(self.data) ? self.data : {});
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
  const layers = resolveSceneInputs({
    ...shared,
    wires: sceneWires(edges, nodeId, config.layersHandle, "layer", isLive),
  });
  const objects = resolveSceneInputs({
    ...shared,
    wires: sceneWires(edges, nodeId, config.objectsHandle, "object", isLive),
  });
  const depth = resolveSceneDepth({
    ...shared,
    wire: mergeWires(edges, nodeId, config.depthHandle, isLive)[0] ?? null,
  });
  return {
    stored,
    layers,
    objects,
    depth,
    plan: planSceneRender({
      layers,
      objects,
      depth,
      move: stored.move,
      convention: stored.depthConvention,
    }),
  };
}
