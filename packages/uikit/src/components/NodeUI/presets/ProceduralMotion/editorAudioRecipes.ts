import type { ProceduralMotionGenerator } from "./ProceduralMotion.types";
import { STUDY_SCORES } from "./studyScores";
import type { MotionBinding, MotionParameterId } from "./timelineTypes";

export const EDITOR_AUDIO_RECIPES = {
  "copper-sand": [
    {
      key: "lowDrive",
      label: "Low resonance",
      binding: STUDY_SCORES.lowDrive.binding,
    },
    {
      key: "highDrive",
      label: "High resonance",
      binding: STUDY_SCORES.highDrive.binding,
    },
  ],
  "paper-throat": [
    {
      key: "pinch",
      label: "Throat pinch",
      binding: STUDY_SCORES.pinch.binding,
    },
    {
      key: "ribbon",
      label: "Red ribbon width",
      binding: STUDY_SCORES.ribbon.binding,
    },
  ],
  "resonance-plate": [
    {
      key: "agitation",
      label: "Grain lift",
      binding: STUDY_SCORES.agitation.binding,
    },
    {
      key: "grainLight",
      label: "Copper glints",
      binding: STUDY_SCORES.grainLight.binding,
    },
  ],
  "folded-surface": [
    {
      key: "depth",
      label: "Depth",
      binding: { source: "low", amount: 0.17, response: "slow", enabled: true },
    },
    {
      key: "redWidth",
      label: "Red stripe width",
      binding: {
        source: "high",
        amount: 0.56,
        response: "quick",
        enabled: true,
      },
    },
  ],
  "ink-flow": [
    {
      key: "swirl",
      label: "Vortex strength",
      binding: { source: "low", amount: 0.18, response: "slow", enabled: true },
    },
    {
      key: "filaments",
      label: "Fine filaments",
      binding: {
        source: "high",
        amount: 0.28,
        response: "quick",
        enabled: true,
      },
    },
  ],
} satisfies Record<
  ProceduralMotionGenerator,
  { key: MotionParameterId; label: string; binding: MotionBinding }[]
>;
