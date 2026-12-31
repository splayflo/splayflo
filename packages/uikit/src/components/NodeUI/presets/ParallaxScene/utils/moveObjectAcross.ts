import { POSITION_LIMIT } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  ParallaxPoint,
  ParallaxSize,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { fromFrame } from "./fromFrame";
import { toFrame } from "./toFrame";

const limit = (value: number) =>
  Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, value));

/**
 * Moves a thing across the picture by a drag: it follows the pointer at its
 * own depth from the camera (Mise's `moveAtDepth`). `delta` is in screen
 * pixels over a picture drawn `box` large. A thing the camera cannot see is
 * not moved. The position stops at `POSITION_LIMIT`.
 */
export function moveObjectAcross(
  place: WorldPlace,
  key: CameraKey,
  delta: ParallaxPoint,
  box: ParallaxSize,
  view: FrameView
): WorldPlace {
  const seen = toFrame(place, key, view);
  if (!seen) {
    return { ...place };
  }
  const target = {
    x: seen.x + (delta.x / box.width) * view.output.width,
    y: seen.y + (delta.y / box.height) * view.output.height,
  };
  const moved = fromFrame(target, seen.depth, key, view);
  if (!(Number.isFinite(moved.x) && Number.isFinite(moved.y))) {
    return { ...place };
  }
  return { x: limit(moved.x), y: limit(moved.y), z: place.z };
}
