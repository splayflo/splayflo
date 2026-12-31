import {
  type CameraPath,
  durationsForRun,
  type ModelCapabilities,
} from "@splayflo/models";

/**
 * Why a wired camera path cannot run as wired, or `null`: a path fal would
 * not take, a clip length the model does not make, or no start image. Whether
 * the model has camera controls at all is `cameraControlMismatch`'s to say.
 *
 * `imageWired` counts image wires, not resolved images: an image generator
 * that has not run yet still counts, because a cascade runs it first, and the
 * run itself refuses a camera path that arrives without an image.
 */
export function cameraPathNotice(input: {
  modelId: string;
  capabilities: ModelCapabilities | undefined;
  path: CameraPath | undefined;
  imageWired: boolean;
}): string | null {
  if (input.path === undefined) {
    return "The wired camera path is not one fal would take.";
  }
  const video = input.capabilities?.video;
  if (
    video?.settings.includes("duration") === true &&
    !durationsForRun(video, true).includes(input.path.duration)
  ) {
    return `\`${input.modelId}\` makes no ${input.path.duration}s clips. Change the camera path's duration.`;
  }
  if (!input.imageWired) {
    return "Camera controls move over a start image. Wire one into Inputs.";
  }
  return null;
}
