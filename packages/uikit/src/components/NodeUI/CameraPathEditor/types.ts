import type { CameraKeyframe, CameraPath } from "@splayflo/models";

/** A keyframe's pose, without its time. */
export type CameraPose = Omit<CameraKeyframe, "time">;

export type Vec3 = { x: number; y: number; z: number };

export type NumberRange = { min: number; max: number; step: number };

export type CameraPathChangeOptions = {
  /** Part of a continuous gesture: a drag, a scroll, a slider slide. */
  transient?: boolean;
};

export type CameraPreset = {
  id: string;
  label: string;
  /** Control poses. The preset's keyframes are these resampled to `count`. */
  controls: readonly CameraKeyframe[];
  count: number;
};

/** Where the playhead sits relative to the keyframes. */
export type PlayheadPlace =
  | { kind: "on"; index: number }
  | { kind: "before" }
  /** `after` is the index of the keyframe just before the playhead. */
  | { kind: "between"; after: number }
  | { kind: "after" };

export type CameraPathEditorProps = {
  value: CameraPath;
  onChange: (next: CameraPath, options?: CameraPathChangeOptions) => void;
  /** A continuous gesture ended: its transient changes were one edit. */
  onGestureEnd?: () => void;
  /** Clip lengths to offer, in seconds. */
  durations: readonly number[];
  /** Shown on the stage as the subject. */
  imageUrl?: string;
  /** The image's width over its height. */
  imageAspect?: number;
  disabled?: boolean;
  className?: string;
};
