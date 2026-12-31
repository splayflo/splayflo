import type { FrameSize, PositionBox } from "@/components/Compositor/types";

/** The smallest move that puts a box edge or centre on a frame edge or centre line. */
export function snapOffset(
  box: PositionBox,
  frame: FrameSize,
  threshold: number
): { dx: number; dy: number } {
  const nearest = (edges: number[], targets: number[]) => {
    let best: number | undefined;
    for (const edge of edges) {
      for (const target of targets) {
        const delta = target - edge;
        if (
          Math.abs(delta) <= threshold &&
          (best === undefined || Math.abs(delta) < Math.abs(best))
        ) {
          best = delta;
        }
      }
    }
    return best ?? 0;
  };
  return {
    dx: nearest(
      [box.minX, (box.minX + box.maxX) / 2, box.maxX],
      [0, frame.width / 2, frame.width]
    ),
    dy: nearest(
      [box.minY, (box.minY + box.maxY) / 2, box.maxY],
      [0, frame.height / 2, frame.height]
    ),
  };
}
