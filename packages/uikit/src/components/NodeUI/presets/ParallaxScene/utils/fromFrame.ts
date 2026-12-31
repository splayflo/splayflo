import type {
  CameraKey,
  FrameView,
  ParallaxPoint,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { frameWindow } from "./frameWindow";

/**
 * The place in the world under an output pixel, `depth` meters in front of
 * the keyframe's camera: `toFrame` run backward.
 */
export function fromFrame(
  point: ParallaxPoint,
  depth: number,
  key: CameraKey,
  view: FrameView
): WorldPlace {
  const { painting, focal } = view;
  const { left, top, k } = frameWindow(key, view);
  const u = point.x / k + left;
  const v = point.y / k + top;
  return {
    x: key.x + ((u - painting.width / 2) * depth) / focal,
    y: key.y - ((v - painting.height / 2) * depth) / focal,
    z: key.z + depth,
  };
}
