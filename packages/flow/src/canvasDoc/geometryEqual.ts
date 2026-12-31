import { isRecord } from "@/utils/isRecord";
import { GEOMETRY_EPSILON } from "./canvasDocLayout";

/** Equality for `position`, `width` and `height`, within `GEOMETRY_EPSILON`. */
export function geometryEqual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) < GEOMETRY_EPSILON;
  }
  if (isRecord(a) && isRecord(b)) {
    return geometryEqual(a.x, b.x) && geometryEqual(a.y, b.y);
  }
  return a === b;
}
