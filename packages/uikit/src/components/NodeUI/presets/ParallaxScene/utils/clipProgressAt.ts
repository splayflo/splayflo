import type { SceneMove } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clipLength } from "./clipLength";
import { easeProgress } from "./easeProgress";

/** Eased progress at `time` seconds into the export timeline; ping-pong folds back after one pass. */
export function clipProgressAt(
  clip: Pick<SceneMove, "duration" | "easing" | "ramp" | "loop">,
  time: number
): number {
  const length = clipLength(clip);
  const clamped = Math.min(length, Math.max(0, time));
  const pass =
    clip.loop === "ping-pong" && clamped > clip.duration
      ? length - clamped
      : clamped;
  return easeProgress(
    clip.easing,
    pass / clip.duration,
    clip.duration,
    clip.ramp
  );
}
