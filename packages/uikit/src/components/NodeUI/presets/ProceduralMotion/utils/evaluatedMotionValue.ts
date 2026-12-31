import { PROCEDURAL_MOTION_PARAMETERS } from "@/components/NodeUI/presets/ProceduralMotion/constants";
import {
  type MotionAudioFeatures,
  sampleMotionAudio,
} from "@/components/NodeUI/presets/ProceduralMotion/motionAudio";
import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import type { MotionParameterId } from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";
import { getMotionTrack } from "./getMotionTrack";
import { sampleMotionTrack } from "./sampleMotionTrack";

/** The base animation stays editable when a binding adds or subtracts signal. */
export function evaluatedMotionValue(
  scene: ProceduralMotionScene,
  id: MotionParameterId,
  time: number,
  features?: MotionAudioFeatures
): number {
  const track = getMotionTrack(scene, id);
  const base = sampleMotionTrack(track, time);
  const binding = track.binding;
  if (
    binding?.enabled &&
    binding.follow &&
    (id === "lowDrive" || id === "highDrive")
  ) {
    const hz =
      binding.listenHz ??
      (binding.source === "pitch"
        ? evaluatedMotionValue(
            scene,
            id === "lowDrive" ? "pitchA" : "pitchB",
            time,
            features
          )
        : 110);
    return Math.min(
      1,
      Math.max(
        0,
        base *
          binding.amount *
          sampleMotionAudio(
            features,
            time,
            binding.source,
            binding.response,
            hz
          )
      )
    );
  }
  if (!(features && binding?.enabled) || binding.amount === 0) {
    return base;
  }
  const parameter = PROCEDURAL_MOTION_PARAMETERS.find(
    (entry) => entry.key === id
  );
  if (!parameter) {
    return base;
  }
  const signal = sampleMotionAudio(
    features,
    time,
    binding.source,
    binding.response
  );
  const min = parameter.min / parameter.scale;
  const max = parameter.max / parameter.scale;
  return Math.max(
    min,
    Math.min(max, base + signal * binding.amount * (max - min))
  );
}
