import type {
  CameraMoves,
  MoveEasing,
  MovePose,
  MovePreset,
  MoveValueField,
  MoveValues,
  NumberRange,
  PreviewFrame,
} from "./CameraMove.types";

export const CAMERA_MOVE_DESCRIPTION =
  "Plans a camera that turns and zooms in place (pan, tilt, roll, zoom, shake) on a keyframe timeline, previews it on the start image, and writes it as timed camera directions for any video model's prompt. The preview and the directions show the same move.";
export const CAMERA_MOVE_MIX_WARNING =
  "Several moves at once are less predictable than one. In a test on H3 Max Turbo, spin + zoom + shake kept only the zoom; each move alone worked (2026-10-13).";
export const CAMERA_MOVE_NO_IMAGE_TEXT =
  "No start image: a test frame stands in.";
export const CAMERA_MOVE_HATCH_TEXT = "hatched: beyond the start image";

/** The shot's length in seconds: whole, from 4 to 15 (H3 Max takes up to 15). */
export const CAMERA_MOVE_LENGTH_RANGE = { min: 4, max: 15 } satisfies {
  min: number;
  max: number;
};
export const CAMERA_MOVE_LENGTHS = [
  4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
] satisfies number[];
export const DEFAULT_CAMERA_MOVE_LENGTH = 5;

/** Ours: enough for a move, a hold and a return, few enough to read as one move. */
/** Frame 0 and eight more. */
export const MAX_MOVE_KEYFRAMES = 9;
export const MAX_MOVE_NOTE_LENGTH = 120;
/** The closest two keyframes may sit, as a fraction of the shot. */
export const MIN_MOVE_KEYFRAME_GAP = 0.01;
/** Two times this close are the same instant on the timeline. */
export const MOVE_TIME_TOLERANCE = 1e-6;

/** Frame 0: the start image's own camera. */
export const START_VALUES = {
  pan: 0,
  tilt: 0,
  roll: 0,
  zoom: 1,
  shake: 0,
} satisfies MoveValues;

/**
 * Each control's range (ours). Pan and Tilt are also held by the edge limit
 * below, which is what really bounds them; Roll allows one full turn either
 * way; Zoom spans 4× out to 6× in (the guide's crash zoom is 5.3×); Shake is
 * in multiples of the guide's handheld rig.
 */
export const MOVE_VALUE_RANGES = {
  pan: { min: -60, max: 60, step: 1 },
  tilt: { min: -60, max: 60, step: 1 },
  roll: { min: -360, max: 360, step: 1 },
  zoom: { min: 0.25, max: 6, step: 0.05 },
  shake: { min: 0, max: 3, step: 0.1 },
} satisfies Record<MoveValueField, NumberRange>;
export const MOVE_VALUE_FIELDS = [
  "pan",
  "tilt",
  "roll",
  "zoom",
  "shake",
] satisfies MoveValueField[];
export const MOVE_VALUE_LABELS = {
  pan: "Pan",
  tilt: "Tilt",
  roll: "Roll",
  zoom: "Zoom",
  shake: "Shake",
} satisfies Record<MoveValueField, string>;

/**
 * No point of the picture may turn this far from the lens, or part of it
 * would sit behind the camera and the preview could not draw it. Checked for
 * every frame shape listed, with the shake's largest sway added on.
 */
export const MAX_EDGE_ANGLE_DEG = 85;
export const EDGE_CHECK_ASPECTS = [9 / 16, 1, 16 / 9] satisfies number[];
export const EDGE_CHECK_SAMPLES_PER_SIDE = 16;

export const MOVE_EASINGS = [
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
] satisfies MoveEasing[];
export const EASING_LABELS = {
  linear: "Linear",
  easeIn: "Ease in",
  easeOut: "Ease out",
  easeInOut: "Ease in-out",
} satisfies Record<MoveEasing, string>;

/**
 * Times in seconds, or "end" for the shot's last frame; every preset starts
 * with frame 0's keyframe at the start image. A move runs from the first
 * frame to the last, easing in and out, so it fills the shot at any Length
 * with no jolt at either end. Crash zoom and Impact shake are hits on the
 * first frame: a 0.4 s snap (the guide: 0.3–0.5 s), and a shake that hits at
 * full strength and dies away by 1.5 s. Static and the steady shakes are
 * frame 0 alone, which the camera holds.
 */
