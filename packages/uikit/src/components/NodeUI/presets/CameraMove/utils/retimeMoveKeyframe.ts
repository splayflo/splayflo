import type { MoveKeyframe } from "../CameraMove.types";
import { MIN_MOVE_KEYFRAME_GAP } from "../constants";

/**
 * Keyframe `index` moved toward `time`, held inside the shot and at least the
 * keyframe gap from its neighbours, so a drag never reorders the timeline.
 * Frame 0's keyframe never moves, and one already wedged in stays put.
 */
export function retimeMoveKeyframe(
  keyframes: readonly MoveKeyframe[],
  index: number,
  time: number
): readonly MoveKeyframe[] {
  const current = keyframes[index];
  if (current === undefined || index === 0) {
    return keyframes;
  }
  const earliest = (keyframes[index - 1]?.time ?? 0) + MIN_MOVE_KEYFRAME_GAP;
  const next = keyframes[index + 1];
  const latest = next === undefined ? 1 : next.time - MIN_MOVE_KEYFRAME_GAP;
  if (earliest > latest) {
    return keyframes;
  }
  const moved = Math.min(latest, Math.max(earliest, time));
  return keyframes.map((keyframe, at) =>
    at === index ? { ...keyframe, time: moved } : keyframe
  );
}
