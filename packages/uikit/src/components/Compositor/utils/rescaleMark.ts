import type { CompositionMark, FrameSize } from "@/components/Compositor/types";
import { mapAboutFrameCentre } from "./mapAboutFrameCentre";

export function rescaleMark(
  mark: CompositionMark,
  from: FrameSize,
  to: FrameSize
): CompositionMark {
  const factor =
    Math.min(to.width, to.height) / Math.min(from.width, from.height);
  switch (mark.kind) {
    case "arrow":
      return {
        ...mark,
        from: mapAboutFrameCentre(mark.from, from, to),
        to: mapAboutFrameCentre(mark.to, from, to),
      };
    case "stroke": {
      const points: number[] = [];
      for (let index = 0; index + 1 < mark.points.length; index += 2) {
        const mapped = mapAboutFrameCentre(
          { x: mark.points[index] ?? 0, y: mark.points[index + 1] ?? 0 },
          from,
          to
        );
        points.push(mapped.x, mapped.y);
      }
      return { ...mark, points };
    }
    case "rect":
    case "ellipse":
      return {
        ...mark,
        ...mapAboutFrameCentre(mark, from, to),
        width: mark.width * factor,
        height: mark.height * factor,
      };
    default:
      return { ...mark, ...mapAboutFrameCentre(mark, from, to) };
  }
}
