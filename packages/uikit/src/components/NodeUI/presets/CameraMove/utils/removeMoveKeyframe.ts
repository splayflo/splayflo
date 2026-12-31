import type { MoveKeyframe } from "../CameraMove.types";

/** The timeline without keyframe `index`; frame 0's keyframe always stays. */
export function removeMoveKeyframe(
  keyframes: readonly MoveKeyframe[],
  index: number
): readonly MoveKeyframe[] {
  if (index === 0 || keyframes[index] === undefined) {
    return keyframes;
  }
  return keyframes.filter((_, at) => at !== index);
}
