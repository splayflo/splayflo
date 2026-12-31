import type {
  ImageTransitionFraming,
  ImageTransitionShot,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";

/** Smooth and Punch settle at their endpoints; Even retains the image's velocity. */
export function imageTransitionFramingVelocity(
  shot: ImageTransitionShot
): ImageTransitionFraming {
  const duration =
    shot.easing === "linear" ? shot.hold : Number.POSITIVE_INFINITY;
  return {
    x: (shot.end.x - shot.start.x) / duration,
    y: (shot.end.y - shot.start.y) / duration,
    zoom: (shot.end.zoom - shot.start.zoom) / duration,
    rotation:
      ((shot.end.rotation ?? 0) - (shot.start.rotation ?? 0)) / duration,
    stretchX:
      ((shot.end.stretchX ?? 1) - (shot.start.stretchX ?? 1)) / duration,
    stretchY:
      ((shot.end.stretchY ?? 1) - (shot.start.stretchY ?? 1)) / duration,
    bend: ((shot.end.bend ?? 0) - (shot.start.bend ?? 0)) / duration,
    noise: ((shot.end.noise ?? 0) - (shot.start.noise ?? 0)) / duration,
  };
}
