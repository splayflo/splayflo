import { depthCropFor } from "./depthCropFor";
import { depthOffsetAmount } from "./depthOffsetAmount";
import type { DepthFeel, SceneLayout, SceneMix } from "./types";

/** Pixels the room has panned and pixels the nearest layer has moved against the farthest, sideways. */
export function sceneTravel(
  mix: SceneMix,
  layout: SceneLayout,
  feel: DepthFeel
): { roomPx: number; nearAgainstFarPx: number } {
  return {
    roomPx: mix.pan * layout.spareX,
    nearAgainstFarPx:
      (mix.px * depthOffsetAmount(feel.depth) * layout.width) /
      depthCropFor(feel.depth),
  };
}
