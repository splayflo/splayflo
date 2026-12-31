import {
  GAP_CHECK_SAMPLES_PER_SECOND,
  NEAR_M,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameLayer,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { SceneTiming } from "@/components/NodeUI/presets/ParallaxScene/render/findSceneGaps";
import { cameraKeyAt } from "./cameraKeyAt";
import { clipProgressAt } from "./clipProgressAt";

/**
 * The first moment the camera reaches a scene layer: sampled like the gap
 * check, the first time a layer is less than `NEAR_M` in front of the camera
 * or behind it (a layer there is not drawn). When several are reached at
 * once, the nearest is named. Null when the camera stays clear of them all.
 */
export function findCameraPass(
  frame: SceneFrame,
  timing: SceneTiming
): { time: number; layer: FrameLayer } | null {
  const count = Math.max(
    1,
    Math.ceil(timing.duration * GAP_CHECK_SAMPLES_PER_SECOND)
  );
  for (let index = 0; index <= count; index++) {
    const time = (index * timing.duration) / count;
    const { z } = cameraKeyAt(
      frame.camera.start,
      frame.camera.end,
      clipProgressAt(timing, time)
    );
    let reached: FrameLayer | null = null;
    for (const layer of frame.layers) {
      if (
        !(layer.distance - z >= NEAR_M) &&
        (reached === null || layer.distance < reached.distance)
      ) {
        reached = layer;
      }
    }
    if (reached) {
      return { time, layer: reached };
    }
  }
  return null;
}
