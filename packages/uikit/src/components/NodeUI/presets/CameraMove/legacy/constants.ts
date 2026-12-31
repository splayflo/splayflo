import type {
  LegacyMoveSize,
  LegacyMoveSpeed,
  LegacyPanMove,
  LegacyRollMove,
  LegacyRollSize,
  LegacyShakeStrength,
  LegacyTiltMove,
  LegacyZoomMove,
} from "./LegacyCameraMove.types";

/** Version 1's numbers (spec of 2026-10-13, "Example sizes" and "Timing"). */
export const LEGACY_MAX_MOVES = 3;
export const LEGACY_MAX_TARGET_LENGTH = 120;
export const LEGACY_MOVE_DIRECTIONS = {
  pan: ["left", "right"],
  tilt: ["up", "down"],
  zoom: ["in", "out"],
  roll: ["clockwise", "counterclockwise"],
} satisfies {
  pan: LegacyPanMove["direction"][];
  tilt: LegacyTiltMove["direction"][];
  zoom: LegacyZoomMove["direction"][];
  roll: LegacyRollMove["direction"][];
};
export const LEGACY_MOVE_SIZES = [
  "small",
  "medium",
  "large",
] satisfies LegacyMoveSize[];
export const LEGACY_ROLL_SIZES = [
  "small",
  "medium",
  "large",
  "fullTurn",
] satisfies LegacyRollSize[];
export const LEGACY_MOVE_SPEEDS = [
  "slow",
  "normal",
  "fast",
] satisfies LegacyMoveSpeed[];
export const LEGACY_SHAKE_STRENGTHS = [
  "slightly",
  "strongly",
] satisfies LegacyShakeStrength[];

export const LEGACY_MOVE_SIZE_EXAMPLES = {
  pan: { small: 18, medium: 36, large: 55 },
  tilt: { small: 12, medium: 24, large: 48 },
  zoom: { small: 1.9, medium: 3.6, large: 5.3 },
  roll: { small: 9, medium: 18, large: 36, fullTurn: 360 },
} satisfies {
  pan: Record<LegacyMoveSize, number>;
  tilt: Record<LegacyMoveSize, number>;
  zoom: Record<LegacyMoveSize, number>;
  roll: Record<LegacyRollSize, number>;
};
export const LEGACY_MOVE_START_SECONDS = 0.2;
export const LEGACY_SLOW_MOVE_HOLD_SECONDS = 1;
export const LEGACY_NORMAL_MOVE_SECONDS = 2;
export const LEGACY_FAST_MOVE_SECONDS = 0.4;
/** Version 1's Strongly doubled the guide's sway; Slightly was the guide's. */
export const LEGACY_SHAKE_GAIN = {
  slightly: 1,
  strongly: 2,
} satisfies Record<LegacyShakeStrength, number>;
