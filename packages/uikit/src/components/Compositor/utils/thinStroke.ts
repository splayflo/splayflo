import {
  COMPOSITION_LIMITS,
  STROKE_TOLERANCE,
} from "@/components/Compositor/constants";
import { simplifyStroke } from "./simplifyStroke";

/** Thins at 1 px; a stroke still over the point limit is thinned again at double the tolerance. */
export function thinStroke(points: readonly number[]): number[] {
  let tolerance = STROKE_TOLERANCE;
  let result = simplifyStroke(points, tolerance);
  while (result.length / 2 > COMPOSITION_LIMITS.strokePoints) {
    tolerance *= 2;
    result = simplifyStroke(points, tolerance);
  }
  return result;
}
