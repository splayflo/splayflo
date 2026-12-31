import type {
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";

/**
 * The first point of the segment `from` → `to` inside the frame, edges
 * included: `from` itself when it is inside, else where the segment crosses
 * in; `undefined` when it never does. Liang–Barsky clipping against
 * [0, W] × [0, H].
 */
export function segmentEntryPoint(
  from: CompositionPoint,
  to: CompositionPoint,
  frame: FrameSize
): CompositionPoint | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let enter = 0;
  let leave = 1;
  for (const [p, q] of [
    [-dx, from.x],
    [dx, frame.width - from.x],
    [-dy, from.y],
    [dy, frame.height - from.y],
  ] satisfies [number, number][]) {
    if (p === 0) {
      if (q < 0) {
        return undefined;
      }
    } else if (p < 0) {
      enter = Math.max(enter, q / p);
    } else {
      leave = Math.min(leave, q / p);
    }
  }
  return enter <= leave
    ? { x: from.x + enter * dx, y: from.y + enter * dy }
    : undefined;
}
