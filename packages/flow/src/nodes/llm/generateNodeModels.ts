import { contractNodeKind, type ModelSummary } from "@splayflo/models";

/** The models a Generate node offers: every row no node of its own runs. */
export function generateNodeModels(
  models: readonly ModelSummary[]
): readonly ModelSummary[] {
  return models.filter((model) => contractNodeKind(model.id) === undefined);
}
