import { REGION_MIN_SIZE } from "./constants";
import type { Region } from "./types";

/** Move or resize from the gesture's original geometry, constrained to the image. */
export function transformRegion(
  region: Region,
  delta: { x: number; y: number },
  image: { width: number; height: number },
  corner?: { x: number; y: number }
): Region {
  if (!corner) {
    return {
      ...region,
      x: Math.max(0, Math.min(image.width - region.width, region.x + delta.x)),
      y: Math.max(
        0,
        Math.min(image.height - region.height, region.y + delta.y)
      ),
    };
  }
  const minWidth = Math.min(REGION_MIN_SIZE, image.width);
  const minHeight = Math.min(REGION_MIN_SIZE, image.height);
  const left =
    corner.x === 0
      ? Math.max(
          0,
          Math.min(region.x + region.width - minWidth, region.x + delta.x)
        )
      : region.x;
  const right =
    corner.x === 1
      ? Math.min(
          image.width,
          Math.max(region.x + minWidth, region.x + region.width + delta.x)
        )
      : region.x + region.width;
  const top =
    corner.y === 0
      ? Math.max(
          0,
          Math.min(region.y + region.height - minHeight, region.y + delta.y)
        )
      : region.y;
  const bottom =
    corner.y === 1
      ? Math.min(
          image.height,
          Math.max(region.y + minHeight, region.y + region.height + delta.y)
        )
      : region.y + region.height;
  return {
    ...region,
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}
