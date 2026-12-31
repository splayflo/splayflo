import { CURATED_MODEL_IDS, CURATED_PROVIDERS } from "../constants";
import type { ModelSummary } from "../types";

/**
 * Whether a row is recommended: image and video by model id, other modalities
 * by vendor. A recommendation never implies the row is approved to run.
 */
export function isCuratedProvider(model: ModelSummary): boolean {
  const curatedIds = CURATED_MODEL_IDS[model.outputModality];
  if (curatedIds) {
    return curatedIds.includes(model.id);
  }
  return CURATED_PROVIDERS.includes(model.provider);
}
