/**
 * The node's first data format (`version: 1`, 2026-10-13): up to three named
 * moves with a size and a speed. Kept only so canvases saved then still open;
 * `keyframesFromLegacy` turns them into keyframes.
 */
export type LegacyMoveSize = "small" | "medium" | "large";
export type LegacyRollSize = LegacyMoveSize | "fullTurn";
export type LegacyMoveSpeed = "slow" | "normal" | "fast";
export type LegacyShakeStrength = "slightly" | "strongly";

export type LegacyPanMove = {
  type: "pan";
  direction: "left" | "right";
  size: LegacyMoveSize;
  speed: LegacyMoveSpeed;
};
export type LegacyTiltMove = {
  type: "tilt";
  direction: "up" | "down";
  size: LegacyMoveSize;
  speed: LegacyMoveSpeed;
};
export type LegacyZoomMove = {
  type: "zoom";
  direction: "in" | "out";
  size: LegacyMoveSize;
  speed: LegacyMoveSpeed;
};
export type LegacyRollMove = {
  type: "roll";
  direction: "clockwise" | "counterclockwise";
  size: LegacyRollSize;
  speed: LegacyMoveSpeed;
};
export type LegacyShakeMove = { type: "shake"; strength: LegacyShakeStrength };
export type LegacyStaticMove = { type: "static" };

/** A move that turns the camera or changes its lens over time. */
export type LegacyTurningMove =
  | LegacyPanMove
  | LegacyTiltMove
  | LegacyZoomMove
  | LegacyRollMove;
export type LegacyCameraMove =
  | LegacyTurningMove
  | LegacyShakeMove
  | LegacyStaticMove;

export type LegacyCameraMoves = {
  version: 1;
  moves: LegacyCameraMove[];
  /** Belonged to the first move. */
  target: string;
};
