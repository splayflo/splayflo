import { FOUR_K_PIXELS } from "./constants";

/** The largest ratio that keeps the output within fal's 4K pixel count. */
export function maxScaleRatio(
  width: number,
  height: number,
  ceiling: number
): number {
  return Math.min(ceiling, Math.sqrt(FOUR_K_PIXELS / (width * height)));
}
