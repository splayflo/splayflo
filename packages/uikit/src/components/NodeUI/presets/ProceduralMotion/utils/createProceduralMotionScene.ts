import {
  FOLDED_SURFACE_END_POSE,
  FOLDED_SURFACE_POSE,
} from "@/components/NodeUI/presets/ProceduralMotion/foldedSurfaceConstants";
import {
  INK_FLOW_END_POSE,
  INK_FLOW_START_POSE,
} from "@/components/NodeUI/presets/ProceduralMotion/inkFlowConstants";
import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";

export function createProceduralMotionScene(): ProceduralMotionScene {
  return {
    version: 2,
    generator: "ink-flow",
    duration: 8,
    loop: false,
    ink: {
      seed: 731,
      start: { ...INK_FLOW_START_POSE },
      end: { ...INK_FLOW_END_POSE },
    },
    inkPacing: "smooth",
    surfacePacing: "smooth",
    surface: {
      start: { ...FOLDED_SURFACE_POSE },
      end: { ...FOLDED_SURFACE_END_POSE },
      stripes: 64,
      redBand: 0.53,
    },
  };
}
