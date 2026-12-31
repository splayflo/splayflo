import type { CompositionLayerSettings } from "@/components/Compositor/types";
import { isFiniteNumber } from "./isFiniteNumber";
import { isInRange } from "./isInRange";
import { isRecord } from "./isRecord";
import { readCropRect } from "./readCropRect";

export function readCompositionLayerSettings(
  value: unknown
): CompositionLayerSettings | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const {
    x,
    y,
    width,
    rotation,
    flipX,
    flipY,
    opacity,
    brightness,
    contrast,
    saturation,
    hidden,
  } = value;
  const crop = readCropRect(value.crop);
  if (
    !(
      isFiniteNumber(x) &&
      isFiniteNumber(y) &&
      isFiniteNumber(width) &&
      width > 0 &&
      isFiniteNumber(rotation) &&
      isInRange(opacity, 0, 1) &&
      isInRange(brightness, -1, 1) &&
      isInRange(contrast, -1, 1) &&
      isInRange(saturation, -1, 1) &&
      typeof flipX === "boolean" &&
      typeof flipY === "boolean" &&
      typeof hidden === "boolean" &&
      crop
    )
  ) {
    return undefined;
  }
  return {
    x,
    y,
    width,
    rotation,
    flipX,
    flipY,
    opacity,
    crop,
    brightness,
    contrast,
    saturation,
    hidden,
  };
}
