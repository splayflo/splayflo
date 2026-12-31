import type {
  CameraKey,
  FrameView,
  PixelBox,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { frameWindow } from "./frameWindow";
import type { LayerMatrix } from "./layerMatrix";
import { toFrame } from "./toFrame";

/**
 * Draws a moving thing: the center of its visible pixels on its place, their
 * width `size` meters at its depth (F·size / D painting pixels, times the
 * window's scale). Null when the camera has passed it.
 */
export function objectMatrix({
  view,
  visible,
  place,
  size,
  key,
}: {
  view: FrameView;
  visible: PixelBox;
  place: WorldPlace;
  size: number;
  key: CameraKey;
}): LayerMatrix | null {
  const center = toFrame(place, key, view);
  if (!center) {
    return null;
  }
  const { k } = frameWindow(key, view);
  const scale = ((view.focal * size) / center.depth) * (k / visible.width);
  return {
    a: scale,
    d: scale,
    e: center.x - scale * (visible.x + visible.width / 2),
    f: center.y - scale * (visible.y + visible.height / 2),
  };
}
