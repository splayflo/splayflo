import { NEAR_M } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { frameWindow } from "./frameWindow";

/**
 * Where a place in the world lands in the output, seen from a keyframe, and
 * its depth in front of the camera. The camera looks along +z and never
 * turns: its aim shifts the window across the painting, its zoom narrows the
 * window about the window's center. Null when the place is nearer than
 * `NEAR_M` in front of the camera, or behind it.
 */
export function toFrame(
  place: WorldPlace,
  key: CameraKey,
  view: FrameView
): { x: number; y: number; depth: number } | null {
  const depth = place.z - key.z;
  if (!(depth >= NEAR_M)) {
    return null;
  }
  const { painting, focal } = view;
  const u = painting.width / 2 + (focal * (place.x - key.x)) / depth;
  const v = painting.height / 2 - (focal * (place.y - key.y)) / depth;
  const { left, top, k } = frameWindow(key, view);
  return { x: (u - left) * k, y: (v - top) * k, depth };
}
