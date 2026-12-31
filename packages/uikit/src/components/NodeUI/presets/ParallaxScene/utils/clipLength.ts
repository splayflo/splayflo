import type { SceneMove } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Seconds on the export timeline: one pass, or there and back. */
export function clipLength(clip: Pick<SceneMove, "duration" | "loop">): number {
  return clip.loop === "ping-pong" ? clip.duration * 2 : clip.duration;
}
