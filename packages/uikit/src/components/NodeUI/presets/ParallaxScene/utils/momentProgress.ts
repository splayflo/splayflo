import type { SceneMoment } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The eased progress a moment shows: Start is 0, End is 1. */
export function momentProgress(at: SceneMoment): number {
  return at === "start" ? 0 : 1;
}
