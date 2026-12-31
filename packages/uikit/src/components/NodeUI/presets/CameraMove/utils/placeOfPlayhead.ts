import type { MoveKeyframe, MovePlayhead } from "../CameraMove.types";
import { MIN_MOVE_KEYFRAME_GAP } from "../constants";

/**
 * Where `time` sits against the keyframes. Within the keyframe gap of a
 * keyframe it is on the nearest one, so an edit there changes that keyframe
 * instead of crowding it. Frame 0 is always a keyframe, so near the start the
 * playhead is on it.
 */
export function placeOfPlayhead(
  keyframes: readonly MoveKeyframe[],
  time: number
): MovePlayhead {
  let nearest = -1;
  let gap = MIN_MOVE_KEYFRAME_GAP;
  for (const [index, keyframe] of keyframes.entries()) {
    const distance = Math.abs(keyframe.time - time);
    if (distance < gap) {
      gap = distance;
      nearest = index;
    }
  }
  if (nearest !== -1) {
    return { kind: "on", index: nearest };
  }
  const later = keyframes.findIndex((keyframe) => keyframe.time > time);
  return later === -1 ? { kind: "after" } : { kind: "between", before: later };
}
