import {
  type ModelCapabilities,
  supportsCameraControls,
} from "@splayflo/models";

export type CameraControlMismatch = { modelId: string; message: string };

/**
 * A camera path wired into a model with no camera controls. Like the image
 * mismatch it is a state the node shows before Run, never a run's outcome.
 */
export function cameraControlMismatch(input: {
  modelId: string;
  capabilities: ModelCapabilities | undefined;
  hasCameraPath: boolean;
}): CameraControlMismatch | null {
  if (!input.hasCameraPath || input.capabilities === undefined) {
    return null;
  }
  if (supportsCameraControls(input.capabilities)) {
    return null;
  }
  return {
    modelId: input.modelId,
    message: `\`${input.modelId}\` has no camera controls`,
  };
}
