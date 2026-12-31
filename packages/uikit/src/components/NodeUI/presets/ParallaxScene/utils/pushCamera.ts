import {
  POSITION_LIMIT,
  PUSH_MIN_M,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

const limit = (value: number) =>
  Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, value));

/**
 * Moves the camera along its line of sight toward what sits `reference`
 * meters in front of it (a factor above 1 goes in, below 1 backs out): the
 * depth to it becomes `reference / factor`, and never less than
 * `PUSH_MIN_M`. A camera already closer than that does not move when going
 * in. The camera slides along the ray through the frame center, so the world
 * point at the frame center on that depth stays at the frame center. The
 * aim and lens do not change; the position stops at `POSITION_LIMIT`.
 */
export function pushCamera(
  key: CameraKey,
  factor: number,
  view: FrameView,
  reference: number
): CameraKey {
  if (
    !(
      factor > 0 &&
      reference > 0 &&
      Number.isFinite(factor) &&
      Number.isFinite(reference)
    )
  ) {
    return { ...key };
  }
  const target = reference / factor;
  const depth =
    target >= reference
      ? target
      : Math.min(reference, Math.max(PUSH_MIN_M, target));
  const { painting, focal } = view;
  const z = limit(key.z + (reference - depth));
  const dz = z - key.z;
  const x = limit(key.x + (dz * key.aimX * painting.width) / focal);
  const y = limit(key.y - (dz * key.aimY * painting.height) / focal);
  if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) {
    return { ...key };
  }
  return { ...key, x, y, z };
}
