import {
  DEPTH_LIGHT_COLORS,
  DEPTH_LIGHT_DEFAULT_SMOOTHING,
  DEPTH_LIGHT_DEFAULT_VIDEO,
} from "@/components/NodeUI/presets/DepthLight/constants";
import type {
  DepthLighting,
  DepthLightKey,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import type { AutoLightSettings } from "./autoLightSettings";

function keyFrom(auto: AutoLightSettings): DepthLightKey {
  return {
    light: { ...auto.light },
    aim: { ...auto.aim },
    lightDepth: auto.lightDepth,
    intensity: auto.intensity,
    cone: auto.cone,
    fog: auto.fog,
    ambient: auto.ambient,
    color: [...DEPTH_LIGHT_COLORS.warm],
  };
}

/** What a node with nothing stored shows: Auto's pick at both ends, in warm light. */
export function workedOutLighting(auto: AutoLightSettings): DepthLighting {
  return {
    version: 1,
    start: keyFrom(auto),
    end: keyFrom(auto),
    scene: {
      range: auto.range,
      thickness: auto.thickness,
      smoothing: DEPTH_LIGHT_DEFAULT_SMOOTHING,
    },
    video: { ...DEPTH_LIGHT_DEFAULT_VIDEO },
  };
}
