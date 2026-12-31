import { BOTTOM, CENTER, LEFT, START, TOP } from "./constants";
import type { ActionRect } from "./pointActionPosition";

type Side = "top" | "bottom" | "left" | "right";
type Align = "center" | "start" | "end";
type Size = { width: number; height: number };
export const NOTE_GAP = 4;
export const NOTE_INSET = 8;

/** Choose the closest clear side of the visible label, keeping the other controls tappable. */
export function notePlacement(
  target: ActionRect,
  face: ActionRect,
  blockers: readonly ActionRect[],
  panel: Size,
  viewport: Size
): { side: Side; align: Align; sideOffset: number } {
  const sides = ["top", "bottom", "left", "right"] satisfies Side[];
  const apron = (side: Side) => Math.abs(face[side] - target[side]);
  let best: { side: Side; align: Align; sideOffset: number } = {
    side: "top",
    align: "center",
    sideOffset: NOTE_GAP,
  };
  let bestOverlap = Number.POSITIVE_INFINITY;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const side of sides.sort((a, b) => apron(a) - apron(b))) {
    const vertical = side === TOP || side === BOTTOM;
    const near = vertical ? target.left : target.top;
    const far = vertical ? target.right : target.bottom;
    const extent = vertical ? panel.width : panel.height;
    const limit = vertical ? viewport.width : viewport.height;
    for (const align of ["center", "start", "end"] satisfies Align[]) {
      const along =
        align === CENTER
          ? (near + far - extent) / 2
          : align === START
            ? near
            : far - extent;
      const shifted = Math.max(
        NOTE_INSET,
        Math.min(limit - NOTE_INSET - extent, along)
      );
      // A wide editor may need to clear a neighboring marker along its dock.
      // Round outward because the popover positions on whole screen pixels.
      const offsets = [
        NOTE_GAP,
        ...blockers.map((blocker) =>
          side === TOP
            ? target.top - Math.floor(blocker.top)
            : side === BOTTOM
              ? Math.ceil(blocker.bottom) - target.bottom
              : side === LEFT
                ? target.left - Math.floor(blocker.left)
                : Math.ceil(blocker.right) - target.right
        ),
      ].filter((offset) => offset >= NOTE_GAP);
      for (const sideOffset of offsets) {
        const x = vertical
          ? shifted
          : side === LEFT
            ? target.left - sideOffset - panel.width
            : target.right + sideOffset;
        const y = vertical
          ? side === TOP
            ? target.top - sideOffset - panel.height
            : target.bottom + sideOffset
          : shifted;
        if (
          x < NOTE_INSET ||
          y < NOTE_INSET ||
          x + panel.width > viewport.width - NOTE_INSET ||
          y + panel.height > viewport.height - NOTE_INSET
        ) {
          continue;
        }
        const overlap = blockers.reduce(
          (sum, b) =>
            sum +
            Math.max(
              0,
              Math.min(x + panel.width, b.right) - Math.max(x, b.left)
            ) *
              Math.max(
                0,
                Math.min(y + panel.height, b.bottom) - Math.max(y, b.top)
              ),
          0
        );
        const distance = Math.hypot(
          Math.max(0, x - face.right, face.left - x - panel.width),
          Math.max(0, y - face.bottom, face.top - y - panel.height)
        );
        if (
          overlap < bestOverlap ||
          (overlap === bestOverlap && distance < bestDistance)
        ) {
          bestOverlap = overlap;
          bestDistance = distance;
          best = { side, align, sideOffset };
        }
      }
    }
  }
  return best;
}
