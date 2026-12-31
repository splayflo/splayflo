import type { CompositionMark } from "@/components/Compositor/types";

export function translateMark(
  mark: CompositionMark,
  dx: number,
  dy: number
): CompositionMark {
  switch (mark.kind) {
    case "arrow":
      return {
        ...mark,
        from: { x: mark.from.x + dx, y: mark.from.y + dy },
        to: { x: mark.to.x + dx, y: mark.to.y + dy },
      };
    case "stroke":
      return {
        ...mark,
        points: mark.points.map((value, index) =>
          index % 2 === 0 ? value + dx : value + dy
        ),
      };
    default:
      return { ...mark, x: mark.x + dx, y: mark.y + dy };
  }
}
