import { acceptsImageInput, type ModelCapabilities } from "@splayflo/models";

export type ImageInputMismatch = { modelId: string; message: string };

/**
 * A mismatch is a state the node displays, never an outcome of a run: no
 * request is made, so there is no provider error and no cost.
 */
export function imageInputMismatch(input: {
  modelId: string;
  capabilities: ModelCapabilities | undefined;
  imageCount: number;
}): ImageInputMismatch | null {
  if (input.imageCount === 0 || input.capabilities === undefined) {
    return null;
  }
  if (acceptsImageInput(input.capabilities)) {
    return null;
  }
  return {
    modelId: input.modelId,
    message: `\`${input.modelId}\` takes no image input`,
  };
}
