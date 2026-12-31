import type {
  ImageTransitionFraming,
  ImageTransitionShot,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { imageTransitionFramingVelocity } from "./imageTransitionFramingVelocity";

/** Retain a linear image's tangent at the join without changing the tunnel target. */
export function coastImageTransitionFraming(
  frame: ImageTransitionFraming,
  shot: ImageTransitionShot,
  edge: "departure" | "arrival",
  progress: number,
  duration: number,
  baseVelocity: ImageTransitionFraming = { x: 0, y: 0, zoom: 0 }
): ImageTransitionFraming {
  if (shot.easing !== "linear") {
    return frame;
  }
  const q = Math.max(0, Math.min(1, progress));
  if ((edge === "departure" && q === 0) || (edge === "arrival" && q === 1)) {
    return frame;
  }
  const velocity = imageTransitionFramingVelocity(shot);
  const pose = edge === "departure" ? shot.end : shot.start;
  // Position and log-zoom corrections vanish at the seam and shared image pose.
  const tangent =
    duration * (edge === "departure" ? q * (1 - q) ** 2 : -(q ** 2) * (1 - q));
  // Image transforms coast forward to rest at the seam, never returning backward
  // merely because the transition is zooming. Arrival is the matching reverse.
  const carry =
    duration * (edge === "departure" ? q - (q * q) / 2 : (q * q - 1) / 2);
  const zoomCarry = (velocity.zoom / pose.zoom - baseVelocity.zoom) * tangent;
  const logLimit = Math.log(8);
  return {
    ...frame,
    x: frame.x + (velocity.x - baseVelocity.x) * tangent,
    y: frame.y + (velocity.y - baseVelocity.y) * tangent,
    zoom: frame.zoom * Math.exp(logLimit * Math.tanh(zoomCarry / logLimit)),
    ...((frame.rotation !== undefined ||
      (velocity.rotation ?? 0) !== 0 ||
      (baseVelocity.rotation ?? 0) !== 0) && {
      rotation:
        (pose.rotation ?? 0) +
        (velocity.rotation ?? 0) * carry -
        (baseVelocity.rotation ?? 0) * tangent,
    }),
    ...((frame.stretchX !== undefined || (velocity.stretchX ?? 0) !== 0) && {
      stretchX:
        (pose.stretchX ?? 1) *
        Math.exp(
          Math.tanh(((velocity.stretchX ?? 0) * carry) / (pose.stretchX ?? 1))
        ),
    }),
    ...((frame.stretchY !== undefined || (velocity.stretchY ?? 0) !== 0) && {
      stretchY:
        (pose.stretchY ?? 1) *
        Math.exp(
          Math.tanh(((velocity.stretchY ?? 0) * carry) / (pose.stretchY ?? 1))
        ),
    }),
    ...((frame.bend !== undefined || (velocity.bend ?? 0) !== 0) && {
      bend: (pose.bend ?? 0) + Math.tanh((velocity.bend ?? 0) * carry),
    }),
    ...((frame.noise !== undefined || (velocity.noise ?? 0) !== 0) && {
      noise: (pose.noise ?? 0) + Math.tanh((velocity.noise ?? 0) * carry),
    }),
  };
}
