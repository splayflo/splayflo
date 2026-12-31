import type {
  CompositionMark,
  CompositionPoint,
} from "@/components/Compositor/types";

/** The line a mark is drawn along, from its anchor: an arrow tail to head, a stroke point by point. A box, an ellipse and a text have none. */
export function markPath(
  mark: CompositionMark
): CompositionPoint[] | undefined {
  if (mark.kind === "arrow") {
    return [mark.from, mark.to];
  }
  if (mark.kind === "stroke") {
    const points: CompositionPoint[] = [];
    for (let index = 0; index + 1 < mark.points.length; index += 2) {
      points.push({
        x: mark.points[index] ?? 0,
        y: mark.points[index + 1] ?? 0,
      });
    }
    return points;
  }
  return undefined;
}
