import type { ModelFilterState, ModelSummary } from "../types";
import { matchesFilters } from "./matchesFilters";

export function filterModels(
  models: readonly ModelSummary[],
  filters: ModelFilterState,
  selectedId?: string
): ModelSummary[] {
  return models.filter(
    (model) => model.id === selectedId || matchesFilters(model, filters)
  );
}
