import type {
  CompositionMark,
  CompositionPoint,
} from "@/components/Compositor/types";
import { rotatePoint } from "./rotatePoint";

export function markAnchor(mark: CompositionMark): CompositionPoint {
  switch (mark.kind) {
    case "arrow":
      return mark.from;
    case "stroke":
      return { x: mark.points[0] ?? 0, y: mark.points[1] ?? 0 };
    case "rect":
    case "ellipse": {
      const corner = rotatePoint(
        { x: -mark.width / 2, y: -mark.height / 2 },
        mark.rotation
      );
      return { x: mark.x + corner.x, y: mark.y + corner.y };
    }
    default:
      return { x: mark.x, y: mark.y };
  }
}
