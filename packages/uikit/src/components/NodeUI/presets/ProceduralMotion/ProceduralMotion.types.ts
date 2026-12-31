import type { FoldedSurfacePose } from "./FoldedSurface.types";
import type { InkFlowPose, InkFlowSettings } from "./InkFlow.types";
import type { MotionAudioFeatures } from "./motionAudio";
import type {
  MotionParameterId,
  MotionTrack,
  PaperThroatParameter,
  ResonancePlateParameter,
} from "./timelineTypes";

export type ProceduralMotionGenerator =
  | "ink-flow"
  | "folded-surface"
  | "paper-throat"
  | "resonance-plate"
  | "copper-sand";
export type ProceduralMotionScene = {
  version: 2;
  generator: ProceduralMotionGenerator;
  duration: number;
  /** Legacy endpoint lanes use this to describe an outward-and-return cycle. */
  loop: boolean;
  /** Missing lanes retain the original endpoint animation. */
  tracks?: Partial<Record<MotionParameterId, MotionTrack>>;
  soundtrack?: { assetId: string; name: string; sourceStart?: number };
  /** Horizontal export-window travel from the left edge (0) to the right edge (1). */
  framing?: { source: "native" | "wide"; cropX: number };
  ink: { seed: number; start: InkFlowPose; end: InkFlowPose };
  /** Preserves the original linear ink evolution when reading version 1. */
  inkPacing: "linear" | "smooth";
  surfacePacing: "linear" | "smooth";
  surface: {
    start: FoldedSurfacePose;
    end: FoldedSurfacePose;
    stripes: number;
    redBand: number;
  };
};
export type ProceduralMotionFrame =
  | {
      kind: "copper-sand";
      time: number;
      scene: ProceduralMotionScene;
      features?: MotionAudioFeatures;
    }
  | ({ kind: "paper-throat"; time: number } & Record<
      PaperThroatParameter,
      number
    >)
  | ({ kind: "resonance-plate"; time: number } & Record<
      ResonancePlateParameter,
      number
    >)
  | { kind: "ink-flow"; settings: InkFlowSettings; time: number }
  | {
      kind: "folded-surface";
      pose: FoldedSurfacePose;
      stripes: number;
      redBand: number;
      redWidth: number;
      time: number;
    };
export type ProceduralMotionRenderer = {
  canvas: HTMLCanvasElement;
  draw: (
    frame: ProceduralMotionFrame,
    size: { width: number; height: number }
  ) => void;
  /** Interactive seek may catch up over several paints. Export always draws to completion. */
  drawPreview?: (
    frame: ProceduralMotionFrame,
    size: { width: number; height: number }
  ) => boolean;
  dispose: () => void;
};
export type ProceduralMotionEdit = { id: string; final: boolean };
