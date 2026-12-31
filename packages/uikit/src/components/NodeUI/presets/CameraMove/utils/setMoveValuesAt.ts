import type { MoveKeyframe, MoveValues } from "../CameraMove.types";
import { MAX_MOVE_KEYFRAMES } from "../constants";
import { moveValuesAt } from "./moveValuesAt";
import { placeOfPlayhead } from "./placeOfPlayhead";
import { readMoveKeyframe } from "./readMoveKeyframe";
import { readMoveKeyframes } from "./readMoveKeyframes";

/**
 * `patch` applied at `time`: to the keyframe there, or to a new keyframe that
 * starts from the camera at that moment and keeps the easing of the segment it
 * splits. `undefined` when nothing may change there: a full timeline, or a
 * move the guard refuses (past the edge limit, which a change to frame 0 can
 * reach at any keyframe, since every turn is measured from it).
 */
export function setMoveValuesAt(
  keyframes: readonly MoveKeyframe[],
  time: number,
  patch: Partial<MoveValues>
): { keyframes: MoveKeyframe[]; index: number } | undefined {
  const place = placeOfPlayhead(keyframes, time);
  if (place.kind === "on") {
    const next = readMoveKeyframes(
      keyframes.map((keyframe, index) =>
        index === place.index ? { ...keyframe, ...patch } : keyframe
      )
    );
    return next === undefined
      ? undefined
      : { keyframes: next, index: place.index };
  }
  if (keyframes.length >= MAX_MOVE_KEYFRAMES) {
    return;
  }
  const at = place.kind === "between" ? place.before : keyframes.length;
  const added = readMoveKeyframe({
    ...moveValuesAt(keyframes, time),
    ...patch,
    time,
    easing:
      place.kind === "between"
        ? (keyframes[place.before]?.easing ?? "easeInOut")
        : "easeInOut",
    note: "",
  });
  const next =
    added === undefined
      ? undefined
      : readMoveKeyframes([
          ...keyframes.slice(0, at),
          added,
          ...keyframes.slice(at),
        ]);
  return next === undefined ? undefined : { keyframes: next, index: at };
}
