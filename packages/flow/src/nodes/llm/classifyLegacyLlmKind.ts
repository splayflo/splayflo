import type { GenerativeNodeKind } from "./isGenerativeNodeKind";

export function classifyLegacyLlmKind(input: {
  modelId: string | undefined;
  models: readonly { id: string; outputModality: string }[];
  selectedVersion: { text: string; media?: { kind: string } } | null;
}): GenerativeNodeKind {
  const catalogEntry =
    input.modelId === undefined
      ? undefined
      : input.models.find((model) => model.id === input.modelId);
  if (catalogEntry !== undefined) {
    if (catalogEntry.outputModality === "image") {
      return "llmImage";
    }
    if (catalogEntry.outputModality === "video") {
      return "llmVideo";
    }
    return "llmText";
  }

  const mediaKind = input.selectedVersion?.media?.kind;
  if (mediaKind === "image") {
    return "llmImage";
  }
  if (mediaKind === "video") {
    return "llmVideo";
  }
  return "llmText";
}
