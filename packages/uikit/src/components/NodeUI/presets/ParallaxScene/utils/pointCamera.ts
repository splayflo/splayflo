import { AIM_LIMIT } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  ParallaxPoint,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Points the camera by a drag: the view follows the pointer, so what was
 * under the pointer stays under it. `delta` is in screen pixels over a
 * picture drawn `box` large, so canvas zoom never matters. The frame is
 * `base / zoom` painting pixels across, so a drag the box wide moves the aim
 * one frame width, in fractions of the painting. Only the aim changes, and
 * it stops at `AIM_LIMIT`.
 */
export function pointCamera(
  key: CameraKey,
  delta: ParallaxPoint,
  box: ParallaxSize,
  view: FrameView
): CameraKey {
  const { painting, base } = view;
  const aimX =
    key.aimX - ((delta.x / box.width) * base.width) / key.zoom / painting.width;
  const aimY =
    key.aimY -
    ((delta.y / box.height) * base.height) / key.zoom / painting.height;
  if (!(Number.isFinite(aimX) && Number.isFinite(aimY))) {
    return { ...key };
  }
  return {
    ...key,
    aimX: Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, aimX)),
    aimY: Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, aimY)),
  };
}
