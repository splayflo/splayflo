import { DEPTH_CROP_SCALE } from "./constants";
import { depthOffsetAmount } from "./depthOffsetAmount";

/** The crop that keeps the largest shift at `maxStrength` inside the picture, never looser than Depth Preview's. */
export function depthCropFor(maxStrength: number): number {
  return Math.min(DEPTH_CROP_SCALE, 1 - 2 * depthOffsetAmount(maxStrength));
}
