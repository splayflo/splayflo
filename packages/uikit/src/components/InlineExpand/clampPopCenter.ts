/**
 * Moves a pop's center so the box stays `margin` inside the viewport on each
 * axis. On an axis where the box is larger than the viewport less both
 * margins, the box is centered on the viewport.
 */
export function clampPopCenter(
  center: { x: number; y: number },
  size: { w: number; h: number },
  viewport: { w: number; h: number },
  margin: number
): { x: number; y: number } {
  return {
    x: clampAxis(center.x, size.w, viewport.w, margin),
    y: clampAxis(center.y, size.h, viewport.h, margin),
  };
}

function clampAxis(
  at: number,
  length: number,
  room: number,
  margin: number
): number {
  if (length > room - 2 * margin) {
    return room / 2;
  }
  const half = length / 2;
  return Math.min(room - margin - half, Math.max(margin + half, at));
}
