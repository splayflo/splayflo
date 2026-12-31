import { START_VALUES } from "../constants";
import { readMoveKeyframe } from "./readMoveKeyframe";

/**
 * Stored keyframes with a frame-0 keyframe in front when the first one is
 * later (a move saved before frame 0 had one): the start image, shaking as
 * that first keyframe did, so the move plays as it did. Anything else is
 * returned as it is, for the guard to judge.
 */
export function withFrameZero(stored: readonly unknown[]): readonly unknown[] {
  const first = readMoveKeyframe(stored[0]);
  if (first === undefined || first.time === 0) {
    return stored;
  }
  return [
    {
      ...START_VALUES,
      shake: first.shake,
      time: 0,
      easing: "linear",
      note: "",
    },
    ...stored,
  ];
}
