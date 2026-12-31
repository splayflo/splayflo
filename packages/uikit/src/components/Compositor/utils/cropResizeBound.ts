import { CROP_EDGE_TOLERANCE } from "@/components/Compositor/constants";
import type {
  CompositionPoint,
  CropBox,
  CropRect,
  CropSpace,
} from "@/components/Compositor/types";
import { clampCropResize } from "./clampCropResize";
import { cropBoxCorners } from "./cropBoxCorners";

/**
 * Konva's `boundBoxFunc` for the crop Transformer: both boxes are absolute,
 * the overlay group may be turned and flipped. The boxes are read back as
 * crops in source fractions, the new one is kept on the source, and when that
 * changed it the box is rebuilt with the old box's corner order, so its
 * origin stays at the same corner of the crop and the box never turns over.
 */
export function cropResizeBound(
  oldBox: CropBox,
  newBox: CropBox,
  space: CropSpace
): CropBox {
  const { width, height } = space.source;
  const cropOf = (corners: readonly CompositionPoint[]): CropRect => {
    const locals = corners.map((corner) => space.toLocal(corner));
    const xs = locals.map((point) => point.x / width);
    const ys = locals.map((point) => point.y / height);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  };
  const oldCorners = cropBoxCorners(oldBox);
  const previous = cropOf(oldCorners);
  const next = cropOf(cropBoxCorners(newBox));
  const kept = clampCropResize(previous, next);
  const same = (a: number, b: number) => Math.abs(a - b) <= CROP_EDGE_TOLERANCE;
  if (
    same(kept.x, next.x) &&
    same(kept.y, next.y) &&
    same(kept.width, next.width) &&
    same(kept.height, next.height)
  ) {
    return newBox;
  }
  // Each of the old box's corners moves to the same corner of the kept crop.
  const placed = (corner: CompositionPoint) => {
    const local = space.toLocal(corner);
    const atLowX =
      Math.abs(local.x / width - previous.x) <=
      Math.abs(local.x / width - (previous.x + previous.width));
    const atLowY =
      Math.abs(local.y / height - previous.y) <=
      Math.abs(local.y / height - (previous.y + previous.height));
    return space.toAbsolute({
      x: (atLowX ? kept.x : kept.x + kept.width) * width,
      y: (atLowY ? kept.y : kept.y + kept.height) * height,
    });
  };
  const [origin, alongWidth, , alongHeight] = oldCorners;
  const start = placed(origin);
  const widthEnd = placed(alongWidth);
  const heightEnd = placed(alongHeight);
  return {
    x: start.x,
    y: start.y,
    width: Math.hypot(widthEnd.x - start.x, widthEnd.y - start.y),
    height: Math.hypot(heightEnd.x - start.x, heightEnd.y - start.y),
    rotation: oldBox.rotation,
  };
}
