import { INK_FLOW_POSITION_SPAN } from "@/components/NodeUI/presets/ProceduralMotion/inkFlowConstants";
import type { MotionAudioFeatures } from "@/components/NodeUI/presets/ProceduralMotion/motionAudio";
import type {
  ProceduralMotionFrame,
  ProceduralMotionScene,
} from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import type { MotionParameterId } from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";
import { evaluatedMotionValue } from "./evaluatedMotionValue";

export function proceduralMotionFrameAt(
  scene: ProceduralMotionScene,
  time: number,
  features?: MotionAudioFeatures
): ProceduralMotionFrame {
  const bounded = Number.isFinite(time)
    ? Math.max(0, Math.min(scene.duration, time))
    : 0;
  if (scene.generator === "copper-sand") {
    // A grain's present position depends on the entire drive up to this time.
    return { kind: scene.generator, time: bounded, scene, features };
  }
  const value = (id: MotionParameterId) =>
    evaluatedMotionValue(scene, id, bounded, features);
  if (scene.generator === "paper-throat") {
    return {
      kind: scene.generator,
      time: bounded,
      passage: value("passage"),
      winding: value("winding"),
      pinch: value("pinch"),
      ribbon: value("ribbon"),
    };
  }
  if (scene.generator === "resonance-plate") {
    return {
      kind: scene.generator,
      time: bounded,
      modeShift: value("modeShift"),
      agitation: value("agitation"),
      grainLight: value("grainLight"),
      focusSweep: value("focusSweep"),
    };
  }
  if (scene.generator === "ink-flow") {
    return {
      kind: "ink-flow",
      settings: {
        seed: scene.ink.seed,
        swirl: value("swirl"),
        scale: value("scale"),
        stretch: value("stretch"),
        filaments: value("filaments"),
        cells: value("cells"),
        relief: value("relief"),
        flow: 1,
      },
      time: value("position") * INK_FLOW_POSITION_SPAN,
    };
  }
  return {
    kind: "folded-surface",
    stripes: scene.surface.stripes,
    redBand: scene.surface.redBand,
    redWidth: value("redWidth"),
    time: bounded,
    pose: {
      fold: value("fold"),
      curl: value("curl"),
      twist: value("twist"),
      wave: value("wave"),
      depth: value("depth"),
      yaw: value("yaw"),
      pitch: value("pitch"),
      roll: value("roll"),
      zoom: value("zoom"),
      panX: value("panX"),
      panY: value("panY"),
    },
  };
}
