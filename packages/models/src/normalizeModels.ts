import { normalizeModel } from "./normalizeModel";
import type { ModelSummary } from "./types";

export function normalizeModels(raw: readonly unknown[]): ModelSummary[] {
  const models: ModelSummary[] = [];
  for (const entry of raw) {
    const model = normalizeModel(entry);
    if (model !== undefined) {
      models.push(model);
    }
  }
  return models;
}
