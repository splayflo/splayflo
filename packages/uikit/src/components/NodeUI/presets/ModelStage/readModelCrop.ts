import type { ModelRect } from "./types";

const share = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 1;

/**
 * Reads where a View was cut from its frame (`ModelViewRender.crop`) out of
 * anything: four shares of the frame, inside it and not empty; anything else
 * is null.
 */
export function readModelCrop(value: unknown): ModelRect | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const left = Reflect.get(value, "left");
  const top = Reflect.get(value, "top");
  const width = Reflect.get(value, "width");
  const height = Reflect.get(value, "height");
  if (!(share(left) && share(top) && share(width) && share(height))) {
    return null;
  }
  if (
    width === 0 ||
    height === 0 ||
    left + width > 1 + 1e-6 ||
    top + height > 1 + 1e-6
  ) {
    return null;
  }
  return { left, top, width, height };
}
