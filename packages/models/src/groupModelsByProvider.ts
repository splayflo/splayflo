import type { ModelSummary } from "./types";

export type ModelProviderGroup = {
  provider: string;
  models: ModelSummary[];
};

export function groupModelsByProvider(
  models: readonly ModelSummary[]
): ModelProviderGroup[] {
  const byProvider = new Map<string, ModelSummary[]>();
  for (const model of models) {
    const grouped = byProvider.get(model.provider);
    if (grouped === undefined) {
      byProvider.set(model.provider, [model]);
    } else {
      grouped.push(model);
    }
  }
  return [...byProvider.entries()]
    .map(([provider, grouped]) => ({ provider, models: grouped }))
    .sort((left, right) => left.provider.localeCompare(right.provider));
}
