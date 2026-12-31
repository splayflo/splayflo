import {
  GAP_CHECK_SAMPLES_PER_SECOND,
  GAP_EDGE_ORDER,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ClipGap,
  GapEdge,
  ParallaxSize,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clipLength } from "@/components/NodeUI/presets/ParallaxScene/utils/clipLength";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import { findAlphaGaps } from "@/components/NodeUI/presets/ParallaxScene/utils/findAlphaGaps";
import { gapEdges } from "@/components/NodeUI/presets/ParallaxScene/utils/gapEdges";
import { drawScene } from "./drawScene";
import type { GapContext, SceneTiming } from "./findSceneGaps";

/**
 * `findSceneGaps` one sample at a time: it pauses after each drawn sample,
 * so a caller can spread the check over several frames and never hold the
 * page for the whole move. Returns what `findSceneGaps` returns.
 */
export function* scanSceneGaps({
  frame,
  timing,
  size,
  context,
  samplesPerSecond = GAP_CHECK_SAMPLES_PER_SECOND,
}: {
  frame: SceneFrame;
  timing: SceneTiming;
  /** A small frame of the output's shape. */
  size: ParallaxSize;
  context: GapContext;
  samplesPerSecond?: number;
}): Generator<void, ClipGap | null, void> {
  const painted: SceneFrame = { ...frame, objects: [] };
  const count = Math.max(1, Math.ceil(timing.duration * samplesPerSecond));
  const seen = new Set<GapEdge>();
  let from: number | null = null;
  let to = 0;
  for (let index = 0; index <= count; index++) {
    const time = (index * timing.duration) / count;
    drawScene(context, {
      frame: painted,
      progress: clipProgressAt(timing, time),
      output: size,
      background: null,
    });
    const pixels = context.getImageData(0, 0, size.width, size.height).data;
    if (findAlphaGaps(pixels, size.width, size.height)) {
      from ??= time;
      to = time;
      for (const edge of gapEdges(pixels, size)) {
        seen.add(edge);
      }
    }
    if (index < count) {
      yield;
    }
  }
  if (from === null) {
    return null;
  }
  return {
    from,
    to: timing.loop === "ping-pong" ? clipLength(timing) - from : to,
    edges: GAP_EDGE_ORDER.filter((edge) => seen.has(edge)),
  };
}
