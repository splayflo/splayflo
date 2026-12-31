import type { CameraPose, CameraPreset, NumberRange } from "./types";

/** The front at distance 1: where the start image was taken from. */
export const DEFAULT_CAMERA_POSE = {
  azimuth: 0,
  elevation: 0,
  distance: 1,
} satisfies CameraPose;

/**
 * The distance control's range and step. fal publishes only `distance > 0`;
 * this range is ours, sized so the whole move stays on the stage.
 */
export const CAMERA_DISTANCE_RANGE = {
  min: 0.1,
  max: 2,
  step: 0.05,
} satisfies NumberRange;

/** Two times this close are the same instant on the timeline. */
export const KEYFRAME_TIME_TOLERANCE = 1e-6;

/**
 * The closest a dragged keyframe may come to its neighbour, as a fraction of
 * the clip. Ours: it keeps the order fixed while a diamond is dragged.
 */
export const MIN_KEYFRAME_GAP = 0.01;

/** How far a pointer may land from a keyframe diamond and still grab it. */
export const KEYFRAME_GRAB_PX = 8;

/** How far a pointer must move before a pressed diamond starts to drag. */
export const KEYFRAME_DRAG_THRESHOLD_PX = 3;

/** Timeline arrow-key step, as a fraction of the clip. */
export const PLAYHEAD_KEY_STEP = 0.01;

/** How long the camera must stop scrolling before the scroll is one edit. */
export const WHEEL_SETTLE_MS = 300;

/**
 * Our presets. The names follow the menu of fal's own camera widget; the
 * keyframe values are ours, because fal publishes none. Every preset starts at
 * the default pose, where the start image was taken from. "Right" is positive
 * azimuth; fal's schema does not say which way that turns, so the stage's
 * handedness is unverified against a real run.
 */
export const CAMERA_PRESETS = [
  {
    id: "dolly-in",
    label: "Dolly in",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 0, elevation: 0, distance: 0.5 },
    ],
    count: 2,
  },
  {
    id: "dolly-out",
    label: "Dolly out",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 0, elevation: 0, distance: 1.6 },
    ],
    count: 2,
  },
  {
    id: "spiral-in",
    label: "Spiral in",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 180, elevation: 0, distance: 0.5 },
    ],
    count: 5,
  },
  {
    id: "crane-up",
    label: "Crane up",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 0, elevation: 45, distance: 1 },
    ],
    count: 2,
  },
  {
    id: "orbit-right",
    label: "Orbit 360° right",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 360, elevation: 0, distance: 1 },
    ],
    count: 9,
  },
  {
    id: "orbit-left",
    label: "Orbit 360° left",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: -360, elevation: 0, distance: 1 },
    ],
    count: 9,
  },
  {
    id: "half-orbit-right",
    label: "Half orbit right",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 180, elevation: 0, distance: 1 },
    ],
    count: 5,
  },
  {
    id: "half-orbit-left",
    label: "Half orbit left",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: -180, elevation: 0, distance: 1 },
    ],
    count: 5,
  },
  {
    id: "high-orbit-right",
    label: "High orbit right",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 0.25, azimuth: 90, elevation: 30, distance: 1 },
      { time: 1, azimuth: 360, elevation: 30, distance: 1 },
    ],
    count: 9,
  },
  {
    id: "low-orbit-right",
    label: "Low orbit right",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 0.25, azimuth: 90, elevation: -20, distance: 1 },
      { time: 1, azimuth: 360, elevation: -20, distance: 1 },
    ],
    count: 9,
  },
  {
    id: "orbit-spiral-in",
    label: "Orbit 360° spiral in",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 1, azimuth: 360, elevation: 0, distance: 0.5 },
    ],
    count: 9,
  },
  {
    id: "swing",
    label: "Swing",
    controls: [
      { time: 0, azimuth: 0, elevation: 0, distance: 1 },
      { time: 0.25, azimuth: 30, elevation: 0, distance: 1 },
      { time: 0.75, azimuth: -30, elevation: 0, distance: 1 },
      { time: 1, azimuth: 0, elevation: 0, distance: 1 },
    ],
    count: 5,
  },
] satisfies readonly CameraPreset[];
