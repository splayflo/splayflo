import type {
  CompositionPoint,
  CropSpace,
} from "@/components/Compositor/types";
import { clampCrop } from "./clampCrop";

/**
 * Where a dragged crop box may go. Konva hands `dragBoundFunc` the box's
 * proposed absolute position (its top-left in source pixels, through the
 * overlay group's transform); the box keeps its `size` (source pixels) and
 * is pulled back onto the source.
 */
export function cropMoveBound(
  position: CompositionPoint,
  size: { width: number; height: number },
  space: CropSpace
): CompositionPoint {
  const { width, height } = space.source;
  const local = space.toLocal(position);
  const kept = clampCrop({
    x: local.x / width,
    y: local.y / height,
    width: size.width / width,
    height: size.height / height,
  });
  return space.toAbsolute({ x: kept.x * width, y: kept.y * height });
}
