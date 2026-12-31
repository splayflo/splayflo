import { findModelOutline } from "./findModelOutline";
import type { ModelRect } from "./types";

/**
 * A drawn model cropped to its tight outline (`findModelOutline`) and
 * `margin` pixels around it, scaled so its long side is `longSide` (left at
 * its drawn size when absent), with where the crop sits in the drawing; the
 * rest stays transparent. The View and the live view's last frame are cropped
 * alike, so one can stand in for the other. Null when nothing was drawn.
 */
export function cropModelPicture(
  source: CanvasImageSource,
  size: { width: number; height: number },
  margin: number,
  longSide?: number
): { picture: HTMLCanvasElement; crop: ModelRect } | null {
  const { width: drawnWidth, height: drawnHeight } = size;
  const flat = document.createElement("canvas");
  flat.width = drawnWidth;
  flat.height = drawnHeight;
  const flatContext = flat.getContext("2d", { willReadFrequently: true });
  if (!flatContext) {
    throw new Error("A 2D canvas is not available");
  }
  flatContext.drawImage(source, 0, 0, drawnWidth, drawnHeight);
  const outline = findModelOutline(
    flatContext.getImageData(0, 0, drawnWidth, drawnHeight).data,
    drawnWidth,
    drawnHeight
  );
  if (outline === null) {
    return null;
  }
  const left = Math.max(0, outline.left - margin);
  const top = Math.max(0, outline.top - margin);
  const width = Math.min(drawnWidth, outline.right + margin + 1) - left;
  const height = Math.min(drawnHeight, outline.bottom + margin + 1) - top;
  const scale = longSide === undefined ? 1 : longSide / Math.max(width, height);
  const picture = document.createElement("canvas");
  picture.width = Math.max(1, Math.round(width * scale));
  picture.height = Math.max(1, Math.round(height * scale));
  const context = picture.getContext("2d");
  if (!context) {
    throw new Error("A 2D canvas is not available");
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(
    flat,
    left,
    top,
    width,
    height,
    0,
    0,
    picture.width,
    picture.height
  );
  return { picture, crop: { left, top, width, height } };
}
