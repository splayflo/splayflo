import type {
  CompositionMark,
  PositionBox,
} from "@/components/Compositor/types";
import { rotatePoint } from "./rotatePoint";

const CORNER_SIGNS = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];

export function markPositionBox(mark: CompositionMark): PositionBox {
  switch (mark.kind) {
    case "arrow":
      return {
        minX: Math.min(mark.from.x, mark.to.x),
        minY: Math.min(mark.from.y, mark.to.y),
        maxX: Math.max(mark.from.x, mark.to.x),
        maxY: Math.max(mark.from.y, mark.to.y),
      };
    case "stroke": {
      const xs = mark.points.filter((_, index) => index % 2 === 0);
      const ys = mark.points.filter((_, index) => index % 2 === 1);
      return {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
    }
    case "rect":
    case "ellipse": {
      const corners = CORNER_SIGNS.map((sign) => {
        const turned = rotatePoint(
          { x: (sign.x * mark.width) / 2, y: (sign.y * mark.height) / 2 },
          mark.rotation
        );
        return { x: mark.x + turned.x, y: mark.y + turned.y };
      });
      return {
        minX: Math.min(...corners.map((corner) => corner.x)),
        minY: Math.min(...corners.map((corner) => corner.y)),
        maxX: Math.max(...corners.map((corner) => corner.x)),
        maxY: Math.max(...corners.map((corner) => corner.y)),
      };
    }
    default:
      return { minX: mark.x, minY: mark.y, maxX: mark.x, maxY: mark.y };
  }
}
