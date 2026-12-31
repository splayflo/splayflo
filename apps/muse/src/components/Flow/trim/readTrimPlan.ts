import { $flowLlmCompletions, $flowRuns, toMediaRef } from "@splayflo/flow";
import { TRIM_IN, type TrimRange, trimRange } from "@splayflo/uikit";
import type { Edge, Node } from "@xyflow/react";
import { museResolveSourcePayload } from "@/components/Flow/llm/museResolveSourcePayload";

export function readTrimPlan(
  data: Record<string, unknown>,
  edges: readonly Pick<Edge, "source" | "sourceHandle" | "targetHandle">[],
  getNode: (id: string) => Pick<Node, "id" | "data"> | undefined
) {
  const [wire] = edges;
  const node =
    wire && edges.length === 1 && wire.targetHandle === TRIM_IN
      ? getNode(wire.source)
      : undefined;
  const ref =
    node && wire
      ? toMediaRef(
          museResolveSourcePayload(
            node,
            wire.sourceHandle,
            $flowRuns.get(),
            $flowLlmCompletions.get()
          )
        )
      : undefined;
  const source =
    ref?.kind === "audio" || ref?.kind === "video" ? ref : undefined;
  const field = data.trimRange;
  const saved: TrimRange | null =
    Array.isArray(field) &&
    field.length === 2 &&
    typeof field[0] === "number" &&
    Number.isFinite(field[0]) &&
    typeof field[1] === "number" &&
    Number.isFinite(field[1])
      ? [field[0], field[1]]
      : null;
  const range = source
    ? trimRange(source.kind, source.durationMs / 1000, saved)
    : null;
  return {
    source,
    range,
    key:
      source && range
        ? JSON.stringify([source.kind, source.assetId, ...range])
        : null,
  };
}
