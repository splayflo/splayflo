import type { MoveEasing, MoveKeyframe, MoveValues } from "../CameraMove.types";
import { START_VALUES } from "../constants";
import { LEGACY_SHAKE_GAIN } from "./constants";
import type {
  LegacyCameraMoves,
  LegacyShakeMove,
  LegacyTurningMove,
} from "./LegacyCameraMove.types";
import { legacyMoveTiming } from "./legacyMoveTiming";
import { legacyMoveValuesAt } from "./legacyMoveValuesAt";

/** Keeps version 1's rule: a typed target dropped its closing marks. */
const TARGET_END_MARKS = /[.!?;:,]+$/u;

/**
 * A version 1 node's moves as keyframes, so a canvas saved before keyframes
 * opens on the move it showed: a keyframe wherever a move started or ended,
 * at the values version 1's preview drew there. A segment where one move ran
 * takes its easing; several at once ease in and out. The target becomes the
 * note where the first move, when it was a pan, tilt or zoom, landed.
 */
export function keyframesFromLegacy(
  legacy: LegacyCameraMoves,
  length: number
): MoveKeyframe[] {
  const turns = legacy.moves.filter(
    (move): move is LegacyTurningMove =>
      move.type !== "shake" && move.type !== "static"
  );
  const shakeMove = legacy.moves.find(
    (move): move is LegacyShakeMove => move.type === "shake"
  );
  const shake =
    shakeMove === undefined ? 0 : LEGACY_SHAKE_GAIN[shakeMove.strength];
  if (turns.length === 0) {
    return [{ ...START_VALUES, shake, time: 1, easing: "linear", note: "" }];
  }
  const timings = turns.map((move) => ({
    move,
    ...legacyMoveTiming(move, length),
  }));
  const seconds = [
    ...new Set(timings.flatMap(({ start, end }) => [start, end])),
  ]
    .filter((second) => second > 0)
    .sort((a, b) => a - b);
  const valuesAt = (second: number): MoveValues =>
    turns.reduce<MoveValues>(
      (sum, move) => {
        const part = legacyMoveValuesAt(move, length, second);
        return {
          pan: sum.pan + part.pan,
          tilt: sum.tilt + part.tilt,
          roll: sum.roll + part.roll,
          zoom: sum.zoom * part.zoom,
          shake,
        };
      },
      { ...START_VALUES, shake }
    );
  const lead = turns[0];
  const target = legacy.target.trim().replace(TARGET_END_MARKS, "").trim();
  const noteAt =
    lead !== undefined && lead.type !== "roll" && legacy.moves[0] === lead
      ? legacyMoveTiming(lead, length).end
      : undefined;
  return seconds.map((second, index) => {
    const previous = index === 0 ? 0 : (seconds[index - 1] ?? 0);
    const running = timings.filter(
      ({ start, end }) => start < second && end > previous
    );
    const easings = new Set(running.map(({ easing }) => easing));
    const [only] = [...easings];
    const easing: MoveEasing =
      easings.size === 0
        ? "linear"
        : easings.size === 1 && only
          ? only
          : "easeInOut";
    return {
      ...valuesAt(second),
      time: second / length,
      easing,
      note: second === noteAt ? target : "",
    };
  });
}
