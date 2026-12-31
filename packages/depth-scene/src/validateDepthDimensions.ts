import { depthAspectsMatch } from "./depthAspectsMatch";

export function validateDepthDimensions(
  width: number,
  height: number,
  depthWidth: number,
  depthHeight: number
): void {
  if (
    [width, height, depthWidth, depthHeight].some(
      (value) => !Number.isFinite(value) || value <= 0
    )
  ) {
    throw new Error("Image dimensions must be positive.");
  }
  if (!depthAspectsMatch(width, height, depthWidth, depthHeight)) {
    throw new Error(
      "Original and depth must have the same aspect ratio and crop."
    );
  }
}
