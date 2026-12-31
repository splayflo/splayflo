import type {
  CompositionMark,
  CompositionPoint,
  MarkPatch,
} from "@/components/Compositor/types";

type TransformedNode = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  /** The node's own transform; maps a point from its local space to its parent's. */
  mapPoint: (point: CompositionPoint) => CompositionPoint;
};

export function markTransformPatch(
  mark: CompositionMark,
  node: TransformedNode
): MarkPatch | undefined {
  switch (mark.kind) {
    case "rect":
    case "ellipse":
      return {
        x: node.x,
        y: node.y,
        rotation: node.rotation,
        width: mark.width * Math.abs(node.scaleX),
        height: mark.height * Math.abs(node.scaleY),
      };
    case "text":
      return { x: node.x, y: node.y, rotation: node.rotation };
    case "stroke": {
      const points: number[] = [];
      for (let index = 0; index + 1 < mark.points.length; index += 2) {
        const mapped = node.mapPoint({
          x: mark.points[index] ?? 0,
          y: mark.points[index + 1] ?? 0,
        });
        points.push(mapped.x, mapped.y);
      }
      return { points };
    }
    default:
      return undefined;
  }
}
