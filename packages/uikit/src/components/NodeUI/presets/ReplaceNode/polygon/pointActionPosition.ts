import type { Point } from "@/components/NodeUI/presets/ReplaceNode/types";
export type ActionRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
/** Keep the hit target inside the image and clear of comment bubbles and image controls. */
export function pointActionPosition(
  point: Point,
  bounds: ActionRect,
  blockers: readonly ActionRect[],
  scale: number,
  coarse: boolean
): Point {
  const offset = (coarse ? 32 : 18) / scale,
    half = (coarse ? 22 : 10) / scale,
    pad = 2 / scale;
  const candidates = [
    { x: point.x + offset, y: point.y - offset },
    { x: point.x + offset, y: point.y + offset },
    { x: point.x - offset, y: point.y - offset },
    { x: point.x - offset, y: point.y + offset },
    { x: point.x + offset * 2, y: point.y },
    { x: point.x - offset * 2, y: point.y },
    { x: point.x, y: point.y + offset * 2 },
    { x: point.x, y: point.y - offset * 2 },
  ];
  const inside = (p: Point) =>
    p.x - half >= bounds.left &&
    p.x + half <= bounds.right &&
    p.y - half >= bounds.top &&
    p.y + half <= bounds.bottom;
  const clear = (p: Point) =>
    blockers.every(
      (r) =>
        p.x + half + pad <= r.left ||
        p.x - half - pad >= r.right ||
        p.y + half + pad <= r.top ||
        p.y - half - pad >= r.bottom
    );
  return (
    candidates.find((p) => inside(p) && clear(p)) ??
    candidates.find(inside) ?? {
      x: Math.max(bounds.left + half, Math.min(bounds.right - half, point.x)),
      y: Math.max(bounds.top + half, Math.min(bounds.bottom - half, point.y)),
    }
  );
}
