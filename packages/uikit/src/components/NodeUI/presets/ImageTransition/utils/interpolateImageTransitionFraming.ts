import type { ImageTransitionFraming } from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";

/** Optional image transforms keep their identity when absent from an old scene. */
export function interpolateImageTransitionFraming(
  start: ImageTransitionFraming,
  end: ImageTransitionFraming,
  progress: number
): ImageTransitionFraming {
  if (progress <= 0) {
    return { ...start };
  }
  if (progress >= 1) {
    return { ...end };
  }
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
    zoom: start.zoom + (end.zoom - start.zoom) * progress,
    ...((start.rotation !== undefined || end.rotation !== undefined) && {
      rotation:
        (start.rotation ?? 0) +
        ((end.rotation ?? 0) - (start.rotation ?? 0)) * progress,
    }),
    ...((start.stretchX !== undefined || end.stretchX !== undefined) && {
      stretchX:
        (start.stretchX ?? 1) +
        ((end.stretchX ?? 1) - (start.stretchX ?? 1)) * progress,
    }),
    ...((start.stretchY !== undefined || end.stretchY !== undefined) && {
      stretchY:
        (start.stretchY ?? 1) +
        ((end.stretchY ?? 1) - (start.stretchY ?? 1)) * progress,
    }),
    ...((start.bend !== undefined || end.bend !== undefined) && {
      bend:
        (start.bend ?? 0) + ((end.bend ?? 0) - (start.bend ?? 0)) * progress,
    }),
    ...((start.noise !== undefined || end.noise !== undefined) && {
      noise:
        (start.noise ?? 0) + ((end.noise ?? 0) - (start.noise ?? 0)) * progress,
    }),
  };
}
