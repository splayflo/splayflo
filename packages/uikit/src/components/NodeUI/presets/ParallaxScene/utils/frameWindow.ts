import type {
  CameraKey,
  FrameView,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * The window a keyframe cuts from what its camera sees, in painting pixels:
 * the base frame narrowed by the zoom, centered on the aim point. `k` is
 * output pixels per painting pixel inside it.
 */
export function frameWindow(
  key: CameraKey,
  view: FrameView
): { left: number; top: number; k: number } {
  const { painting, output, base } = view;
  return {
    left:
      painting.width / 2 +
      key.aimX * painting.width -
      base.width / 2 / key.zoom,
    top:
      painting.height / 2 +
      key.aimY * painting.height -
      base.height / 2 / key.zoom,
    k: (output.width * key.zoom) / base.width,
  };
}
