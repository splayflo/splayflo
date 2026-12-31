import type { StageSize } from "./types";

/**
 * The largest frame with the image's ratio that fits inside `box`, in whole
 * CSS pixels. Rounded down, so the frame never spills past the box.
 */
export function fitStageFrame(image: StageSize, box: StageSize): StageSize {
  if (
    [image.width, image.height, box.width, box.height].some(
      (value) => !Number.isFinite(value) || value <= 0
    )
  ) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(box.width / image.width, box.height / image.height);
  return {
    width: Math.min(box.width, Math.floor(image.width * scale)),
    height: Math.min(box.height, Math.floor(image.height * scale)),
  };
}
