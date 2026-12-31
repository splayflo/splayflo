import type { ModelCapabilities, ModelSummary } from "@splayflo/models";

export function capabilitiesForModel(
  modelId: string,
  models: readonly ModelSummary[]
): ModelCapabilities | undefined {
  return models.find((model) => model.id === modelId)?.capabilities;
}
