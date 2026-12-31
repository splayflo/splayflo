import type {
  InputAssignment,
  ResolvedSetting,
  RoutingIssue,
} from "@splayflo/models/contracts/types";
import {
  KEYFRAME_SHARED_FRAME_MESSAGE,
  KEYFRAME_TIME_MISSING_MESSAGE,
  KEYFRAME_TIME_OUTSIDE_MESSAGE,
} from "./constants";
import { keyframeFrameIndex } from "./keyframeFrameIndex";

/** What the saved times cannot be sent as: a missing or out-of-clip time, or two pictures on one frame. */
export function keyframeIssues(
  assignments: readonly InputAssignment[],
  settings: readonly ResolvedSetting[]
): RoutingIssue[] {
  const keyframes = assignments.filter((item) => item.role === "keyframes");
  if (keyframes.length === 0) {
    return [];
  }
  const issues: RoutingIssue[] = [];
  const placed: { connectionKey: string; time: number }[] = [];
  for (const item of keyframes) {
    if (item.time === undefined) {
      issues.push({
        code: "input_missing",
        inputKeys: [item.connectionKey],
        message: KEYFRAME_TIME_MISSING_MESSAGE,
      });
    } else if (Number.isFinite(item.time) && item.time >= 0 && item.time <= 1) {
      placed.push({ connectionKey: item.connectionKey, time: item.time });
    } else {
      issues.push({
        code: "setting_invalid",
        inputKeys: [item.connectionKey],
        message: KEYFRAME_TIME_OUTSIDE_MESSAGE,
      });
    }
  }
  const duration = settings.find(
    (setting) => setting.key === "duration"
  )?.value;
  if (typeof duration !== "number") {
    issues.push({
      code: "setting_invalid",
      inputKeys: [],
      message: "Keyframes need a clip Duration.",
    });
    return issues;
  }
  const byFrame = new Map<number, string[]>();
  for (const item of placed) {
    const frame = keyframeFrameIndex(item.time, duration);
    byFrame.set(frame, [...(byFrame.get(frame) ?? []), item.connectionKey]);
  }
  for (const keys of byFrame.values()) {
    if (keys.length >= 2) {
      issues.push({
        code: "role_conflict",
        inputKeys: keys,
        message: KEYFRAME_SHARED_FRAME_MESSAGE,
      });
    }
  }
  return issues;
}
