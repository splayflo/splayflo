import type { ModelFilterState, ModelSummary } from "../types";
import { hasApprovedImageInput } from "./hasApprovedImageInput";
import { isCuratedProvider } from "./isCuratedProvider";
import { matchesSearch } from "./matchesSearch";

export function matchesFilters(
  model: ModelSummary,
  filters: ModelFilterState
): boolean {
  if (filters.hiddenHosts.includes(model.host)) {
    return false;
  }
  if (filters.recommendedOnly && !isCuratedProvider(model)) {
    return false;
  }
  if (filters.imageInput && !hasApprovedImageInput(model)) {
    return false;
  }
  if (filters.reasoning && !model.supportsReasoning) {
    return false;
  }
  return matchesSearch(model, filters.search);
}
