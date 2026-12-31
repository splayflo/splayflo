import { AIM_LIMIT } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { FrameView } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Just inside straight sideways: the tangent is huge but finite, and has the right sign. */
const MAX_DEGREES = 89.9;

const clampDegrees = (degrees: number) =>
  Math.max(-MAX_DEGREES, Math.min(MAX_DEGREES, degrees));

const limit = (value: number) =>
  Number.isFinite(value) ? Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, value)) : 0;

/**
 * The aim for a pan and tilt typed in degrees (`cameraDegrees` run backward).
 * Straight sideways has no aim, so degrees are held just inside it first and
 * a turn that large ends at `AIM_LIMIT` on the side it points to (pan 120°
 * points the way pan 60° does, only farther); a value that is not a number
 * points straight ahead.
 */
export function aimFromDegrees(
  degrees: { pan: number; tilt: number },
  view: FrameView
): { aimX: number; aimY: number } {
  const { painting, focal } = view;
  const toRadians = Math.PI / 180;
  return {
    aimX: limit(
      (Math.tan(clampDegrees(degrees.pan) * toRadians) * focal) / painting.width
    ),
    aimY: limit(
      (-Math.tan(clampDegrees(degrees.tilt) * toRadians) * focal) /
        painting.height
    ),
  };
}
