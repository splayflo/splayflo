import type {
  CameraKey,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { layerMatrix } from "./layerMatrix";

/**
 * How much the painting is enlarged at a keyframe: the largest number of
 * output pixels per image pixel over the scene layers drawn there (1 is
 * 1:1; below 1 the picture is shrunk). A layer the camera has passed is not
 * drawn and does not count; 0 when nothing is drawn.
 */
export function frameSoftness(frame: SceneFrame, key: CameraKey): number {
  let largest = 0;
  for (const layer of frame.layers) {
    const matrix = layerMatrix({
      view: frame.view,
      image: layer.image,
      otherShape: layer.otherShape,
      distance: layer.distance,
      key,
    });
    if (matrix) {
      largest = Math.max(largest, matrix.a, matrix.d);
    }
  }
  return largest;
}
