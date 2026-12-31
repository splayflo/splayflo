import { isWireRecord } from "./isWireRecord";
import type { SegmentationGuidance } from "./operationSubmission";

/** Shape and application caps only; source bounds are checked at admission. */
export function isSegmentationGuidance(
  value: unknown
): value is SegmentationGuidance {
  if (
    !(
      isWireRecord(value, ["points", "boxes"]) &&
      Array.isArray(value.points) &&
      Array.isArray(value.boxes)
    )
  ) {
    return false;
  }
  const integer = (n: unknown): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  return (
    value.points.length <= 512 &&
    value.boxes.length <= 32 &&
    value.points.length + value.boxes.length > 0 &&
    value.points.every(
      (p: unknown) =>
        isWireRecord(p, ["x", "y", "label", "objectId"]) &&
        integer(p.x) &&
        integer(p.y) &&
        (p.label === 0 || p.label === 1) &&
        integer(p.objectId) &&
        p.objectId < 32
    ) &&
    value.boxes.every(
      (b: unknown) =>
        isWireRecord(b, ["xMin", "yMin", "xMax", "yMax", "objectId"]) &&
        integer(b.xMin) &&
        integer(b.yMin) &&
        integer(b.xMax) &&
        integer(b.yMax) &&
        b.xMax > b.xMin &&
        b.yMax > b.yMin &&
        integer(b.objectId) &&
        b.objectId < 32
    )
  );
}
