import { NEAR_M } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { frameWindow } from "./frameWindow";

/** Canvas transform `setTransform(a, 0, 0, d, e, f)`: image pixels to output pixels. */
export type LayerMatrix = { a: number; d: number; e: number; f: number };

/**
 * Draws a scene layer: a flat card at `distance` meters, square to the
 * camera, that home sees exactly as painted. One of the painting's shape is
 * stretched over the painting (so a sharper copy lines up); one of another
 * shape covers it, centered, without stretching. Seen from a keyframe at
 * depth D = distance − z, the card grows by distance / D about the painting's
 * center and slides against the camera's move by F·move / D; then the
 * keyframe's window maps it to the output. Null when the camera stands at,
 * past or within `NEAR_M` of the layer.
 */
export function layerMatrix({
  view,
  image,
  otherShape,
  distance,
  key,
}: {
  view: FrameView;
  image: ParallaxSize;
  otherShape: boolean;
  distance: number;
  key: CameraKey;
}): LayerMatrix | null {
  const depth = distance - key.z;
  if (!(depth >= NEAR_M)) {
    return null;
  }
  const { painting, focal } = view;
  const cover = Math.max(
    painting.width / image.width,
    painting.height / image.height
  );
  const placeX = otherShape ? cover : painting.width / image.width;
  const placeY = otherShape ? cover : painting.height / image.height;
  const originX = otherShape ? (painting.width - image.width * cover) / 2 : 0;
  const originY = otherShape ? (painting.height - image.height * cover) / 2 : 0;
  const cx = painting.width / 2;
  const cy = painting.height / 2;
  const grow = distance / depth;
  const { left, top, k } = frameWindow(key, view);
  return {
    a: k * grow * placeX,
    d: k * grow * placeY,
    e: k * (cx + (originX - cx) * grow - (focal * key.x) / depth - left),
    f: k * (cy + (originY - cy) * grow + (focal * key.y) / depth - top),
  };
}
