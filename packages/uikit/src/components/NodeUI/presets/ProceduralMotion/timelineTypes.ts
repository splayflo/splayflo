import type { FoldedSurfacePose } from "./FoldedSurface.types";
import type { InkFlowPose } from "./InkFlow.types";

export type PaperThroatParameter = "passage" | "winding" | "pinch" | "ribbon";
export type ResonancePlateParameter =
  | "modeShift"
  | "agitation"
  | "grainLight"
  | "focusSweep";
export type CopperSandParameter =
  | "lowDrive"
  | "highDrive"
  | "pitchA"
  | "pitchB"
  | "plateTuning"
  | "sandFriction";
export type StudyParameter =
  | PaperThroatParameter
  | ResonancePlateParameter
  | CopperSandParameter;

export type MotionParameterId =
  | keyof InkFlowPose
  | keyof FoldedSurfacePose
  | StudyParameter
  | "redWidth";
export type MotionCurve = "linear" | "smooth" | "hold" | "legacy-cosine";
export type MotionKey = {
  /** Absolute seconds from the start of the scene. */
  time: number;
  value: number;
  /** Interpolation from this key to the next. */
  curve: MotionCurve;
};
export type MotionBinding = {
  source: "low" | "high" | "pitch";
  /** Scale a sand wave’s authored drive with the selected audio input. */
  follow?: true;
  /** A fixed listening pitch. Omitted for a pickup tuned to its wave. */
  listenHz?: number;
  /** Signed fraction of the full parameter range at peak signal. */
  amount: number;
  response: "quick" | "slow";
  enabled: boolean;
};
export type MotionTrack = {
  /** Static value when the lane has no keys. */
  value: number;
  keys: MotionKey[];
  binding?: MotionBinding;
};
