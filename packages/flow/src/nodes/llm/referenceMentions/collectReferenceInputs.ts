import type { PromptReferenceMention } from "@splayflo/uikit";
import type { Edge } from "@xyflow/react";
import type { InputInventory } from "@/nodes/llm/inputRouting/types";
import type { LlmResolvedInput } from "@/nodes/llm/types";

export type ReferenceEdge = Pick<Edge, "id" | "source" | "sourceHandle">;

export type ReferenceInput = PromptReferenceMention & {
  assetId?: string;
  durationSeconds?: number;
};

/** One mention names one wire's scalar reference, including a source waiting to run. */
export function collectReferenceInputs(
  inputs: readonly Pick<
    LlmResolvedInput,
    "edgeId" | "sourceNodeId" | "sourceLabel"
  >[],
  edges: readonly ReferenceEdge[],
  inventory: InputInventory,
  imagesOnly = false
): ReferenceInput[] {
  const result: ReferenceInput[] = [];
  for (const row of inventory.connections) {
    const kind = row.datatype;
    if (
      (kind !== "image" && kind !== "video") ||
      (imagesOnly && kind !== "image") ||
      row.shape !== "scalar" ||
      row.intent.kind === "excluded" ||
      (row.intent.kind === "explicit" &&
        row.intent.role !==
          (kind === "image" ? "references" : "referenceVideos"))
    ) {
      continue;
    }
    const edge = edges.find(({ id }) => id === row.inputKey);
    const input = inputs.find(({ edgeId }) => edgeId === row.inputKey);
    if (!(edge && input) || input.sourceNodeId !== edge.source) {
      continue;
    }
    const key = row.values[0]?.valueKey;
    const media = kind === "image" ? inventory.images : inventory.videos;
    const ref = key === undefined ? undefined : media.get(key);
    result.push({
      edgeId: edge.id,
      name: input.sourceLabel,
      kind,
      sourceId: edge.source,
      sourceHandle: edge.sourceHandle ?? null,
      assetId: ref?.assetId,
      durationSeconds:
        ref?.kind === "video" ? ref.durationMs / 1000 : undefined,
    });
  }
  return result;
}
