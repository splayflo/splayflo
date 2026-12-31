import { MODEL_VIEW_LENS_RANGE_MM, MODEL_WHEEL_RATE } from "./constants";

/**
 * The focal length after a wheel turn of `delta` units: scrolling away
 * (positive) widens the lens, scrolling toward you lengthens it, held to the
 * lens range.
 */
export function lensAfterWheel(lens: number, delta: number): number {
  const [low, high] = MODEL_VIEW_LENS_RANGE_MM;
  return Math.min(
    high,
    Math.max(low, lens * Math.exp(delta * MODEL_WHEEL_RATE))
  );
}
