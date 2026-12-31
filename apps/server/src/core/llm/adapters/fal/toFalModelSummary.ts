import type { FalModelEntry, ModelSummary } from "@splayflo/models";

export function toFalModelSummary(
  entry: FalModelEntry,
  imagePrice: number
): ModelSummary {
  return {
    id: entry.id,
    name: entry.name,
    provider: entry.vendor,
    host: "fal",
    outputModality: entry.outputModality,
    inputModalities: entry.image === undefined ? ["text"] : ["text", "image"],
    contextLength: 0,
    promptPrice: 0,
    completionPrice: 0,
    imagePrice: entry.outputModality === "image" ? imagePrice : 0,
    createdAt: entry.createdAt,
    supportsReasoning: false,
    capabilities: entry.capabilities,
  };
}
