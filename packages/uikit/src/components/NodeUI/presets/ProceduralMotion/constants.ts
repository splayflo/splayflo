import type { FoldedSurfacePose } from "./FoldedSurface.types";
import type { InkFlowPose } from "./InkFlow.types";
import type { ProceduralMotionGenerator } from "./ProceduralMotion.types";
import type { StudyParameter } from "./timelineTypes";

export const PROCEDURAL_MOTION_RENDER_VERSION = 3;

type Parameter<Key extends string> = {
  key: Key;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  scale: number;
};
export const PROCEDURAL_INK_PARAMETERS = [
  {
    key: "position",
    label: "Flow position",
    min: 0,
    max: 100,
    step: 0.1,
    unit: "%",
    scale: 100,
  },
  {
    key: "swirl",
    label: "Vortex strength",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "scale",
    label: "Pattern scale",
    min: 0.3,
    max: 3,
    step: 0.01,
    unit: "×",
    scale: 1,
  },
  {
    key: "stretch",
    label: "Stretch",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "filaments",
    label: "Fine filaments",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "cells",
    label: "Cell openings",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "relief",
    label: "Surface relief",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
] satisfies readonly Parameter<keyof InkFlowPose>[];
export const PROCEDURAL_SURFACE_PARAMETERS = [
  {
    key: "fold",
    label: "Fold",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "curl",
    label: "Curl",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "twist",
    label: "Twist",
    min: -100,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "wave",
    label: "Waves",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "depth",
    label: "Depth",
    min: 0,
    max: 2,
    step: 0.01,
    unit: "×",
    scale: 1,
  },
  {
    key: "yaw",
    label: "Camera yaw",
    min: -60,
    max: 60,
    step: 1,
    unit: "°",
    scale: 1,
  },
  {
    key: "pitch",
    label: "Camera pitch",
    min: -60,
    max: 60,
    step: 1,
    unit: "°",
    scale: 1,
  },
  {
    key: "roll",
    label: "Camera roll",
    min: -180,
    max: 180,
    step: 1,
    unit: "°",
    scale: 1,
  },
  {
    key: "zoom",
    label: "Camera zoom",
    min: 0.5,
    max: 3,
    step: 0.01,
    unit: "×",
    scale: 1,
  },
  {
    key: "panX",
    label: "Camera X",
    min: -100,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "panY",
    label: "Camera Y",
    min: -100,
    max: 100,
    step: 1,
    unit: "%",
    scale: 100,
  },
  {
    key: "redWidth",
    label: "Red stripe width",
    min: 0.25,
    max: 2,
    step: 0.01,
    unit: "×",
    scale: 1,
  },
] satisfies readonly Parameter<keyof FoldedSurfacePose | "redWidth">[];

const percent = { min: 0, max: 100, step: 0.1, unit: "%", scale: 100 };
const paperParameters = [
  { key: "passage", label: "Travel through fold", ...percent },
  { key: "winding", label: "Wall twist", ...percent },
  { key: "pinch", label: "Throat pinch", ...percent },
  { key: "ribbon", label: "Red ribbon width", ...percent },
] satisfies Parameter<StudyParameter>[];
const plateParameters = [
  { key: "modeShift", label: "Standing-wave shift", ...percent },
  { key: "agitation", label: "Grain lift", ...percent },
  { key: "grainLight", label: "Copper glints", ...percent },
  { key: "focusSweep", label: "Focus sweep", ...percent },
] satisfies Parameter<StudyParameter>[];

const sandParameters = [
  { key: "lowDrive", label: "Wave A strength", ...percent },
  { key: "highDrive", label: "Wave B strength", ...percent },
  {
    key: "pitchA",
    label: "Wave A shape",
    min: 110,
    max: 440,
    step: 1,
    unit: " Hz",
    scale: 1,
  },
  {
    key: "pitchB",
    label: "Wave B shape",
    min: 110,
    max: 440,
    step: 1,
    unit: " Hz",
    scale: 1,
  },
  { key: "plateTuning", label: "Plate tuning", ...percent },
  { key: "sandFriction", label: "Grain friction", ...percent },
] satisfies Parameter<StudyParameter>[];

export const PROCEDURAL_GENERATOR_PARAMETERS = {
  "ink-flow": PROCEDURAL_INK_PARAMETERS,
  "folded-surface": PROCEDURAL_SURFACE_PARAMETERS,
  "paper-throat": paperParameters,
  "resonance-plate": plateParameters,
  "copper-sand": sandParameters,
} satisfies Record<ProceduralMotionGenerator, readonly Parameter<string>[]>;

export const PROCEDURAL_MOTION_PARAMETERS = [
  ...PROCEDURAL_INK_PARAMETERS,
  ...PROCEDURAL_SURFACE_PARAMETERS,
  ...paperParameters,
  ...plateParameters,
  ...sandParameters,
];
