import type { ModelPictureFrame, ModelRect } from "./types";

/**
 * Where a picture's model will stand in a live canvas of a given size, in its
 * pixels. The live camera fits the model's bounding sphere to the frame's
 * tighter side whatever its shape (`viewCamera`), so the frame the picture
 * was drawn in maps onto the canvas with its shorter side on the canvas's
 * shorter side, centered; the picture's cut lands where it was in that frame.
 * Exact while both are at least as wide as tall (the View is square, the live
 * view wider than tall); close otherwise.
 */
export function modelInCanvas(
  frame: ModelPictureFrame,
  canvas: { width: number; height: number }
): ModelRect {
  const frameWidth = frame.aspect;
  const frameHeight = 1;
  const scale =
    Math.min(canvas.width, canvas.height) / Math.min(frameWidth, frameHeight);
  const left = (canvas.width - frameWidth * scale) / 2;
  const top = (canvas.height - frameHeight * scale) / 2;
  return {
    left: left + frame.crop.left * frameWidth * scale,
    top: top + frame.crop.top * frameHeight * scale,
    width: frame.crop.width * frameWidth * scale,
    height: frame.crop.height * frameHeight * scale,
  };
}
