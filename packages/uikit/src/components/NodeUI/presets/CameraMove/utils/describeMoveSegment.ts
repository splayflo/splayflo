import type { MoveKeyframe, MoveValues } from "../CameraMove.types";
import { EASING_WORDS } from "../constants";
import { formatMoveNumber } from "./formatMoveNumber";
import { shakeWords } from "./shakeWords";

/** Below these a change rounds away in the words, so it is not said. */
const ANGLE_EPSILON = 0.05;
const RATIO_EPSILON = 0.005;

function degrees(value: number): string {
  return `${formatMoveNumber(value, 1)}°`;
}

function ratio(value: number): string {
  return `${formatMoveNumber(value, 2)}×`;
}

function turn(
  verb: string,
  from: number,
  to: number,
  positive: string,
  negative: string
): string | undefined {
  const change = to - from;
  if (Math.abs(change) < ANGLE_EPSILON) {
    return;
  }
  return `${verb} ${degrees(Math.abs(change))} ${change > 0 ? positive : negative} (${degrees(from)} → ${degrees(to)})`;
}

function list(parts: readonly string[]): string {
  if (parts.length <= 1) {
    return parts.join("");
  }
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/**
 * One line of the directions: what the camera does from `from` to `to`, in
 * signed amounts with the values either side, then the easing and the note.
 * `steadyShake` leaves the shake out, since the whole shot shares it.
 */
export function describeMoveSegment(
  from: MoveValues,
  to: MoveKeyframe,
  options: { opening: boolean; steadyShake: boolean }
): string {
  const changes = [
    turn("pan", from.pan, to.pan, "right", "left"),
    turn("tilt", from.tilt, to.tilt, "up", "down"),
    turn("roll", from.roll, to.roll, "clockwise", "counterclockwise"),
  ].filter((part): part is string => part !== undefined);
  const zoom = to.zoom / from.zoom;
  if (Math.abs(zoom - 1) >= RATIO_EPSILON) {
    changes.push(
      `zoom ${zoom > 1 ? "in" : "out"} ${ratio(zoom > 1 ? zoom : 1 / zoom)} (${ratio(from.zoom)} → ${ratio(to.zoom)})`
    );
  }
  if (!options.steadyShake && Math.abs(to.shake - from.shake) >= 0.05) {
    const target = shakeWords(to.shake);
    if (to.shake === 0) {
      changes.push("let the shake die away");
    } else if (from.shake === 0) {
      changes.push(
        `build a ${target.word} handheld shake (sway up to about ±${target.peak}°)`
      );
    } else {
      changes.push(
        `${to.shake > from.shake ? "strengthen" : "calm"} the shake to ${target.word} (sway up to about ±${target.peak}°)`
      );
    }
  }
  const note = to.note.trim();
  if (changes.length === 0) {
    const hold = options.opening ? "Hold the opening frame" : "Hold";
    return note === "" ? `${hold}.` : `${hold} on ${note}.`;
  }
  const action = list(changes);
  const together = changes.length > 1 ? " at the same time" : "";
  const ending = note === "" ? "" : `, ending on ${note}`;
  return `${action.charAt(0).toUpperCase()}${action.slice(1)}${together}, ${EASING_WORDS[to.easing]}${ending}.`;
}
