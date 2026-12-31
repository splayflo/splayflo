import type {
  CameraKey,
  FrameView,
  PixelBox,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { objectFrameBox } from "./objectFrameBox";
import { objectMatrix } from "./objectMatrix";

/**
 * The box a moving thing fills on the picture, in fractions of the frame,
 * when it stands at `place` and camera `key` looks at it. Null when the
 * camera has passed it.
 */
export function objectBoxFrom({
  view,
  visible,
  size,
  place,
  key,
}: {
  view: FrameView;
  visible: PixelBox;
  size: number;
  place: WorldPlace;
  key: CameraKey;
}): { left: number; top: number; right: number; bottom: number } | null {
  const m = objectMatrix({ view, visible, place, size, key });
  return m ? objectFrameBox({ row: { visible }, m }, view.output) : null;
}
