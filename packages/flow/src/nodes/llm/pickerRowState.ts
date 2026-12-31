import {
  type LlmModality,
  type ModelSummary,
  supportsCameraControls,
} from "@splayflo/models";
import type { ModelRowState } from "@splayflo/uikit";
import { modelRowState } from "./modelRowState";
import { operationUnavailableReason } from "./operationUnavailableReason";

export function pickerRowState(
  model: ModelSummary,
  hasImageInput: boolean,
  expected: LlmModality,
  hasCameraPath = false
): ModelRowState {
  if (model.outputModality !== expected) {
    return {
      disabled: true,
      reason: `This node generates ${expected} only`,
    };
  }
  if (model.operationProjection) {
    const unavailable = operationUnavailableReason(model);
    return unavailable === undefined
      ? { disabled: false }
      : { disabled: true, reason: unavailable };
  }
  // A wired camera path narrows the list to the models that can follow it.
  if (hasCameraPath && !supportsCameraControls(model.capabilities)) {
    return { disabled: true, reason: "No camera controls" };
  }
  return modelRowState(model, hasImageInput);
}
