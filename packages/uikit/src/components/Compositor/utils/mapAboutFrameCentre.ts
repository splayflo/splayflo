import type {
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";

/** Keeps a point's offset from the frame centre, scaled by the short-edge ratio. */
export function mapAboutFrameCentre(
  point: CompositionPoint,
  from: FrameSize,
  to: FrameSize
): CompositionPoint {
  const factor =
    Math.min(to.width, to.height) / Math.min(from.width, from.height);
  return {
    x: to.width / 2 + (point.x - from.width / 2) * factor,
    y: to.height / 2 + (point.y - from.height / 2) * factor,
  };
}
