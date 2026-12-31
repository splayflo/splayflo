import {
  CROP_EDGE_TOLERANCE,
  MIN_CROP_FRACTION,
} from "@/components/Compositor/constants";
import type { CropRect } from "@/components/Compositor/types";

/**
 * A crop being resized, kept on the source, in source fractions. `previous`
 * is the crop before this step of the drag, `next` the one the handle asks
 * for. Per axis: an edge that moved stops at the source's edge and at the
 * minimum short of the edge that stayed; one dragged past the edge that
 * stayed stops at the minimum on its own side, so the box never turns over;
 * when both moved (Alt scales about the centre) the size stays within the
 * source and the box is pulled inside.
 */
export function clampCropResize(previous: CropRect, next: CropRect): CropRect {
  const near = (a: number, b: number) => Math.abs(a - b) <= CROP_EDGE_TOLERANCE;
  const axis = (
    p0: number,
    p1: number,
    n0: number,
    n1: number
  ): [number, number] => {
    const lowStayed = near(n0, p0);
    const highStayed = near(n1, p1);
    if (lowStayed && highStayed) {
      return [n0, n1];
    }
    if (lowStayed) {
      return [p0, Math.min(1, Math.max(p0 + MIN_CROP_FRACTION, n1))];
    }
    if (highStayed) {
      return [Math.max(0, Math.min(p1 - MIN_CROP_FRACTION, n0)), p1];
    }
    if (near(n0, p1)) {
      return [p1 - MIN_CROP_FRACTION, p1];
    }
    if (near(n1, p0)) {
      return [p0, p0 + MIN_CROP_FRACTION];
    }
    const size = Math.min(1, Math.max(MIN_CROP_FRACTION, n1 - n0));
    const start = Math.min(1 - size, Math.max(0, n0));
    return [start, start + size];
  };
  const [x0, x1] = axis(
    previous.x,
    previous.x + previous.width,
    next.x,
    next.x + next.width
  );
  const [y0, y1] = axis(
    previous.y,
    previous.y + previous.height,
    next.y,
    next.y + next.height
  );
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
