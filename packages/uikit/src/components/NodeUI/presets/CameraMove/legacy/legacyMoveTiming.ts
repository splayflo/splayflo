import type { MoveEasing } from "../CameraMove.types";
import {
  LEGACY_FAST_MOVE_SECONDS,
  LEGACY_MOVE_START_SECONDS,
  LEGACY_NORMAL_MOVE_SECONDS,
  LEGACY_SLOW_MOVE_HOLD_SECONDS,
} from "./constants";
import type { LegacyTurningMove } from "./LegacyCameraMove.types";

/** When a version 1 move ran in a `length`-second shot, and how it eased. */
export function legacyMoveTiming(
  move: LegacyTurningMove,
  length: number
): { start: number; end: number; easing: MoveEasing } {
  const start = LEGACY_MOVE_START_SECONDS;
  if (move.speed === "slow") {
    return {
      start,
      end: length - LEGACY_SLOW_MOVE_HOLD_SECONDS,
      easing: "easeInOut",
    };
  }
  if (move.speed === "normal") {
    return {
      start,
      end: start + LEGACY_NORMAL_MOVE_SECONDS,
      easing: "easeInOut",
    };
  }
  return { start, end: start + LEGACY_FAST_MOVE_SECONDS, easing: "easeOut" };
}
