import type {
  ClipGap,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { scanSceneGaps } from "./scanSceneGaps";
import type { ParallaxDrawContext } from "./sceneDrawContext";

export type SceneTiming = Pick<
  SceneMove,
  "duration" | "easing" | "ramp" | "loop"
>;

export type GapContext = ParallaxDrawContext & {
  getImageData(
    sx: number,
    sy: number,
    width: number,
    height: number
  ): { data: Uint8ClampedArray };
};

/**
 * Draws one pass of the move small, layers only and without a background,
 * and reports when the frame shows past the painting and along which edges.
 * Moving things are left out: they move on their own and never mend a hole. The
 * middle of the move is checked too: the end alone can hide a gap on the
 * way. There and back mirrors the first pass, so it is not drawn again.
 */
export function findSceneGaps(
  options: Parameters<typeof scanSceneGaps>[0]
): ClipGap | null {
  const scan = scanSceneGaps(options);
  let step = scan.next();
  while (!step.done) {
    step = scan.next();
  }
  return step.value;
}
