import type {
  ImageTransitionFraming,
  ImageTransitionImageCoverage,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { imageTransitionRotationFootprint } from "./imageTransitionRotationFootprint";

/** Cover rotation by extending zoom around the authored center, not moving it. */
export function coverImageTransitionFraming(
  frame: ImageTransitionFraming,
  fit: { x: number; y: number },
  aspect: number,
  turn: number,
  padding = 0,
  coverage?: ImageTransitionImageCoverage
): ImageTransitionFraming {
  const stretchX = Math.max(
    0.125,
    coverage?.stretchMinX ?? frame.stretchX ?? 1
  );
  const stretchY = Math.max(
    0.125,
    coverage?.stretchMinY ?? frame.stretchY ?? 1
  );
  const fitX = fit.x / stretchX,
    fitY = fit.y / stretchY;
  const zoom = Math.max(frame.zoom, fitX, fitY);
  const halfX = Math.min(0.5, fitX / (2 * zoom)),
    halfY = Math.min(0.5, fitY / (2 * zoom));
  const x = Math.max(halfX, Math.min(1 - halfX, frame.x));
  const y = Math.max(halfY, Math.min(1 - halfY, frame.y));
  const effectTurn = turn - (frame.rotation ?? 0);
  const footprint = imageTransitionRotationFootprint(
    coverage ? Math.min(coverage.rotationMin + effectTurn, turn) : turn,
    coverage ? Math.max(coverage.rotationMax + effectTurn, turn) : turn,
    aspect
  );
  const width = footprint.x * fitX * (1 + padding);
  const height = footprint.y * fitY * (1 + padding);
  return {
    ...frame,
    x,
    y,
    zoom: Math.max(
      zoom,
      width / (2 * Math.min(x, 1 - x)),
      height / (2 * Math.min(y, 1 - y))
    ),
  };
}