export const MOVE_PRESETS = [
  {
    id: "static",
    label: "Static (locked off)",
    keyframes: [{ seconds: 0, easing: "linear" }],
  },
  {
    id: "pan-right",
    label: "Pan right",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", pan: 36, easing: "easeInOut" },
    ],
  },
  {
    id: "pan-left",
    label: "Pan left",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", pan: -36, easing: "easeInOut" },
    ],
  },
  {
    id: "tilt-up",
    label: "Tilt up",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", tilt: 24, easing: "easeInOut" },
    ],
  },
  {
    id: "tilt-down",
    label: "Tilt down",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", tilt: -24, easing: "easeInOut" },
    ],
  },
  {
    id: "zoom-in",
    label: "Zoom in",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", zoom: 3.6, easing: "easeInOut" },
    ],
  },
  {
    id: "zoom-out",
    label: "Zoom out",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", zoom: 0.5, easing: "easeInOut" },
    ],
  },
  {
    id: "crash-zoom",
    label: "Crash zoom in",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: 0.4, zoom: 5.3, easing: "easeOut" },
    ],
  },
  {
    id: "dutch",
    label: "Dutch angle",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", roll: 18, easing: "easeInOut" },
    ],
  },
  {
    id: "barrel-roll",
    label: "Barrel roll (full turn)",
    keyframes: [
      { seconds: 0, easing: "linear" },
      { seconds: "end", roll: 360, easing: "easeInOut" },
    ],
  },
  {
    id: "handheld",
    label: "Handheld",
    keyframes: [{ seconds: 0, shake: 1, easing: "linear" }],
  },
  {
    id: "strong-shake",
    label: "Strong shake",
    keyframes: [{ seconds: 0, shake: 2, easing: "linear" }],
  },
  {
    id: "impact",
    label: "Impact shake",
    keyframes: [
      { seconds: 0, shake: 3, easing: "linear" },
      { seconds: 1.5, easing: "easeOut" },
    ],
  },
] satisfies readonly MovePreset[];

/** Pan right at the default length: the first preset that moves, as `presetKeyframes` lays it out. */
export const DEFAULT_CAMERA_MOVES = {
  version: 2,
  keyframes: [
    { time: 0, ...START_VALUES, easing: "linear", note: "" },
    { time: 1, ...START_VALUES, pan: 36, easing: "easeInOut", note: "" },
  ],
} satisfies CameraMoves;

/** The guide's 24 mm lens across a frame's short side, in degrees. */
export const PREVIEW_LENS_SHORT_SIDE_DEG = 32;
/** The guide's `rigs.handheld` rotations: [degrees, multiple of the rig's loop frequency, phase]. */
export const SHAKE_WAVES = {
  yaw: [
    [0.55, 3, 1.4],
    [0.25, 8, 0.1],
  ],
  pitch: [
    [0.45, 4, 0.7],
    [0.2, 9, 2.2],
  ],
  roll: [
    [0.6, 2, 0.3],
    [0.25, 7, 1.9],
  ],
} satisfies Record<"yaw" | "pitch" | "roll", [number, number, number][]>;
/** The loop the guide's handheld rig repeats over, in seconds. */
export const SHAKE_CYCLE_SECONDS = 4.7;
/** How a shake reads in words, by its multiple of the guide's rig (ours). */
export const SHAKE_WORDS = [
  { upTo: 0.75, word: "slight" },
  { upTo: 1.5, word: "moderate" },
  { upTo: 2.25, word: "strong" },
  { upTo: Number.POSITIVE_INFINITY, word: "violent" },
] satisfies { upTo: number; word: string }[];

/** The camera directions' fixed sentences. */
export const DIRECTIONS_IN_PLACE =
  "The camera stays in one place: it turns and zooms but never travels.";
/** A shake the whole shot shares, said once. */
export const DIRECTIONS_STEADY_SHAKE =
  "Throughout, a {word} handheld shake: the camera sways up to about ±{peak}° in small, smooth rotations, never jitter.";
/** What frame 0, the start image, holds: its keyframe's note. */
export const DIRECTIONS_OPENING_NOTE = "The shot opens on {note}.";
/** A shake that changes during the shot but is already there on the first frame. */
export const DIRECTIONS_OPENING_SHAKE =
  "The shot opens with a {word} handheld shake: the camera sways up to about ±{peak}°.";
export const DIRECTIONS_STATIC =
  "Locked-off camera: it does not pan, tilt, roll, zoom or shake.";
export const DIRECTIONS_CONVENTIONS = {
  turn: "Pan and tilt angles are measured from the opening frame: a positive pan turns the camera to its right, a positive tilt turns it up.",
  roll: "Roll turns the camera around its lens axis; clockwise is as seen from behind the camera, so the picture turns counterclockwise on screen.",
  zoom: "Zoom is the focal length against the opening frame's (2× frames twice as tight); the camera itself does not move forward.",
  shake:
    "Shake is handheld sway: small, smooth rotations of the camera, never jitter.",
} satisfies Record<"turn" | "roll" | "zoom" | "shake", string>;
export const EASING_WORDS = {
  linear: "at a constant speed",
  easeIn: "starting slow and speeding up",
  easeOut: "starting fast and slowing to a stop",
  easeInOut: "easing in and out",
} satisfies Record<MoveEasing, string>;

export const IDENTITY_POSE = {
  yaw: 0,
  pitch: 0,
  roll: 0,
  zoom: 1,
} satisfies MovePose;
/** A portrait test frame with a 9:16 aspect ratio. */
export const TEST_FRAME_SIZE = {
  width: 900,
  height: 1600,
} satisfies PreviewFrame;
