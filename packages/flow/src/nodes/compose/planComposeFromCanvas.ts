import type { CompositionScene } from "@splayflo/uikit";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import { assembleComposeScene } from "./assembleComposeScene";
import { composeWires } from "./composeWires";
import { planComposeRender } from "./planComposeRender";
import { readComposeData } from "./readComposeData";
import { resolveComposeInputs } from "./resolveComposeInputs";
import type { ComposeInput, ComposeNodeConfig, ComposePlan } from "./types";

/**
 * The scene and the plan read from the canvas as it is now. The runner and
 * every editor action need this: a cascade runs nodes back to back, and a
 * slider sends actions faster than React renders, so the props the card
 * rendered with can be a step old.
 */
export function planComposeFromCanvas({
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
  config: Pick<
    ComposeNodeConfig,
    "inHandle" | "resolveSourcePayload" | "resolveDatatype" | "handleDatatypes"
  >;
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
}): {
  stored: ReturnType<typeof readComposeData>;
  inputs: ComposeInput[];
  scene: CompositionScene | null;
  plan: ComposePlan;
} {
  const live = new Set(nodes.map((node) => node.id));
  const self = nodes.find((node) => node.id === nodeId);
  const stored = readComposeData(self && isRecord(self.data) ? self.data : {});
  const inputs = resolveComposeInputs({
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
    wires: composeWires(edges, nodeId, config.inHandle, (id) => live.has(id)),
  });
  const scene =
    stored.fields === null ? null : assembleComposeScene(stored.fields, inputs);
  return { stored, inputs, scene, plan: planComposeRender({ scene, inputs }) };
}
