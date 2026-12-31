import { isRecord } from "@/components/Compositor/utils/isRecord";
import type { MoveKeyframe, MoveValues } from "../CameraMove.types";
import {
  MAX_MOVE_NOTE_LENGTH,
  MOVE_EASINGS,
  MOVE_VALUE_FIELDS,
  MOVE_VALUE_RANGES,
} from "../constants";
import { pickOption } from "./pickOption";

/**
 * One stored keyframe, or `undefined` when a field is not one the editor
 * writes: a time within the shot (frame 0 included), every value inside its
 * range, a known easing and a short note. The edge limit is the whole move's
 * (`readMoveKeyframes`), since it is judged from frame 0.
 */
export function readMoveKeyframe(value: unknown): MoveKeyframe | undefined {
  if (!isRecord(value)) {
    return;
  }
  const { time, note } = value;
  const easing = pickOption(MOVE_EASINGS, value.easing);
  if (
    typeof time !== "number" ||
    !Number.isFinite(time) ||
    time < 0 ||
    time > 1 ||
    easing === undefined ||
    typeof note !== "string" ||
    note.length > MAX_MOVE_NOTE_LENGTH
  ) {
    return;
  }
  const values: MoveValues = { pan: 0, tilt: 0, roll: 0, zoom: 1, shake: 0 };
  for (const field of MOVE_VALUE_FIELDS) {
    const stored = value[field];
    const range = MOVE_VALUE_RANGES[field];
    if (
      typeof stored !== "number" ||
      !Number.isFinite(stored) ||
      stored < range.min ||
      stored > range.max
    ) {
      return;
    }
    values[field] = stored;
  }
  return { time, ...values, easing, note };
}
