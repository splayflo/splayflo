import type { FrameSize, PositionBox } from "@/components/Compositor/types";

/**
 * Whether some of the box is inside the frame. Along each axis where the box
 * has length, the overlap must have length too, so a box only touching the
 * frame's edge is outside. Along an axis where it has none (a horizontal or
 * vertical arrow or stroke, a text's point), the coordinate may lie on the
 * edge.
 */
export function boxOverlapsFrame(box: PositionBox, frame: FrameSize): boolean {
  const inside = (min: number, max: number, size: number) =>
    max > min ? max > 0 && min < size : min >= 0 && min <= size;
  return (
    inside(box.minX, box.maxX, frame.width) &&
    inside(box.minY, box.maxY, frame.height)
  );
}
