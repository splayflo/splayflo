import type { CropRect } from "@/components/Compositor/types";
import { isInRange } from "./isInRange";
import { isRecord } from "./isRecord";

export function readCropRect(value: unknown): CropRect | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { x, y, width, height } = value;
  if (
    !(
      isInRange(x, 0, 1) &&
      isInRange(y, 0, 1) &&
      isInRange(width, 0, 1) &&
      isInRange(height, 0, 1)
    )
  ) {
    return undefined;
  }
  if (width <= 0 || height <= 0 || x + width > 1 || y + height > 1) {
    return undefined;
  }
  return { x, y, width, height };
}
