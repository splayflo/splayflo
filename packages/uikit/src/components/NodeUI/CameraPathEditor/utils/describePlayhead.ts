import type { CameraKeyframe } from "@splayflo/models";
import type { PlayheadPlace } from "@/components/NodeUI/CameraPathEditor/types";
import { keyframeIndexAt } from "./keyframeIndexAt";

/** Where `time` sits against the keyframes: on one, or before, between, after. */
export function describePlayhead(
  keyframes: readonly CameraKeyframe[],
  time: number
): PlayheadPlace {
  const index = keyframeIndexAt(keyframes, time);
  if (index !== -1) {
    return { kind: "on", index };
  }
  const later = keyframes.findIndex((keyframe) => keyframe.time > time);
  if (later === 0) {
    return { kind: "before" };
  }
  if (later === -1) {
    return { kind: "after" };
  }
  return { kind: "between", after: later - 1 };
}
