import { acceptsImageInput, type ModelSummary } from "@splayflo/models";
import type { ModelRowState } from "@splayflo/uikit";

const ENABLED: ModelRowState = { disabled: false };

/**
 * The picker is where capability gates. The wire stays legal; the model list
 * narrows to the ones that can honour it.
 */
export function modelRowState(
  model: ModelSummary,
  hasImageInput: boolean
): ModelRowState {
  if (!hasImageInput || acceptsImageInput(model.capabilities)) {
    return ENABLED;
  }
  return {
    disabled: true,
    reason: "No image input",
    source: model.capabilities.imageInputSource,
  };
}
