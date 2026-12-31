import type { CompositionPoint, CropBox } from "@/components/Compositor/types";

/**
 * A Transformer box's corners in absolute pixels, as Konva reads a box
 * (`translate(x, y) · rotate(rotation) · scale(width, height)` of the unit
 * square): its origin, the corner along its width, the far corner, the
 * corner along its height.
 */
export function cropBoxCorners(
  box: CropBox
): [CompositionPoint, CompositionPoint, CompositionPoint, CompositionPoint] {
  const cos = Math.cos(box.rotation);
  const sin = Math.sin(box.rotation);
  const along = { x: box.width * cos, y: box.width * sin };
  const across = { x: -box.height * sin, y: box.height * cos };
  return [
    { x: box.x, y: box.y },
    { x: box.x + along.x, y: box.y + along.y },
    { x: box.x + along.x + across.x, y: box.y + along.y + across.y },
    { x: box.x + across.x, y: box.y + across.y },
  ];
}
