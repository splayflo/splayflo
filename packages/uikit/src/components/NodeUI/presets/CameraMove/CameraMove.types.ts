/** How the camera travels into a keyframe from the one before it. */
export type MoveEasing = "linear" | "easeIn" | "easeOut" | "easeInOut";

/**
 * The camera at one point of the shot, against the start image's own camera.
 * It turns and zooms in place; it never travels.
 */
export type MoveValues = {
  /** Degrees; positive turns the camera to its right. */
  pan: number;
  /** Degrees; positive turns it up. */
  tilt: number;
  /** Degrees around the lens axis; positive is clockwise seen from behind the camera. */
  roll: number;
  /** Focal length over the start image's: 2 frames twice as tight. */
  zoom: number;
  /** Handheld sway, in multiples of the guide's handheld rig; 0 is a steady camera. */
  shake: number;
};
export type MoveValueField = keyof MoveValues;

export type MoveKeyframe = MoveValues & {
  /** Fraction of the shot, above 0 and at most 1. Frame 0 is the start image itself. */
  time: number;
  /** How the camera travels from the keyframe before this one (or the start) to it. */
  easing: MoveEasing;
  /** What the frame holds here, in prompt words ("the open doorway"). Optional. */
  note: string;
};

/** The node's move (`data.camera`): its keyframes in time order. */
export type CameraMoves = {
  version: 2;
  keyframes: MoveKeyframe[];
};

/** What a stored node holds once read: its move and the shot's length. */
export type CameraMoveData = { camera: CameraMoves; length: number };

/** One preview frame's camera: degrees, and a zoom ratio. */
export type MovePose = {
  yaw: number;
  pitch: number;
  roll: number;
  zoom: number;
};

export type PreviewFrame = { width: number; height: number };

export type NumberRange = { min: number; max: number; step: number };

/** A preset keyframe: its time in seconds ("end" is the shot's last frame) and the values it changes. */
export type PresetKeyframe = Partial<MoveValues> & {
  seconds: number | "end";
  easing: MoveEasing;
};

export type MovePreset = {
  id: string;
  label: string;
  keyframes: readonly PresetKeyframe[];
};

/** Where the playhead sits against the keyframes. */
export type MovePlayhead =
  | { kind: "on"; index: number }
  /** `before` is the index of the keyframe just after the playhead. */
  | { kind: "between"; before: number }
  | { kind: "after" };

export type CameraMoveChangeOptions = { transient?: boolean };
