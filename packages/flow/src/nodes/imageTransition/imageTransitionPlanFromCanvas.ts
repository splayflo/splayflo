import {
  createImageTransitionScene,
  reconcileImageTransitionScene,
} from "@splayflo/uikit";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { resolveSceneDepth } from "@/nodes/parallaxScene/resolveSceneDepth";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import { imageTransitionKey } from "./imageTransitionKey";
import { readImageTransitionData } from "./readImageTransitionData";
import type {
  ImageTransitionInput,
  ImageTransitionNodeConfig,
  ImageTransitionPlan,
} from "./types";

/** Cards and runners read the same live wires; a cascade never relies on stale props. */
export function imageTransitionPlanFromCanvas({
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
  config: ImageTransitionNodeConfig;
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
}) {
  const self = nodes.find((node) => node.id === nodeId);
  const stored = readImageTransitionData(
    self && isRecord(self.data) ? self.data : {}
  );
  const live = new Set(nodes.map((node) => node.id));
  const wires = mergeWires(edges, nodeId, config.inHandle, (id) =>
    live.has(id)
  );
  const inputs = wires.flatMap((wire) => {
    const input = resolveSceneDepth({
      wire,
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
    });
    return input ? [input] : [];
  });
  let plan: ImageTransitionPlan;
  const invalid = inputs.find(
    (input) => input.skipped !== null || input.several
  );
  if (stored.sceneUnreadable) {
    plan = {
      kind: "blocked",
      message:
        "The saved sequence cannot be read. Reset the sequence to start again.",
    };
  } else if (wires.length === 0) {
    plan = { kind: "empty", message: "Connect images to build a sequence." };
  } else if (invalid) {
    plan = {
      kind: "blocked",
      message: `${invalid.label}: ${invalid.skipped === "loop" ? "this wire loops back into the sequence" : invalid.several ? "connect one image per wire" : "an image is required"}.`,
    };
  } else if (
    inputs.length !== wires.length ||
    inputs.some((input) => !input.image)
  ) {
    plan = { kind: "waiting", message: "Waiting for the connected images." };
  } else {
    const images: ImageTransitionInput[] = inputs.flatMap((input) =>
      input.image
        ? [{ id: input.edgeId, name: input.label, image: input.image }]
        : []
    );
    const ids = images.map((image) => image.id);
    const scene = {
      ...reconcileImageTransitionScene(
        stored.scene ?? createImageTransitionScene(ids),
        ids
      ),
      order: ids,
    };
    plan = {
      kind: "ready",
      scene,
      images,
      key: imageTransitionKey(scene, images),
    };
  }
  return { stored, plan, wires, inputs };
}
