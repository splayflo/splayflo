import type { LlmModality, ModelSummary } from "@splayflo/models";

export function modalityForModel(
  modelId: string,
  models: readonly ModelSummary[]
): LlmModality | undefined {
  return models.find((model) => model.id === modelId)?.outputModality;
}
