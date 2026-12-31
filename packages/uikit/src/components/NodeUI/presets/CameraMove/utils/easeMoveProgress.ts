import type { MoveEasing } from "../CameraMove.types";

/** Cubic easings (the guide's): `x` is the share of the segment gone, clamped to 0–1. */
export function easeMoveProgress(easing: MoveEasing, x: number): number {
  const t = Math.min(1, Math.max(0, x));
  switch (easing) {
    case "easeIn":
      return t ** 3;
    case "easeOut":
      return 1 - (1 - t) ** 3;
    case "easeInOut":
      return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    default:
      return t;
  }
}
