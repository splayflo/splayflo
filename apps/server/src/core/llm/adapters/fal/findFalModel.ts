import { FAL_MODELS, type FalModelEntry } from "@splayflo/models";

export function findFalModel(modelId: string): FalModelEntry | undefined {
  return FAL_MODELS.find((entry) => entry.id === modelId);
}
