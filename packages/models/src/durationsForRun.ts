import type { VideoCapabilities } from "./types";

/**
 * The clip lengths a run may ask for. A run along a camera path uses the
 * camera endpoint, which publishes its own range; a model without one makes no
 * camera clip of any length.
 */
export function durationsForRun(
  video: VideoCapabilities,
  hasCameraPath: boolean
): readonly number[] {
  return hasCameraPath
    ? (video.cameraDurationsSeconds ?? [])
    : video.durationsSeconds;
}
