import type { MoveKeyframe } from "../CameraMove.types";
import {
  MAX_EDGE_ANGLE_DEG,
  MAX_MOVE_KEYFRAMES,
  MIN_MOVE_KEYFRAME_GAP,
  MOVE_TIME_TOLERANCE,
} from "../constants";
import { maxEdgeAngle } from "./maxEdgeAngle";
import { moveFromFrameZero } from "./moveFromFrameZero";
import { readMoveKeyframe } from "./readMoveKeyframe";

/**
 * A move's keyframes, or `undefined` when they are not ones the editor
 * writes: frame 0 first, the rest in order at least the keyframe gap apart,
 * no more than the cap, and the picture short of the edge limit at every
 * keyframe, judged on its turn from frame 0.
 */
export function readMoveKeyframes(
  stored: readonly unknown[]
): MoveKeyframe[] | undefined {
  if (stored.length < 1 || stored.length > MAX_MOVE_KEYFRAMES) {
    return;
  }
  const keyframes: MoveKeyframe[] = [];
  for (const value of stored) {
    const keyframe = readMoveKeyframe(value);
    const previous = keyframes.at(-1);
    if (
      keyframe === undefined ||
      (previous === undefined
        ? keyframe.time !== 0
        : keyframe.time <
          previous.time + MIN_MOVE_KEYFRAME_GAP - MOVE_TIME_TOLERANCE)
    ) {
      return;
    }
    keyframes.push(keyframe);
  }
  const [zero] = keyframes;
  if (
    zero === undefined ||
    keyframes.some(
      (keyframe) =>
        maxEdgeAngle(moveFromFrameZero(keyframe, zero)) >= MAX_EDGE_ANGLE_DEG
    )
  ) {
    return;
  }
  return keyframes;
}
