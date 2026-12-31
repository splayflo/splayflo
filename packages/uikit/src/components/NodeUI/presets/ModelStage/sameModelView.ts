import type { ModelView } from "./types";

/** Far below a turn anyone can see (a thousandth of a degree), far above float noise. */
const SAME_VIEW_EPSILON = 1e-3;

/**
 * Whether two views are the same angle and lens, within the noise the camera's
 * round trip adds (`viewCamera` then `viewOfCamera` returns 29.999999999999996
 * for 30): a press on the live view that turns nothing must write nothing.
 */
export function sameModelView(a: ModelView, b: ModelView): boolean {
  return (
    Math.abs(a.azimuth - b.azimuth) < SAME_VIEW_EPSILON &&
    Math.abs(a.elevation - b.elevation) < SAME_VIEW_EPSILON &&
    Math.abs(a.lens - b.lens) < SAME_VIEW_EPSILON
  );
}
