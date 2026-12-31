import type { MoveValues } from "../CameraMove.types";
import { START_VALUES } from "../constants";
import { easeMoveProgress } from "../utils/easeMoveProgress";
import { LEGACY_MOVE_SIZE_EXAMPLES } from "./constants";
import type { LegacyTurningMove } from "./LegacyCameraMove.types";
import { legacyMoveTiming } from "./legacyMoveTiming";

/** One version 1 move's camera `seconds` into a `length`-second shot, as version 1's preview drew it. */
export function legacyMoveValuesAt(
  move: LegacyTurningMove,
  length: number,
  seconds: number
): MoveValues {
  const timing = legacyMoveTiming(move, length);
  const progress = easeMoveProgress(
    timing.easing,
    (seconds - timing.start) / (timing.end - timing.start)
  );
  switch (move.type) {
    case "pan":
      return {
        ...START_VALUES,
        pan:
          (move.direction === "right" ? 1 : -1) *
          LEGACY_MOVE_SIZE_EXAMPLES.pan[move.size] *
          progress,
      };
    case "tilt":
      return {
        ...START_VALUES,
        tilt:
          (move.direction === "up" ? 1 : -1) *
          LEGACY_MOVE_SIZE_EXAMPLES.tilt[move.size] *
          progress,
      };
    case "zoom": {
      const ratio = LEGACY_MOVE_SIZE_EXAMPLES.zoom[move.size];
      return {
        ...START_VALUES,
        zoom: (move.direction === "in" ? ratio : 1 / ratio) ** progress,
      };
    }
    default:
      return {
        ...START_VALUES,
        roll:
          (move.direction === "clockwise" ? 1 : -1) *
          LEGACY_MOVE_SIZE_EXAMPLES.roll[move.size] *
          progress,
      };
  }
}
