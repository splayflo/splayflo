import { CAMERA_CONTROLS_OPERATION } from "../constants";
import { FAL_MODELS } from "../falModels";
import { parseModelRef } from "../refs/parseModelRef";
import type { LlmModality, RunVariant } from "../types";
import { pickFalEndpoint } from "./pickFalEndpoint";

/**
 * What a run of `ref` does with the current inputs: the operation, and on fal
 * the endpoint it is submitted to. Other hosts expose one id per model, so
 * they have no endpoint. `undefined` means the run cannot be submitted as
 * wired: an unknown fal model, an image sent to a fal model without an image
 * endpoint, or a camera path sent anywhere but a video model with a camera
 * endpoint and a start image.
 */
export function runVariantFor(
  ref: string,
  outputModality: LlmModality,
  hasImageInput: boolean,
  hasCameraPath = false
): RunVariant | undefined {
  const parsed = parseModelRef(ref);
  if (hasCameraPath) {
    // Camera controls move over a start image, and no host but fal has them.
    if (
      !hasImageInput ||
      outputModality !== "video" ||
      parsed?.host !== "fal"
    ) {
      return;
    }
    const entry = FAL_MODELS.find((model) => model.id === parsed.modelId);
    const endpoint =
      entry === undefined ? undefined : pickFalEndpoint(entry, true, true);
    return endpoint === undefined
      ? undefined
      : { operation: CAMERA_CONTROLS_OPERATION, endpoint: endpoint.id };
  }
  const operation = `${hasImageInput ? "image" : "text"}-to-${outputModality}`;
  if (parsed?.host !== "fal") {
    return { operation };
  }
  const entry = FAL_MODELS.find((model) => model.id === parsed.modelId);
  const endpoint =
    entry === undefined ? undefined : pickFalEndpoint(entry, hasImageInput);
  return endpoint === undefined
    ? undefined
    : { operation, endpoint: endpoint.id };
}
