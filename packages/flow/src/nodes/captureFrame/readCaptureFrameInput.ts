import type { Edge, Node } from "@xyflow/react";
import { toMediaRef } from "@/assets/toMediaRef";
import type { ResolveSourcePayloadFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { $flowRuns } from "@/stores/flowRuns";
import { CAPTURE_FRAME_IN } from "./constants";

export function readCaptureFrameInput(
  connections: readonly Pick<
    Edge,
    "id" | "source" | "sourceHandle" | "targetHandle"
  >[],
  findNode: (id: string) => Pick<Node, "id" | "data"> | undefined,
  resolvePayload: ResolveSourcePayloadFn
) {
  const [wire] = connections;
  if (connections.length !== 1 || wire?.targetHandle !== CAPTURE_FRAME_IN) {
    return undefined;
  }
  const node = findNode(wire.source);
  if (!node) {
    return undefined;
  }
  const ref = toMediaRef(
    resolvePayload(
      node,
      wire.sourceHandle,
      $flowRuns.get(),
      $flowLlmCompletions.get()
    )
  );
  if (ref?.kind !== "video") {
    return undefined;
  }
  return {
    video: ref,
    key: JSON.stringify([
      wire.id,
      wire.source,
      wire.sourceHandle ?? null,
      ref.assetId,
    ]),
  };
}
